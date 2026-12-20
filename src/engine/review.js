// spaced repetition on FSRS (ts-fsrs); progress is stored as plain JSON (ISO dates) so backups round-trip
import { createEmptyCard, fsrs, generatorParameters, Rating, State } from "ts-fsrs"

export { Rating, State }
export const RATINGS = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy]
const DAY_MS = 86_400_000

let scheduler = fsrs(generatorParameters({ enable_fuzz: true }))
export const configureScheduler = (params) => { scheduler = fsrs(generatorParameters(params)) } // tests turn fuzz off

const toIso = (d) => (d instanceof Date ? d.toISOString() : d ?? null)
const toDate = (v) => (v instanceof Date ? v : v ? new Date(v) : undefined)

function serialize(card) {
  return { ...card, due: toIso(card.due), last_review: toIso(card.last_review) }
}
function revive(stored) {
  return { ...stored, due: toDate(stored.due), last_review: toDate(stored.last_review) }
}

// FSRS card for a progress record; converts old SM-2 records ({ interval, easeFactor, repetitions, nextReview, lastReviewed })
export function cardFromProgress(progress, now = new Date()) {
  if (progress?.fsrs) return revive(progress.fsrs)
  if (!progress || !progress.repetitions) return createEmptyCard(now)
  const interval = Math.max(0.5, Number(progress.interval) || 0.5)
  const ease = Number(progress.easeFactor) || 2.5
  return {
    ...createEmptyCard(now),
    state: State.Review,
    stability: interval, // [Inference] at ~90% retention FSRS stability is close to the interval just scheduled
    difficulty: Math.min(10, Math.max(1, 13.88 - 3.75 * ease)), // ease 1.3→9, 2.5→4.5, 3.0→2.6
    reps: progress.repetitions,
    lapses: 0,
    scheduled_days: Math.round(interval),
    due: toDate(progress.nextReview) || now,
    last_review: toDate(progress.lastReviewed) || new Date(now.getTime() - interval * DAY_MS),
  }
}

// progress record shape kept by the app: fsrs state plus the fields older UI code filters on
function toProgress(card, extra = {}) {
  return {
    ...extra,
    fsrs: serialize(card),
    nextReview: toIso(card.due),
    lastReviewed: toIso(card.last_review),
    interval: card.scheduled_days,
    repetitions: card.reps,
    lapses: card.lapses,
    state: card.state,
  }
}

export function reviewCard(progress, rating, now = new Date()) {
  if (!RATINGS.includes(rating)) throw new Error(`Invalid rating ${rating}`)
  const { card, log } = scheduler.next(cardFromProgress(progress, now), now, rating)
  return { progress: toProgress(card), log: { ...log, due: toIso(log.due), review: toIso(log.review), last_review: toIso(log.last_review) } }
}

// what each button would schedule, for labels like "Good · 3d"
export function previewIntervals(progress, now = new Date()) {
  const preview = scheduler.repeat(cardFromProgress(progress, now), now)
  return Object.fromEntries(RATINGS.map((r) => [r, preview[r].card.due.getTime() - now.getTime()]))
}

export function formatInterval(ms) {
  const min = Math.max(1, Math.round(ms / 60_000))
  if (min < 60) return `${min}m`
  const h = Math.round(min / 60)
  if (h < 24) return `${h}h`
  const d = Math.round(ms / DAY_MS)
  if (d < 30) return `${d}d`
  const mo = Math.round(d / 30)
  return mo < 12 ? `${mo}mo` : `${(d / 365).toFixed(1)}y`
}

export const isNew = (progress) => cardFromProgress(progress).state === State.New
export const isDue = (progress, now = new Date()) => !isNew(progress) && cardFromProgress(progress, now).due <= now
export const isMature = (progress) => !isNew(progress) && (cardFromProgress(progress).stability ?? 0) >= 21 // ≥3 weeks, matches the old "mastered" cut-off

// split a saved sentence around the first form of the word found in it, for highlighting on the card front
export function sentenceParts(sentence, forms = []) {
  const text = String(sentence || "")
  for (const form of forms.filter(Boolean)) {
    const i = text.indexOf(form)
    if (i >= 0) return [{ text: text.slice(0, i), match: false }, { text: form, match: true }, { text: text.slice(i + form.length), match: false }].filter((p) => p.text)
  }
  return text ? [{ text, match: false }] : []
}
