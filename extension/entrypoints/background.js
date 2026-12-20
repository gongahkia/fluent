// background: owns the extension's IndexedDB, the tokenizer and online lookups; content scripts and pages talk to it by message
import mappings from "@config/translationMappings.json"
import { getTokenizer } from "kuromojin"
import { browser } from "wxt/browser"
import { defineBackground } from "wxt/utils/define-background"
import { createJapanesePlugin } from "@/engine/languages/ja.js"
import { lookupWord, onlineAllowed } from "@/engine/lookup.js"
import { createRegistry } from "@/engine/registry.js"
import { STATUS, isValidStatus } from "@/engine/status.js"
import { openStorage } from "@/engine/storage.js"
import { tryLibreTranslate, tryLingva, tryMyMemory } from "@/services/translationProviders"
import { MSG } from "../lib/messages"
import { contentScriptId, getSite, getSites, originPattern, putSite } from "../lib/sites"
import { installXhrShim } from "../lib/xhrShim"

const CONTENT_SCRIPT = "content-scripts/content.js"
const PROVIDERS = [tryLingva, tryMyMemory, tryLibreTranslate] // same order as the web app
const TRANSLATE_CACHE_MAX = 2000

export default defineBackground(() => {
  installXhrShim() // kuromoji loads its dictionary with XMLHttpRequest, which Chrome service workers lack

  const registry = createRegistry(mappings, {
    // root-relative dicPath: kuromoji path.join()s it, which mangles chrome-extension:// URLs
    ja: (opts) => createJapanesePlugin({ ...opts, getTokenizer: () => getTokenizer({ dicPath: "/kuromoji-dict/" }) }),
  })

  let storagePromise = null
  const storage = () => {
    storagePromise ??= openStorage().catch((e) => { storagePromise = null; throw e })
    return storagePromise
  }

  const translateCache = new Map()
  async function translate(text, fromLang, toLang) {
    const key = `${fromLang}|${toLang}|${text}`
    if (translateCache.has(key)) return translateCache.get(key)
    for (const provider of PROVIDERS) {
      try {
        const result = (await provider(text, fromLang, toLang, 5000))?.trim()
        if (result && result !== text) {
          if (translateCache.size >= TRANSLATE_CACHE_MAX) translateCache.delete(translateCache.keys().next().value)
          translateCache.set(key, result)
          return result
        }
      } catch {
        // try the next provider
      }
    }
    return null
  }

  async function settings() {
    const profile = await (await storage()).getProfile()
    const languageName = profile?.targetLanguage || "Japanese"
    const language = Object.entries(mappings.languages).find(([, l]) => l.name === languageName)?.[0] || "ja"
    const pack = await (await storage()).getPack(language)
    return { language, languageName, level: profile?.level ?? 3, pack: pack ? { source: pack.source, entries: pack.entries } : null, online: onlineAllowed(profile?.settings?.learning?.onlineLookup, Boolean(pack)) }
  }

  // keep registered content scripts equal to the enabled sites we still have permission for
  async function syncRegistrations() {
    const sites = await getSites()
    const registered = new Set((await browser.scripting.getRegisteredContentScripts()).map((s) => s.id))
    const wanted = new Map()
    for (const origin of Object.keys(sites)) {
      if (await browser.permissions.contains({ origins: [originPattern(origin)] })) wanted.set(contentScriptId(origin), origin)
    }
    const stale = [...registered].filter((id) => id.startsWith("fluent-site-") && !wanted.has(id))
    if (stale.length) await browser.scripting.unregisterContentScripts({ ids: stale })
    const missing = [...wanted].filter(([id]) => !registered.has(id))
    if (missing.length) {
      await browser.scripting.registerContentScripts(missing.map(([id, origin]) => ({ id, matches: [originPattern(origin)], js: [CONTENT_SCRIPT], runAt: "document_idle" })))
    }
  }

  const handlers = {
    [MSG.SETTINGS]: () => settings(),

    [MSG.SEGMENT]: async ({ language, texts }) => {
      const plugin = registry.get(language)
      const all = await Promise.all((texts || []).map((t) => plugin.segment(t)))
      return all.map((tokens) => tokens.map(({ start, end, isWord, lemma, reading }) => ({ start, end, isWord, lemma, reading: reading || null })))
    },

    [MSG.STATUSES]: async ({ language, lemmas }) => {
      const map = await (await storage()).statusMap(language)
      return Object.fromEntries((lemmas || []).map((l) => [l, map.get(String(l).toLowerCase()) ?? STATUS.UNKNOWN]))
    },

    [MSG.SET_STATUS]: async ({ language, lemma, status }) => {
      if (!isValidStatus(status)) throw new Error(`Invalid status ${status}`)
      return (await storage()).setStatus(language, lemma, status)
    },

    [MSG.LOOKUP]: async ({ language, token }) => {
      const { online } = await settings()
      const s = await storage()
      const pack = await s.getPack(language)
      const packs = pack ? [{ source: pack.source, lookup: (lemma) => s.packEntry(language, lemma) }] : []
      return lookupWord(token, { packs, online, translate, fromLang: language, toLang: "en" })
    },

    // saved in the web app's dictionary shape so Saved Words and flashcards show it
    [MSG.SAVE_WORD]: async ({ language, token, lookup, sentence }) => {
      const s = await storage()
      const { languageName } = await settings()
      const fields = mappings.dictionaryFields?.[language] || { word: "word", reading: "reading", meaning: "english", exampleSentence: "example", exampleTranslation: "exampleEn" }
      const existing = (await s.listDictionary(languageName)).find((w) => w[fields.word] === token.lemma || w[fields.word] === token.text)
      if (existing) return { saved: false, word: existing }
      const now = new Date().toISOString()
      const word = {
        id: crypto.randomUUID(),
        language: languageName,
        targetLanguage: languageName,
        [fields.word]: token.lemma || token.text,
        [fields.reading]: lookup?.reading || token.reading || "",
        surface: token.text !== (token.lemma || token.text) ? token.text : "", // form seen on the page, for sentence cards
        [fields.meaning]: lookup?.glosses?.slice(0, 3).join("; ") || "",
        [fields.exampleSentence]: sentence || "",
        [fields.exampleTranslation]: "",
        level: 3,
        source: sentence ? "Web page" : "Fluent",
        dateAdded: now,
        createdAt: now,
        updatedAt: now,
      }
      await s.putWord(word)
      const current = await s.getStatus(language, token.lemma)
      if (current === STATUS.UNKNOWN) await s.setStatus(language, token.lemma, STATUS.LEARNING_1)
      return { saved: true, word }
    },

    [MSG.SITE_GET]: ({ origin }) => getSite(origin),

    // the popup already obtained host permission (it needs the user's click)
    [MSG.SITE_ENABLE]: async ({ origin, tabId }) => {
      if (!(await browser.permissions.contains({ origins: [originPattern(origin)] }))) throw new Error("No permission for this site")
      const site = (await getSite(origin)) || { english: false, enabledAt: new Date().toISOString() }
      await putSite(origin, site)
      await syncRegistrations()
      if (tabId != null) await browser.scripting.executeScript({ target: { tabId }, files: [CONTENT_SCRIPT] })
      return site
    },

    [MSG.SITE_DISABLE]: async ({ origin, tabId }) => {
      await putSite(origin, null)
      await syncRegistrations()
      await browser.permissions.remove({ origins: [originPattern(origin)] }).catch(() => { /* already removed */ }) // give the access back
      if (tabId != null) await browser.tabs.reload(tabId) // simplest way to undo page changes
      return null
    },

    [MSG.SITE_UPDATE]: async ({ origin, patch }) => {
      const site = await getSite(origin)
      if (!site) throw new Error("Site is not enabled")
      return putSite(origin, { ...site, ...patch })
    },

    [MSG.BADGE]: async ({ knownRatio, totalWords }, sender) => {
      const tabId = sender?.tab?.id
      if (tabId == null) return null
      await browser.action.setBadgeText({ tabId, text: totalWords ? `${Math.round(knownRatio * 100)}%` : "" })
      await browser.action.setBadgeBackgroundColor({ tabId, color: "#ea580c" })
      return null
    },
  }

  // sendResponse + return true works in every browser (promise-returning listeners don't, everywhere)
  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    const handler = handlers[message?.type]
    if (!handler) return false
    Promise.resolve()
      .then(() => handler(message, sender))
      .then((data) => sendResponse({ ok: true, data: data ?? null }), (error) => sendResponse({ ok: false, error: error?.message || String(error) }))
    return true
  })

  browser.permissions.onRemoved?.addListener(() => { syncRegistrations().catch(console.error) }) // user revoked access in browser settings
  syncRegistrations().catch(console.error)
})
