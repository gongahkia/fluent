// message types between content script, popup, options and background
import { browser } from "wxt/browser"

export const MSG = Object.freeze({
  SEGMENT: "fluent:segment", // { language, texts[] } -> tokens[][]
  STATUSES: "fluent:statuses", // { language, lemmas[] } -> { lemma: status }
  SET_STATUS: "fluent:setStatus", // { language, lemma, status }
  LOOKUP: "fluent:lookup", // { language, token } -> lookup result | null
  SAVE_WORD: "fluent:saveWord", // { language, token, lookup, sentence }
  SETTINGS: "fluent:settings", // -> { language, languageName, online }
  SITE_GET: "fluent:siteGet", // { origin } -> site settings | null
  SITE_ENABLE: "fluent:siteEnable", // { origin, tabId }
  SITE_DISABLE: "fluent:siteDisable", // { origin, tabId }
  SITE_UPDATE: "fluent:siteUpdate", // { origin, patch }
  PAGE_STATS: "fluent:pageStats", // background/popup -> content: -> difficulty
  PAGE_REFRESH: "fluent:pageRefresh", // popup -> content: re-read site settings
  BADGE: "fluent:badge", // content -> background: { knownRatio, totalWords }
})

// background replies { ok, data } | { ok: false, error }; unwrap or throw
export async function send(type, payload = {}) {
  const reply = await browser.runtime.sendMessage({ type, ...payload })
  if (!reply?.ok) throw new Error(reply?.error || `No reply for ${type}`)
  return reply.data
}
