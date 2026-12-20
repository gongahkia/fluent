// loads the built Chrome extension (FLUENT_E2E=1 build pre-grants localhost) and drives a local Japanese page
import { chromium, expect, test } from "@playwright/test"
import { execFileSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { unzipSync } from "fflate"
import initSqlJs from "sql.js"
import { createServer } from "node:http"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

const EXT = resolve(".output/chrome-mv3")
const PAGE = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>テスト</title></head><body>
<p id="p1">今日は雪がふりましたね。食べられなかった。</p>
<p><a href="/elsewhere">東京へ行く</a></p>
<textarea>入力欄の文字</textarea>
<p>English only paragraph.</p>
</body></html>`

const EN_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Books</title></head><body>
<p id="e1">I read a book on the train. The book was long, and the train was slow.</p>
<p id="e2">BOOK SALE today. Another book? <a href="/elsewhere">book shop</a></p>
<textarea>book</textarea>
</body></html>`

function chromiumPath() {
  const bundled = chromium.executablePath()
  if (existsSync(bundled)) return bundled
  for (const p of ["/usr/bin/chromium", "/usr/bin/chromium-browser"]) if (existsSync(p)) return p
  throw new Error("No Chromium found: run `pnpm exec playwright install chromium` or install Chromium")
}

let server, origin, context, profileDir, extensionId, sw
test.describe.configure({ mode: "serial" }) // the second test reviews what the first one saved

test.beforeAll(async () => {
  if (!existsSync(join(EXT, "manifest.json"))) throw new Error("Build first: pnpm ext:build:e2e")
  server = createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
    res.end(req.url.startsWith("/en") ? EN_PAGE : PAGE)
  })
  await new Promise((r) => server.listen(0, "127.0.0.1", r))
  origin = `http://localhost:${server.address().port}`
  profileDir = mkdtempSync(join(tmpdir(), "fluent-e2e-"))
  context = await chromium.launchPersistentContext(profileDir, {
    executablePath: chromiumPath(),
    headless: false,
    args: ["--headless=new", `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  })
  sw = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker"))
  extensionId = new URL(sw.url()).host
})

test.afterAll(async () => {
  await context?.close()
  server?.close()
  if (profileDir) rmSync(profileDir, { recursive: true, force: true })
})

// extension page used to talk to the background like the popup does
async function extensionPage() {
  const page = await context.newPage()
  await page.goto(`chrome-extension://${extensionId}/popup.html`)
  return page
}
const message = (page, type, payload) => page.evaluate(({ type, payload }) => globalThis.chrome.runtime.sendMessage({ type, ...payload }), { type, payload })

test("marks words, groups verb endings, sets status by key, saves a word", async () => {
  const page = await context.newPage()
  await page.goto(`${origin}/`)
  const tabId = await sw.evaluate(async (url) => (await globalThis.chrome.tabs.query({ url: `${url}/*` }))[0].id, origin)

  const ext = await extensionPage()
  const enabled = await message(ext, "fluent:siteEnable", { origin, tabId })
  expect(enabled.ok, enabled.error).toBe(true)

  // tokenizer loads its 17 MB dictionary in the service worker on first use
  const verb = page.locator('#p1 .fluent-w[data-lemma="ふる"]')
  await expect(verb).toHaveText("ふりました", { timeout: 30_000 })
  await expect(verb).toHaveAttribute("data-s", "0")
  await expect(page.locator('#p1 .fluent-w[data-lemma="食べる"]')).toHaveText("食べられなかった")
  await expect(page.locator("#p1 .fluent-w", { hasText: "は" })).toHaveCount(0) // particles stay plain text
  expect(await page.locator("#p1").innerText()).toBe("今日は雪がふりましたね。食べられなかった。") // text unchanged
  await expect(page.locator("textarea .fluent-w")).toHaveCount(0)

  // click opens the card; "k" marks known everywhere and persists
  await verb.click()
  const card = page.locator("fluent-word-card .card")
  await expect(card).toBeVisible()
  await expect(card.locator(".word")).toHaveText("ふりました")
  await expect(card.locator(".lemma")).toHaveText("Dictionary form: ふる")
  // no dictionary pack yet: the card asks once before sending the word to a translation service
  await expect(card.locator(".consent")).toContainText("Look this word up online?")
  await card.getByRole("button", { name: "Allow online lookup" }).click()
  await expect(card.locator(".consent")).toHaveCount(0)
  expect((await message(ext, "fluent:settings", {})).data.online).toBe(true)
  await page.keyboard.press("k")
  await expect(verb).toHaveAttribute("data-s", "5")
  const stored = await message(ext, "fluent:statuses", { language: "ja", lemmas: ["ふる"] })
  expect(stored.data).toEqual({ ふる: 5 })
  await page.keyboard.press("Escape")
  await expect(card).toBeHidden()

  // save another word: becomes learning-1 and lands in the dictionary
  const snow = page.locator('#p1 .fluent-w[data-lemma="雪"]')
  await snow.click()
  await card.locator("button.save").click()
  await expect(card.locator("button.save")).toHaveText("Saved to your words")
  await expect(snow).toHaveAttribute("data-s", "1")

  // links still navigate on plain click; badge shows % known
  const badge = await sw.evaluate((id) => globalThis.chrome.action.getBadgeText({ tabId: id }), tabId)
  expect(badge).toMatch(/^\d+%$/)

  // dynamically added text is processed too
  await page.evaluate(() => {
    const p = document.createElement("p")
    p.id = "p2"
    p.textContent = "新しい本を読みました。"
    document.body.append(p)
  })
  await expect(page.locator('#p2 .fluent-w[data-lemma="読む"]')).toHaveText("読みました", { timeout: 10_000 })

  // options page shows the saved word from the extension's storage
  const options = await context.newPage()
  await options.goto(`chrome-extension://${extensionId}/options.html`)
  await expect(options.getByText("Which language are you learning?")).toBeVisible({ timeout: 15_000 }) // app has written its default profile, so ours isn't overwritten
  await options.evaluate(async () => {
    // skip onboarding for the test profile
    const db = await new Promise((res, rej) => { const r = indexedDB.open("fluent"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) })
    await new Promise((res) => { const tx = db.transaction("meta", "readwrite"); tx.objectStore("meta").put({ name: "You", targetLanguage: "Japanese", level: 2, nativeLanguages: ["English"], onboardingCompleted: true, settings: { appearance: { theme: "light" } } }, "profile"); tx.oncomplete = res })
  })
  await options.reload()
  await expect(options.getByText("雪").first()).toBeVisible({ timeout: 15_000 })

  // turning the site off removes the registration
  const off = await message(ext, "fluent:siteDisable", { origin, tabId })
  expect(off.ok, off.error).toBe(true)
  const scripts = await sw.evaluate(() => globalThis.chrome.scripting.getRegisteredContentScripts())
  expect(scripts).toEqual([])
})

test("flashcards use FSRS sentence cards; Anki export; Lute import; audio controls", async () => {
  const options = await context.newPage()
  await options.goto(`chrome-extension://${extensionId}/options.html`)

  // sentence card: the saved sentence on the front, the word highlighted; buttons show FSRS intervals
  await options.getByTitle("Practice Quiz").click()
  await options.getByRole("button", { name: /Start Random Quiz \(1 words\)/ }).click()
  const sentence = options.getByTestId("card-sentence")
  await expect(sentence).toContainText("今日は雪がふりましたね。")
  await expect(sentence.locator("mark")).toHaveText("雪")
  await options.keyboard.press(" ")
  await expect(options.getByRole("button", { name: /Again\s*1m/ })).toBeVisible()
  await expect(options.getByRole("button", { name: /Good\s*10m/ })).toBeVisible()
  await options.getByRole("button", { name: /Good\s*10m/ }).click()
  const readProgress = () => options.evaluate(async () => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open("fluent"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) })
    return new Promise((res) => { const q = db.transaction("flashcards").objectStore("flashcards").getAll(); q.onsuccess = () => res(q.result) })
  })
  await expect.poll(async () => (await readProgress()).length).toBe(1) // saved asynchronously after the click
  const progress = await readProgress()
  expect(progress[0].fsrs.reps).toBe(1)
  expect(progress[0].state).toBe(1) // FSRS learning step

  // Anki export: a real .apkg (zip with a schema-11 collection holding the saved word)
  await options.getByRole("button", { name: "Exit Quiz" }).click()
  await options.getByTitle("Export").click()
  const [download] = await Promise.all([options.waitForEvent("download"), options.getByRole("button", { name: "Anki deck (.apkg)" }).click()])
  expect(download.suggestedFilename()).toMatch(/^fluent-japanese-\d{4}-\d{2}-\d{2}\.apkg$/)
  await expect(options.getByRole("status")).toContainText("1 card downloaded")
  const files = unzipSync(readFileSync(await download.path()))
  const SQL = await initSqlJs()
  const col = new SQL.Database(files["collection.anki2"])
  const flds = col.exec("SELECT flds FROM notes")[0].values[0][0].split("\x1f")
  expect(flds[0]).toBe("雪")
  expect(flds[3]).toBe("今日は<b>雪</b>がふりましたね。")
  col.close()

  // Lute import: other languages skipped, statuses set, learning word with a meaning saved
  await options.getByRole("banner").getByRole("button", { name: "Settings" }).click()
  await options.getByRole("button", { name: "Data" }).click()
  const lute = "term,parent,translation,language,tags,added,status,link_status,pronunciation\n今日,,today,Japanese,,,W,,きょう\n本,,book,Japanese,,,2,,ほん\nperro,,dog,Spanish,,,1,,\n"
  await options.locator('input[aria-label="Word list file"]').setInputFiles({ name: "lute-terms.csv", mimeType: "text/csv", buffer: Buffer.from(lute) })
  const box = options.getByTestId("word-list-import")
  await expect(box).toContainText("Lute export")
  await expect(box).toContainText("2 words; 1 rows in other languages skipped")
  await box.getByRole("button", { name: "Import 2 words" }).click()
  await expect(box.getByRole("status")).toHaveText("Set the status of 2 words; 1 added to your saved words and flashcards.")
  const ext = await extensionPage()
  const statuses = await message(ext, "fluent:statuses", { language: "ja", lemmas: ["今日", "本"] })
  expect(statuses.data).toEqual({ 今日: 5, 本: 2 })

  // back on the page: imported known word is no longer highlighted as new; card offers word and sentence audio
  const page = await context.newPage()
  await page.goto(`${origin}/`)
  const tabId = await sw.evaluate(async (url) => (await globalThis.chrome.tabs.query({ url: `${url}/*` })).at(-1).id, origin)
  expect((await message(ext, "fluent:siteEnable", { origin, tabId })).ok).toBe(true)
  await expect(page.locator('#p1 .fluent-w[data-lemma="今日"]')).toHaveAttribute("data-s", "5", { timeout: 30_000 })
  await page.locator('#p1 .fluent-w[data-lemma="雪"]').click()
  const card = page.locator("fluent-word-card .card")
  await expect(card.getByRole("button", { name: "Play word (p)" })).toHaveCount(1)
  await expect(card.getByRole("button", { name: "Play sentence" })).toHaveCount(1)
  await expect(card.locator(".sentence")).toContainText("今日は雪がふりましたね。")
})

test("installed dictionary pack answers lookups offline and turns online lookup off", async () => {
  const pack = join(profileDir, "ja-sample.fluentdict.gz") // built from the JMdict fixture with the real builder
  execFileSync(process.execPath, ["tools/build-pack.mjs", "jmdict", "tools/__tests__/fixtures/JMdict_sample.xml", "-o", pack])
  const options = await context.newPage()
  await options.goto(`chrome-extension://${extensionId}/options.html`)
  await options.getByRole("banner").getByRole("button", { name: "Settings" }).click()
  await options.getByRole("button", { name: "Dictionaries" }).click()
  const tab = options.getByTestId("dictionaries")
  await tab.locator('input[aria-label="Dictionary pack file"]').setInputFiles(pack)
  await expect(tab.locator("output")).toContainText("Installed JMdict for Japanese: 5 entries.")
  await expect(tab).toContainText("Electronic Dictionary Research and Development Group")

  const ext = await extensionPage()
  const settings = await message(ext, "fluent:settings", {})
  expect(settings.data.online).toBe(false) // "auto": a pack is installed for Japanese
  expect(settings.data.pack.source).toBe("JMdict")
  await ext.locator("details.reading summary").click() // suggested reading near level 2 (config/reading.json)
  await expect(ext.locator("details.reading li a").first()).toHaveText("NHK News Web Easy")

  const page = await context.newPage()
  await page.goto(`${origin}/`)
  await page.locator('#p1 .fluent-w[data-lemma="ふる"]').click({ timeout: 30_000 })
  const card = page.locator("fluent-word-card .card")
  await expect(card.locator(".meaning")).toHaveText("to fall (of rain, snow, etc.); to come down & settle")
  await expect(card).toContainText("JMdict")
  await page.keyboard.press("Escape")
  await page.locator('#p1 .fluent-w[data-lemma="今日"]').click()
  await expect(card.locator(".meaning")).toHaveText("Not in your dictionary pack, and online lookup is off.")

  await tab.getByRole("button", { name: "Remove JMdict pack" }).click()
  await expect(tab).toContainText("No dictionary packs installed.")
  const after = (await message(ext, "fluent:settings", {})).data
  expect(after.online || after.onlineAsk).toBe(true) // online again (or asking first, if the profile was reset since consent was given)
})

test("immersion mode swaps saved words into an English page", async () => {
  // 本 (book) was imported as learning-2 by the Lute import above
  const ext = await extensionPage()
  expect((await message(ext, "fluent:siteUpdate", { origin, patch: { mode: "immersion", density: "high" } })).ok).toBe(true)
  const page = await context.newPage()
  await page.goto(`${origin}/en`)
  const swaps = page.locator("#e1 .fluent-swap")
  await expect(swaps.first()).toHaveText("本", { timeout: 15_000 })
  await expect(page.locator("#e2 .fluent-swap", { hasText: "本" })).toHaveCount(1) // ALL-CAPS "BOOK" skipped; link text needs Alt to toggle
  await expect(page.locator("textarea .fluent-swap")).toHaveCount(0)
  await expect(page.locator("#e1")).toContainText("train") // words not saved stay English
  await swaps.first().click()
  await expect(swaps.first()).toHaveText("book")
  await swaps.first().click()
  await expect(swaps.first()).toHaveText("本")
  const tabId = await sw.evaluate(async (url) => (await globalThis.chrome.tabs.query({ url: `${url}/en` })).at(-1).id, origin)
  const stats = await sw.evaluate((id) => globalThis.chrome.tabs.sendMessage(id, { type: "fluent:pageStats" }), tabId)
  expect(stats.data.mode).toBe("immersion")
  expect(stats.data.swaps).toBeGreaterThanOrEqual(2)
  expect(await sw.evaluate((id) => globalThis.chrome.action.getBadgeText({ tabId: id }), tabId)).toBe(String(stats.data.swaps))
  await message(ext, "fluent:siteUpdate", { origin, patch: { mode: "read" } })
})

test("optional AI: settings, explain on the word card, rewrite selection, flashcard cloze (canned e2e engine)", async () => {
  const options = await context.newPage()
  await options.goto(`chrome-extension://${extensionId}/options.html`)
  await options.getByRole("banner").getByRole("button", { name: "Settings" }).click()
  await options.getByRole("button", { name: "AI", exact: true }).click()
  const tab = options.getByTestId("ai")
  await expect(tab).toContainText("Ready: your browser's built-in model is installed.")
  const ext = await extensionPage()
  expect((await message(ext, "fluent:settings", {})).data.ai.enabled).toBe(false) // off by default
  await tab.getByLabel("Turn on AI help").check()
  await options.getByRole("button", { name: "Save Changes" }).click()
  await expect.poll(async () => (await message(ext, "fluent:settings", {})).data.ai.enabled).toBe(true)

  // explain: content script -> background -> offscreen document -> back
  const page = await context.newPage()
  await page.goto(`${origin}/`)
  await page.locator('#p1 .fluent-w[data-lemma="雪"]').click({ timeout: 30_000 })
  const card = page.locator("fluent-word-card .card")
  await card.getByRole("button", { name: "Explain this sentence (AI)" }).click()
  await expect(card.locator(".ai-out")).toHaveText("[explained] 今日は雪がふりましたね。")
  await expect(card).toContainText("AI suggestion: may be wrong")
  await page.keyboard.press("Escape")

  // rewrite the selection (the popup sends this message)
  await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector("#p1")); getSelection().removeAllRanges(); getSelection().addRange(r) })
  const tabId = await sw.evaluate(async (url) => (await globalThis.chrome.tabs.query({ url: `${url}/` })).at(-1).id, origin)
  await sw.evaluate((id) => globalThis.chrome.tabs.sendMessage(id, { type: "fluent:pageRewrite" }), tabId)
  await expect(page.locator("fluent-note .card .body")).toHaveText(/^\[rewritten\] 今日は/)

  // cloze on a flashcard (runs in the options page itself)
  await options.reload()
  await options.getByTitle("Practice Quiz").click()
  await options.getByRole("button", { name: /Start Random Quiz/ }).click()
  await options.getByRole("button", { name: "New example sentence (AI)" }).click()
  const cloze = options.getByTestId("ai-cloze")
  await expect(cloze).toContainText("今日は＿＿を読みます。")
  await options.keyboard.press(" ")
  const word = (await options.locator("h2.tl").first().textContent()).trim() // cards are shuffled; earlier tests saved more than one word
  await expect(cloze.locator("mark")).toHaveText(word)
  await expect(cloze).toContainText(`Today I read a ${word}.`)
})
