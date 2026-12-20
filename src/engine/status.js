// word status model: drives highlighting, mixing and difficulty
export const STATUS = Object.freeze({ UNKNOWN: 0, LEARNING_1: 1, LEARNING_2: 2, LEARNING_3: 3, LEARNING_4: 4, KNOWN: 5, IGNORED: 99 })
const VALID = new Set(Object.values(STATUS))

export const isValidStatus = (s) => VALID.has(s)
export const normalizeStatus = (s) => (VALID.has(s) ? s : STATUS.UNKNOWN)
export const isLearning = (s) => s >= STATUS.LEARNING_1 && s <= STATUS.LEARNING_4
export const isKnown = (s) => s === STATUS.KNOWN || s === STATUS.IGNORED // ignored words (names, numbers) never need support
export const statusLabel = (s) => (s === STATUS.KNOWN ? "known" : s === STATUS.IGNORED ? "ignored" : isLearning(s) ? `learning ${s}` : "unknown")

// key used to store a word's status; lemma lowercased so "The"/"the" share one status
export const wordKey = (language, lemma) => `${language}:${String(lemma).trim().toLowerCase()}`
