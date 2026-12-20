// optional on-device AI for document contexts (options page, offscreen document, web app): the browser's built-in model first, WebLLM second
import { WEBLLM_MODELS } from "@/engine/ai.js"

const FAKE = typeof __FLUENT_FAKE_AI__ !== "undefined" && __FLUENT_FAKE_AI__ // e2e builds: canned answers, no model download
const builtinApi = () => globalThis.LanguageModel // Chrome's Prompt API (Gemini Nano); absent in other browsers
export const hasWebGPU = () => Boolean(globalThis.navigator?.gpu)

// → { builtin: "available"|"downloadable"|"downloading"|"unavailable", webgpu: bool, webllmCached: bool }
export async function aiStatus(modelId = WEBLLM_MODELS[0].id) {
  if (FAKE) return { builtin: "available", webgpu: false, webllmCached: false }
  let builtin = "unavailable"
  try {
    if (builtinApi()) builtin = await builtinApi().availability()
  } catch {
    builtin = "unavailable"
  }
  let webllmCached = false
  let webgpu = hasWebGPU()
  if (webgpu) {
    try {
      const w = await import("@mlc-ai/web-llm")
      if (w.unavailable) webgpu = false // build without WebLLM (Firefox extension)
      else webllmCached = await w.hasModelInCache(modelId)
    } catch {
      webllmCached = false
    }
  }
  return { builtin, webgpu, webllmCached }
}

// built-in model: create() downloads it when needed, so call this from a click (Chrome wants a user gesture for the download)
export async function prepareBuiltin(onProgress) {
  const session = await builtinApi().create({ monitor: (m) => m.addEventListener("downloadprogress", (e) => onProgress?.(e.loaded)) })
  session.destroy?.()
}

let webllm = null // { modelId, engine } kept for the life of this document
export async function loadWebLLM(modelId = WEBLLM_MODELS[0].id, onProgress) {
  if (webllm?.modelId === modelId) return webllm.engine
  const { CreateWebWorkerMLCEngine } = await import("@mlc-ai/web-llm")
  const { default: AiWorker } = await import("./aiWorker.js?worker") // Vite bundles the worker; keeps the page responsive while the model runs
  const worker = new AiWorker()
  const engine = await CreateWebWorkerMLCEngine(worker, modelId, { initProgressCallback: (p) => onProgress?.(p.progress, p.text) })
  webllm = { modelId, engine }
  return engine
}

// one-shot chat completion with whichever engine is ready; throws when none is
export async function generate(messages, { engine = "auto", modelId } = {}) {
  if (FAKE) return fakeReply(messages)
  const status = engine === "webllm" ? { builtin: "unavailable" } : await aiStatus(modelId)
  if (status.builtin === "available") {
    const [system, ...rest] = messages
    const session = await builtinApi().create({ initialPrompts: [system] })
    try {
      return await session.prompt(rest.map((m) => m.content).join("\n\n"))
    } finally {
      session.destroy?.()
    }
  }
  if (engine !== "builtin" && hasWebGPU()) {
    const e = await loadWebLLM(modelId)
    const reply = await e.chat.completions.create({ messages, temperature: 0.3, max_tokens: 400 })
    return reply.choices?.[0]?.message?.content || ""
  }
  throw new Error("No on-device AI is ready. Set it up in Settings → AI.")
}

function fakeReply(messages) {
  const ask = messages.at(-1).content
  if (ask.includes("Reply as JSON")) {
    const word = ask.match(/uses the word "([^"]+)"/)?.[1] || ""
    return `\`\`\`json\n{"sentence": "今日は${word}を読みます。", "translation": "Today I read a ${word}."}\n\`\`\``
  }
  if (ask.startsWith("Rewrite")) return `"[rewritten] ${ask.split("\n\n").at(-1).slice(0, 20)}"`
  return `[explained] ${ask.match(/sentence: "([^"]*)"/)?.[1] || ""}`
}
