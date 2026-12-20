import test from "node:test"
import assert from "node:assert/strict"
import { becomesSavedWord, detectLayout, normalizeImportedStatus, parseDelimited, readItems } from "../wordListImport.js"
import { STATUS } from "../status.js"

test("parseDelimited handles quotes, escaped quotes, CRLF, BOM and tab/semicolon", () => {
  const { rows, delimiter } = parseDelimited('\uFEFFterm,translation\r\n"a, b","say ""hi"""\r\nc,"multi\nline"\r\n\r\n')
  assert.equal(delimiter, ",")
  assert.deepEqual(rows, [["term", "translation"], ["a, b", 'say "hi"'], ["c", "multi\nline"]])
  assert.equal(parseDelimited("word\tmeaning\nx\ty").delimiter, "\t")
  assert.deepEqual(parseDelimited("word;meaning\nx;y").rows[1], ["x", "y"])
})

test("Lute export: detected by header, filtered by language, statuses mapped", () => {
  const csv = "term,parent,translation,language,tags,added,status,link_status,pronunciation\n" +
    "雪,,snow,Japanese,,2026-01-01,1,,ゆき\n" + "降る,,to fall,Japanese,,2026-01-01,5,,ふる\n" +
    "casa,,house,Spanish,,2026-01-01,2,,\n" + "東京,,Tokyo,Japanese,,2026-01-01,98,,\n" + "猫,,,Japanese,,2026-01-01,W,,"
  const { rows } = parseDelimited(csv)
  const layout = detectLayout(rows)
  assert.equal(layout.source, "lute")
  assert.equal(layout.hasHeader, true)
  const { items, skippedLanguage } = readItems(rows, layout, { languageNames: ["Japanese", "ja"] })
  assert.equal(skippedLanguage, 1)
  assert.deepEqual(items.map((i) => [i.word, i.status, i.reading]), [["雪", 1, "ゆき"], ["降る", STATUS.KNOWN, "ふる"], ["東京", STATUS.IGNORED, ""], ["猫", STATUS.KNOWN, ""]])
  assert.deepEqual(items.filter(becomesSavedWord).map((i) => i.word), ["雪"], "only learning words with a meaning become saved words")
})

test("LingQ export: no header, nested hint column", () => {
  const csv = 'gato,"[[""en"", ""cat""]]",el gato duerme\nperro,"[[""en"", ""dog""], [""en"", ""hound""]]",'
  const { rows } = parseDelimited(csv)
  const layout = detectLayout(rows)
  assert.equal(layout.source, "lingq")
  const { items } = readItems(rows, layout)
  assert.deepEqual(items, [
    { word: "gato", meaning: "cat", reading: "", sentence: "el gato duerme", status: 1 },
    { word: "perro", meaning: "dog; hound", reading: "", sentence: "", status: 1 },
  ])
})

test("generic CSV: header names recognised; unknown files get a guess the user can change", () => {
  const { rows } = parseDelimited("Word,Meaning,Example\nhola,hello,hola amigo\nHOLA,dup,\n,empty,")
  const layout = detectLayout(rows)
  assert.equal(layout.source, "csv")
  assert.deepEqual(layout.mapping, { word: 0, meaning: 1, sentence: 2 })
  const { items } = readItems(rows, layout)
  assert.equal(items.length, 1, "duplicates (case-insensitive) and empty words dropped")
  const plain = detectLayout(parseDelimited("hola,hello\nadios,bye").rows)
  assert.deepEqual(plain, { source: "unknown", hasHeader: false, mapping: { word: 0, meaning: 1 } })
})

test("normalizeImportedStatus", () => {
  assert.equal(normalizeImportedStatus("3"), 3)
  assert.equal(normalizeImportedStatus("99"), STATUS.KNOWN)
  assert.equal(normalizeImportedStatus("I"), STATUS.IGNORED)
  assert.equal(normalizeImportedStatus("0"), STATUS.UNKNOWN)
  assert.equal(normalizeImportedStatus(""), STATUS.LEARNING_1)
  assert.equal(normalizeImportedStatus("weird", STATUS.KNOWN), STATUS.KNOWN)
})
