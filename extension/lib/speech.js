// text-to-speech with the browser's own voices (Web Speech API); nothing leaves the device unless the OS voice is a network one
export function pickVoice(voices, language) {
  const code = String(language || "").toLowerCase()
  const matching = voices.filter((v) => String(v.lang).toLowerCase().replace("_", "-").split("-")[0] === code)
  return matching.find((v) => v.localService) || matching[0] || null // prefer an on-device voice
}

export function createSpeaker(synth = globalThis.speechSynthesis, Utterance = globalThis.SpeechSynthesisUtterance) {
  const supported = Boolean(synth && Utterance)
  const voiceFor = (language) => (supported ? pickVoice(synth.getVoices(), language) : null)
  return {
    supported,
    canSpeak: (language) => Boolean(voiceFor(language)),
    speak(text, language, { rate = 0.9 } = {}) {
      const voice = voiceFor(language)
      if (!voice || !text) return false
      synth.cancel()
      const u = new Utterance(text)
      u.voice = voice
      u.lang = voice.lang
      u.rate = rate // a little slower than normal for learners
      synth.speak(u)
      return true
    },
    // voices load asynchronously in Chrome; call back once they are known
    onVoices(cb) {
      if (!supported) return
      synth.addEventListener?.("voiceschanged", cb)
    },
  }
}
