// optional AI help: prompts and parsing only (engines live in src/services/aiService.js); every answer is a suggestion, never stored as fact
export const AI_TASKS = Object.freeze({ EXPLAIN: "explain", REWRITE: "rewrite", CLOZE: "cloze" })
export const LEVEL_WORDS = { 1: "complete beginner", 2: "beginner", 3: "intermediate", 4: "upper intermediate", 5: "advanced" }
const MAX_INPUT = 1200 // characters of page text sent to the model; small models degrade on long input
const clip = (s) => String(s || "").replace(/\s+/g, " ").trim().slice(0, MAX_INPUT)

const SYSTEM = "You are a concise language tutor. Answer in English unless told otherwise. No preamble."

// → [{ role, content }] chat messages for one task
export function buildPrompt(task, { languageName, sentence, word, text, level = 3, knownWords = [] } = {}) {
  const lvl = LEVEL_WORDS[level] || LEVEL_WORDS[3]
  if (task === AI_TASKS.EXPLAIN) {
    return [{ role: "system", content: SYSTEM }, { role: "user", content: `${languageName} sentence: "${clip(sentence)}"\nFocus word: "${clip(word)}"\nFor a ${lvl} learner: give a natural English translation, then explain the grammar of the focus word in this sentence in at most 4 short bullet points.` }]
  }
  if (task === AI_TASKS.REWRITE) {
    const known = knownWords.slice(0, 80).join(", ")
    return [{ role: "system", content: `${SYSTEM} When rewriting, reply only with the rewritten ${languageName} text.` }, { role: "user", content: `Rewrite this ${languageName} text for a ${lvl} learner. Keep the meaning; use short sentences and common words${known ? `, preferring these words the learner knows: ${known}` : ""}. Write it in ${languageName}.\n\n${clip(text)}` }]
  }
  if (task === AI_TASKS.CLOZE) {
    return [{ role: "system", content: `${SYSTEM} Reply with JSON only.` }, { role: "user", content: `Write one new, simple ${languageName} sentence for a ${lvl} learner that uses the word "${clip(word)}". Reply as JSON: {"sentence": "<the sentence>", "translation": "<English translation>"}` }]
  }
  throw new Error(`Unknown AI task: ${task}`)
}

// cloze: pull {sentence, translation} out of a model reply (tolerates code fences and chatter), then blank the word
export function parseCloze(reply, word) {
  const m = String(reply || "").match(/\{[\s\S]*\}/)
  if (!m) return null
  let data
  try {
    data = JSON.parse(m[0])
  } catch {
    return null
  }
  const sentence = typeof data.sentence === "string" ? data.sentence.trim() : ""
  const at = sentence.indexOf(word)
  if (!sentence || !word || at < 0) return null // a sentence without the word is useless as a cloze
  return { sentence, translation: typeof data.translation === "string" ? data.translation.trim() : "", before: sentence.slice(0, at), answer: word, after: sentence.slice(at + word.length) }
}

// plain text out of a model reply: drop code fences and wrapping quotes
export function cleanReply(reply) {
  return String(reply || "").replace(/^```\w*\n?|```$/g, "").trim().replace(/^"([\s\S]*)"$/, "$1").trim()
}

export const WEBLLM_MODELS = [
  { id: "Qwen2.5-1.5B-Instruct-q4f16_1-MLC", label: "Qwen 2.5 1.5B (about 1 GB download; better answers)" },
  { id: "Qwen2.5-0.5B-Instruct-q4f16_1-MLC", label: "Qwen 2.5 0.5B (about 400 MB; faster, weaker)" },
]
