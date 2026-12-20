import { Sparkles } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { WEBLLM_MODELS } from "@/engine/ai.js"
import { aiStatus, loadWebLLM, prepareBuiltin } from "@/services/aiService"

const BUILTIN_TEXT = {
  available: "Ready: your browser's built-in model is installed.",
  downloadable: "Your browser can download its built-in model (about 2 GB, once).",
  downloading: "Your browser is downloading its built-in model…",
  unavailable: "Not available in this browser or on this device.",
}

// optional on-device AI: off by default; nothing is sent to a server, but models are large downloads
const AiTab = ({ formData, handleInputChange }) => {
  const [status, setStatus] = useState(null)
  const [progress, setProgress] = useState(null)
  const [message, setMessage] = useState(null)
  const refresh = useCallback(async () => setStatus(await aiStatus(formData.aiModel)), [formData.aiModel])
  useEffect(() => { refresh() }, [refresh])

  const run = async (label, fn) => {
    setMessage(null)
    setProgress({ label, value: 0 })
    try {
      await fn((value, text) => setProgress({ label, value, text }))
      setMessage({ text: "Done. AI help is ready once it is turned on and settings are saved." })
    } catch (e) {
      setMessage({ error: true, text: `Could not set up: ${e.message}` })
    }
    setProgress(null)
    refresh()
  }

  const webllmOk = status?.webgpu
  return (
    <div className="space-y-5" data-testid="ai">
      <p className="text-sm text-gray-600">
        Optional help from a language model that runs on your device: explain a sentence from the word card, rewrite selected text at your level (toolbar popup), and new example sentences on flashcards. Answers can be wrong. Off unless you turn it on; in the extension it needs Chrome.
      </p>

      <label className="flex items-center gap-3 text-sm font-medium text-gray-700">
        <input type="checkbox" name="aiEnabled" checked={Boolean(formData.aiEnabled)} onChange={handleInputChange} className="h-4 w-4" />
        Turn on AI help
      </label>

      <label className="block text-sm font-medium text-gray-700">
        <span className="block mb-2">Engine</span>
        <select name="aiEngine" value={formData.aiEngine} onChange={handleInputChange} className="w-full px-3 py-2 border border-gray-300 rounded-lg">
          <option value="auto">Automatic: browser's built-in model, otherwise the downloaded open model</option>
          <option value="builtin">Browser's built-in model only</option>
          <option value="webllm">Downloaded open model only (WebLLM)</option>
        </select>
      </label>

      <section className="rounded-lg border border-gray-200 p-3 text-sm space-y-2">
        <h4 className="font-medium flex items-center gap-2"><Sparkles className="w-4 h-4 text-orange-600" /> Browser's built-in model</h4>
        <p className="text-gray-600">{status ? BUILTIN_TEXT[status.builtin] || status.builtin : "Checking…"}</p>
        {status?.builtin === "downloadable" && (
          <button type="button" disabled={Boolean(progress)} onClick={() => run("Downloading built-in model", (p) => prepareBuiltin((v) => p(v)))} className="px-3 py-1.5 rounded-lg bg-orange-600 text-white disabled:opacity-50">
            Download built-in model
          </button>
        )}
      </section>

      <section className="rounded-lg border border-gray-200 p-3 text-sm space-y-2">
        <h4 className="font-medium flex items-center gap-2"><Sparkles className="w-4 h-4 text-orange-600" /> Open model (WebLLM)</h4>
        {!status ? <p className="text-gray-600">Checking…</p> : !webllmOk ? <p className="text-gray-600">Needs WebGPU, which this browser does not offer.</p> : (
          <>
            <label className="block">
              <span className="block mb-1 text-gray-700">Model</span>
              <select name="aiModel" value={formData.aiModel} onChange={handleInputChange} className="w-full px-3 py-2 border border-gray-300 rounded-lg">
                {WEBLLM_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </label>
            <p className="text-gray-600">{status.webllmCached ? "Downloaded and ready." : "Downloads from Hugging Face the first time, then works offline."}</p>
            {!status.webllmCached && (
              <button type="button" disabled={Boolean(progress)} onClick={() => run("Downloading open model", (p) => loadWebLLM(formData.aiModel, p))} className="px-3 py-1.5 rounded-lg bg-orange-600 text-white disabled:opacity-50">
                Download model
              </button>
            )}
          </>
        )}
      </section>

      {progress && <output className="block text-sm text-gray-700">{progress.label}… {Math.round((progress.value || 0) * 100)}% {progress.text ? `· ${progress.text}` : ""}</output>}
      {message && <output className={`block text-sm ${message.error ? "text-red-600" : "text-green-700"}`}>{message.text}</output>}
    </div>
  )
}

export default AiTab
