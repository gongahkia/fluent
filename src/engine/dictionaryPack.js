// offline dictionary pack: { format, version, language, source, license, entries: { lemma: [{ reading?, glosses[], pos? }] } }
export const PACK_FORMAT = "fluent-dictionary"
export const PACK_VERSION = 1

export function loadDictionaryPack(json) {
  const pack = typeof json === "string" ? JSON.parse(json) : json
  if (pack?.format !== PACK_FORMAT) throw new Error(`Not a ${PACK_FORMAT} pack`)
  if (pack.version !== PACK_VERSION) throw new Error(`Unsupported pack version ${pack.version}`)
  if (!pack.language || typeof pack.entries !== "object" || pack.entries === null) throw new Error("Pack needs language and entries")
  if (!pack.license) throw new Error("Pack must declare a license") // Wiktionary/JMdict are CC-BY-SA: attribution travels with the data

  const entries = new Map()
  for (const [lemma, senses] of Object.entries(pack.entries)) {
    if (!Array.isArray(senses)) throw new Error(`Entry "${lemma}" must be an array`)
    const clean = senses.filter((s) => Array.isArray(s?.glosses) && s.glosses.length)
    if (clean.length) entries.set(lemma.toLowerCase(), clean)
  }
  return {
    language: pack.language,
    source: pack.source || null,
    license: pack.license,
    size: entries.size,
    lookup: (lemma) => entries.get(String(lemma ?? "").toLowerCase()) || null,
  }
}
