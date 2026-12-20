// difficulty from the learner's own words: share of running words they know or are learning
import { isKnown, isLearning, normalizeStatus, STATUS } from "./status.js"

export function measureDifficulty(tokens, getStatus) {
  let total = 0
  let known = 0
  let learning = 0
  const unknownLemmas = new Set()
  for (const t of tokens) {
    if (!t.isWord) continue
    total += 1
    const s = normalizeStatus(getStatus(t.lemma))
    if (isKnown(s)) known += 1
    else if (isLearning(s)) learning += 1
    else if (s === STATUS.UNKNOWN) unknownLemmas.add(t.lemma)
  }
  const knownRatio = total ? known / total : 1
  return {
    totalWords: total,
    knownRatio,
    comprehensionRatio: total ? (known + learning) / total : 1, // learning words count as partly understood
    learningRatio: total ? learning / total : 0, // popup page bar: known | learning | new
    unknownWords: unknownLemmas.size,
    band: knownRatio >= 0.98 ? "easy" : knownRatio >= 0.9 ? "comfortable" : knownRatio >= 0.75 ? "challenging" : "hard",
  }
}
