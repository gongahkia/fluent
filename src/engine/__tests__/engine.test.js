import test from "node:test"
import assert from "node:assert/strict"
import { STATUS, isKnown, normalizeStatus, wordKey } from "../status.js"
import { measureDifficulty } from "../difficulty.js"
import { mixTokens, renderMixed } from "../mix.js"
import { loadDictionaryPack } from "../dictionaryPack.js"
import { lookupWord } from "../lookup.js"

const tok = (text, isWord = true, lemma = text) => ({ text, isWord, lemma: isWord ? lemma : null })

test("status helpers", () => {
  assert.equal(normalizeStatus(42), STATUS.UNKNOWN)
  assert.ok(isKnown(STATUS.IGNORED))
  assert.equal(wordKey("es", " Casa "), "es:casa")
})

test("difficulty counts running words against the learner's statuses", () => {
  const tokens = [tok("雪"), tok("ふりました", true, "ふる"), tok("ね", false)]
  const statuses = { 雪: STATUS.KNOWN, ふる: STATUS.LEARNING_2 }
  const d = measureDifficulty(tokens, (l) => statuses[l])
  assert.equal(d.totalWords, 2)
  assert.equal(d.knownRatio, 0.5)
  assert.equal(d.comprehensionRatio, 1)
  assert.equal(d.unknownWords, 0)
  assert.equal(d.band, "hard")
  assert.equal(measureDifficulty([], () => 0).band, "easy")
})

test("mixing replaces whole unknown words only", () => {
  const tokens = [tok("雪"), tok("ふりました", true, "ふる"), tok("ね", false)]
  const glosses = { 雪: "snow", ふる: "fell" }
  const parts = mixTokens(tokens, { getStatus: (l) => (l === "雪" ? STATUS.KNOWN : STATUS.UNKNOWN), getGloss: (l) => glosses[l] })
  assert.deepEqual(parts.map((p) => p.kind), ["word", "replaced", "plain"])
  assert.equal(renderMixed(parts), "雪 fell ね")
})

test("mixing supports learning words up to supportLevel and annotate mode", () => {
  const tokens = [tok("casa")]
  const get = () => STATUS.LEARNING_1
  assert.equal(mixTokens(tokens, { getStatus: get, getGloss: () => "house" })[0].kind, "word")
  assert.equal(mixTokens(tokens, { getStatus: get, getGloss: () => "house", supportLevel: 1 })[0].kind, "replaced")
  const a = mixTokens(tokens, { getStatus: () => 0, getGloss: () => "house", mode: "annotate" })[0]
  assert.deepEqual([a.kind, a.text, a.gloss], ["annotated", "casa", "house"])
  assert.equal(mixTokens(tokens, { getStatus: () => 0, getGloss: () => null })[0].kind, "word", "no gloss leaves the word as is")
})

const samplePack = {
  format: "fluent-dictionary", version: 1, language: "ja", source: "test", license: "CC-BY-SA-4.0",
  entries: { 雪: [{ reading: "ゆき", glosses: ["snow"] }], 降る: [{ reading: "ふる", glosses: ["to fall"] }], 空: [{ glosses: [] }] },
}

test("dictionary packs validate format and license", () => {
  const pack = loadDictionaryPack(samplePack)
  assert.equal(pack.size, 2, "entries without glosses are dropped")
  assert.deepEqual(pack.lookup("雪")[0].glosses, ["snow"])
  assert.equal(pack.lookup("missing"), null)
  assert.throws(() => loadDictionaryPack({ ...samplePack, license: undefined }), /license/)
  assert.throws(() => loadDictionaryPack({ ...samplePack, version: 2 }), /version/)
  assert.throws(() => loadDictionaryPack({ format: "x" }), /Not a/)
})

test("lookup prefers packs, falls back online only when allowed", async () => {
  const pack = loadDictionaryPack(samplePack)
  const calls = []
  const translate = async (text, from, to) => { calls.push([text, from, to]); return "fell" }
  const hit = await lookupWord({ text: "雪", lemma: "雪" }, { packs: [pack], online: true, translate, fromLang: "ja" })
  assert.deepEqual([hit.source, hit.glosses, hit.reading], ["dictionary", ["snow"], "ゆき"])
  assert.equal(calls.length, 0)
  assert.equal(await lookupWord({ text: "ふりました", lemma: "ふる" }, { packs: [pack], online: false, translate, fromLang: "ja" }), null)
  const online = await lookupWord({ text: "ふりました", lemma: "ふる" }, { packs: [pack], online: true, translate, fromLang: "ja" })
  assert.deepEqual([online.source, online.glosses], ["online", ["fell"]])
  assert.deepEqual(calls, [["ふりました", "ja", "en"]])
})

test("lookup follows inflected forms to their base word, with async packs", async () => {
  const data = new Map([["comer", [{ glosses: ["to eat"] }]], ["comió", [{ glosses: ["third-person singular preterite indicative of comer"], base: "comer" }]], ["casa", [{ glosses: ["house"] }, { glosses: ["third-person singular present indicative of casar"], base: "casar" }]]])
  const pack = { source: "Test", lookup: async (k) => data.get(k) || null }
  const r = await lookupWord({ text: "comió", lemma: "comió" }, { packs: [pack] })
  assert.deepEqual(r.glosses, ["to eat"])
  assert.equal(r.base, "comer")
  assert.equal(r.formNote, "third-person singular preterite indicative of comer")
  const casa = await lookupWord({ text: "casa", lemma: "casa" }, { packs: [pack] })
  assert.deepEqual(casa.glosses, ["house"], "own meaning wins over form-of notes")
})

test("suggestReading picks nearest level, preferring slightly harder; https only", async () => {
  const { suggestReading } = await import("../reading.js")
  const list = [{ title: "a", url: "https://a", level: 1 }, { title: "b", url: "https://b", level: 2 }, { title: "c", url: "https://c", level: 4 }, { title: "d", url: "http://d", level: 3 }, { title: "e", url: "https://e", level: 5 }]
  assert.deepEqual(suggestReading(list, 3, 3).map((r) => r.title), ["c", "b", "e"])
  assert.deepEqual(suggestReading(undefined, 2), [])
})
