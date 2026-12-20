// message types between content script, popup, options and background
import { browser } from "wxt/browser"

export const MSG = Object.freeze({
  SEGMENT: "fluent:segment", // { language, texts[] } -> tokens[][]
  STATUSES: "fluent:statuses", // { language, lemmas[] } -> { lemma: status }
  SET_STATUS: "fluent:setStatus", // { language, lemma, status }
  LOOKUP: "fluent:lookup", // { language, token } -> lookup result | null
  SAVE_WORD: "fluent:saveWord", // { language, token, lookup, sentence }
  SETTINGS: "fluent:settings", // -> { language, languageName, level, pack, online, onlineAsk }
  SITE_GET: "fluent:siteGet", // { origin } -> site settings | null
  SITE_ENABLE: "fluent:siteEnable", // { origin, tabId }
  SITE_DISABLE: "fluent:siteDisable", // { origin, tabId }
  SITE_UPDATE: "fluent:siteUpdate", // { origin, patch }
  PAGE_STATS: "fluent:pageStats", // background/popup -> content: -> difficulty
  PAGE_REFRESH: "fluent:pageRefresh", // popup -> content: re-read site settings
  BADGE: "fluent:badge", // content -> background: { knownRatio, totalWords } or { text }
  SWAP_WORDS: "fluent:swapWords", // -> [{ english, word, reading }] for immersion mode
  AI_RUN: "fluent:aiRun", // { task, sentence?, word?, text? } -> text (optional on-device AI)
  PAGE_REWRITE: "fluent:pageRewrite", // popup -> content: rewrite the selected text at the learner's level
  ONLINE_CONSENT: "fluent:onlineConsent", // { allow } -> { opened } when the browser needs the choice made on an extension page (Firefox)
})

export const AI_OFFSCREEN = "fluent:aiOffscreen" // background -> offscreen document: { messages, options } -> text

// background replies { ok, data } | { ok: false, error }; unwrap or throw
export async function send(type, payload = {}) {
  const reply = await browser.runtime.sendMessage({ type, ...payload })
  if (!reply?.ok) throw new Error(reply?.error || `No reply for ${type}`)
  return reply.data
}
