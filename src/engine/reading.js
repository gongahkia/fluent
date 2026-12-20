// suggested reading: closest to the learner's level first, then slightly harder before easier (i+1)
export function suggestReading(list = [], level = 3, limit = 3) {
  const lv = Number(level) || 3
  return [...list]
    .filter((r) => r?.url && /^https:\/\//.test(r.url))
    .sort((a, b) => Math.abs(a.level - lv) - Math.abs(b.level - lv) || b.level - a.level)
    .slice(0, limit)
}
