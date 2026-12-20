// generic plugin: any language Intl.Segmenter handles; config comes from translationMappings.json
export function createGenericPlugin({ code, name, characterRegex = null }) {
  if (!code) throw new Error("createGenericPlugin: code is required")
  if (typeof Intl?.Segmenter !== "function") throw new Error("Intl.Segmenter is not available in this runtime")
  const segmenter = new Intl.Segmenter(code, { granularity: "word" })
  const charRe = characterRegex ? new RegExp(characterRegex, "u") : null
  const charReGlobal = characterRegex ? new RegExp(characterRegex, "gu") : null

  return {
    code,
    name,
    tier: "basic",
    async segment(text) {
      const tokens = []
      for (const { segment, index, isWordLike } of segmenter.segment(String(text ?? ""))) {
        const isWord = Boolean(isWordLike) && !/^\p{N}+$/u.test(segment) // bare numbers aren't vocabulary
        tokens.push({ text: segment, start: index, end: index + segment.length, isWord, lemma: isWord ? segment.toLowerCase() : null })
      }
      return tokens
    },
    // share of letters matching this language's script; null when the script can't identify the language (e.g. Latin)
    detect(text) {
      if (!charReGlobal) return null
      const letters = String(text ?? "").match(/\p{L}/gu)?.length || 0
      if (!letters) return 0
      return (String(text).match(charReGlobal)?.length || 0) / letters
    },
    hasScript: (text) => Boolean(charRe?.test(String(text ?? ""))),
  }
}
