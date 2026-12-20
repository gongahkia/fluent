// word lookup: offline packs first, then online translation if allowed
export async function lookupWord(token, { packs = [], online = false, translate = null, fromLang, toLang = "en" } = {}) {
  const candidates = [...new Set([token?.lemma, token?.text].filter(Boolean))]
  for (const pack of packs) {
    for (const key of candidates) {
      const senses = pack.lookup(key)
      if (senses) return { source: "dictionary", lemma: key, reading: senses[0].reading || token.reading || null, glosses: senses.flatMap((s) => s.glosses), pack: pack.source }
    }
  }
  if (!online || typeof translate !== "function") return null
  const text = token?.text || token?.lemma
  const translation = text ? await translate(text, fromLang, toLang) : null
  return translation ? { source: "online", lemma: token.lemma ?? text, reading: token.reading || null, glosses: [translation], pack: null } : null
}
