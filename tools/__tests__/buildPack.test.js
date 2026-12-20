import test from "node:test"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { createReadStream, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Readable } from "node:stream"
import { parseJmdictEntry, parseKaikkiLine } from "../build-pack.mjs"
import { readPackStream } from "../../src/engine/dictionaryPack.js"

const fixture = (name) => new URL(`./fixtures/${name}`, import.meta.url).pathname
const build = (args) => execFileSync(process.execPath, [new URL("../build-pack.mjs", import.meta.url).pathname, ...args], { encoding: "utf8" })

async function readPack(path) {
  const entries = new Map()
  const { header } = await readPackStream(Readable.toWeb(createReadStream(path)), { onBatch: (b) => { for (const e of b) entries.set(e.lemma, e.senses) }, batchSize: 2 })
  return { header, entries }
}

test("parseJmdictEntry: forms, per-form priority, entity POS carried over, XML entities decoded", () => {
  const e = parseJmdictEntry("<k_ele><keb>降る</keb><ke_pri>ichi1</ke_pri></k_ele><r_ele><reb>ふる</reb></r_ele><sense><pos>&v5r;</pos><gloss>to fall</gloss></sense><sense><gloss>a &amp; b</gloss></sense>")
  assert.deepEqual(e.kebs, [{ text: "降る", common: true }])
  assert.deepEqual(e.senses, [{ glosses: ["to fall"], pos: "v5r" }, { glosses: ["a & b"], pos: "v5r" }])
})

test("parseKaikkiLine: plain senses use the specific gloss; form-of senses point to their base", () => {
  assert.deepEqual(parseKaikkiLine({ pos: "noun", senses: [{ glosses: ["building", "house"] }] }), [{ glosses: ["house"], pos: "noun" }])
  assert.deepEqual(parseKaikkiLine({ pos: "verb", senses: [{ glosses: ["inflection of comer:", "third-person singular preterite indicative"], form_of: [{ word: "comer" }] }] }),
    [{ glosses: ["third-person singular preterite indicative of comer"], base: "comer", pos: "verb" }])
  assert.deepEqual(parseKaikkiLine({ pos: "noun", senses: [{ glosses: ["plural of casa"], form_of: [{ word: "casa" }] }] })[0].glosses, ["plural of casa"])
})

test("JMdict → pack: common reading ranks first, kana forms indexed, attribution in header", async () => {
  const dir = mkdtempSync(join(tmpdir(), "pack-"))
  try {
    const out = join(dir, "ja.fluentdict.gz")
    build(["jmdict", fixture("JMdict_sample.xml"), "-o", out])
    const { header, entries } = await readPack(out)
    assert.equal(header.language, "ja")
    assert.equal(header.license, "CC BY-SA 4.0")
    assert.match(header.attribution, /EDRDG/)
    assert.equal(entries.get("降る")[0].reading, "ふる", "common ふる entry beats rare くだる")
    assert.deepEqual(entries.get("降る")[1].glosses, ["to come down & settle"])
    assert.deepEqual(entries.get("ゆき")[0].glosses, ["snow"])
    assert.equal(entries.get("くだる")[0].glosses[0], "to descend")
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test("kaikki → pack: language filter, form-of entries kept with base", async () => {
  const dir = mkdtempSync(join(tmpdir(), "pack-"))
  try {
    const out = join(dir, "es.fluentdict.gz")
    build(["kaikki", fixture("kaikki_sample.jsonl"), "--language", "es", "-o", out])
    const { header, entries } = await readPack(out)
    assert.equal(header.language, "es")
    assert.equal(entries.has("chat"), false, "other languages skipped")
    assert.deepEqual(entries.get("casas"), [{ glosses: ["plural of casa"], base: "casa", pos: "noun" }], "proper nouns skipped")
    assert.deepEqual(entries.get("comió"), [{ glosses: ["third-person singular preterite indicative of comer"], base: "comer", pos: "verb" }])
    assert.deepEqual(entries.get("comer").map((s) => s.glosses[0]), ["to eat", "to have lunch"])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test("readPackStream rejects bad files", async () => {
  const from = (text) => new Blob([text]).stream()
  await assert.rejects(readPackStream(from('{"format":"x"}\n'), { onBatch: () => undefined }), /Not a fluent-dictionary pack/)
  await assert.rejects(readPackStream(from('{"format":"fluent-dictionary","version":2,"language":"es","source":"s","license":"l"}\n'), { onBatch: () => undefined }), /attribution/)
  await assert.rejects(readPackStream(from(""), { onBatch: () => undefined }), /Empty/)
})
