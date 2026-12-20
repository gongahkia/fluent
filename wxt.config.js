import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'wxt'

const mappings = JSON.parse(readFileSync(new URL('./config/translationMappings.json', import.meta.url), 'utf8'))
const kuromojiRoot = dirname(createRequire(createRequire(import.meta.url).resolve('kuromojin')).resolve('kuromoji/package.json'))
const KUROMOJI_DICT_DIR = join(kuromojiRoot, 'dict')
const providerHosts = Object.values(mappings.apiEndpoints).filter((e) => e.enabled).map((e) => `${new URL(e.baseUrl).origin}/*`)
const E2E = process.env.FLUENT_E2E === '1' // e2e build pre-grants localhost so tests skip the permission prompt

export default defineConfig({
  srcDir: 'src', // WXT's "@" alias points at srcDir, which is where the shared app and engine code lives
  entrypointsDir: '../extension/entrypoints', // relative to srcDir
  publicDir: 'extension/public',
  manifestVersion: 3,
  imports: false, // explicit imports only
  alias: {
    '@config': fileURLToPath(new URL('./config', import.meta.url)),
    kuromoji: join(kuromojiRoot, 'build/kuromoji.js'), // browser build bundles its own path/zlib shims
  },
  manifest: ({ browser }) => ({
    name: 'Fluent',
    description: 'Read real text in the language you are learning, with help for the words you do not know yet.',
    permissions: ['storage', 'scripting', 'activeTab', ...(browser === 'firefox' ? [] : ['offscreen'])], // offscreen: optional on-device AI (Chrome only)
    host_permissions: [...providerHosts, ...(E2E ? ['http://localhost/*', 'http://127.0.0.1/*'] : [])], // translation services only
    optional_host_permissions: ['*://*/*'], // asked per site when the user turns Fluent on there
    content_security_policy: { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'" }, // sql.js (WebAssembly SQLite) builds Anki decks; allows compiling WASM only, not JS eval
    icons: { 16: 'icon/16.png', 32: 'icon/32.png', 48: 'icon/48.png', 128: 'icon/128.png' },
    action: { default_title: 'Fluent', default_icon: { 16: 'icon/16.png', 32: 'icon/32.png' } },
    ...(browser === 'firefox' ? { browser_specific_settings: { gecko: { id: 'fluent-reader@example.org', strict_min_version: '128.0' } } } : {}), // placeholder ID until a real one is chosen
  }),
  hooks: {
    'build:publicAssets': (_wxt, files) => {
      for (const name of readdirSync(KUROMOJI_DICT_DIR)) files.push({ absoluteSrc: join(KUROMOJI_DICT_DIR, name), relativeDest: `kuromoji-dict/${name}` })
    },
  },
  vite: ({ browser }) => ({
    plugins: [react(), tailwindcss()],
    resolve: browser === 'firefox' ? { alias: { '@mlc-ai/web-llm': fileURLToPath(new URL('./src/services/webllmUnavailable.js', import.meta.url)) } } : {}, // AI in the extension needs Chrome; AMO rejects the 6 MB WebLLM files
    define: { __KUROMOJI_DICT_URL__: JSON.stringify('/kuromoji-dict/'), __FLUENT_FAKE_AI__: JSON.stringify(E2E) }, // e2e: canned AI answers
    worker: { format: 'es' },
  }),
})
