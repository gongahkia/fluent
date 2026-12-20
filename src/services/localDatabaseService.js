// browser-local replacement for the old Firebase service; same function names and { success, data } results
const PREFIX = "fluent:"
const KEYS = { profile: `${PREFIX}profile`, dictionary: `${PREFIX}dictionary`, flashcards: `${PREFIX}flashcards` }
const dictionaryListeners = new Set()

const nowIso = () => new Date().toISOString()
const newId = () => globalThis?.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw == null ? fallback : JSON.parse(raw)
  } catch {
    return fallback
  }
}

function write(key, value) {
  localStorage.setItem(key, JSON.stringify(value)) // throws on quota exceeded; callers map to { success: false }
}

function wrap(fn) {
  try {
    return { success: true, data: fn() }
  } catch (error) {
    console.error("Local storage error:", error)
    return { success: false, error: error?.message || "Local storage error" }
  }
}

const byLanguage = (words, language) => (language ? words.filter((w) => (w.language || "Japanese") === language) : words)

function notifyDictionary() {
  const words = read(KEYS.dictionary, [])
  for (const { callback, language } of dictionaryListeners) callback(byLanguage(words, language))
}

// profile
export const getUserProfile = async () => {
  const profile = read(KEYS.profile, null)
  return profile ? { success: true, data: profile } : { success: false, error: "No profile" }
}

export const createUserProfile = async (_userId, profile) => wrap(() => {
  const next = { ...profile, createdAt: nowIso(), updatedAt: nowIso() }
  write(KEYS.profile, next)
  return next
})

export const updateUserProfile = async (_userId, updates) => wrap(() => {
  const next = { ...read(KEYS.profile, {}), ...updates, updatedAt: nowIso() }
  write(KEYS.profile, next)
  return next
})

// dictionary
export const getUserDictionary = async (_userId, language = null) => wrap(() => byLanguage(read(KEYS.dictionary, []), language))

export const addWordToDictionary = async (_userId, wordData) => {
  const result = wrap(() => {
    const words = read(KEYS.dictionary, [])
    const word = {
      ...wordData,
      id: wordData?.id || newId(),
      language: wordData?.language || wordData?.targetLanguage || wordData?.targetLang || "Japanese",
      dateAdded: wordData?.dateAdded || nowIso(),
      createdAt: wordData?.createdAt || nowIso(),
      updatedAt: nowIso(),
    }
    write(KEYS.dictionary, [word, ...words.filter((w) => w.id !== word.id)]) // newest first
    return word
  })
  if (result.success) notifyDictionary()
  return result
}

export const removeWordFromDictionary = async (_userId, wordId) => {
  const result = wrap(() => write(KEYS.dictionary, read(KEYS.dictionary, []).filter((w) => w.id !== wordId)))
  if (result.success) notifyDictionary()
  return result
}

export const onDictionaryChange = (_userId, callback, language = null) => {
  const entry = { callback, language }
  dictionaryListeners.add(entry)
  return () => dictionaryListeners.delete(entry)
}

// flashcards
export const getFlashcardProgress = async () => wrap(() => read(KEYS.flashcards, {}))

export const saveFlashcardProgress = async (_userId, wordId, progressData) => wrap(() => {
  const progress = read(KEYS.flashcards, {})
  progress[wordId] = { ...progress[wordId], ...progressData, updatedAt: nowIso() }
  write(KEYS.flashcards, progress)
})

export const migrateFlashcardData = async () => ({ success: true })
