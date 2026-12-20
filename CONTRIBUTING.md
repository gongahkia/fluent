# Contributing

Kató is early and changing fast; check [ROADMAP.md](ROADMAP.md) for what's planned before starting larger work, and open an issue first for anything beyond a small fix.

Kató has no license yet (source available, all rights reserved; see the README), and how outside contributions are accepted isn't decided. Open an issue before sending code.

## Setup

```console
$ pnpm install
$ pnpm dev
```

## Before opening a pull request

```console
$ pnpm lint
$ pnpm test
$ pnpm build
$ pnpm test:e2e          # needs Chromium; uses Playwright's if installed, else /usr/bin/chromium
$ pnpm ext:lint:firefox
```

CI runs lint, unit tests, the build, Firefox lint and the e2e test on every pull request.

The e2e build (`FLUENT_E2E=1`) gives AI features canned answers (`__FLUENT_FAKE_AI__`), so tests never download a model. AI prompts and parsing live in `src/engine/ai.js` (unit-tested); engines in `src/services/aiService.js`.

## Guidelines

- Keep pull requests focused on one change.
- Add or update tests in `src/**/__tests__/` (Node's built-in `node:test`) for logic changes.
- No accounts, servers or tracking: user data stays in the browser.
- Don't commit third-party text content; Kató processes what the user reads on-device.

## Adding a language

Most languages need only config. In `config/translationMappings.json` add:

- `languages.<code>`: `name`, `nativeName`, `flag`, `tier` (`"basic"`), and `characterRanges.regex`, a character class for the script (use explicit ranges such as `[A-Za-zÀ-ÿ]`, not `\p{…}`, since some code builds it without the `u` flag).
- `translationPairs`: `en-<code>` and `<code>-en`.
- `dictionaryFields.<code>` and `uiLabels.<code>` (copy an existing language).

`<code>` is a BCP 47 code that `Intl.Segmenter` understands. That gives the **basic** tier: the browser splits words, and every inflected form is tracked as its own word (a dictionary pack can still point forms to their base word).

The **full** tier needs a dedicated plugin in `src/engine/languages/<code>.js` that groups words into dictionary forms. It exports a factory returning `{ code, name, tier: "full", segment(text), detect(text), hasScript(text) }`, where `segment` returns tokens `{ text, start, end, isWord, lemma, reading? }` covering the text exactly. Register it in `DEDICATED` in `src/engine/registry.js`, then add tests to `src/engine/__tests__/languages.test.js`. See `ja.js` (kuromoji) for an example.

Add a few links to `config/reading.json` (see below) and run `pnpm test`.

## Dictionary packs

Packs give offline meanings. Build one from a source file with `tools/build-pack.mjs`, then install it in the extension under Settings → Dictionaries.

| Source | Download | Command |
|---|---|---|
| JMdict (Japanese) | `JMdict_e.gz` from [EDRDG](https://www.edrdg.org/jmdict/edict_doc.html) | `pnpm build:pack jmdict JMdict_e.gz -o ja.fluentdict.gz` |
| Wiktionary via kaikki.org (any language) | `kaikki.org-dictionary-<Language>.jsonl.gz` from [kaikki.org](https://kaikki.org/dictionary/) | `pnpm build:pack kaikki <file> --language es -o es.fluentdict.gz` |

Large inputs (kaikki Spanish is ~1 GB uncompressed) may need `node --max-old-space-size=6000 tools/build-pack.mjs …`. Put source files and built packs in `data/sources/` and `data/packs/`; both are git-ignored. Don't commit dictionary data.

The pack format is JSON Lines, gzipped. The first line is a header: `{ format: "fluent-dictionary", version: 2, language, source, license, attribution, url, entries }`. Every other line is `[lemma, [{ glosses, reading?, pos?, base? }]]`, where `base` marks an inflected form of another entry. JMdict and Wiktionary are CC BY-SA, so a pack must keep its `license` and `attribution`; the extension shows both. To support a new source, add a reader to `tools/build-pack.mjs` with fixture tests in `tools/__tests__/`.

## Suggested reading

`config/reading.json` lists links per language code: `{ title, url, level, description }`, where `level` 1–5 matches the learner levels. The popup suggests the links nearest the learner's level. Rules: links only, never copied text; `https` only; free to read without an account; check that the link works before you open the pull request.
