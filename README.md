# Kató

Learn a language by reading real text in it. Named after [Kató Lomb](https://en.wikipedia.org/wiki/Kat%C3%B3_Lomb), the Hungarian interpreter who learned over a dozen languages mostly by reading novels with a dictionary beside her.

Kató tracks the words you know and shows English only for what's above your level, so the English shrinks as you learn. Everything runs in your browser: no account, no server.

> **Status: early.** Kató is a browser extension for Chrome and Firefox (Manifest V3). See [ROADMAP.md](ROADMAP.md).

## Using the extension

1. Build it: `pnpm ext:build` (Chrome) or `pnpm ext:build:firefox`.
2. Load it unpacked: Chrome → `chrome://extensions` → Developer mode → **Load unpacked** → `.output/chrome-mv3`. Firefox → `about:debugging` → This Firefox → **Load Temporary Add-on** → `.output/firefox-mv3/manifest.json`.
3. On a page in your target language, click the Kató toolbar icon and turn on **On this site**. Kató asks for access to that site only.

Words are tinted by status: blue = new, orange (fading) = learning 1–4, no tint = known or ignored. The toolbar badge shows the share of words on the page you know.

| Action | How |
|---|---|
| Look up a word | Click it (inside a link: Alt/Option+click, so plain clicks still follow the link) |
| Set status | `1`–`4` learning, `k` known, `i` ignore (on the open card or the word under the mouse) |
| Save to your words | `s` or the card's Save button; saved words appear in flashcards |
| English for new words | Toolbar popup → **English support** (off by default; uses online translation) |
| Hear a word or its sentence | 🔊 on the word card, or `p` (uses voices installed in your browser/OS) |
| Saved words, flashcards, settings, backups | Toolbar popup → **Saved words & flashcards** |

### Immersion mode (English pages)

On an English page, turn Kató on and set the popup's **Mode** to **Immersion**. Words you saved and are still learning replace their English meaning on the page (one-word meanings only; words marked known or ignored are skipped). Click a swapped word to see the English it replaced. **How often** sets how many words are swapped; the badge shows the count. Nothing is looked up or sent anywhere: it uses your saved words only.

### Optional AI (Chrome)

Off by default. Settings → **AI** → turn on, then use your browser's built-in model (Chrome's Prompt API, downloaded by Chrome) or download an open model that runs in the browser with [WebLLM](https://github.com/mlc-ai/web-llm) (Qwen 2.5, about 400 MB–1 GB from Hugging Face, needs WebGPU). It adds:

- **Explain this sentence** on the word card
- **Rewrite selection at my level** in the toolbar popup (select text on the page first)
- **New example sentence** on flashcards: a fill-in-the-blank sentence for the card's word, shown once and never saved

Everything runs on your device; answers can be wrong and are labelled as AI suggestions. The Firefox build leaves AI out (Firefox has no offscreen documents, and add-on review rejects the 6 MB WebLLM files).

## Review and moving your words

- **Flashcards** use [FSRS](https://github.com/open-spaced-repetition/ts-fsrs) scheduling. A word saved from a page keeps the sentence it appeared in; the card shows that sentence with the word highlighted. Progress from earlier versions is converted, not reset.
- **Anki:** Saved words → Export → **Anki deck (.apkg)**, then File → Import in Anki. Cards arrive as new cards in a `Kató::<language>` deck; exporting again updates the same notes instead of duplicating them.
- **Lute, LingQ or any CSV/TSV:** Settings → Data → **Import a word list**. Kató recognises Lute and LingQ exports and lets you pick columns for anything else. Every word gets its status (known words stop being highlighted); words you are still learning that have a meaning also become saved words and flashcards.

Turning a site off reloads the page and gives back the site access.

## Quickstart

```console
$ pnpm install
$ pnpm dev
```

| Command | What it does |
|---|---|
| `pnpm ext:dev` / `pnpm ext:dev:firefox` | Extension dev mode (WXT opens a browser with it loaded) |
| `pnpm ext:build` / `pnpm ext:build:firefox` | Build the extension into `.output/` |
| `pnpm ext:zip` | Zip both builds for store upload |
| `pnpm ext:lint:firefox` | Build for Firefox and run `web-ext lint` |
| `pnpm dev` / `pnpm build` | Standalone web version of the saved-words app (development aid) |
| `pnpm test` | Unit tests (`node --test`) |
| `pnpm test:e2e` | Builds the extension and drives it in Chromium with Playwright |
| `pnpm build:pack` | Build an offline dictionary pack (`tools/build-pack.mjs`) |
| `pnpm lint` | Lint with Biome |

Requires Node 22+ and pnpm (version pinned in `package.json`). The Japanese tokenizer dictionary (about 17 MB) is served from `node_modules` in development and copied into `dist/kuromoji-dict/` on build.

## Where your data lives

Profile, saved words, flashcard progress and word statuses are stored in the extension's IndexedDB (database `fluent`); pages you read never get access to it. The standalone web version keeps its own separate copy. Clearing site data deletes them, so use **Settings → Data → Export backup** to save a JSON copy; **Import backup** merges one back in. Data from older versions kept in `localStorage` is moved over automatically on first load.

## Design

The look is called "Marginalia": Kató marks pages the way a reader annotates a book.
- Words: new words get a dotted blue underline. Learning words get a highlighter stroke that fades as you learn them. Known words are left alone.
- Text: interface text uses Atkinson Hyperlegible Next (OFL), bundled with the extension so no font is fetched from the web. Text in the language you're learning is always set in a serif.
- Shared values: colours and page styles live in `extension/lib/marks.js` (the extension) and `src/App.css` (the options page).
- Dark mode follows your system unless you choose a theme in Settings.

## Translation

**Offline first.** Install a dictionary pack for your language (Settings → Dictionaries) and lookups stay on your device. Packs are built from JMdict or Wiktionary with `tools/build-pack.mjs`; see [CONTRIBUTING.md](CONTRIBUTING.md#dictionary-packs). Packs aren't hosted: you build the file yourself from the source data, which keeps its own licence (CC BY-SA) and credits.

**Online lookup** uses free public translation services (Lingva, MyMemory, LibreTranslate), called from the extension's background. **The word you look up is sent to these services**; nothing else from the page is. They have no uptime guarantee. Kató asks before the first online lookup (Allow / Keep offline), and you can change your answer under Settings → Dictionaries. In Firefox the answer is stored as the optional "website content" data-collection permission. When allowed, "Automatic" uses online lookup only for languages with no pack installed; you can set it to Always or Never. See [PRIVACY.md](PRIVACY.md). Endpoints are set in `config/translationMappings.json`.

## Languages

| Language | Tier | Notes |
|---|---|---|
| Japanese | Full | kuromoji groups verb endings into dictionary forms, with readings |
| Spanish, French, German | Basic | the browser splits words; inflected forms tracked separately unless a pack lists them |
| Chinese, Korean | Basic | the browser's built-in word splitting |

Adding a language is mostly config; see [CONTRIBUTING.md](CONTRIBUTING.md#adding-a-language).

Optional environment variables (Vite, set in `.env.local`):

| Variable | Default | Purpose |
|---|---|---|
| `VITE_TRANSLATE_API_URL` | unset | Your own translation proxy; tried before the public services |
| `VITE_TRANSLATION_CACHE_TTL_MS` | `600000` | Translation cache lifetime |
| `VITE_TRANSLATION_CACHE_MAX_ENTRIES` | `500` | Translation cache size |

## Project layout

| Path | Contents |
|---|---|
| `extension/entrypoints/` | Extension: background (storage, tokenizer, lookups), content script, popup, options |
| `extension/lib/` | Messages, per-site settings, word card, page-text helpers |
| `e2e/` | Playwright test that loads the built extension |
| `src/components/` | React UI (dictionary, flashcards, onboarding, settings); the extension's options page |
| `src/engine/` | Language plugins, word statuses, difficulty, mixing, dictionary packs, IndexedDB storage (no React) |
| `src/services/` | Translation pipeline, app-facing storage, pronunciation, speech-to-text |
| `src/lib/wordDatabase.js` | Older word lookup used by the dictionary's translation cache |
| `config/` | Languages, translation providers, suggested reading |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Kató is **source available**, not open source: no license is granted, so all rights are reserved. You can read the code and fork it on GitHub (as GitHub's terms allow), but not copy, change or redistribute it. Dictionary data you build packs from (JMdict, Wiktionary) keeps its own CC BY-SA licence and credits.
