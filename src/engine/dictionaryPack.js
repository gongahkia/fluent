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

// ---------- pack files (version 2): JSON Lines, optionally gzipped ----------
// line 1: header { format, version: 2, language, source, license, attribution, url?, entries, builtAt }
// other lines: [lemma, senses] with senses = [{ glosses[], reading?, pos?, base? }] (base: the word this is an inflected form of)
export const PACK_FILE_VERSION = 2
export const MAX_SENSES = 6
export const MAX_GLOSSES = 4

export function packHeader({ language, source, license, attribution, url = null, entries = 0 }) {
  if (!language || !source || !license || !attribution) throw new Error("Pack header needs language, source, license and attribution")
  return { format: PACK_FORMAT, version: PACK_FILE_VERSION, language, source, license, attribution, url, entries, builtAt: new Date().toISOString() }
}

export function parsePackHeader(line) {
  const h = JSON.parse(line)
  if (h?.format !== PACK_FORMAT) throw new Error(`Not a ${PACK_FORMAT} pack`)
  if (h.version !== PACK_FILE_VERSION) throw new Error(`Unsupported pack version ${h.version}`)
  for (const k of ["language", "source", "license", "attribution"]) if (!h[k]) throw new Error(`Pack header is missing "${k}"`) // CC BY-SA data: attribution travels with it
  return h
}

const cleanSense = (s) => {
  const glosses = Array.isArray(s?.glosses) ? s.glosses.filter((g) => typeof g === "string" && g.trim()).slice(0, MAX_GLOSSES) : []
  if (!glosses.length) return null
  const out = { glosses }
  if (typeof s.reading === "string" && s.reading) out.reading = s.reading
  if (typeof s.pos === "string" && s.pos) out.pos = s.pos
  if (typeof s.base === "string" && s.base) out.base = s.base
  return out
}

// one entry line → { lemma, senses } or null for blank/invalid lines
export function parsePackLine(line) {
  if (!line || !line.trim()) return null
  const v = JSON.parse(line)
  if (!Array.isArray(v) || typeof v[0] !== "string" || !Array.isArray(v[1])) throw new Error("Pack line must be [lemma, senses]")
  const senses = v[1].map(cleanSense).filter(Boolean).slice(0, MAX_SENSES)
  const lemma = v[0].trim().toLowerCase()
  return lemma && senses.length ? { lemma, senses } : null
}

// stream a pack file (ReadableStream of bytes, gzipped or not) into batches of entries
export async function readPackStream(stream, { onHeader, onBatch, batchSize = 2000 }) {
  const reader = stream.getReader()
  const first = await reader.read()
  if (first.done) throw new Error("Empty pack file")
  const gz = first.value[0] === 0x1f && first.value[1] === 0x8b
  const head = new ReadableStream({ start(c) { c.enqueue(first.value) }, pull: async (c) => { const r = await reader.read(); r.done ? c.close() : c.enqueue(r.value) } })
  const text = (gz ? head.pipeThrough(new DecompressionStream("gzip")) : head).pipeThrough(new TextDecoderStream())
  let header = null
  let rest = ""
  let batch = []
  let count = 0
  const flush = async () => { if (batch.length) { await onBatch(batch); count += batch.length; batch = [] } }
  const handle = async (line) => {
    if (!header) { header = parsePackHeader(line); await onHeader?.(header); return }
    const e = parsePackLine(line)
    if (e) batch.push(e)
    if (batch.length >= batchSize) await flush()
  }
  for await (const chunk of text) {
    rest += chunk
    for (let nl = rest.indexOf("\n"); nl >= 0; nl = rest.indexOf("\n")) {
      await handle(rest.slice(0, nl))
      rest = rest.slice(nl + 1)
    }
  }
  if (rest.trim()) await handle(rest)
  await flush()
  if (!header) throw new Error("Pack file has no header")
  return { header, entries: count }
}
