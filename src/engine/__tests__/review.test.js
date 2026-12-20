import test from "node:test"
import assert from "node:assert/strict"
import { configureScheduler, cardFromProgress, formatInterval, isDue, isMature, isNew, previewIntervals, Rating, reviewCard, sentenceParts, State } from "../review.js"

configureScheduler({ enable_fuzz: false })
const NOW = new Date("2026-12-20T00:00:00Z")
const day = (n) => new Date(NOW.getTime() + n * 86_400_000)

test("new card: Good stays in learning, Easy graduates; progress is JSON-safe", () => {
  assert.equal(isNew(undefined), true)
  const good = reviewCard({}, Rating.Good, NOW).progress
  assert.equal(good.state, State.Learning)
  assert.equal(isNew(good), false)
  const easy = reviewCard({}, Rating.Easy, NOW).progress
  assert.equal(easy.state, State.Review)
  assert.ok(easy.interval >= 1)
  assert.deepEqual(JSON.parse(JSON.stringify(easy)), easy, "plain JSON, survives IndexedDB and backups")
  assert.equal(typeof easy.fsrs.due, "string")
})

test("progress round-trips through reviews and Again counts a lapse", () => {
  let p = reviewCard({}, Rating.Easy, NOW).progress
  p = reviewCard(p, Rating.Good, new Date(p.nextReview)).progress
  assert.equal(p.repetitions, 2)
  const before = p.interval
  const at = new Date(p.nextReview)
  const lapsed = reviewCard(p, Rating.Again, at).progress
  assert.equal(lapsed.lapses, 1)
  assert.equal(lapsed.state, State.Relearning)
  assert.ok(new Date(lapsed.nextReview) - at < before * 86_400_000, "relearning comes back sooner")
})

test("old SM-2 progress converts without resetting", () => {
  const old = { interval: 6, easeFactor: 2.5, repetitions: 2, lastReviewed: day(-6).toISOString(), nextReview: NOW.toISOString() }
  const card = cardFromProgress(old, NOW)
  assert.equal(card.state, State.Review)
  assert.equal(card.stability, 6)
  assert.equal(card.reps, 2)
  assert.equal(card.due.toISOString(), NOW.toISOString(), "keeps its scheduled date")
  assert.equal(isDue(old, NOW), true)
  assert.equal(isDue(old, day(-1)), false)
  const next = reviewCard(old, Rating.Good, NOW).progress
  assert.ok(next.interval > 6, `good after 6 days grows the interval (got ${next.interval})`)
  assert.equal(isMature({ interval: 30, easeFactor: 2.5, repetitions: 4 }), true)
  assert.equal(isMature(old), false)
  assert.equal(isNew({ interval: 0, easeFactor: 2.5, repetitions: 0 }), true, "never-studied SM-2 record is new")
})

test("preview gives increasing intervals for Again < Hard < Good < Easy", () => {
  const p = reviewCard({}, Rating.Easy, NOW).progress
  const iv = previewIntervals(p, new Date(p.nextReview))
  assert.ok(iv[Rating.Again] < iv[Rating.Hard] && iv[Rating.Hard] < iv[Rating.Good] && iv[Rating.Good] < iv[Rating.Easy])
  assert.throws(() => reviewCard({}, 7, NOW), /Invalid rating/)
})

test("formatInterval and sentenceParts", () => {
  assert.equal(formatInterval(60_000), "1m")
  assert.equal(formatInterval(5 * 3_600_000), "5h")
  assert.equal(formatInterval(3 * 86_400_000), "3d")
  assert.equal(formatInterval(90 * 86_400_000), "3mo")
  assert.equal(formatInterval(730 * 86_400_000), "2.0y")
  assert.deepEqual(sentenceParts("雪がふりましたね", ["ふりました", "ふる"]), [{ text: "雪が", match: false }, { text: "ふりました", match: true }, { text: "ね", match: false }])
  assert.deepEqual(sentenceParts("雪がふりましたね", ["", "ふる"]), [{ text: "雪がふりましたね", match: false }])
  assert.deepEqual(sentenceParts("", ["x"]), [])
})
