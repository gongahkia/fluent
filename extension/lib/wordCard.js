// word card: shadow-DOM popover so page CSS can't restyle it; styled like an index card (see marks.js)
import { STATUS } from "@/engine/status.js"
import { CARD_CSS, MARKER_ALPHA } from "./marks"

const SCALE = [ // [status, label, title, swatch]
  [STATUS.UNKNOWN, "New", "New: not learning yet", "var(--blue)"],
  [STATUS.LEARNING_1, "1", "Learning 1: just met (1)", `rgba(var(--marker),${MARKER_ALPHA[1] + 0.3})`],
  [STATUS.LEARNING_2, "2", "Learning 2: recognised (2)", `rgba(var(--marker),${MARKER_ALPHA[2] + 0.3})`],
  [STATUS.LEARNING_3, "3", "Learning 3: familiar (3)", `rgba(var(--marker),${MARKER_ALPHA[3] + 0.3})`],
  [STATUS.LEARNING_4, "4", "Learning 4: almost known (4)", `rgba(var(--marker),${MARKER_ALPHA[4] + 0.3})`],
  [STATUS.KNOWN, "Known", "Known (k)", "var(--ink)"],
]
const KEYS = [["1", "–", "4", " learning"], ["k", " known"], ["i", " ignore"], ["s", " save"], ["p", " play"], ["Esc", " close"]]

const el = (tag, cls, text) => {
  const n = document.createElement(tag)
  if (cls) n.className = cls
  if (text != null) n.textContent = text // textContent only: page text never becomes HTML
  return n
}

function speakerIcon() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg")
  svg.setAttribute("viewBox", "0 0 16 16")
  svg.setAttribute("aria-hidden", "true")
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path")
  path.setAttribute("d", "M2 6h2.5L8 3v10L4.5 10H2zM10.5 5.5a3.5 3.5 0 0 1 0 5M12.5 3.5a6.3 6.3 0 0 1 0 9")
  path.setAttribute("fill", "none")
  path.setAttribute("stroke", "currentColor")
  path.setAttribute("stroke-width", "1.4")
  path.setAttribute("stroke-linecap", "round")
  path.setAttribute("stroke-linejoin", "round")
  svg.append(path)
  return svg
}

function shadowHost(tag) {
  const host = document.createElement(tag)
  host.dataset.fluentUi = "1"
  const root = host.attachShadow({ mode: "open" })
  const style = document.createElement("style")
  style.textContent = CARD_CSS
  const card = el("div", "card")
  card.setAttribute("role", "dialog")
  card.hidden = true
  root.append(style, card)
  document.documentElement.appendChild(host)
  return { host, card }
}

// sentence with the looked-up word marked (first occurrence)
function sentenceNode(sentence, word, language) {
  const p = el("span", null)
  p.lang = language || ""
  const at = word ? sentence.indexOf(word) : -1
  if (at < 0) p.textContent = sentence
  else p.append(sentence.slice(0, at), el("mark", null, word), sentence.slice(at + word.length))
  return p
}

export function createWordCard({ onStatus, onSave, onClose, onSpeak, onExplain, onOnlineConsent, canSpeak = () => false, language = "" }) {
  const { host, card } = shadowHost("fluent-word-card")
  card.setAttribute("aria-label", "Word details")
  let current = null

  function render() {
    if (!current) return
    const { text, lemma, reading, status, lookup, loading, saved, online, sentence } = current
    const voice = canSpeak()
    const playButton = (what, label) => {
      const b = el("button", "play")
      b.append(speakerIcon())
      b.setAttribute("aria-label", label)
      b.title = voice ? label : "No voice for this language is installed in your browser or system"
      b.disabled = !voice
      b.onclick = () => onSpeak?.(what)
      return b
    }
    card.replaceChildren()
    const ribbon = el("span", "ribbon")
    ribbon.dataset.s = String(status)
    ribbon.setAttribute("aria-hidden", "true")
    card.append(ribbon)

    const head = el("div", "head")
    const word = el("span", "word", text)
    word.lang = language
    head.append(word)
    if (reading && reading !== text) {
      const r = el("span", "reading", reading)
      r.lang = language
      head.append(r)
    }
    head.append(playButton(text, "Play word (p)"))
    const close = el("button", "close", "×")
    close.setAttribute("aria-label", "Close")
    close.onclick = () => hide()
    head.append(close)
    card.append(head)

    if (lemma && lemma !== text) {
      const line = el("div", "lemma", "Dictionary form: ")
      const l = el("span", "tl", lemma)
      l.lang = language
      line.append(l)
      card.append(line)
    }
    const meaning = loading ? el("div", "meaning muted", "Looking up…")
      : lookup?.glosses?.length ? el("div", "meaning", lookup.glosses.slice(0, 3).join("; "))
      : el("div", "meaning muted", online ? "No meaning found." : current.hasPack ? "Not in your dictionary pack, and online lookup is off." : "No dictionary pack for this language, and online lookup is off.")
    card.append(meaning)
    if (!loading && !lookup?.glosses?.length && current.onlineAsk) { // first time online lookup would be used: ask, once
      const ask = el("div", "consent")
      ask.append(el("p", "", current.consentNote || "Look this word up online? Kató would send the word to a free translation service (Lingva, MyMemory or LibreTranslate). Nothing else from the page is sent."))
      if (!current.consentNote) {
        const row = el("div", "actions")
        const allow = el("button", "save", "Allow online lookup")
        allow.type = "button"
        allow.onclick = () => onOnlineConsent?.(true)
        const keep = el("button", "quiet", "Keep offline")
        keep.type = "button"
        keep.onclick = () => onOnlineConsent?.(false)
        row.append(allow, keep)
        ask.append(row)
      }
      meaning.replaceWith(ask)
    }
    if (lookup?.formNote) card.append(el("div", "lemma", lookup.formNote)) // e.g. "preterite of comer"
    if (lookup?.source === "online") card.append(el("div", "source", "Machine translation"))
    if (lookup?.source === "dictionary" && lookup.pack) card.append(el("div", "source", `From ${lookup.pack}`))

    if (sentence) {
      const line = el("div", "sentence")
      line.append(sentenceNode(sentence, text, language), playButton(sentence, "Play sentence"))
      card.append(line)
    }

    const scale = el("div", "scale")
    scale.setAttribute("role", "group")
    scale.setAttribute("aria-label", "How well you know this word")
    for (const [value, label, title, swatch] of SCALE) {
      const b = el("button", null, label)
      b.title = title
      b.style.setProperty("--sw", swatch)
      b.setAttribute("aria-pressed", String(status === value))
      b.onclick = () => onStatus(current.lemma, value)
      scale.append(b)
    }
    card.append(scale)

    if (current.aiEnabled && sentence) {
      const ai = current.ai
      if (!ai) {
        const b = el("button", "ai", "Explain this sentence (AI)")
        b.onclick = () => onExplain?.(current)
        card.append(b)
      } else card.append(el("div", ai.error ? "ai-out muted" : "ai-out", ai.loading ? "Thinking… (on-device AI)" : ai.error || ai.text)) // model output as text only
      if (ai?.text) card.append(el("div", "source", "AI suggestion: may be wrong"))
    }

    const actions = el("div", "actions")
    const save = el("button", "save", saved ? "Saved to your words" : "Save to my words")
    save.disabled = Boolean(saved)
    save.onclick = () => onSave(current)
    const ignore = el("button", "quiet", status === STATUS.IGNORED ? "Ignored" : "Ignore")
    ignore.title = "Ignore names, numbers and other words you won't learn (i)"
    ignore.setAttribute("aria-pressed", String(status === STATUS.IGNORED))
    ignore.onclick = () => onStatus(current.lemma, status === STATUS.IGNORED ? STATUS.UNKNOWN : STATUS.IGNORED)
    actions.append(save, ignore)
    card.append(actions)

    const keys = el("div", "keys")
    KEYS.forEach((k, i) => {
      if (i) keys.append(", ")
      for (const part of k) keys.append(part.startsWith(" ") || part === "–" ? part : el("kbd", null, part))
    })
    card.append(keys)
  }

  function position(anchor) {
    const r = anchor.getBoundingClientRect()
    card.hidden = false
    const w = card.offsetWidth
    const h = card.offsetHeight
    const left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8)
    const below = r.bottom + 8
    card.style.left = `${left}px`
    card.style.top = `${below + h > window.innerHeight - 8 ? Math.max(8, r.top - h - 8) : below}px`
  }

  function hide() {
    card.hidden = true
    current = null
    onClose?.()
  }

  return {
    show(anchor, state) {
      current = { ...state }
      render()
      position(anchor)
    },
    update(patch) {
      if (!current) return
      current = { ...current, ...patch }
      render()
    },
    hide,
    get open() { return Boolean(current) },
    get state() { return current },
    contains: (node) => host === node || host.contains(node),
  }
}

// floating panel for longer AI output (rewrite at my level)
export function createNotePanel(language = "") {
  const { card } = shadowHost("fluent-note")
  card.classList.add("panel")
  return {
    show(title, text, rect, note) {
      card.setAttribute("aria-label", title)
      const head = el("div", "head")
      const close = el("button", "close", "×")
      close.setAttribute("aria-label", "Close")
      close.onclick = () => { card.hidden = true }
      head.append(el("span", "title", title), close)
      const body = el("div", "body", text) // text only, never HTML
      body.lang = language
      card.replaceChildren(head, body)
      if (note) card.append(el("div", "source", note))
      card.hidden = false
      const top = rect ? rect.bottom + 8 : 16
      card.style.left = `${Math.max(8, Math.min(rect ? rect.left : 16, window.innerWidth - card.offsetWidth - 8))}px`
      card.style.top = `${top + card.offsetHeight > window.innerHeight - 8 ? 16 : top}px`
    },
    hide: () => { card.hidden = true },
  }
}
