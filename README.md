# Fluent

Learn a language by reading real text in it. Fluent tracks the words you know and shows English only for what's above your level, so the English shrinks as you learn. Everything runs in your browser: no account, no server.

> **Status: early, in transition.** Fluent is moving from a hosted web app to an open-source browser extension. The web app currently holds the saved-words dictionary, flashcards and settings; the reading features arrive with the extension. See [ROADMAP.md](ROADMAP.md).

## Quickstart

```console
$ pnpm install
$ pnpm dev
```

| Command | What it does |
|---|---|
| `pnpm dev` | Start the dev server |
| `pnpm build` | Production build into `dist/` |
| `pnpm test` | Run unit tests (`node --test`) |
| `pnpm lint` | Lint with Biome |

Requires Node 22+ and pnpm (version pinned in `package.json`). The Japanese tokenizer dictionary (about 17 MB) is served from `node_modules` in development and copied into `dist/kuromoji-dict/` on build.

## Where your data lives

Profile, saved words, flashcard progress and word statuses are stored in your browser's IndexedDB (database `fluent`). Clearing site data deletes them, so use **Settings → Data → Export backup** to save a JSON copy; **Import backup** merges one back in. Data from older versions kept in `localStorage` is moved over automatically on first load.

## Translation

Word translations call free public services (Lingva, MyMemory, LibreTranslate) directly from your browser, with caching and a circuit breaker. These services have no uptime guarantee. Endpoints are set in `config/translationMappings.json`.

Optional environment variables (Vite, set in `.env.local`):

| Variable | Default | Purpose |
|---|---|---|
| `VITE_TRANSLATE_API_URL` | unset | Your own translation proxy; tried before the public services |
| `VITE_TRANSLATION_CACHE_TTL_MS` | `600000` | Translation cache lifetime |
| `VITE_TRANSLATION_CACHE_MAX_ENTRIES` | `500` | Translation cache size |

## Project layout

| Path | Contents |
|---|---|
| `src/components/` | React UI (dictionary, flashcards, onboarding, settings) |
| `src/engine/` | Language plugins, word statuses, difficulty, mixing, dictionary packs, IndexedDB storage (no React) |
| `src/services/` | Translation pipeline, app-facing storage, pronunciation, speech-to-text |
| `src/lib/wordDatabase.js` | Older word lookup used by the dictionary's translation cache |
| `config/` | Languages, fonts, translation providers |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

No license has been chosen yet, so default copyright applies and the code can't yet be reused. This will be settled before the first public release.
