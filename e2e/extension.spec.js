// loads the built Chrome extension (FLUENT_E2E=1 build pre-grants localhost) and drives a local Japanese page
import { chromium, expect, test } from "@playwright/test"
import { existsSync, mkdtempSync, rmSync } from "node:fs"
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

function chromiumPath() {
  const bundled = chromium.executablePath()
  if (existsSync(bundled)) return bundled
  for (const p of ["/usr/bin/chromium", "/usr/bin/chromium-browser"]) if (existsSync(p)) return p
  throw new Error("No Chromium found: run `pnpm exec playwright install chromium` or install Chromium")
}

let server, origin, context, profileDir, extensionId, sw

test.beforeAll(async () => {
  if (!existsSync(join(EXT, "manifest.json"))) throw new Error("Build first: pnpm ext:build:e2e")
  server = createServer((_req, res) => {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
    res.end(PAGE)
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
