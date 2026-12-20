import test from "node:test"
import assert from "node:assert/strict"
import { AI_TASKS, buildPrompt, cleanReply, parseCloze } from "../ai.js"

test("buildPrompt makes system + user messages for each task and clips long input", () => {
  const explain = buildPrompt(AI_TASKS.EXPLAIN, { languageName: "Japanese", sentence: "雨が降りました。", word: "降り", level: 3 })
  assert.equal(explain[0].role, "system")
  assert.match(explain[1].content, /雨が降りました。/)
  assert.match(explain[1].content, /intermediate learner/)
  const rewrite = buildPrompt(AI_TASKS.REWRITE, { languageName: "Spanish", text: "x".repeat(5000), knownWords: ["casa", "comer"] })
  assert.match(rewrite[1].content, /casa, comer/)
  assert.ok(rewrite[1].content.length < 1500)
  assert.match(buildPrompt(AI_TASKS.CLOZE, { languageName: "French", word: "maison" })[1].content, /"maison"/)
  assert.throws(() => buildPrompt("nope"))
})

test("parseCloze reads fenced JSON and blanks the word; rejects sentences without it", () => {
  const c = parseCloze('Sure!\n```json\n{"sentence": "Je vois la maison.", "translation": "I see the house."}\n```', "maison")
  assert.deepEqual(c, { sentence: "Je vois la maison.", translation: "I see the house.", before: "Je vois la ", answer: "maison", after: "." })
  assert.equal(parseCloze('{"sentence": "Je vois le chien."}', "maison"), null)
  assert.equal(parseCloze("not json", "maison"), null)
  assert.equal(parseCloze("{bad json}", "maison"), null)
})

test("cleanReply drops fences and wrapping quotes", () => {
  assert.equal(cleanReply('```\n"hola"\n```'), "hola")
  assert.equal(cleanReply("  texto  "), "texto")
})
