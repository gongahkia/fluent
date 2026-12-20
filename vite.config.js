import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createReadStream, existsSync, readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath, URL } from 'node:url'

// kuromoji is a nested dependency of kuromojin (pnpm keeps it out of the root)
const kuromojiRoot = dirname(createRequire(createRequire(import.meta.url).resolve('kuromojin')).resolve('kuromoji/package.json'))
const KUROMOJI_DICT_DIR = join(kuromojiRoot, 'dict')
const KUROMOJI_DICT_URL = '/kuromoji-dict/'

// serves (dev) and emits (build) the Japanese tokenizer dictionary from node_modules: self-hosted, no CDN
function kuromojiDict() {
  return {
    name: 'kuromoji-dict',
    configureServer(server) {
      server.middlewares.use(KUROMOJI_DICT_URL, (req, res, next) => {
        const file = join(KUROMOJI_DICT_DIR, basename((req.url || '').split('?')[0])) // basename blocks path traversal
        if (!existsSync(file)) return next()
        res.setHeader('Content-Type', 'application/octet-stream') // no Content-Encoding: kuromoji gunzips itself
        createReadStream(file).pipe(res)
      })
    },
    generateBundle() {
      for (const name of readdirSync(KUROMOJI_DICT_DIR)) {
        this.emitFile({ type: 'asset', fileName: `kuromoji-dict/${name}`, source: readFileSync(join(KUROMOJI_DICT_DIR, name)) })
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), kuromojiDict()],
  define: { __KUROMOJI_DICT_URL__: JSON.stringify(KUROMOJI_DICT_URL) },
  worker: { format: 'es' }, // WebLLM worker uses dynamic imports
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@config": fileURLToPath(new URL("./config", import.meta.url)),
      kuromoji: join(kuromojiRoot, 'build/kuromoji.js'), // browser build bundles its own path/zlib shims
    },
  },
})
