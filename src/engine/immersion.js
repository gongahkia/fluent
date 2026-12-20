// immersion (Toucan-style) mode: on English pages, swap in target-language words the learner is learning
import { STATUS } from "./status.js"

const ARTICLES = /^(to|a|an|the)\s+/i

// English head words a saved meaning can stand for: "to fall (of rain); to come down" → ["fall"], "house, home" → ["house", "home"]
export function glossHeads(meaning) {
  const out = []
  for (const part of String(meaning || "").replace(/\([^)]*\)/g, "").split(/[;,/]/)) { // drop "(of rain, snow)" before splitting
    const head = part.trim().replace(ARTICLES, "").trim().toLowerCase()
    if (/^[a-z][a-z'-]*$/.test(head) && head.length > 1 && !out.includes(head)) out.push(head) // single English words only
  }
  return out
}

// saved words → Map(english → { word, reading, lemma }); words marked known/ignored are left out (nothing left to practise)
export function buildSwapMap(words, fields, statusOf = () => STATUS.LEARNING_1) {
  const map = new Map()
  for (const w of words) {
    const word = w[fields.word]
    if (!word) continue
    const status = statusOf(word)
    if (status === STATUS.KNOWN || status === STATUS.IGNORED) continue
    for (const english of glossHeads(w[fields.meaning])) {
      if (!map.has(english)) map.set(english, { word, reading: w[fields.reading] || "", english })
    }
  }
  return map
}

export const DENSITY = { low: 40, medium: 20, high: 8 } // minimum English words between two swaps

// pick which word tokens to swap: known English matches, spaced out, each target word at most `perWord` times per page
export function planSwaps(tokens, map, { gap = DENSITY.medium, used = new Map(), perWord = 3, sinceLast = Number.POSITIVE_INFINITY } = {}) {
  const picks = []
  let since = sinceLast
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    if (!t.isWord) continue
    since++
    const entry = map.get(t.text.toLowerCase())
    if (!entry || since <= gap || (used.get(entry.word) || 0) >= perWord) continue
    if (t.text !== t.text.toLowerCase() && t.text !== t.text[0] + t.text.slice(1).toLowerCase()) continue // skip ALL-CAPS and odd casing
    picks.push({ index: i, entry })
    used.set(entry.word, (used.get(entry.word) || 0) + 1)
    since = 0
  }
  return { picks, sinceLast: since }
}
