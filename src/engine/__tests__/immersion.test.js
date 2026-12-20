import test from "node:test"
import assert from "node:assert/strict"
import { buildSwapMap, glossHeads, planSwaps } from "../immersion.js"
import { STATUS } from "../status.js"

const tok = (text) => [...new Intl.Segmenter("en", { granularity: "word" }).segment(text)].map((s) => ({ text: s.segment, isWord: Boolean(s.isWordLike) }))

test("glossHeads keeps single English words from a saved meaning", () => {
  assert.deepEqual(glossHeads("to fall (of rain, snow, etc.); to come down"), ["fall"])
  assert.deepEqual(glossHeads("house, home; a dwelling"), ["house", "home", "dwelling"])
  assert.deepEqual(glossHeads(""), [])
})

test("buildSwapMap skips known and ignored words; first meaning wins", () => {
  const f = { word: "japanese", reading: "hiragana", meaning: "english" }
  const words = [{ japanese: "雪", hiragana: "ゆき", english: "snow" }, { japanese: "家", english: "house" }, { japanese: "犬", english: "dog" }, { japanese: "宅", english: "house" }]
  const map = buildSwapMap(words, f, (w) => (w === "犬" ? STATUS.KNOWN : STATUS.LEARNING_2))
  assert.deepEqual([...map.keys()], ["snow", "house"])
  assert.equal(map.get("house").word, "家")
  assert.equal(map.get("snow").reading, "ゆき")
})

test("planSwaps spaces swaps, caps repeats, skips ALL CAPS, carries spacing across nodes", () => {
  const map = new Map([["snow", { word: "雪" }], ["house", { word: "家" }]])
  const text = "Snow fell on the house. More snow fell. SNOW again and snow and snow and snow."
  const { picks } = planSwaps(tok(text), map, { gap: 0, perWord: 3 })
  assert.deepEqual(picks.map((p) => tok(text)[p.index].text), ["Snow", "house", "snow", "snow"])
  const spaced = planSwaps(tok(text), map, { gap: 5 })
  assert.ok(spaced.picks.length < picks.length)
  const next = planSwaps(tok("snow"), map, { gap: 5, sinceLast: spaced.sinceLast })
  assert.equal(next.picks.length, 0, "the next text node continues the spacing")
})
