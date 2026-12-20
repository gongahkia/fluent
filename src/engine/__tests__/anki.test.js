import test from "node:test"
import assert from "node:assert/strict"
import initSqlJs from "sql.js"
import { unzipSync } from "fflate"
import { buildApkg, deckId, MODEL_ID } from "../anki.js"

const WORDS = [
  { id: "w1", japanese: "ふる", hiragana: "ふる", english: "to fall", example: "雪がふりました", exampleEn: "It snowed", surface: "ふりました", source: "Web page" },
  { id: "w2", japanese: "<b>", hiragana: "", english: "a & b", example: "", exampleEn: "", source: "Fluent" },
  { id: "w3", japanese: "", english: "skipped: no word" },
]
const FIELDS = { word: "japanese", reading: "hiragana", meaning: "english", exampleSentence: "example", exampleTranslation: "exampleEn" }

test("apkg holds a schema-11 collection with one note and new card per word", async () => {
  const SQL = await initSqlJs()
  const { bytes, count } = await buildApkg(SQL, WORDS, { deckName: "Fluent::Japanese", fields: FIELDS, language: "Japanese", now: 1_766_000_000_000 })
  assert.equal(count, 2)
  const files = unzipSync(bytes)
  assert.deepEqual(Object.keys(files).sort(), ["collection.anki2", "media"])
  assert.equal(new TextDecoder().decode(files.media), "{}")
  const db = new SQL.Database(files["collection.anki2"])
  const [[ver, models, decks]] = db.exec("SELECT ver, models, decks FROM col")[0].values
  assert.equal(ver, 11)
  assert.ok(JSON.parse(models)[MODEL_ID])
  assert.equal(JSON.parse(decks)[deckId("Fluent::Japanese")].name, "Fluent::Japanese")
  const notes = db.exec("SELECT guid, flds, sfld, csum, tags FROM notes ORDER BY id")[0].values
  assert.equal(notes.length, 2)
  const f1 = notes[0][1].split("\x1f")
  assert.deepEqual(f1, ["ふる", "ふる", "to fall", "雪が<b>ふりました</b>", "It snowed", ""])
  assert.equal(notes[0][0], "fluent-w1")
  assert.equal(notes[0][4], " fluent japanese ")
  assert.ok(Number.isInteger(notes[0][3]) && notes[0][3] > 0)
  assert.equal(notes[1][1].split("\x1f")[0], "&lt;b&gt;", "fields are HTML-escaped")
  assert.equal(notes[1][1].split("\x1f")[2], "a &amp; b")
  const cards = db.exec("SELECT did, type, queue, due FROM cards ORDER BY due")[0].values
  assert.deepEqual(cards, [[deckId("Fluent::Japanese"), 0, 0, 1], [deckId("Fluent::Japanese"), 0, 0, 2]])
  db.close()
})
