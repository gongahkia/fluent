// pure helpers for turning page text + tokens into pieces and batching work (unit-tested without a DOM)
export const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT", "OPTION", "CODE", "PRE", "KBD", "SAMP", "SVG", "MATH", "IFRAME", "CANVAS", "TEMPLATE"])

// split text into plain/word pieces that concatenate back to the original text
export function buildPieces(text, tokens) {
  const pieces = []
  let pos = 0
  for (const t of tokens) {
    if (t.start < pos || t.end > text.length || t.end <= t.start) continue // ignore malformed or overlapping tokens
    if (t.start > pos) pieces.push({ kind: "plain", text: text.slice(pos, t.start) })
    const slice = text.slice(t.start, t.end)
    pieces.push(t.isWord && t.lemma ? { kind: "word", text: slice, lemma: t.lemma, reading: t.reading || null } : { kind: "plain", text: slice })
    pos = t.end
  }
  if (pos < text.length) pieces.push({ kind: "plain", text: text.slice(pos) })
  // merge neighbouring plain pieces to keep the DOM small
  return pieces.reduce((out, p) => {
    const last = out[out.length - 1]
    if (p.kind === "plain" && last?.kind === "plain") last.text += p.text
    else out.push({ ...p })
    return out
  }, [])
}

// group items into batches of at most maxChars total (one oversized item gets its own batch)
export function batchByLength(items, getText, maxChars = 4000) {
  const batches = []
  let batch = []
  let size = 0
  for (const item of items) {
    const len = getText(item).length
    if (batch.length && size + len > maxChars) {
      batches.push(batch)
      batch = []
      size = 0
    }
    batch.push(item)
    size += len
  }
  if (batch.length) batches.push(batch)
  return batches
}

// short gloss for inline English: first sense, without parentheticals, capped
export function shortGloss(glosses, max = 28) {
  const first = String(glosses?.[0] || "").replace(/\([^)]*\)/g, "").split(/[;,]/)[0].trim() // drop parentheticals before splitting senses
  return first.length > max ? `${first.slice(0, max - 1)}…` : first
}

// run async fn over items with at most `limit` in flight
export async function mapLimit(items, limit, fn) {
  const results = new Array(items.length)
  let next = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++
      results[i] = await fn(items[i], i)
    }
  })
  await Promise.all(workers)
  return results
}
