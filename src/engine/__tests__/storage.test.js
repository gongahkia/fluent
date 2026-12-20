import test from "node:test"
import assert from "node:assert/strict"
import { IDBFactory } from "fake-indexeddb"
import { openStorage } from "../storage.js"
import { STATUS } from "../status.js"

const memoryLocalStorage = (init = {}) => {
  const m = new Map(Object.entries(init))
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), keys: () => [...m.keys()] }
}
const fresh = (localStorage = memoryLocalStorage()) => openStorage({ indexedDB: new IDBFactory(), localStorage })

test("profile, dictionary, flashcards and statuses round-trip", async () => {
  const s = await fresh()
  assert.equal(await s.getProfile(), null)
  await s.putProfile({ name: "You", level: 2 })
  assert.equal((await s.getProfile()).level, 2)
  await s.putWord({ id: "a", language: "Japanese", japanese: "猫", createdAt: "2026-01-01" })
  await s.putWord({ id: "b", language: "Japanese", japanese: "犬", createdAt: "2026-02-01" })
  await s.putWord({ id: "c", language: "Spanish", createdAt: "2026-03-01" })
  assert.deepEqual((await s.listDictionary("Japanese")).map((w) => w.id), ["b", "a"])
  await s.deleteWord("b")
  assert.equal((await s.listDictionary()).length, 2)
  await s.putFlashcard("a", { interval: 1 })
  assert.deepEqual(await s.getFlashcards(), { a: { interval: 1 } })
  await s.setStatus("ja", "猫", STATUS.LEARNING_2)
  assert.equal(await s.getStatus("ja", "猫"), STATUS.LEARNING_2)
  assert.equal(await s.getStatus("ja", "犬"), STATUS.UNKNOWN)
  assert.deepEqual([...(await s.statusMap("ja"))], [["猫", STATUS.LEARNING_2]])
  await assert.rejects(s.setStatus("ja", "猫", 7), /Invalid status/)
  s.close()
})

test("export then import into a new database restores everything", async () => {
  const a = await fresh()
  await a.putProfile({ name: "You" })
  await a.putWord({ id: "a", language: "Japanese", createdAt: "x" })
  await a.putFlashcard("a", { interval: 3 })
  await a.setStatus("ja", "猫", STATUS.KNOWN)
  const dump = JSON.stringify(await a.exportAll())
  const b = await fresh()
  assert.deepEqual(await b.importAll(dump), { words: 1, flashcards: 1, statuses: 1 })
  const strip = ({ exportedAt, ...rest }) => rest
  assert.deepEqual(strip(await b.exportAll()), strip(JSON.parse(dump)))
  await assert.rejects(b.importAll({ format: "nope" }), /Not a Fluent export/)
})

test("replace import clears existing words; merge keeps them", async () => {
  const s = await fresh()
  await s.putWord({ id: "old", language: "Japanese" })
  const incoming = { format: "fluent-export", version: 1, dictionary: [{ id: "new", language: "Japanese" }] }
  await s.importAll(incoming)
  assert.equal((await s.listDictionary()).length, 2)
  await s.importAll(incoming, { mode: "replace" })
  assert.deepEqual((await s.listDictionary()).map((w) => w.id), ["new"])
})

test("first open moves Phase 0 localStorage data into IndexedDB", async () => {
  const ls = memoryLocalStorage({
    "fluent:profile": JSON.stringify({ name: "You", level: 2 }),
    "fluent:dictionary": JSON.stringify([{ id: "w1", language: "Japanese", japanese: "猫" }]),
    "fluent:flashcards": JSON.stringify({ w1: { interval: 1 } }),
    "fluent:theme": "dark",
  })
  const s = await fresh(ls)
  assert.equal((await s.getProfile()).level, 2)
  assert.equal((await s.listDictionary()).length, 1)
  assert.deepEqual(await s.getFlashcards(), { w1: { interval: 1 } })
  assert.deepEqual(ls.keys(), ["fluent:theme"], "legacy keys removed, unrelated keys kept")
})

test("dictionary packs: install, look up, replace, remove; never in backups", async () => {
  const { IDBKeyRange } = await import("fake-indexeddb")
  const s = await openStorage({ indexedDB: new IDBFactory(), IDBKeyRange, localStorage: memoryLocalStorage() })
  const header = { language: "es", source: "Test", license: "CC0", attribution: "me" }
  const feed = (entries) => async ({ onHeader, onBatch }) => { await onHeader({ ...header, entries: 99 }); await onBatch(entries.slice(0, 1)); await onBatch(entries.slice(1)) }
  const rec = await s.installPack(feed([{ lemma: "comer", senses: [{ glosses: ["to eat"] }] }, { lemma: "comió", senses: [{ glosses: ["preterite of comer"], base: "comer" }] }]))
  assert.equal(rec.entries, 2)
  assert.deepEqual(await s.packEntry("es", "Comió"), [{ glosses: ["preterite of comer"], base: "comer" }])
  assert.equal(await s.packEntry("ja", "comer"), null)
  await s.installPack(feed([{ lemma: "casa", senses: [{ glosses: ["house"] }] }]))
  assert.equal(await s.packEntry("es", "comer"), null, "re-installing replaces the old entries")
  assert.equal((await s.listPacks()).length, 1)
  const backup = await s.exportAll()
  assert.equal("packs" in backup || "packEntries" in backup, false)
  await s.removePack("es")
  assert.equal(await s.getPack("es"), null)
  assert.equal(await s.packEntry("es", "casa"), null)
})
