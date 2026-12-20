import { StrictMode, useCallback, useEffect, useId, useState } from "react"
import { createRoot } from "react-dom/client"
import { browser } from "wxt/browser"
import { MSG, send } from "../../lib/messages"
import { originPattern, siteOrigin } from "../../lib/sites"
import reading from "@config/reading.json"
import { suggestReading } from "@/engine/reading.js"
import "@fontsource-variable/atkinson-hyperlegible-next"
import "./style.css"

const BAND_LINE = { easy: "An easy read.", comfortable: "A comfortable read.", challenging: "A challenging read.", hard: "A hard read, for now." }

// the page as a strip of the marks Fluent puts on it: known (ink), learning (highlighter), new (dotted blue)
function PageBar({ stats }) {
  const known = Math.round(stats.knownRatio * 100)
  const learning = Math.round((stats.learningRatio || 0) * 100)
  const fresh = Math.max(0, 100 - known - learning)
  return (
    <section className="page" aria-label="Words on this page">
      <div className="bar" role="img" aria-label={`${known}% known, ${learning}% learning, ${fresh}% new`}>
        <span className="k" style={{ flexGrow: known }} />
        <span className="l" style={{ flexGrow: learning }} />
        <span className="n" style={{ flexGrow: fresh }} />
      </div>
      <p>
        You know <b>{known}%</b> of the words on this page{stats.unknownWords ? <>; <b>{stats.unknownWords}</b> {stats.unknownWords === 1 ? "is" : "are"} new to you</> : null}. {BAND_LINE[stats.band] || ""}
      </p>
      <ul className="legend" aria-hidden="true"><li className="k">known</li><li className="l">learning</li><li className="n">new</li></ul>
    </section>
  )
}

// small radio group that looks like a segmented control
function Choice({ name, value, options, onChange, label }) {
  return (
    <div className="choice" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <label key={v} className={value === v ? "on" : ""}>
          <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} />
          {text}
        </label>
      ))}
    </div>
  )
}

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
    <main className="wrap">
      <header className="top">
        <img src="/icon/32.png" alt="" />
        <strong>Fluent</strong>
        {origin && <span className="site" title={origin}>{origin.replace(/^https?:\/\//, "")}</span>}
      </header>
      {site === undefined ? (
        <p className="muted">Loading…</p>
      ) : !origin ? (
        <p className="muted">Fluent can't run on this page. Open a website to use it.</p>
      ) : (
        <>
          {site && site.mode !== "immersion" && stats?.totalWords ? <PageBar stats={stats} /> : null}
          <div className="row">
            <div>
              On this site
              <small>Mark words and look them up</small>
            </div>
            <Switch checked={Boolean(site)} disabled={busy} onChange={toggleSite} label="Enable Fluent on this site" />
          </div>
          {site && (
            <div className="row stack">
              <div>
                Mode
                <small>{site.mode === "immersion" ? "Words you are learning appear in this English page" : "This page is in the language you are learning"}</small>
              </div>
              <Choice name={`${uid}-mode`} label="Mode" value={site.mode || "read"} onChange={(mode) => updateAndReload({ mode })} options={[["read", "Reading"], ["immersion", "Immersion"]]} />
            </div>
          )}
          {site?.mode === "immersion" && (
            <>
              <div className="row stack">
                <div>How often<small>How many of your words appear on the page</small></div>
                <Choice name={`${uid}-density`} label="How often" value={site.density || "medium"} onChange={(density) => updateAndReload({ density })} options={[["low", "Rarely"], ["medium", "Sometimes"], ["high", "Often"]]} />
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
              {!stats?.totalWords && <p className="muted">No words found on this page yet.</p>}
              {aiOn && <button type="button" className="ghost" onClick={rewrite} title="Select text on the page first">Rewrite selection at my level (AI)</button>}
            </>
          )}
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <Reading />
      <button type="button" className="primary" onClick={() => browser.runtime.openOptionsPage()}>Saved words and flashcards</button>
    </main>
  )
}

createRoot(document.getElementById("root")).render(<StrictMode><Popup /></StrictMode>)
