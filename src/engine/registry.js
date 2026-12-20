// language registry built from translationMappings.json; dedicated plugins override the generic one
import { createGenericPlugin } from "./languages/generic.js"
import { createJapanesePlugin } from "./languages/ja.js"

const DEDICATED = { ja: createJapanesePlugin }

export function createRegistry(mappings, overrides = {}) {
  const plugins = new Map()
  for (const [code, lang] of Object.entries(mappings?.languages || {})) {
    const opts = { code, name: lang.name, characterRegex: lang.characterRanges?.regex || null }
    const factory = overrides[code] || DEDICATED[code]
    plugins.set(code, factory ? factory(opts) : createGenericPlugin(opts))
  }
  return {
    get(code) {
      const plugin = plugins.get(code)
      if (!plugin) throw new Error(`No language plugin for "${code}"`)
      return plugin
    },
    has: (code) => plugins.has(code),
    list: () => [...plugins.values()],
    // best script match among candidates; null when nothing scores (e.g. only Latin-script languages)
    detect(text, candidates = [...plugins.keys()]) {
      let best = null
      for (const code of candidates) {
        const score = plugins.get(code)?.detect(text)
        if (score && (!best || score > best.score)) best = { code, score }
      }
      return best?.code ?? null
    },
  }
}
