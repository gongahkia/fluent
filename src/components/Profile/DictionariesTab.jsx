import { BookOpen, Trash2, Upload } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"
import { getLanguageById } from "@config/languages"
import { listDictionaryPacks, installDictionaryPack, removeDictionaryPack } from "@/services/localDatabaseService"

// offline dictionary packs (built with tools/build-pack.mjs) and the online lookup setting
const FIREFOX_CONSENT = { data_collection: ["websiteContent"] } // matches the optional declaration in wxt.config.js
const firefoxPermissions = () => (import.meta.env.BROWSER === "firefox" ? globalThis.browser?.permissions : null)

const DictionariesTab = ({ formData, handleInputChange, setOnlineConsent }) => {
  const [consentError, setConsentError] = useState(null)
  const chooseOnline = async (allow) => { // Firefox records the choice as a data-collection permission, asked from this click
    setConsentError(null)
    const perms = firefoxPermissions()
    try {
      if (perms && allow && !(await perms.request(FIREFOX_CONSENT))) return
      if (perms && !allow) await perms.remove(FIREFOX_CONSENT)
      setOnlineConsent(allow)
    } catch (e) {
      setConsentError(e.message)
    }
  }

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

      <div className="border-t border-gray-200 pt-6">
        <h3 className="font-semibold text-gray-900">Online lookup</h3>
        <p className="mt-1 text-sm text-gray-600">
          For words your dictionary pack doesn't have, Kató can ask a free translation service (Lingva, MyMemory or LibreTranslate). Only the looked-up word is sent; nothing else from the page.
        </p>
        <p className="mt-3 text-sm text-gray-900" data-testid="online-consent">
          {formData.onlineConsent === true ? "Allowed." : formData.onlineConsent === false ? "Not allowed: lookups stay offline." : "Not asked yet: Kató asks the first time a word needs it."}
        </p>
        <div className="mt-3 flex gap-3">
          {formData.onlineConsent !== true && <button type="button" onClick={() => chooseOnline(true)} className="px-3 py-2 text-sm rounded bg-orange-600 text-white font-semibold hover:bg-orange-700">Allow online lookup</button>}
          {formData.onlineConsent !== false && <button type="button" onClick={() => chooseOnline(false)} className="px-3 py-2 text-sm rounded border border-gray-300 text-gray-800 hover:bg-gray-50">Keep offline</button>}
        </div>
        {consentError && <p role="alert" className="mt-2 text-sm text-red-600">{consentError}</p>}
        <p className="mt-2 text-xs text-gray-500">Click Save changes to keep your choice.</p>
      </div>

      <label className="block text-sm font-medium text-gray-700">
        <span className="block mb-2">When to look words up online</span>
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
