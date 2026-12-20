// content script: registered at runtime only for sites the user enabled; marks words by status, word card, English support
import mappings from "@config/translationMappings.json"
import { browser } from "wxt/browser"
import { defineContentScript } from "wxt/utils/define-content-script"
import { measureDifficulty } from "@/engine/difficulty.js"
import { mixTokens } from "@/engine/mix.js"
import { STATUS } from "@/engine/status.js"
import { MSG, send } from "../lib/messages"
import { SKIP_TAGS, batchByLength, buildPieces, mapLimit, shortGloss } from "../lib/pageText"
import { createNotePanel, createWordCard } from "../lib/wordCard"
import { createSpeaker } from "../lib/speech"
import { PAGE_CSS } from "../lib/marks"
import { startImmersion } from "../lib/immersion"

const MAX_ENGLISH_LOOKUPS = 300 // per page, to keep online translation calls bounded

export default defineContentScript({
  registration: "runtime",
  main() {
    if (window.__fluentContent) return // registered script and executeScript can both run on the page that enabled Kató
    window.__fluentContent = true
    start().catch((e) => console.warn("Kató:", e))
  },
})

async function start() {
  const origin = location.origin
  const [settings, site] = await Promise.all([send(MSG.SETTINGS), send(MSG.SITE_GET, { origin })])
  if (!site) return
  if (site.mode === "immersion") return startImmersion({ settings, site }) // English page: swap learning words in
  const { language } = settings
  const charSource = mappings.languages[language]?.characterRanges?.regex
  const scriptRe = charSource ? new RegExp(charSource, "u") : null
  let english = Boolean(site.english)

  const ours = new WeakSet() // text nodes we created or already processed
  const spansByLemma = new Map()
  const statusOf = new Map()
  const glossOf = new Map()
  const seen = [] // word occurrences for page stats
  let hovered = null

  const style = document.createElement("style")
  style.dataset.fluentUi = "1"
  style.textContent = PAGE_CSS
  document.documentElement.appendChild(style)

  const speaker = createSpeaker()
  const card = createWordCard({
    onStatus: (lemma, status) => setStatus(lemma, status),
    onSave: (state) => saveWord(state),
    onSpeak: (text) => speaker.speak(text, language),
    onExplain: (state) => explain(state),
    onOnlineConsent: (allow) => onlineConsent(allow),
    canSpeak: () => speaker.canSpeak(language),
    language,
  })
  speaker.onVoices(() => card.open && card.update({})) // Chrome lists voices late; re-enable play buttons

  // ---------- page scanning ----------
  function acceptText(node) {
    if (ours.has(node)) return false
    const text = node.nodeValue
    if (!text || !text.trim()) return false
    if (scriptRe && !scriptRe.test(text)) return false // Latin-script languages: every text node qualifies
    for (let el = node.parentElement; el; el = el.parentElement) {
      if (SKIP_TAGS.has(el.tagName) || el.isContentEditable || el.classList?.contains("fluent-w") || el.dataset?.fluentUi) return false
    }
    return true
  }

  function collect(root) {
    if (root.nodeType === Node.TEXT_NODE) return acceptText(root) ? [root] : []
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (acceptText(n) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) })
    const nodes = []
    while (walker.nextNode()) nodes.push(walker.currentNode)
    return nodes
  }

  async function processRoots(roots) {
    const nodes = roots.flatMap(collect)
    for (const n of nodes) ours.add(n)
    const newLemmas = new Set()
    for (const batch of batchByLength(nodes, (n) => n.nodeValue)) {
      const tokenLists = await send(MSG.SEGMENT, { language, texts: batch.map((n) => n.nodeValue) })
      batch.forEach((node, i) => {
        if (!node.isConnected) return
        const pieces = buildPieces(node.nodeValue, tokenLists[i] || [])
        if (!pieces.some((p) => p.kind === "word")) return
        const frag = document.createDocumentFragment()
        for (const p of pieces) {
          if (p.kind === "plain") {
            const t = document.createTextNode(p.text)
            ours.add(t)
            frag.append(t)
            continue
          }
          const span = document.createElement("span")
          span.className = "fluent-w"
          span.textContent = p.text
          span.dataset.lemma = p.lemma
          span.dataset.original = p.text
          if (p.reading) span.dataset.reading = p.reading
          if (statusOf.has(p.lemma)) span.dataset.s = String(statusOf.get(p.lemma))
          else newLemmas.add(p.lemma)
          if (!spansByLemma.has(p.lemma)) spansByLemma.set(p.lemma, new Set())
          spansByLemma.get(p.lemma).add(span)
          seen.push({ isWord: true, lemma: p.lemma })
          frag.append(span)
        }
        node.replaceWith(frag)
      })
    }
    if (newLemmas.size) {
      const statuses = await send(MSG.STATUSES, { language, lemmas: [...newLemmas] })
      for (const [lemma, s] of Object.entries(statuses)) applyStatus(lemma, s)
    }
    if (english) await applyEnglish()
    reportStats()
  }

  // ---------- statuses ----------
  function applyStatus(lemma, status) {
    statusOf.set(lemma, status)
    for (const span of spansByLemma.get(lemma) || []) {
      if (!span.isConnected) continue
      span.dataset.s = String(status)
      renderSpan(span)
    }
  }

  async function setStatus(lemma, status) {
    await send(MSG.SET_STATUS, { language, lemma, status })
    applyStatus(lemma, status)
    if (card.open && card.state.lemma === lemma) card.update({ status })
    if (english && status === STATUS.UNKNOWN) await applyEnglish()
    reportStats()
  }

  // ---------- English support (engine decides which words get it) ----------
  function renderSpan(span) {
    const lemma = span.dataset.lemma
    const [part] = mixTokens([{ isWord: true, text: span.dataset.original, lemma }], {
      getStatus: (l) => statusOf.get(l) ?? STATUS.UNKNOWN,
      getGloss: (l) => (english ? glossOf.get(l) : null),
    })
    const replaced = part.kind === "replaced"
    span.textContent = replaced ? part.gloss : span.dataset.original
    span.classList.toggle("fluent-en", replaced)
    if (replaced) span.title = span.dataset.original
    else span.removeAttribute("title")
  }

  async function applyEnglish() {
    const wanted = [...spansByLemma.keys()].filter((l) => (statusOf.get(l) ?? STATUS.UNKNOWN) === STATUS.UNKNOWN && !glossOf.has(l)).slice(0, Math.max(0, MAX_ENGLISH_LOOKUPS - glossOf.size))
    await mapLimit(wanted, 4, async (lemma) => {
      const span = [...spansByLemma.get(lemma)][0]
      const result = await send(MSG.LOOKUP, { language, token: { text: span?.dataset.original || lemma, lemma, reading: span?.dataset.reading || null } }).catch(() => null)
      glossOf.set(lemma, result?.glosses?.length ? shortGloss(result.glosses) : null)
      for (const s of spansByLemma.get(lemma)) if (s.isConnected) renderSpan(s)
    })
  }

  function rerenderAll() {
    for (const spans of spansByLemma.values()) for (const s of spans) if (s.isConnected) renderSpan(s)
  }

  // ---------- stats ----------
  const stats = () => measureDifficulty(seen, (l) => statusOf.get(l) ?? STATUS.UNKNOWN)
  function reportStats() {
    const { knownRatio, totalWords } = stats()
    send(MSG.BADGE, { knownRatio, totalWords }).catch(() => { /* badge is best-effort */ })
  }

  // ---------- word card ----------
  function sentenceAround(span) {
    const block = span.closest("p, li, h1, h2, h3, h4, h5, h6, td, blockquote, div") || span.parentElement
    const text = (block?.innerText || span.textContent).replace(/\s+/g, " ").trim()
    const original = span.dataset.original
    const at = text.indexOf(span.textContent)
    if (at === -1) return text.slice(0, 200)
    const before = text.slice(0, at).split(/(?<=[。．！？.!?])/).pop()
    const after = text.slice(at + span.textContent.length).split(/(?<=[。．！？.!?])/)[0]
    return `${before}${original}${after}`.trim().slice(0, 300)
  }

  async function openCard(span) {
    const lemma = span.dataset.lemma
    const state = { text: span.dataset.original, lemma, reading: span.dataset.reading || null, status: statusOf.get(lemma) ?? STATUS.UNKNOWN, loading: true, online: true, span, sentence: sentenceAround(span) }
    card.show(span, state)
    const [result, s] = await Promise.all([
      send(MSG.LOOKUP, { language, token: { text: state.text, lemma, reading: state.reading } }).catch(() => null),
      send(MSG.SETTINGS).catch(() => settings),
    ])
    if (card.state?.lemma === lemma) card.update({ lookup: result, loading: false, online: s.online, onlineAsk: Boolean(s.onlineAsk), consentNote: null, hasPack: Boolean(s.pack), aiEnabled: Boolean(s.ai?.enabled), reading: state.reading || result?.reading || null })
  }

  async function onlineConsent(allow) {
    const span = card.state?.span
    const { opened } = await send(MSG.ONLINE_CONSENT, { allow }).catch(() => ({ opened: false }))
    if (opened) return card.update({ consentNote: "Finish in the Kató settings tab that just opened: choose Allow online lookup there, then click the word again." })
    if (span) openCard(span) // look the word up again with the new choice
  }

  // ---------- optional AI ----------
  async function explain(state) {
    card.update({ ai: { loading: true } })
    const reply = await send(MSG.AI_RUN, { task: "explain", sentence: state.sentence, word: state.text }).then((text) => ({ text }), (e) => ({ error: e.message }))
    if (card.state?.lemma === state.lemma) card.update({ ai: reply })
  }

  const panel = createNotePanel(language)
  async function rewriteSelection() {
    const sel = window.getSelection()
    const text = sel?.toString().trim()
    if (!text) return panel.show("Rewrite at my level", "Select some text on the page first, then try again.")
    const rect = sel.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : null
    panel.show("Rewrite at my level", "Thinking… (on-device AI)", rect)
    try {
      panel.show("Rewrite at my level", await send(MSG.AI_RUN, { task: "rewrite", text }), rect, "AI suggestion: may be wrong")
    } catch (e) {
      panel.show("Rewrite at my level", e.message, rect)
    }
  }

  async function saveWord(state) {
    const { saved } = await send(MSG.SAVE_WORD, { language, token: { text: state.text, lemma: state.lemma, reading: state.reading }, lookup: state.lookup, sentence: state.sentence || "" })
    card.update({ saved: true })
    if (saved && (statusOf.get(state.lemma) ?? STATUS.UNKNOWN) === STATUS.UNKNOWN) {
      applyStatus(state.lemma, STATUS.LEARNING_1)
      card.update({ status: STATUS.LEARNING_1 })
      reportStats()
    }
  }

  // inside links, plain click still follows the link; Alt/Option+click opens the card
  document.addEventListener("click", (e) => {
    const span = e.target instanceof Element ? e.target.closest(".fluent-w") : null
    if (!span) {
      if (card.open && !card.contains(e.target)) card.hide()
      return
    }
    if (span.closest("a[href]") && !e.altKey) return
    e.preventDefault()
    e.stopPropagation()
    openCard(span)
  }, true)

  document.addEventListener("mouseover", (e) => {
    hovered = e.target instanceof Element ? e.target.closest(".fluent-w") : null
  })

  const KEY_STATUS = { 1: STATUS.LEARNING_1, 2: STATUS.LEARNING_2, 3: STATUS.LEARNING_3, 4: STATUS.LEARNING_4, k: STATUS.KNOWN, i: STATUS.IGNORED }
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const t = e.target
    if (t instanceof Element && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
    if (e.key === "Escape" && card.open) return card.hide()
    const lemma = card.open ? card.state.lemma : hovered?.dataset.lemma
    if (!lemma) return
    const key = e.key.toLowerCase()
    if (key in KEY_STATUS) {
      e.preventDefault()
      setStatus(lemma, KEY_STATUS[key])
    } else if (key === "s" && card.open) {
      e.preventDefault()
      saveWord(card.state)
    } else if (key === "p" && card.open) {
      e.preventDefault()
      speaker.speak(card.state.text, language)
    }
  }, true)

  // ---------- messages from popup ----------
  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === MSG.PAGE_STATS) {
      sendResponse({ ok: true, data: stats() })
      return false
    }
    if (message?.type === MSG.PAGE_REWRITE) {
      rewriteSelection()
      sendResponse({ ok: true, data: null })
      return false
    }
    if (message?.type === MSG.PAGE_REFRESH) {
      send(MSG.SITE_GET, { origin })
        .then(async (s) => {
          english = Boolean(s?.english)
          rerenderAll()
          if (english) await applyEnglish()
          sendResponse({ ok: true, data: null })
        })
        .catch((err) => sendResponse({ ok: false, error: err.message }))
      return true
    }
    return false
  })

  // ---------- dynamic pages ----------
  let pending = new Set()
  let timer = null
  new MutationObserver((records) => {
    for (const r of records) {
      for (const n of r.addedNodes) {
        if (n.nodeType === Node.TEXT_NODE ? ours.has(n) : n.dataset?.fluentUi || n.classList?.contains("fluent-w")) continue
        pending.add(n)
      }
    }
    if (!pending.size) return
    clearTimeout(timer)
    timer = setTimeout(() => {
      const roots = [...pending].filter((n) => n.isConnected)
      pending = new Set()
      processRoots(roots).catch((e) => console.warn("Kató:", e))
    }, 400)
  }).observe(document.body, { childList: true, subtree: true })

  await processRoots([document.body])
}
