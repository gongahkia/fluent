// word card: shadow-DOM popover so page CSS can't restyle it
import { STATUS } from "@/engine/status.js"

const CSS = `
:host { all: initial; }
.card { position: fixed; z-index: 2147483647; width: 280px; max-width: calc(100vw - 16px); background: #fff; color: #111827; border: 1px solid #e5e7eb;
  border-radius: 10px; box-shadow: 0 10px 30px rgba(0,0,0,.18); font: 14px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; padding: 12px; }
.head { display: flex; align-items: baseline; gap: 8px; }
.word { font-size: 20px; font-weight: 600; }
.reading { color: #6b7280; }
.close { margin-left: auto; border: 0; background: none; font-size: 18px; cursor: pointer; color: #6b7280; }
.lemma { color: #6b7280; font-size: 12px; margin-top: 2px; }
.meaning { margin: 8px 0; min-height: 20px; }
.meaning.muted { color: #6b7280; font-style: italic; }
.source { color: #9ca3af; font-size: 11px; }
.row { display: flex; gap: 4px; flex-wrap: wrap; margin-top: 8px; }
button.s { flex: 1; min-width: 32px; padding: 4px 6px; border: 1px solid #d1d5db; border-radius: 6px; background: #f9fafb; cursor: pointer; font: inherit; font-size: 12px; }
button.s[aria-pressed="true"] { background: #ea580c; border-color: #ea580c; color: #fff; }
button.save { width: 100%; margin-top: 8px; padding: 6px; border: 0; border-radius: 6px; background: #ea580c; color: #fff; cursor: pointer; font: inherit; }
button.save:disabled { background: #fdba74; cursor: default; }
.keys { color: #9ca3af; font-size: 11px; margin-top: 6px; }
button.play { border: 0; background: none; cursor: pointer; font-size: 15px; padding: 0 2px; color: #ea580c; }
button.play:disabled { color: #d1d5db; cursor: default; }
.sentence { margin-top: 6px; font-size: 13px; color: #374151; display: flex; gap: 4px; align-items: flex-start; }
`

const STATUS_BUTTONS = [
  [STATUS.LEARNING_1, "1", "New"], [STATUS.LEARNING_2, "2", "Recognised"], [STATUS.LEARNING_3, "3", "Familiar"], [STATUS.LEARNING_4, "4", "Almost known"],
  [STATUS.KNOWN, "Known", "Known (k)"], [STATUS.IGNORED, "Ignore", "Ignore: names, numbers (i)"],
]

export function createWordCard({ onStatus, onSave, onClose, onSpeak, canSpeak = () => false }) {
  const host = document.createElement("fluent-word-card")
  host.dataset.fluentUi = "1"
  const root = host.attachShadow({ mode: "open" })
  const style = document.createElement("style")
  style.textContent = CSS
  const card = document.createElement("div")
  card.className = "card"
  card.setAttribute("role", "dialog")
  card.setAttribute("aria-label", "Word details")
  card.hidden = true
  root.append(style, card)
  document.documentElement.appendChild(host)
  let current = null

  const el = (tag, cls, text) => {
    const n = document.createElement(tag)
    if (cls) n.className = cls
    if (text != null) n.textContent = text // textContent only: page text never becomes HTML
    return n
  }

  function render() {
    if (!current) return
    const { text, lemma, reading, status, lookup, loading, saved, online, sentence } = current
    const voice = canSpeak()
    const playButton = (what, label) => {
      const b = el("button", "play", "🔊")
      b.setAttribute("aria-label", label)
      b.title = voice ? label : "No voice for this language is installed in your browser or system"
      b.disabled = !voice
      b.onclick = () => onSpeak?.(what)
      return b
    }
    card.replaceChildren()
    const head = el("div", "head")
    head.append(el("span", "word", text))
    if (reading && reading !== text) head.append(el("span", "reading", reading))
    head.append(playButton(text, "Play word (p)"))
    const close = el("button", "close", "×")
    close.setAttribute("aria-label", "Close")
    close.onclick = () => hide()
    head.append(close)
    card.append(head)
    if (lemma && lemma !== text) card.append(el("div", "lemma", `Dictionary form: ${lemma}`))
    const meaning = loading ? el("div", "meaning muted", "Looking up…")
      : lookup?.glosses?.length ? el("div", "meaning", lookup.glosses.slice(0, 3).join("; "))
      : el("div", "meaning muted", online ? "No meaning found." : current.hasPack ? "Not in your dictionary pack; online lookup is off." : "No dictionary pack for this language; online lookup is off.")
    card.append(meaning)
    if (lookup?.formNote) card.append(el("div", "lemma", lookup.formNote)) // e.g. "preterite of comer"
    if (lookup?.source === "online") card.append(el("div", "source", "Machine translation"))
    if (lookup?.source === "dictionary" && lookup.pack) card.append(el("div", "source", lookup.pack))
    if (sentence) {
      const line = el("div", "sentence")
      line.append(playButton(sentence, "Play sentence"), el("span", null, sentence))
      card.append(line)
    }
    const row = el("div", "row")
    for (const [value, label, title] of STATUS_BUTTONS) {
      const b = el("button", "s", label)
      b.title = title
      b.setAttribute("aria-pressed", String(status === value))
      b.onclick = () => onStatus(current.lemma, status === value ? STATUS.UNKNOWN : value) // clicking the active status clears it
      row.append(b)
    }
    card.append(row)
    const save = el("button", "save", saved ? "Saved to your words" : "Save to my words (s)")
    save.disabled = Boolean(saved)
    save.onclick = () => onSave(current)
    card.append(save)
    card.append(el("div", "keys", "Keys: 1–4 learning · k known · i ignore · s save · p play · Esc close"))
  }

  function position(anchor) {
    const r = anchor.getBoundingClientRect()
    card.hidden = false
    const w = card.offsetWidth
    const h = card.offsetHeight
    const left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8)
    const below = r.bottom + 6
    card.style.left = `${left}px`
    card.style.top = `${below + h > window.innerHeight - 8 ? Math.max(8, r.top - h - 6) : below}px`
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
