import { BookOpen, Trash2, Upload } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"
import { getLanguageById } from "@config/languages"
import { listDictionaryPacks, installDictionaryPack, removeDictionaryPack } from "@/services/localDatabaseService"

// offline dictionary packs (built with tools/build-pack.mjs) and the online lookup setting
const DictionariesTab = ({ formData, handleInputChange }) => {
  const fileRef = useRef(null)
  const [packs, setPacks] = useState([])
  const [progress, setProgress] = useState(null)
  const [message, setMessage] = useState(null)

  const refresh = useCallback(async () => setPacks((await listDictionaryPacks()).data || []), [])
  useEffect(() => { refresh() }, [refresh])

  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    setMessage(null)
    setProgress({ entries: 0 })
    const result = await installDictionaryPack(file.stream(), (p) => setProgress(p))
    setProgress(null)
    if (!result.success) return setMessage({ error: true, text: `Could not install: ${result.error}` })
    setMessage({ text: `Installed ${result.data.source} for ${getLanguageById(result.data.language).name}: ${result.data.entries.toLocaleString()} entries.` })
    refresh()
  }

  const remove = async (language) => {
    await removeDictionaryPack(language)
    refresh()
  }

  return (
    <div className="space-y-5" data-testid="dictionaries">
      <p className="text-sm text-gray-600">
        Dictionary packs give word meanings offline, so looking a word up sends nothing over the network. Build one with <code>tools/build-pack.mjs</code> (see CONTRIBUTING.md) and install the file here. One pack per language; installing another replaces it.
      </p>
      <button type="button" disabled={Boolean(progress)} onClick={() => fileRef.current?.click()} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-orange-600 text-white hover:bg-orange-700 disabled:opacity-50">
        <Upload className="w-4 h-4" /> {progress ? `Installing… ${progress.entries.toLocaleString()} entries` : "Install dictionary pack…"}
      </button>
      <input ref={fileRef} type="file" accept=".gz,.jsonl,.fluentdict" className="hidden" onChange={pick} aria-label="Dictionary pack file" />
      {message && <output className={`block text-sm ${message.error ? "text-red-600" : "text-green-700"}`}>{message.text}</output>}

      <ul className="space-y-3">
        {packs.length === 0 && <li className="text-sm text-gray-500">No dictionary packs installed.</li>}
        {packs.map((p) => (
          <li key={p.language} className="rounded-lg border border-gray-200 p-3 text-sm">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-orange-600" />
              <span className="font-medium">{getLanguageById(p.language).name}: {p.source}</span>
              <span className="text-gray-500">{p.entries.toLocaleString()} entries</span>
              <button type="button" onClick={() => remove(p.language)} className="ml-auto p-1 text-gray-500 hover:text-red-600" aria-label={`Remove ${p.source} pack`}>
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-gray-500">
              {p.attribution}. Licence: {p.license}.{" "}
              {p.url && <a href={p.url} target="_blank" rel="noreferrer" className="underline">Source and licence</a>}
            </p>
          </li>
        ))}
      </ul>

      <label className="block text-sm font-medium text-gray-700">
        <span className="block mb-2">Online lookup (sends the looked-up word to free translation services)</span>
        <select name="onlineLookup" value={formData.onlineLookup} onChange={handleInputChange} className="w-full px-3 py-2 border border-gray-300 rounded-lg">
          <option value="auto">Automatic: only for languages without a dictionary pack</option>
          <option value="on">Always, to fill gaps in the dictionary</option>
          <option value="off">Never</option>
        </select>
      </label>
    </div>
  )
}

export default DictionariesTab
