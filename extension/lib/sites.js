// per-site settings in extension storage: { [origin]: { english: boolean, enabledAt } }
import { browser } from "wxt/browser"

const KEY = "sites"
export const contentScriptId = (origin) => `fluent-site-${origin.replace(/[^a-z0-9]/gi, "_")}`
export const originPattern = (origin) => `${origin}/*`

export async function getSites() {
  return (await browser.storage.local.get(KEY))[KEY] || {}
}
export async function getSite(origin) {
  return (await getSites())[origin] || null
}
export async function putSite(origin, value) {
  const sites = await getSites()
  if (value) sites[origin] = value
  else delete sites[origin]
  await browser.storage.local.set({ [KEY]: sites })
  return value
}

// http(s) pages only; extension pages, file:// and stores can't host content scripts
export function siteOrigin(url) {
  try {
    const u = new URL(url)
    return u.protocol === "http:" || u.protocol === "https:" ? u.origin : null
  } catch {
    return null
  }
}
