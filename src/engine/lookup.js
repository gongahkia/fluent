// word lookup: offline packs first (pack.lookup may be sync or async), then online translation if allowed
export async function lookupWord(token, { packs = [], online = false, translate = null, fromLang, toLang = "en" } = {}) {
  const candidates = [...new Set([token?.lemma, token?.text].filter(Boolean))]
  for (const pack of packs) {
    for (const key of candidates) {
      const senses = await pack.lookup(key)
      if (!senses) continue
      const base = senses.find((s) => s.base)?.base || null
      const own = senses.filter((s) => !s.base)
      const baseSenses = base && !own.length ? await pack.lookup(base) : null // inflected form: show what the base word means
      const glosses = [...own, ...(baseSenses || []).filter((s) => !s.base)].flatMap((s) => s.glosses)
      const formNote = base ? senses.find((s) => s.base)?.glosses[0] : null
      return {
        source: "dictionary", lemma: key, reading: senses[0].reading || token.reading || null,
        glosses: glosses.length ? glosses : senses.flatMap((s) => s.glosses),
        base, formNote, pack: pack.source,
      }
    }
  }
  if (!online || typeof translate !== "function") return null
  const text = token?.text || token?.lemma
  const translation = text ? await translate(text, fromLang, toLang) : null
  return translation ? { source: "online", lemma: token.lemma ?? text, reading: token.reading || null, glosses: [translation], pack: null } : null
}

// online lookup setting: "auto" (default) = on only while no dictionary pack is installed; "on"/"off" force it (legacy booleans too)
// "on" | "off" | "ask": online lookup also needs the learner's consent, asked the first time it would be used
export function onlineState(setting, hasPack, consent) {
  if (!onlineAllowed(setting, hasPack)) return "off"
  if (consent === true) return "on"
  return consent === false ? "off" : "ask"
}

export function onlineAllowed(setting, hasPack) {
  if (setting === "on" || setting === true) return true
  if (setting === "off" || setting === false) return false
  return !hasPack
}
