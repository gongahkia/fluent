// Kató's visual language for other people's pages: marks a reader would make, not blocks over the text
// new words: dotted blue ink underline · learning 1–4: highlighter stroke that fades as the word settles · known: unmarked
export const INK = { ink: "#1B2233", ink2: "#4B5468", rule: "#DCE0E7", paper: "#FFFFFF", paper2: "#F5F6F8", ribbon: "#FF5017", ribbonDeep: "#C93A0B", ribbonText: "#B8360A", marker: "255,150,80", blue: "#2E55D6" }
export const MARKER_ALPHA = [0, 0.55, 0.4, 0.26, 0.14] // index = learning level 1–4
export const SERIF = '"Noto Serif CJK JP", "Noto Serif JP", "Source Han Serif", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif", "Iowan Old Style", Georgia, serif' // target-language text
export const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' // interface text on pages (no font downloads into other sites)

const stroke = (a) => `linear-gradient(transparent 58%, rgba(${INK.marker},${a}) 58%, rgba(${INK.marker},${a}) 92%, transparent 92%)`

export const PAGE_CSS = `
.fluent-w { cursor: pointer; border-radius: 1px; }
.fluent-w[data-s="0"] { text-decoration: underline dotted ${INK.blue}; text-decoration-thickness: 2px; text-underline-offset: .22em; }
.fluent-w[data-s="1"] { background-image: ${stroke(MARKER_ALPHA[1])}; }
.fluent-w[data-s="2"] { background-image: ${stroke(MARKER_ALPHA[2])}; }
.fluent-w[data-s="3"] { background-image: ${stroke(MARKER_ALPHA[3])}; }
.fluent-w[data-s="4"] { background-image: ${stroke(MARKER_ALPHA[4])}; }
.fluent-w:hover { text-decoration: underline solid ${INK.ribbon}; text-decoration-thickness: 2px; text-underline-offset: .22em; }
.fluent-w.fluent-en { font-style: italic; color: ${INK.blue}; margin: 0 .12em; text-decoration: none; }
.fluent-swap { cursor: pointer; font-family: ${SERIF}; text-decoration: underline solid ${INK.ribbon}; text-decoration-thickness: 2px; text-underline-offset: .22em; }
.fluent-swap.fluent-revealed { font-family: inherit; text-decoration-style: dotted; }
@media (prefers-color-scheme: dark) {
  .fluent-w[data-s="0"] { text-decoration-color: #8FA8FF; }
  .fluent-w.fluent-en { color: #8FA8FF; }
}
@media (prefers-reduced-motion: no-preference) { .fluent-w { transition: background-color .15s; } }
`

// shared by the word card and the rewrite panel (shadow DOM: page CSS can't reach in, ours can't leak out)
export const CARD_CSS = `
:host { all: initial; --ink: ${INK.ink}; --ink2: ${INK.ink2}; --rule: ${INK.rule}; --paper: ${INK.paper}; --paper2: ${INK.paper2}; --ribbon: ${INK.ribbon}; --ribbon-deep: ${INK.ribbonDeep}; --ribbon-text: ${INK.ribbonText}; --blue: ${INK.blue}; --marker: ${INK.marker}; }
@media (prefers-color-scheme: dark) { :host { --ink: #E8EBF2; --ink2: #A9B1C2; --rule: #2E3647; --paper: #171C27; --paper2: #1F2533; --ribbon-text: #FF8A5C; --blue: #8FA8FF; } }
.card { position: fixed; z-index: 2147483647; box-sizing: border-box; width: 304px; max-width: calc(100vw - 16px); padding: 16px 16px 12px; background: var(--paper); color: var(--ink);
  border: 1px solid var(--rule); border-radius: 4px; box-shadow: 0 1px 0 var(--rule), 0 12px 32px rgba(27,34,51,.16); font: 14px/1.45 ${SANS}; }
.card[hidden] { display: none; }
.ribbon { position: absolute; top: -1px; right: 44px; width: 12px; height: 22px; background: var(--rule); clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 74%, 0 100%); }
.ribbon[data-s="0"] { background: var(--blue); }
.ribbon[data-s="1"], .ribbon[data-s="2"], .ribbon[data-s="3"], .ribbon[data-s="4"] { background: rgb(var(--marker)); }
.ribbon[data-s="2"] { opacity: .75; } .ribbon[data-s="3"] { opacity: .55; } .ribbon[data-s="4"] { opacity: .38; }
.ribbon[data-s="5"] { background: var(--ink); }
.head { display: flex; align-items: baseline; gap: 10px; padding-right: 4px; }
.word { font: 500 30px/1.15 ${SERIF}; letter-spacing: .01em; }
.reading { color: var(--ink2); font: 14px/1 ${SERIF}; }
.lemma { color: var(--ink2); font-size: 12.5px; margin-top: 4px; }
.lemma .tl { font-family: ${SERIF}; }
.meaning { margin: 10px 0 2px; font-size: 15.5px; min-height: 22px; }
.meaning.muted { color: var(--ink2); font-size: 13.5px; }
.source { color: var(--ink2); font-size: 11.5px; margin-top: 2px; }
.sentence { display: flex; gap: 6px; align-items: flex-start; margin-top: 12px; padding: 2px 0 2px 10px; border-left: 2px solid rgba(var(--marker), .9); font: 14.5px/1.6 ${SERIF}; color: var(--ink); }
.sentence mark { background: rgba(var(--marker), .45); color: inherit; border-radius: 1px; }
.scale { display: grid; grid-template-columns: 1.3fr repeat(4, 1fr) 1.5fr; margin-top: 14px; border: 1px solid var(--rule); border-radius: 3px; overflow: hidden; }
.scale button { position: relative; padding: 7px 0 9px; border: 0; border-left: 1px solid var(--rule); background: var(--paper); color: var(--ink2); font: 12.5px/1 ${SANS}; cursor: pointer; }
.scale button:first-child { border-left: 0; }
.scale button::after { content: ""; position: absolute; left: 6px; right: 6px; bottom: 3px; height: 3px; border-radius: 2px; background: var(--sw, transparent); }
.scale button[aria-pressed="true"] { background: var(--paper2); color: var(--ink); font-weight: 700; box-shadow: inset 0 -2px 0 var(--ink); }
.scale button:hover { color: var(--ink); background: var(--paper2); }
.actions { display: flex; align-items: center; gap: 12px; margin-top: 12px; }
.consent { margin: 10px 0 2px; padding: 10px 12px; border: 1px dashed var(--rule); border-radius: 4px; font-size: 13.5px; color: var(--ink2); }
.consent p { margin: 0; }
.consent .actions { margin-top: 10px; }
button.save { flex: 1; padding: 8px 12px; border: 0; border-radius: 3px; background: var(--ribbon-deep); color: #fff; font: 600 14px/1.2 ${SANS}; cursor: pointer; }
button.save:hover { filter: brightness(.94); }
button.save:disabled { background: transparent; color: var(--ink2); box-shadow: inset 0 0 0 1px var(--rule); cursor: default; filter: none; }
button.quiet { border: 0; background: none; padding: 4px 2px; color: var(--ink2); font: 13px/1.2 ${SANS}; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; text-decoration-color: var(--rule); }
button.quiet:hover, button.quiet[aria-pressed="true"] { color: var(--ink); text-decoration-color: currentColor; }
button.ai { display: block; width: 100%; margin-top: 12px; padding: 7px; border: 1px dashed var(--rule); border-radius: 3px; background: none; color: var(--ribbon-text); font: 13px/1.2 ${SANS}; cursor: pointer; text-align: left; }
button.ai:hover { border-style: solid; }
.ai-out { margin-top: 12px; padding: 8px 10px; background: var(--paper2); border-radius: 3px; font-size: 13px; white-space: pre-wrap; max-height: 200px; overflow: auto; }
.ai-out.muted { color: var(--ink2); }
.keys { color: var(--ink2); font-size: 11.5px; margin-top: 10px; line-height: 1.7; }
kbd { font: 600 11px/1 ${SANS}; padding: 1px 4px; border: 1px solid var(--rule); border-bottom-width: 2px; border-radius: 3px; color: var(--ink); background: var(--paper); }
.close { margin-left: auto; align-self: flex-start; width: 26px; height: 26px; border: 0; border-radius: 3px; background: none; font: 20px/1 ${SANS}; cursor: pointer; color: var(--ink2); }
.close:hover { background: var(--paper2); color: var(--ink); }
button.play { align-self: center; display: inline-flex; padding: 3px; border: 0; border-radius: 3px; background: none; cursor: pointer; color: var(--ribbon-text); }
button.play:hover { background: var(--paper2); }
button.play:disabled { color: var(--rule); cursor: default; background: none; }
button.play svg { width: 16px; height: 16px; }
button:focus-visible { outline: 2px solid var(--blue); outline-offset: 2px; }
.panel { width: min(440px, calc(100vw - 16px)); }
.panel .title { font: 600 14px/1.3 ${SANS}; }
.panel .body { margin-top: 10px; font: 16px/1.7 ${SERIF}; white-space: pre-wrap; max-height: 50vh; overflow: auto; }
`
