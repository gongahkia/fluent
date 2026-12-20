// import word lists from Lute, LingQ or any CSV/TSV: parse, detect the layout, map columns, normalise statuses
import { isLearning, STATUS } from "./status.js"

// RFC 4180-ish parser; delimiter guessed from the first line (tab, comma or semicolon)
export function parseDelimited(text) {
  const src = String(text).replace(/^\uFEFF/, "")
  const firstLine = src.split(/\r?\n/, 1)[0]
  const delimiter = ["\t", ",", ";"].map((d) => [d, firstLine.split(d).length]).sort((a, b) => b[1] - a[1])[0][0]
  const rows = []
  let row = []
  let cell = ""
  let quoted = false
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"' && cell === "") quoted = true
    else if (c === delimiter) { row.push(cell); cell = "" }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++
      row.push(cell); rows.push(row); row = []; cell = ""
    } else cell += c
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row) }
  return { delimiter, rows: rows.filter((r) => r.some((c) => c.trim() !== "")) }
}

export const FIELDS = ["word", "meaning", "reading", "status", "sentence", "language"]
const HEADER_NAMES = {
  word: ["term", "word", "lemma", "expression", "front"],
  meaning: ["translation", "meaning", "meaning1", "hint", "definition", "back", "english"],
  reading: ["pronunciation", "reading", "romanization", "furigana", "kana"],
  status: ["status", "level", "state"],
  sentence: ["sentence", "example", "phrase", "context"],
  language: ["language", "lang"],
}

// LingQ export cell like [["en", "hint"]] → "hint"
function lingqHint(cell) {
  try {
    const v = JSON.parse(cell)
    if (Array.isArray(v) && v.every((p) => Array.isArray(p) && p.length >= 2)) return v.map((p) => p[1]).filter(Boolean).join("; ")
  } catch { /* not LingQ's nested format */ }
  return null
}

// guess the source and a column mapping { field: columnIndex }; header row skipped when present
export function detectLayout(rows) {
  const head = (rows[0] || []).map((c) => c.trim().toLowerCase())
  const mapping = {}
  for (const field of FIELDS) {
    const i = head.findIndex((h) => HEADER_NAMES[field].includes(h))
    if (i >= 0) mapping[field] = i
  }
  if (mapping.word !== undefined) {
    const source = head.includes("term") && (head.includes("parent") || head.includes("language")) ? "lute" : "csv"
    return { source, hasHeader: true, mapping }
  }
  const sample = rows.slice(0, 20)
  if (sample.length && sample.every((r) => r.length >= 2 && lingqHint(r[1]) !== null)) {
    return { source: "lingq", hasHeader: false, mapping: { word: 0, meaning: 1, sentence: 2 } }
  }
  return { source: "unknown", hasHeader: false, mapping: { word: 0, meaning: rows[0]?.length > 1 ? 1 : undefined } }
}

// Lute: 1-5 (5 = learned), 99/W well known, 98/I ignored; LingQ: 1-4, "known"/✓; anything else unknown → default
export function normalizeImportedStatus(raw, fallback = STATUS.LEARNING_1) {
  const v = String(raw ?? "").trim().toLowerCase()
  if (v === "") return fallback
  if (["5", "99", "w", "wkn", "known", "learned", "✓", "well known"].includes(v)) return STATUS.KNOWN
  if (["98", "i", "ign", "ignored", "ignore"].includes(v)) return STATUS.IGNORED
  const n = Number(v)
  if (Number.isInteger(n) && n >= 1 && n <= 4) return n
  if (v === "0" || v === "new" || v === "unknown") return STATUS.UNKNOWN
  return fallback
}

// rows + layout → clean items; language filter applies when the file has a language column (Lute exports every language)
export function readItems(rows, { hasHeader, mapping, source }, { languageNames = [] } = {}) {
  const wanted = languageNames.map((n) => String(n).trim().toLowerCase()).filter(Boolean)
  const items = []
  let skippedLanguage = 0
  const seen = new Set()
  for (const r of hasHeader ? rows.slice(1) : rows) {
    const get = (field) => (mapping[field] === undefined ? "" : String(r[mapping[field]] ?? "").trim())
    const word = get("word")
    if (!word) continue
    if (mapping.language !== undefined && wanted.length && !wanted.includes(get("language").toLowerCase())) { skippedLanguage++; continue }
    const key = word.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    const rawMeaning = get("meaning")
    const meaning = source === "lingq" ? lingqHint(rawMeaning) ?? rawMeaning : rawMeaning
    items.push({ word, meaning, reading: get("reading"), sentence: get("sentence"), status: normalizeImportedStatus(get("status"), STATUS.LEARNING_1) })
  }
  return { items, skippedLanguage }
}

// which items also become saved words (and so flashcards): still being learned and with a meaning to show
export const becomesSavedWord = (item) => isLearning(item.status) && Boolean(item.meaning)
