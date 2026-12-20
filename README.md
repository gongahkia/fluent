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

Requires Node 22+ and pnpm (version pinned in `package.json`).

## Where your data lives

Profile, saved words and flashcard progress are stored in your browser's `localStorage` under keys starting with `fluent:`. Clearing site data deletes them. Export/import is planned (see roadmap).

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
| `src/services/` | Translation pipeline, local storage, pronunciation, speech-to-text |
| `src/lib/wordDatabase.js` | Word lookup and readings (kuromoji for Japanese) |
| `config/` | Languages, fonts, translation providers |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

No license has been chosen yet, so default copyright applies and the code can't yet be reused. This will be settled before the first public release.
