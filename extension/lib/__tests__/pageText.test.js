import test from "node:test"
import assert from "node:assert/strict"
import { batchByLength, buildPieces, mapLimit, shortGloss } from "../pageText.js"
import { installXhrShim } from "../xhrShim.js"

test("buildPieces rebuilds the exact text and keeps word metadata", () => {
  const text = "雪ふりましたね。"
  const tokens = [
    { start: 0, end: 1, isWord: true, lemma: "雪", reading: "ゆき" },
    { start: 1, end: 6, isWord: true, lemma: "ふる" },
    { start: 6, end: 7, isWord: false, lemma: null },
    { start: 7, end: 8, isWord: false, lemma: null },
  ]
  const pieces = buildPieces(text, tokens)
  assert.equal(pieces.map((p) => p.text).join(""), text)
  assert.deepEqual(pieces.map((p) => p.kind), ["word", "word", "plain"], "neighbouring plain pieces merge")
  assert.equal(pieces[0].reading, "ゆき")
})

test("buildPieces fills gaps and ignores overlapping or out-of-range tokens", () => {
  const text = "  hola mundo"
  const pieces = buildPieces(text, [
    { start: 2, end: 6, isWord: true, lemma: "hola" },
    { start: 4, end: 8, isWord: true, lemma: "bad" },
    { start: 7, end: 12, isWord: true, lemma: "mundo" },
    { start: 10, end: 99, isWord: true, lemma: "oob" },
  ])
  assert.equal(pieces.map((p) => p.text).join(""), text)
  assert.deepEqual(pieces.filter((p) => p.kind === "word").map((p) => p.lemma), ["hola", "mundo"])
})

test("batchByLength caps batch size; oversized items get their own batch", () => {
  const items = ["aaaa", "bb", "cccccccccc", "d"]
  assert.deepEqual(batchByLength(items, (s) => s, 6), [["aaaa", "bb"], ["cccccccccc"], ["d"]])
  assert.deepEqual(batchByLength([], (s) => s), [])
})

test("shortGloss trims to the first sense", () => {
  assert.equal(shortGloss(["to fall (rain, snow); to come down"]), "to fall")
  assert.equal(shortGloss(["a very long explanation that goes on and on"], 10), "a very lo…")
  assert.equal(shortGloss([]), "")
})

test("mapLimit keeps order and concurrency", async () => {
  let active = 0
  let peak = 0
  const out = await mapLimit([1, 2, 3, 4, 5], 2, async (n) => {
    active += 1
    peak = Math.max(peak, active)
    await new Promise((r) => setTimeout(r, 5))
    active -= 1
    return n * 2
  })
  assert.deepEqual(out, [2, 4, 6, 8, 10])
  assert.equal(peak, 2)
})

test("XHR shim loads array buffers via fetch, only when XHR is missing", async () => {
  const target = { XMLHttpRequest: function Real() { /* stands in for a native XHR */ } }
  assert.equal(installXhrShim(target), false)
  const sw = {}
  assert.equal(installXhrShim(sw), true)
  const realFetch = globalThis.fetch
  globalThis.fetch = async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 })
  try {
    const xhr = new sw.XMLHttpRequest()
    xhr.open("GET", "chrome-extension://x/kuromoji-dict/base.dat.gz", true)
    xhr.responseType = "arraybuffer"
    const loaded = new Promise((resolve, reject) => { xhr.onload = function () { resolve(this) }; xhr.onerror = reject })
    xhr.send()
    const r = await loaded
    assert.equal(r.status, 200)
    assert.deepEqual([...new Uint8Array(r.response)], [1, 2, 3])
  } finally {
    globalThis.fetch = realFetch
  }
})
