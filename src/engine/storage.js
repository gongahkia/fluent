// IndexedDB storage for profile, saved words, flashcard progress and word statuses
import { isValidStatus, wordKey } from "./status.js"

export const DB_NAME = "fluent"
export const DB_VERSION = 2 // 2: dictionary packs
export const EXPORT_FORMAT = "fluent-export"
export const EXPORT_VERSION = 1
const LEGACY_KEYS = { profile: "fluent:profile", dictionary: "fluent:dictionary", flashcards: "fluent:flashcards" } // Phase 0 localStorage layout

const req = (r) => new Promise((resolve, reject) => {
  r.onsuccess = () => resolve(r.result)
  r.onerror = () => reject(r.error)
})
const done = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve()
  tx.onerror = () => reject(tx.error)
  tx.onabort = () => reject(tx.error || new Error("Transaction aborted"))
})
const nowIso = () => new Date().toISOString()

function readLegacy(localStorageRef) {
  if (!localStorageRef) return null
  const parse = (k) => {
    try { return JSON.parse(localStorageRef.getItem(k)) } catch { return null }
  }
  const legacy = { profile: parse(LEGACY_KEYS.profile), dictionary: parse(LEGACY_KEYS.dictionary), flashcards: parse(LEGACY_KEYS.flashcards) }
  return legacy.profile || legacy.dictionary || legacy.flashcards ? legacy : null
}

export async function openStorage({ indexedDB = globalThis.indexedDB, IDBKeyRange = globalThis.IDBKeyRange, name = DB_NAME, localStorage = globalThis.localStorage } = {}) {
  if (!indexedDB) throw new Error("IndexedDB is not available")
  let created = false
  const open = indexedDB.open(name, DB_VERSION)
  open.onupgradeneeded = (e) => {
    const db = open.result
    if (e.oldVersion < 1) {
      created = true
      db.createObjectStore("meta")
      db.createObjectStore("dictionary", { keyPath: "id" }).createIndex("language", "language")
      db.createObjectStore("flashcards")
      db.createObjectStore("wordStatus", { keyPath: "key" }).createIndex("language", "language")
    }
    if (e.oldVersion < 2) {
      db.createObjectStore("packs", { keyPath: "language" }) // one installed pack per language: header + install time
      db.createObjectStore("packEntries", { keyPath: "key" }) // `${language}:${lemma}` → senses; not part of backups (re-importable)
    }
  }
  const db = await req(open)

  const run = async (stores, mode, fn) => {
    const tx = db.transaction(stores, mode)
    const result = fn(tx)
    await done(tx)
    return result // may be a promise of request results; awaited by callers
  }
  const getAll = (store, index, value) => run([store], "readonly", (tx) => {
    const s = tx.objectStore(store)
    return req(index ? s.index(index).getAll(value) : s.getAll())
  })

  const api = {
    db,
    close: () => db.close(),

    getProfile: () => run(["meta"], "readonly", (tx) => req(tx.objectStore("meta").get("profile"))).then((p) => p ?? null),
    putProfile: (profile) => run(["meta"], "readwrite", (tx) => { tx.objectStore("meta").put(profile, "profile") }),

    async listDictionary(language = null) {
      const words = await getAll("dictionary", language ? "language" : null, language)
      return words.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))) // newest first
    },
    putWord: (word) => run(["dictionary"], "readwrite", (tx) => { tx.objectStore("dictionary").put(word) }),
    deleteWord: (id) => run(["dictionary"], "readwrite", (tx) => { tx.objectStore("dictionary").delete(id) }),

    async getFlashcards() {
      return run(["flashcards"], "readonly", async (tx) => {
        const store = tx.objectStore("flashcards")
        const [keys, values] = await Promise.all([req(store.getAllKeys()), req(store.getAll())])
        return Object.fromEntries(keys.map((k, i) => [k, values[i]]))
      })
    },
    putFlashcard: (wordId, progress) => run(["flashcards"], "readwrite", (tx) => { tx.objectStore("flashcards").put(progress, wordId) }),

    getStatus: (language, lemma) => run(["wordStatus"], "readonly", (tx) => req(tx.objectStore("wordStatus").get(wordKey(language, lemma)))).then((r) => r?.status ?? 0),
    async setStatus(language, lemma, status) {
      if (!isValidStatus(status)) throw new Error(`Invalid status ${status}`)
      const record = { key: wordKey(language, lemma), language, lemma: String(lemma).trim().toLowerCase(), status, updatedAt: nowIso() }
      await run(["wordStatus"], "readwrite", (tx) => { tx.objectStore("wordStatus").put(record) })
      return record
    },
    async statusMap(language) {
      const rows = await getAll("wordStatus", "language", language)
      return new Map(rows.map((r) => [r.lemma, r.status]))
    },

    // dictionary packs
    getPack: (language) => run(["packs"], "readonly", (tx) => req(tx.objectStore("packs").get(language))).then((p) => p ?? null),
    listPacks: () => getAll("packs"),
    packEntry: (language, lemma) => run(["packEntries"], "readonly", (tx) => req(tx.objectStore("packEntries").get(`${language}:${String(lemma).trim().toLowerCase()}`))).then((r) => r?.senses ?? null),
    async removePack(language) {
      await run(["packs", "packEntries"], "readwrite", (tx) => {
        tx.objectStore("packs").delete(language)
        tx.objectStore("packEntries").delete(IDBKeyRange.bound(`${language}:`, `${language}:\uffff`)) // every entry of that language
      })
    },
    // read({ onHeader, onBatch }) feeds the header, then batches of { lemma, senses } (see readPackStream);
    // the pack record is written last, so a half-finished install is never used for lookups
    async installPack(read, onProgress) {
      let header = null
      let entries = 0
      await read({
        onHeader: async (h) => { header = h; await api.removePack(h.language) },
        onBatch: async (batch) => {
          if (!header) throw new Error("Pack entries before header")
          await run(["packEntries"], "readwrite", (tx) => {
            const store = tx.objectStore("packEntries")
            for (const { lemma, senses } of batch) store.put({ key: `${header.language}:${lemma}`, senses })
          })
          entries += batch.length
          onProgress?.({ entries })
        },
      })
      if (!header) throw new Error("Pack file has no header")
      const { entries: _declared, ...meta } = header
      const record = { ...meta, entries, installedAt: nowIso() }
      await run(["packs"], "readwrite", (tx) => { tx.objectStore("packs").put(record) })
      return record
    },

    async exportAll() {
      const [profile, dictionary, flashcards, wordStatus] = await Promise.all([api.getProfile(), getAll("dictionary"), api.getFlashcards(), getAll("wordStatus")])
      return { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: nowIso(), profile, dictionary, flashcards, wordStatus }
    },

    // mode "replace" wipes existing data first; "merge" overwrites only matching ids/keys
    async importAll(json, { mode = "merge" } = {}) {
      const data = typeof json === "string" ? JSON.parse(json) : json
      if (data?.format !== EXPORT_FORMAT) throw new Error("Not a Fluent export file")
      if (data.version !== EXPORT_VERSION) throw new Error(`Unsupported export version ${data.version}`)
      const dictionary = Array.isArray(data.dictionary) ? data.dictionary.filter((w) => w && typeof w.id === "string") : []
      const statuses = Array.isArray(data.wordStatus) ? data.wordStatus.filter((r) => r && typeof r.key === "string" && isValidStatus(r.status)) : []
      const flashcards = data.flashcards && typeof data.flashcards === "object" ? data.flashcards : {}
      await run(["meta", "dictionary", "flashcards", "wordStatus"], "readwrite", (tx) => {
        if (mode === "replace") for (const s of ["dictionary", "flashcards", "wordStatus"]) tx.objectStore(s).clear()
        if (data.profile && typeof data.profile === "object") tx.objectStore("meta").put(data.profile, "profile")
        for (const w of dictionary) tx.objectStore("dictionary").put(w)
        for (const [id, p] of Object.entries(flashcards)) tx.objectStore("flashcards").put(p, id)
        for (const r of statuses) tx.objectStore("wordStatus").put(r)
      })
      return { words: dictionary.length, flashcards: Object.keys(flashcards).length, statuses: statuses.length }
    },
  }

  if (created) {
    const legacy = readLegacy(localStorage)
    if (legacy) {
      await api.importAll({ format: EXPORT_FORMAT, version: EXPORT_VERSION, profile: legacy.profile, dictionary: legacy.dictionary || [], flashcards: legacy.flashcards || {}, wordStatus: [] })
      for (const k of Object.values(LEGACY_KEYS)) localStorage.removeItem(k) // only after the import transaction committed
    }
  }
  return api
}
