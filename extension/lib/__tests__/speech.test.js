import test from "node:test"
import assert from "node:assert/strict"
import { createSpeaker, pickVoice } from "../speech.js"

const VOICES = [
  { name: "Net ja", lang: "ja-JP", localService: false },
  { name: "Local ja", lang: "ja_JP", localService: true },
  { name: "Local en", lang: "en-US", localService: true },
]

test("pickVoice matches the language prefix and prefers on-device voices", () => {
  assert.equal(pickVoice(VOICES, "ja").name, "Local ja")
  assert.equal(pickVoice(VOICES, "EN").name, "Local en")
  assert.equal(pickVoice(VOICES, "es"), null)
})

test("speaker speaks with the chosen voice, slower, and reports missing voices", () => {
  const spoken = []
  const synth = { getVoices: () => VOICES, cancel: () => spoken.push("cancel"), speak: (u) => spoken.push(u) }
  function Utterance(text) { this.text = text }
  const s = createSpeaker(synth, Utterance)
  assert.equal(s.canSpeak("ja"), true)
  assert.equal(s.canSpeak("es"), false)
  assert.equal(s.speak("雪", "ja"), true)
  assert.equal(spoken[0], "cancel")
  assert.equal(spoken[1].text, "雪")
  assert.equal(spoken[1].voice.name, "Local ja")
  assert.equal(spoken[1].rate, 0.9)
  assert.equal(s.speak("hola", "es"), false)
  assert.equal(createSpeaker(undefined, undefined).supported, false)
})
