import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRegistry } from "../registry.js"
import { createGenericPlugin } from "../languages/generic.js"

const mappings = JSON.parse(readFileSync(new URL("../../../config/translationMappings.json", import.meta.url), "utf8"))
const registry = createRegistry(mappings)
const ja = registry.get("ja")
const words = (tokens) => tokens.filter((t) => t.isWord)

test("registry builds a plugin per configured language", () => {
  assert.deepEqual(registry.list().map((p) => p.code).sort(), ["en", "ja"])
  assert.equal(ja.tier, "full")
  assert.equal(registry.get("en").tier, "basic")
  assert.throws(() => registry.get("xx"), /No language plugin/)
})

test("registry detects language by script ranges from config", () => {
  assert.equal(registry.detect("雪ふりましたね"), "ja")
  assert.equal(registry.detect("hello world"), "en")
  assert.equal(registry.detect("hello world", ["ja"]), null)
})

test("Japanese groups verb endings into one word (no split verbs)", async () => {
  const w = words(await ja.segment("雪ふりましたね"))
  assert.deepEqual(w.map((t) => t.text), ["雪", "ふりました"])
  assert.equal(w[1].lemma, "ふる")
  assert.equal(w[1].reading, "ふりました")
})

test("Japanese keeps passive/negative endings and suru-nouns together", async () => {
  assert.deepEqual(words(await ja.segment("食べられなかった")).map((t) => [t.text, t.lemma]), [["食べられなかった", "食べる"]])
  const w = words(await ja.segment("1カ月間禁酒することで得られる隠れた健康効果とは"))
  assert.ok(w.some((t) => t.text === "禁酒する" && t.lemma === "禁酒する"))
  assert.ok(w.some((t) => t.text === "得られる" && t.lemma === "得る"))
  assert.ok(w.some((t) => t.text === "隠れた" && t.lemma === "隠れる"))
  assert.ok(!w.some((t) => t.text === "と" || t.text === "は"), "particles are not vocabulary")
})

test("Japanese tokens cover the source text exactly, whitespace included", async () => {
  const src = " 今日は 晴れ。明日は雨です "
  const tokens = await ja.segment(src)
  assert.equal(tokens.map((t) => t.text).join(""), src)
  for (const t of tokens) assert.equal(src.slice(t.start, t.end), t.text)
})

test("generic plugin segments spaced languages and skips numbers", async () => {
  const es = createGenericPlugin({ code: "es", name: "Spanish" })
  const tokens = await es.segment("¿Dónde está la biblioteca? Tengo 3 libros.")
  assert.deepEqual(words(tokens).map((t) => t.lemma), ["dónde", "está", "la", "biblioteca", "tengo", "libros"])
  assert.equal(tokens.map((t) => t.text).join(""), "¿Dónde está la biblioteca? Tengo 3 libros.")
  assert.equal(es.detect("hola"), null)
})
