# Contributing

Fluent is early and changing fast; check [ROADMAP.md](ROADMAP.md) for what's planned before starting larger work, and open an issue first for anything beyond a small fix.

## Setup

```console
$ pnpm install
$ pnpm dev
```

## Before opening a pull request

```console
$ pnpm test
$ pnpm build
$ pnpm test:e2e          # needs Chromium; uses Playwright's if installed, else /usr/bin/chromium
$ pnpm ext:lint:firefox
```

CI runs unit tests, the build, Firefox lint and the e2e test on every pull request. Lint (`pnpm lint`) currently reports existing errors across the codebase; please don't add new ones in the files you touch.

## Guidelines

- Keep pull requests focused on one change.
- Add or update tests in `src/**/__tests__/` (Node's built-in `node:test`) for logic changes.
- No accounts, servers or tracking: user data stays in the browser.
- Don't commit third-party text content; Fluent processes what the user reads on-device.

## Adding a language

Language support is being reworked into per-language plugins (roadmap Phase 1). Until then, languages are defined in `config/translationMappings.json` and `config/languages.js`; open an issue before adding one.
