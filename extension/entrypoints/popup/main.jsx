import { StrictMode, useCallback, useEffect, useId, useState } from "react"
import { createRoot } from "react-dom/client"
import { browser } from "wxt/browser"
import { MSG, send } from "../../lib/messages"
import { originPattern, siteOrigin } from "../../lib/sites"
import reading from "@config/reading.json"
import { suggestReading } from "@/engine/reading.js"
import "./style.css"

const BAND_LABEL = { easy: "Easy", comfortable: "Comfortable", challenging: "Challenging", hard: "Hard" }

function Switch({ checked, onChange, disabled, label }) {
  return (
    <label className="switch">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
      <span />
    </label>
  )
}

// a few links near the learner's level (config/reading.json); links only, nothing fetched
function Reading() {
  const [items, setItems] = useState([])
  useEffect(() => {
    send(MSG.SETTINGS).then((s) => setItems(suggestReading(reading[s.language], s.level))).catch(() => setItems([]))
  }, [])
  if (!items.length) return null
  return (
    <details className="reading">
      <summary>Something to read</summary>
      <ul>{items.map((r) => <li key={r.url}><a href={r.url} target="_blank" rel="noreferrer">{r.title}</a><small>{r.description}</small></li>)}</ul>
    </details>
  )
}

function Popup() {
  const uid = useId()
  const [tab, setTab] = useState(null)
  const [site, setSite] = useState(undefined)
  const [stats, setStats] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [aiOn, setAiOn] = useState(false)
  const origin = tab ? siteOrigin(tab.url || "") : null

  const refreshStats = useCallback(async (tabId) => {
    const reply = await browser.tabs.sendMessage(tabId, { type: MSG.PAGE_STATS }).catch(() => null)
    setStats(reply?.ok ? reply.data : null)
  }, [])

  useEffect(() => {
    ;(async () => {
      const [active] = await browser.tabs.query({ active: true, currentWindow: true })
      setTab(active)
      const o = active ? siteOrigin(active.url || "") : null
      if (!o) return setSite(null)
      const s = await send(MSG.SITE_GET, { origin: o })
      setSite(s)
      if (s) refreshStats(active.id)
    })().catch((e) => setError(e.message))
  }, [refreshStats])

  useEffect(() => {
    send(MSG.SETTINGS).then((s) => setAiOn(Boolean(s.ai?.enabled))).catch(() => setAiOn(false))
  }, [])

  async function rewrite() {
    setError(null)
    const reply = await browser.tabs.sendMessage(tab.id, { type: MSG.PAGE_REWRITE }).catch((e) => ({ ok: false, error: e.message }))
    if (!reply?.ok) return setError(reply?.error || "Could not reach the page")
    window.close() // the answer shows on the page
  }

  // permissions.request must be the first await in the click handler (Firefox requires the user gesture)
  async function toggleSite(on) {
    setError(null)
    setBusy(true)
    try {
      if (on) {
        const granted = await browser.permissions.request({ origins: [originPattern(origin)] })
        if (!granted) return
        setSite(await send(MSG.SITE_ENABLE, { origin, tabId: tab.id }))
        setTimeout(() => refreshStats(tab.id), 1500)
      } else {
        await send(MSG.SITE_DISABLE, { origin, tabId: tab.id })
        setSite(null)
        setStats(null)
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  // mode/density changes reload the page so the content script starts over
  async function updateAndReload(patch) {
    setError(null)
    try {
      setSite(await send(MSG.SITE_UPDATE, { origin, patch }))
      setStats(null)
      await browser.tabs.reload(tab.id)
      setTimeout(() => refreshStats(tab.id), 2000)
    } catch (e) {
      setError(e.message)
    }
  }

  async function toggleEnglish(on) {
    setError(null)
    try {
      setSite(await send(MSG.SITE_UPDATE, { origin, patch: { english: on } }))
      await browser.tabs.sendMessage(tab.id, { type: MSG.PAGE_REFRESH })
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <div className="wrap">
      <div className="top">
        <img src="/icon/32.png" alt="" />
        <strong>Fluent</strong>
      </div>
      {site === undefined ? (
        <p className="muted">Loading…</p>
      ) : !origin ? (
        <p className="muted">Fluent can't run on this page. Open a website to use it.</p>
      ) : (
        <>
          <div className="site">{origin}</div>
          <div className="row">
            <div>
              On this site
              <small>Mark words and look them up</small>
            </div>
            <Switch checked={Boolean(site)} disabled={busy} onChange={toggleSite} label="Enable Fluent on this site" />
          </div>
          {site && (
            <div className="row">
              <label htmlFor={`${uid}-mode`}>
                Mode
                <small>{site.mode === "immersion" ? "Words you are learning appear in this English page" : "This page is in the language you are learning"}</small>
              </label>
              <select id={`${uid}-mode`} value={site.mode || "read"} onChange={(e) => updateAndReload({ mode: e.target.value })}>
                <option value="read">Reading</option>
                <option value="immersion">Immersion</option>
              </select>
            </div>
          )}
          {site?.mode === "immersion" && (
            <>
              <div className="row">
                <label htmlFor={`${uid}-density`}>How often<small>Swap a word every few sentences, or more</small></label>
                <select id={`${uid}-density`} value={site.density || "medium"} onChange={(e) => updateAndReload({ density: e.target.value })}>
                  <option value="low">Rarely</option>
                  <option value="medium">Sometimes</option>
                  <option value="high">Often</option>
                </select>
              </div>
              {stats?.mode === "immersion" && (
                <p className="muted" data-testid="swaps">
                  {stats.available ? `${stats.swaps} word${stats.swaps === 1 ? "" : "s"} swapped on this page.` : "Save some words first: immersion uses your saved words that you are still learning."}
                </p>
              )}
            </>
          )}
          {site && site.mode !== "immersion" && (
            <>
              <div className="row">
                <div>
                  English support
                  <small>Show unknown words in English</small>
                </div>
                <Switch checked={Boolean(site.english)} onChange={toggleEnglish} label="English support" />
              </div>
              {stats?.totalWords ? (
                <div className="stats">
                  <div><b>{Math.round(stats.knownRatio * 100)}%</b><span>known</span></div>
                  <div><b>{stats.unknownWords}</b><span>new words</span></div>
                  <div><b>{BAND_LABEL[stats.band] || "–"}</b><span>level</span></div>
                </div>
              ) : (
                <p className="muted">No words found on this page yet.</p>
              )}
              {aiOn && <button type="button" className="link" onClick={rewrite} title="Select text on the page first">Rewrite selection at my level (AI)</button>}
            </>
          )}
        </>
      )}
      {error && <div className="error">{error}</div>}
      <Reading />
      <button type="button" className="link" onClick={() => browser.runtime.openOptionsPage()}>Saved words &amp; flashcards</button>
    </div>
  )
}

createRoot(document.getElementById("root")).render(<StrictMode><Popup /></StrictMode>)
