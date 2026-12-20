# Kató privacy policy

Draft, last updated 20 December 2026. Applies to the Kató browser extension for Chrome and Firefox.

## Summary
Kató has no accounts, no server and no analytics. What you save stays in your browser. Data leaves your device in only two cases, and only after you choose it: a word you look up online, and a one-time download of an optional AI model.

## What Kató stores, on your device only
All of this is kept in the extension's own storage (IndexedDB) in your browser:
- **Profile:** your target language, level and settings.
- **Words:** words you saved, the sentence each came from, and your status for every word (new, learning, known, ignored).
- **Review history:** flashcard review history.
- **Site settings:** the sites you turned Kató on for, and your settings for each.
- **Dictionary packs:** any packs you installed.

Pages you read cannot access this storage. Clearing the extension's data or removing the extension deletes it. Settings → Data lets you export a backup file or import one.

## Pages you read
Kató only reads pages on sites you turn it on for, and the browser asks your permission for each site. Page text is processed in your browser to mark words. Kató does not store or send pages or their text, apart from the sentence around a word you save, which stays on your device.

## Online lookup (only if you allow it)
When a word isn't in an installed dictionary pack, Kató can look it up with a free translation service: Lingva, MyMemory or LibreTranslate.
- **Asked first:** Kató asks before the first online lookup. You can change your answer any time in Settings → Dictionaries.
- **Firefox:** your answer is stored as the optional "website content" data-collection permission.
- **What is sent:** only the looked-up word, with the language codes. Nothing else from the page.
- **Their terms:** each service handles requests under its own terms; Kató has no control over what they keep.
- **Saying no:** if you keep lookups offline, nothing is sent.

## Optional AI (off unless you turn it on, Chrome only)
- **Chrome's built-in model:** runs on your device; Chrome manages its download.
- **Open model (WebLLM):** downloaded once from its public host, then cached and run on your device. The download request sends none of your text.
- Prompts (a sentence, a selection, a saved word) are processed on your device and are not sent anywhere by Kató.

## Pronunciation
Audio uses your browser's text-to-speech voices. Some browsers offer online voices that may send the spoken text to the browser maker. Kató cannot tell which kind of voice your browser uses, and plays only what you ask it to.

## Children
Kató is not directed at children and collects no personal information.

## Changes and contact
Changes to this policy are recorded in the repository's history. For questions, open an issue on the project's GitHub repository.
