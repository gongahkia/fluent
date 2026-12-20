// immersion mode (Toucan-style): on English pages, swap in target-language words the learner is learning
import { browser } from "wxt/browser"
import { DENSITY, planSwaps } from "@/engine/immersion.js"
import { MSG, send } from "./messages"
import { SKIP_TAGS } from "./pageText"

const STYLE = `
.fluent-swap { cursor: pointer; color: #c2410c; border-bottom: 1px dotted #ea580c; }
.fluent-swap.fluent-revealed { color: inherit; border-bottom-style: solid; }
`

export async function startImmersion({ site }) {
  const entries = await send(MSG.SWAP_WORDS)
  const map = new Map(entries.map((e) => [e.english, e]))
  const gap = DENSITY[site.density] ?? DENSITY.medium
  const segmenter = new Intl.Segmenter("en", { granularity: "word" })
  const used = new Map()
  const ours = new WeakSet()
  let sinceLast = Number.POSITIVE_INFINITY
  let swaps = 0

  const style = document.createElement("style")
  style.dataset.fluentUi = "1"
  style.textContent = STYLE
  document.documentElement.appendChild(style)

  const report = () => send(MSG.BADGE, { text: swaps ? String(swaps) : "" }).catch(() => { /* badge is best-effort */ })

  function accept(node) {
    if (ours.has(node) || !node.nodeValue?.trim()) return false
    for (let el = node.parentElement; el; el = el.parentElement) {
      if (SKIP_TAGS.has(el.tagName) || el.isContentEditable || el.dataset?.fluentUi || el.classList?.contains("fluent-swap")) return false
    }
    return true
  }

  function process(root) {
    if (!map.size) return
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (accept(n) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) })
    const nodes = []
    while (walker.nextNode()) nodes.push(walker.currentNode)
    for (const node of nodes) {
      ours.add(node)
      const text = node.nodeValue
      const tokens = [...segmenter.segment(text)].map((s) => ({ text: s.segment, start: s.index, isWord: Boolean(s.isWordLike) }))
      const plan = planSwaps(tokens, map, { gap, used, sinceLast })
      sinceLast = plan.sinceLast
      if (!plan.picks.length) continue
      const frag = document.createDocumentFragment()
      let at = 0
      for (const { index, entry } of plan.picks) {
        const t = tokens[index]
        if (t.start > at) frag.append(text.slice(at, t.start))
        const span = document.createElement("span")
        span.className = "fluent-swap"
        span.textContent = entry.word // page text never becomes HTML
        span.dataset.english = t.text
        span.title = `${t.text}${entry.reading && entry.reading !== entry.word ? ` · ${entry.reading}` : ""} (click to show)`
        frag.append(span)
        at = t.start + t.text.length
        swaps++
      }
      if (at < text.length) frag.append(text.slice(at))
      for (const n of frag.childNodes) if (n.nodeType === Node.TEXT_NODE) ours.add(n)
      node.replaceWith(frag)
    }
  }

  // click a swapped word to see the English it replaced (and back)
  document.addEventListener("click", (e) => {
    const span = e.target instanceof Element ? e.target.closest(".fluent-swap") : null
    if (!span || (span.closest("a[href]") && !e.altKey)) return
    e.preventDefault()
    e.stopPropagation()
    const revealed = span.classList.toggle("fluent-revealed")
    const english = span.dataset.english
    span.dataset.english = span.textContent
    span.textContent = english
    span.setAttribute("aria-label", revealed ? "Show the target-language word" : "Show the English word")
  }, true)

  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === MSG.PAGE_STATS) {
      sendResponse({ ok: true, data: { mode: "immersion", swaps, available: map.size } })
      return false
    }
    if (message?.type === MSG.PAGE_REFRESH) {
      sendResponse({ ok: true, data: null })
      location.reload() // mode or density changed
      return false
    }
    return false
  })

  let timer = null
  const pending = new Set()
  new MutationObserver((records) => {
    for (const r of records) for (const n of r.addedNodes) if (!(n.nodeType === Node.TEXT_NODE && ours.has(n)) && !n.dataset?.fluentUi) pending.add(n)
    if (!pending.size) return
    clearTimeout(timer)
    timer = setTimeout(() => {
      for (const n of pending) if (n.isConnected) process(n)
      pending.clear()
      report()
    }, 400)
  }).observe(document.body, { childList: true, subtree: true })

  process(document.body)
  report()
}
