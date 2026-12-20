// Anki .apkg export: a legacy (schema 11) collection.anki2 SQLite file plus an empty media map, zipped
// caller passes an initialised sql.js (`SQL`) so the engine stays free of WebAssembly loading
import { strToU8, zipSync } from "fflate"

export const MODEL_ID = 1_734_000_000_001 // fixed, so re-importing updates the same note type instead of adding another
export const FIELDS = ["Word", "Reading", "Meaning", "Sentence", "SentenceTranslation", "Source"]

const escapeHtml = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c])
const stripHtml = (s) => String(s).replace(/<[^>]*>/g, "")

// small stable number from a string (FNV-1a), for deck ids that stay the same across exports
function hash32(s) {
  let h = 0x811c9dc5
  for (const ch of String(s)) h = Math.imul(h ^ ch.codePointAt(0), 0x01000193) >>> 0
  return h
}
export const deckId = (name) => 1_700_000_000_000 + hash32(name) // below 2^53; Anki ids are millisecond-like integers

async function checksum(text) {
  const digest = await globalThis.crypto.subtle.digest("SHA-1", new TextEncoder().encode(stripHtml(text)))
  return Number.parseInt([...new Uint8Array(digest).slice(0, 4)].map((b) => b.toString(16).padStart(2, "0")).join(""), 16) // Anki: first 8 hex digits of sha1
}

const QFMT = `<div class="word">{{Word}}</div>
{{#Sentence}}<div class="sentence">{{Sentence}}</div>{{/Sentence}}`
const AFMT = `{{FrontSide}}
<hr id="answer">
{{#Reading}}<div class="reading">{{Reading}}</div>{{/Reading}}
<div class="meaning">{{Meaning}}</div>
{{#SentenceTranslation}}<div class="translation">{{SentenceTranslation}}</div>{{/SentenceTranslation}}
{{#Source}}<div class="source">{{Source}}</div>{{/Source}}`
const CSS = `.card { font-family: system-ui, sans-serif; font-size: 22px; text-align: center; color: #1f2937; background: #fff; }
.word { font-size: 40px; font-weight: 700; }
.sentence { margin-top: 12px; } .sentence b { color: #c2410c; }
.reading { color: #4b5563; } .meaning { margin-top: 6px; font-weight: 600; }
.translation, .source { margin-top: 10px; font-size: 16px; color: #6b7280; }`

const SCHEMA = `
CREATE TABLE col (id integer primary key, crt integer not null, mod integer not null, scm integer not null, ver integer not null, dty integer not null, usn integer not null, ls integer not null, conf text not null, models text not null, decks text not null, dconf text not null, tags text not null);
CREATE TABLE notes (id integer primary key, guid text not null, mid integer not null, mod integer not null, usn integer not null, tags text not null, flds text not null, sfld integer not null, csum integer not null, flags integer not null, data text not null);
CREATE TABLE cards (id integer primary key, nid integer not null, did integer not null, ord integer not null, mod integer not null, usn integer not null, type integer not null, queue integer not null, due integer not null, ivl integer not null, factor integer not null, reps integer not null, lapses integer not null, left integer not null, odue integer not null, odid integer not null, flags integer not null, data text not null);
CREATE TABLE revlog (id integer primary key, cid integer not null, usn integer not null, ease integer not null, ivl integer not null, lastIvl integer not null, factor integer not null, time integer not null, type integer not null);
CREATE TABLE graves (usn integer not null, oid integer not null, type integer not null);
CREATE INDEX ix_notes_usn on notes (usn); CREATE INDEX ix_cards_usn on cards (usn); CREATE INDEX ix_revlog_usn on revlog (usn);
CREATE INDEX ix_cards_nid on cards (nid); CREATE INDEX ix_cards_sched on cards (did, queue, due); CREATE INDEX ix_revlog_cid on revlog (cid); CREATE INDEX ix_notes_csum on notes (csum);`

function deckJson(id, name, mod) {
  return { id, name, mod, usn: -1, conf: 1, desc: "", dyn: 0, collapsed: false, extendNew: 10, extendRev: 50, newToday: [0, 0], revToday: [0, 0], lrnToday: [0, 0], timeToday: [0, 0] }
}

// sentence with the word bolded (first matching form), HTML-escaped
function sentenceHtml(sentence, forms) {
  const text = String(sentence || "")
  for (const form of forms.filter(Boolean)) {
    const i = text.indexOf(form)
    if (i >= 0) return `${escapeHtml(text.slice(0, i))}<b>${escapeHtml(form)}</b>${escapeHtml(text.slice(i + form.length))}`
  }
  return escapeHtml(text)
}

// words: saved-word records; fields: the language's dictionaryFields mapping (word/reading/meaning/exampleSentence/exampleTranslation)
export async function buildApkg(SQL, words, { deckName = "Fluent", fields = {}, language = "", now = Date.now() } = {}) {
  const f = { word: "word", reading: "reading", meaning: "english", exampleSentence: "example", exampleTranslation: "exampleEn", ...fields }
  const did = deckId(deckName)
  const sec = Math.floor(now / 1000)
  const db = new SQL.Database()
  try {
    db.run(SCHEMA)
    const model = {
      id: MODEL_ID, name: "Fluent sentence card", type: 0, mod: sec, usn: -1, sortf: 0, did, tags: [], vers: [], css: CSS,
      flds: FIELDS.map((name, ord) => ({ name, ord, sticky: false, rtl: false, font: "Arial", size: 20, media: [] })),
      tmpls: [{ name: "Recognition", ord: 0, qfmt: QFMT, afmt: AFMT, did: null, bqfmt: "", bafmt: "" }],
      req: [[0, "any", [0]]], latexPre: "\\documentclass[12pt]{article}\n\\begin{document}\n", latexPost: "\\end{document}", latexsvg: false,
    }
    const dconf = { 1: { id: 1, name: "Default", mod: 0, usn: 0, maxTaken: 60, autoplay: true, timer: 0, replayq: true, dyn: false,
      new: { bury: true, delays: [1, 10], initialFactor: 2500, ints: [1, 4, 7], order: 1, perDay: 20, separate: true },
      lapse: { delays: [10], leechAction: 0, leechFails: 8, minInt: 1, mult: 0 },
      rev: { bury: true, ease4: 1.3, fuzz: 0.05, ivlFct: 1, maxIvl: 36500, minSpace: 1, perDay: 100 } } }
    const conf = { activeDecks: [1], curDeck: 1, newSpread: 0, collapseTime: 1200, timeLim: 0, estTimes: true, dueCounts: true, curModel: String(MODEL_ID), nextPos: words.length + 1, sortType: "noteFld", sortBackwards: false, addToCur: true }
    const decks = { 1: deckJson(1, "Default", sec), [did]: deckJson(did, deckName, sec) }
    db.run("INSERT INTO col VALUES (1, ?, ?, ?, 11, 0, 0, 0, ?, ?, ?, ?, '{}')",
      [sec, now, now, JSON.stringify(conf), JSON.stringify({ [MODEL_ID]: model }), JSON.stringify(decks), JSON.stringify(dconf)])

    const tags = ` fluent${language ? ` ${String(language).toLowerCase().replace(/\s+/g, "_")}` : ""} `
    const insertNote = db.prepare("INSERT INTO notes VALUES (?, ?, ?, ?, -1, ?, ?, ?, ?, 0, '')")
    const insertCard = db.prepare("INSERT INTO cards VALUES (?, ?, ?, 0, ?, -1, 0, 0, ?, 0, 0, 0, 0, 0, 0, 0, 0, '')") // new cards; Anki schedules them itself
    let n = 0
    for (const w of words) {
      const word = w[f.word] || ""
      if (!word) continue
      const values = [escapeHtml(word), escapeHtml(w[f.reading]), escapeHtml(w[f.meaning]), sentenceHtml(w[f.exampleSentence], [w.surface, word]), escapeHtml(w[f.exampleTranslation]), escapeHtml(w.source === "Web page" ? "" : w.source)]
      n += 1
      const id = now + n // unique, increasing
      insertNote.run([id, `fluent-${w.id}`, MODEL_ID, sec, tags, values.join("\x1f"), stripHtml(values[0]), await checksum(values[0])]) // guid from word id: re-import updates instead of duplicating
      insertCard.run([id, id, did, sec, n])
    }
    insertNote.free()
    insertCard.free()
    return { bytes: zipSync({ "collection.anki2": db.export(), media: strToU8("{}") }), count: n }
  } finally {
    db.close()
  }
}
