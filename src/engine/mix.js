// mixing: show English for whole words the learner doesn't know yet; never splits a word
import { isKnown, isLearning, normalizeStatus, STATUS } from "./status.js"

// supportLevel: learning statuses at or below this also get support (0 = only unknown words)
export function mixTokens(tokens, { getStatus, getGloss, supportLevel = 0, mode = "replace" } = {}) {
  return tokens.map((t) => {
    if (!t.isWord) return { text: t.text, original: t.text, kind: "plain" }
    const status = normalizeStatus(getStatus?.(t.lemma))
    const needsSupport = status === STATUS.UNKNOWN || (isLearning(status) && status <= supportLevel)
    const gloss = needsSupport && !isKnown(status) ? getGloss?.(t.lemma) : null
    if (!gloss) return { text: t.text, original: t.text, kind: "word", lemma: t.lemma, status }
    return mode === "annotate"
      ? { text: t.text, original: t.text, kind: "annotated", gloss, lemma: t.lemma, status }
      : { text: gloss, original: t.text, kind: "replaced", gloss, lemma: t.lemma, status }
  })
}

// plain-text rendering, spacing English inserted into unspaced scripts
export function renderMixed(parts) {
  let out = ""
  for (const p of parts) {
    const piece = p.kind === "replaced" ? p.text : p.original
    const needsSpace = p.kind === "replaced" && out && !/\s$/.test(out)
    out += (needsSpace ? " " : "") + piece
    if (p.kind === "replaced") out += " "
  }
  return out.replace(/ +([,.!?、。！？])/g, "$1").replace(/ {2,}/g, " ").trim()
}
