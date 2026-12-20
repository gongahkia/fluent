// Chrome offscreen document: runs on-device AI for content scripts (the background service worker has no page for WebGPU or the Prompt API)
import { browser } from "wxt/browser"
import { generate } from "@/services/aiService.js"
import { AI_OFFSCREEN } from "../../lib/messages"

browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== AI_OFFSCREEN) return false
  generate(message.messages, message.options).then((text) => sendResponse({ ok: true, data: text }), (e) => sendResponse({ ok: false, error: e?.message || String(e) }))
  return true
})
