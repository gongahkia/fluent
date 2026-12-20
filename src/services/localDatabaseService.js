// app-facing storage: engine IndexedDB store behind the old Firebase-style API ({ success, data } results)
import { openStorage } from "@/engine/storage.js"

let storagePromise = null
const storage = () => {
  storagePromise ??= openStorage().catch((e) => { storagePromise = null; throw e })
  return storagePromise
}
const dictionaryListeners = new Set()
const nowIso = () => new Date().toISOString()
const newId = () => globalThis?.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`

async function wrap(fn) {
  try {
    return { success: true, data: await fn(await storage()) }
  } catch (error) {
    console.error("Local storage error:", error)
    return { success: false, error: error?.message || "Local storage error" }
  }
}

async function notifyDictionary() {
  const s = await storage()
  for (const { callback, language } of dictionaryListeners) callback(await s.listDictionary(language))
}

// profile
export const getUserProfile = async () => {
  const result = await wrap((s) => s.getProfile())
  return result.success && result.data ? result : { success: false, error: result.error || "No profile" }
}

export const createUserProfile = (_userId, profile) => wrap(async (s) => {
  const next = { ...profile, createdAt: nowIso(), updatedAt: nowIso() }
  await s.putProfile(next)
  return next
})

export const updateUserProfile = (_userId, updates) => wrap(async (s) => {
  const next = { ...((await s.getProfile()) || {}), ...updates, updatedAt: nowIso() }
  await s.putProfile(next)
  return next
})

// dictionary
export const getUserDictionary = (_userId, language = null) => wrap((s) => s.listDictionary(language))

export const addWordToDictionary = async (_userId, wordData) => {
  const result = await wrap(async (s) => {
    const word = {
      ...wordData,
      id: wordData?.id || newId(),
      language: wordData?.language || wordData?.targetLanguage || wordData?.targetLang || "Japanese",
      dateAdded: wordData?.dateAdded || nowIso(),
      createdAt: wordData?.createdAt || nowIso(),
      updatedAt: nowIso(),
    }
    await s.putWord(word)
    return word
  })
  if (result.success) await notifyDictionary()
  return result
}

export const removeWordFromDictionary = async (_userId, wordId) => {
  const result = await wrap((s) => s.deleteWord(wordId))
  if (result.success) await notifyDictionary()
  return result
}

export const onDictionaryChange = (_userId, callback, language = null) => {
  const entry = { callback, language }
  dictionaryListeners.add(entry)
  return () => dictionaryListeners.delete(entry)
}

// flashcards
export const getFlashcardProgress = () => wrap((s) => s.getFlashcards())

export const saveFlashcardProgress = (_userId, wordId, progressData) => wrap(async (s) => {
  const current = (await s.getFlashcards())[wordId]
  await s.putFlashcard(wordId, { ...current, ...progressData, updatedAt: nowIso() })
})

export const migrateFlashcardData = async () => ({ success: true })

// backup
export const exportUserData = () => wrap((s) => s.exportAll())

export const importUserData = async (json, mode = "merge") => {
  const result = await wrap((s) => s.importAll(json, { mode }))
  if (result.success) await notifyDictionary()
  return result
}

// word-list import (Lute, LingQ, CSV): every item sets its status; learning items with a meaning also become saved words
export const importWordList = async (items, { languageCode, languageName, fields }) => {
  const { becomesSavedWord } = await import("@/engine/wordListImport.js")
  const result = await wrap(async (s) => {
    const existing = new Set((await s.listDictionary(languageName)).map((w) => String(w[fields.word] || "").toLowerCase()))
    let statuses = 0
    let saved = 0
    for (const item of items) {
      await s.setStatus(languageCode, item.word, item.status)
      statuses++
      if (!becomesSavedWord(item) || existing.has(item.word.toLowerCase())) continue
      const now = nowIso()
      await s.putWord({
        id: newId(), language: languageName, targetLanguage: languageName,
        [fields.word]: item.word, [fields.reading]: item.reading || "", [fields.meaning]: item.meaning,
        [fields.exampleSentence]: item.sentence || "", [fields.exampleTranslation]: "",
        level: 3, source: "Imported", dateAdded: now, createdAt: now, updatedAt: now,
      })
      existing.add(item.word.toLowerCase())
      saved++
    }
    return { statuses, saved }
  })
  if (result.success) await notifyDictionary()
  return result
}

// dictionary packs: stream a pack file into IndexedDB; onProgress gets { entries }
export const listDictionaryPacks = () => wrap((s) => s.listPacks())
export const removeDictionaryPack = (language) => wrap((s) => s.removePack(language))
export const installDictionaryPack = (stream, onProgress) => wrap(async (s) => {
  const { readPackStream } = await import("@/engine/dictionaryPack.js")
  return s.installPack((handlers) => readPackStream(stream, handlers), onProgress)
})
