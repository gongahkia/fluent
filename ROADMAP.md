# Fluent Roadmap

## Vision
A free, open-source browser extension for intermediate self-learners that turns the pages they already read in a target language into graded reading. Fluent tracks which words you know and shows English only for what is above your level, so the English shrinks as you learn. Everything runs on your device.

## Decisions
| Area | Decision |
|---|---|
| Main user | Intermediate self-learners |
| First platform | Browser extension (Manifest V3), Chrome + Firefox |
| Content | Whatever page the user is reading, processed on-device; Fluent stores and redistributes no third-party text |
| Languages | Many, via language plugins; quality varies per language |
| Data | Local only (IndexedDB) with JSON export/import; no accounts, no server |
| Meanings & English support | Offline dictionary packs first; online sentence translation only if the user turns it on |
| Review | Built-in spaced repetition and Anki export |
| AI | None in v1; optional on-device AI added after Phase 4 (Chrome) |
| Existing React app | Becomes the extension's UI (popup, options, word list, review) |
| License | None yet (see Open questions) |

## Not in v1
- Accounts, Firebase, cloud sync
- Social features: comments, profiles, follows, notifications, user search
- Scraped content cache (Reddit feed), admin server, serverless translate API
- Safari, mobile, standalone web app

## Phase 0: Cleanup (done)
Firebase was replaced by a local-storage adapter with the same API (`src/services/localDatabaseService.js`) so the dictionary and flashcards keep working; the feed and saved posts were removed; onboarding lost its subreddit step; Settings keeps Learning and Appearance only. Repo-wide lint errors were fixed after Phase 4.

- Remove `admin/`, `api/`, `backend/` scraper and pruner, `cache/`, `public/cache/`, `scripts/sync-cache-to-public.mjs`
- Remove Firebase (`src/lib/firebase.js`, `src/services/firebase/`, `authService.js`, `AuthContext.jsx`) and `encryptionService.js`
- Remove social components: `EnhancedCommentSystem`, `Notifications`, `PublicProfile`, `UserSearch`, `Profile/ConnectedAccountsTab`, related services
- Remove `commentAiService.js` and its dependencies (`@langchain/core`, `@xenova/transformers`, `@mlc-ai/web-llm`), plus `firebase`, the unused `react-simple-maps` and unused Radix packages
- Rename package from `big-livepeek`; add `test` script (`node --test`); restore CI for tests and build (lint added once existing errors are fixed)
- Write README and CONTRIBUTING; drop links to Trello and the private `fluent-prod` repo

## Phase 1: Core engine (shared package, no browser-extension APIs)
**Status: done, not yet committed.** Lives in `src/engine/` (not a separate package). Online lookup stays on by default until real dictionary packs ship in Phase 4; only the pack format and loader exist so far. Difficulty uses % known words only, since no word-frequency data exists yet. kuromoji now loads in the browser from a self-hosted dictionary. No reading UI uses the engine yet; that arrives with the extension.

- **Language plugin interface**, one module per language:
  - `segment(text)`: words via `Intl.Segmenter`; per-language overrides (e.g. kuromoji for Japanese readings)
  - `lookup(word)`: offline dictionary pack
  - `difficulty(text, knownWords)`: % known words plus word frequency; replaces `calculateEnglishDifficulty`
  - `detect(text)`: character-range check, generalising `containsJapanese` using `config/translationMappings.json`
- **Japanese plugin** ported first from existing code; a generic plugin covers any language `Intl.Segmenter` and Wiktionary support
- **Word status model**: unknown, learning (1–4), known, ignored; drives everything else
- **Mixing**: replace whole words or phrases above the learner's level with English; never split a word (fixes "It's snowing りましたね")
- **Storage**: IndexedDB for words, statuses, saved sentences, review state, settings; JSON export/import
- **Translation**: dictionary first; optional online sentence fallback reusing `translationProviders.js`, circuit breaker and cache (off by default, sends text off-device)

## Phase 2: Extension MVP
**Status: done, not yet committed.** Built with WXT 0.21 (MV3 for Chrome and Firefox). The background owns storage, the tokenizer (kuromoji runs in Chrome's service worker through a small fetch-based XMLHttpRequest stand-in) and lookups; the content script is registered only for sites the user turns on. The options page is the existing React app. Tested by a Playwright e2e run in Chromium; Firefox is checked with `web-ext lint` only (0 errors, 5 warnings) and has not been run in a real Firefox.

- Manifest V3 for Chrome and Firefox from one codebase
- Content script: detect target-language text, segment, colour words by status, click for meaning, keyboard shortcuts to set status
- English support toggle and level, driven by known words
- "% known" badge for the current page
- Popup and options page built from existing React components; per-site enable/disable
- Permissions: request site access on demand where possible rather than all sites

## Phase 3: Review and portability
**Status: done, not yet committed.** FSRS via `ts-fsrs` (old SM-2 progress converted); `.apkg` export built with `sql.js` (WebAssembly SQLite, loaded only on export) and checked by importing into Anki 26.09; Lute/LingQ/CSV import with column mapping; play buttons on the word card. The extension's CSP now allows `wasm-unsafe-eval` on its own pages for `sql.js`. Not verified: actual speech output (headless test browsers have no voices) and real Lute/LingQ export files (formats taken from their docs and forum reports).

- Built-in spaced repetition (FSRS), cards made from the sentence each word was saved in
- Anki export (`.apkg` or CSV)
- Import word lists from Lute and LingQ (CSV)
- Word and sentence audio via the browser's speech engine (`pronunciationService.js`)

## Phase 4: Languages and community
**Status: done, not yet committed.** Spanish, French, German, Chinese and Korean added at the basic tier (Japanese is full); tiers shown in the language pickers. `tools/build-pack.mjs` builds JSON Lines packs from JMdict and kaikki.org; checked on the real files (JMdict → 467k lemmas, 12.6 MB; Spanish → 767k lemmas, 6.8 MB). Packs are installed by hand (no hosting), stored in IndexedDB and used for lookups; in Chromium the Japanese pack installed in 26 s and Spanish in 60 s, lookups took 6–33 ms, and both packs used ~110 MB. Online lookup is automatic: off when a pack is installed. Suggested reading lives in `config/reading.json` and shows in the popup. Not verified: French, German, Chinese and Korean on real pages, and pack install in Firefox.

- Dictionary pack builder from Wiktionary data (kaikki.org) and JMdict; packs downloaded per language, cached locally
- Per-language quality tiers (e.g. "full", "basic") shown in the language picker
- CONTRIBUTING guide for adding a language plugin or dictionary pack
- Suggested reading: per-language, per-level list of links (no copied text), edited by pull request

## After Phase 4 (done)
- Cleanup: unused files and packages removed; repo-wide lint fixed and run in CI
- Immersion (Toucan-style) mode: saved words still being learned replace their English meaning on English pages (`src/engine/immersion.js`, `extension/lib/immersion.js`); click to reveal, adjustable density
- Optional on-device AI, off by default: explain a sentence (word card), rewrite a selection at your level (popup), cloze sentences (flashcards). Chrome's built-in Prompt API first, WebLLM (Qwen 2.5) second; runs in an offscreen document for pages and directly in the options page. Firefox build excludes it. Not verified: answers from a real model (tests use canned answers; no model was downloaded)

## Later
- Writing practice with grammar feedback; speaking practice via speech-to-text
- Optional self-hostable sync
- Safari, mobile (PWA)

## Open questions
- **License**: without one, the code is not legally open source (default copyright applies), so others can't reuse it. Needed before the first public release. Dictionary data (Wiktionary, JMdict) is CC-BY-SA and needs attribution whatever the code license.
- **Name**: is "Fluent" free to use in the Chrome Web Store and Firefox Add-ons?
- **Dictionary pack hosting**: packs are install-by-file for now; hosting them (GitHub releases or a CDN) would need attribution pages and size limits per language
- **Online fallback provider**: which free service, and how to warn users that page text leaves the device
- **Store accounts**: who owns the Chrome Web Store and Firefox Add-ons developer accounts
- **Firefox add-on ID**: the build uses the placeholder `fluent-reader@example.org`; choose a real one before publishing
- **AI model choice**: Qwen 2.5 (Apache-2.0) via WebLLM; Chrome's built-in model has its own terms from Google. Check both before publishing
- **Firefox data collection declaration**: `web-ext lint` warns that `data_collection_permissions` is missing. Online lookup sends looked-up words to translation services, so declaring "none" would be wrong; pick the right category before publishing

## Risks
- Free online translation services have no uptime guarantee
- Segmentation quality varies by language; unspaced scripts without a dedicated tokenizer may read poorly
- Extension stores review broad site permissions closely
- Wiktionary coverage is thin for some languages
