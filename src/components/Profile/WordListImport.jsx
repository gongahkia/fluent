import { FileUp } from "lucide-react"
import { useRef, useState } from "react"
import { getLanguageByName } from "@config/languages"
import { detectLayout, FIELDS, parseDelimited, readItems } from "@/engine/wordListImport.js"
import { statusLabel } from "@/engine/status.js"
import { getUserProfile, importWordList } from "@/services/localDatabaseService"

const SOURCE_NAMES = { lute: "Lute export", lingq: "LingQ export", csv: "CSV with headers", unknown: "Unrecognised layout: check the columns" }
const FIELD_LABELS = { word: "Word *", meaning: "Meaning", reading: "Reading", status: "Status", sentence: "Sentence", language: "Language" }

// pick a Lute/LingQ/CSV file, check the detected columns, then import statuses (and learning words as saved words)
const WordListImport = () => {
  const fileRef = useRef(null)
  const [file, setFile] = useState(null) // { name, rows, layout }
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState(false)
  const [language, setLanguage] = useState(null)

  const pick = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ""
    if (!f) return
    setMessage(null)
    const { rows } = parseDelimited(await f.text())
    if (!rows.length) return setMessage({ error: true, text: "That file has no rows." })
    const profile = (await getUserProfile()).data
    setLanguage(getLanguageByName(profile?.targetLanguage || "Japanese"))
    setFile({ name: f.name, rows, layout: detectLayout(rows) })
  }

  const setLayout = (patch) => setFile((cur) => ({ ...cur, layout: { ...cur.layout, ...patch } }))
  const setColumn = (field, value) => setLayout({ mapping: { ...file.layout.mapping, [field]: value === "" ? undefined : Number(value) } })

  const preview = file && language ? readItems(file.rows, file.layout, { languageNames: [language.name, language.id] }) : null
  const columns = file ? [...Array(Math.max(...file.rows.slice(0, 20).map((r) => r.length))).keys()] : [] // column numbers 0..n-1
  const header = file?.layout.hasHeader ? file.rows[0] : null

  const run = async () => {
    setBusy(true)
    const result = await importWordList(preview.items, { languageCode: language.id, languageName: language.name, fields: language.dictionaryFields })
    setBusy(false)
    if (!result.success) return setMessage({ error: true, text: `Import failed: ${result.error}` })
    setMessage({ text: `Set the status of ${result.data.statuses} words; ${result.data.saved} added to your saved words and flashcards.` })
    setFile(null)
  }

  return (
    <div className="space-y-3 border-t border-gray-200 pt-4" data-testid="word-list-import">
      <h3 className="font-medium text-gray-900">Import a word list</h3>
      <p className="text-sm text-gray-600">From Lute (Terms → Export CSV), LingQ (Vocabulary → Export) or any CSV/TSV. Every word gets its status, so known words stop being highlighted; words you are still learning that have a meaning are also added to your saved words and flashcards.</p>
      <button type="button" onClick={() => fileRef.current?.click()} className="flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors">
        <FileUp className="w-4 h-4" /> Choose word list…
      </button>
      <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain" className="hidden" onChange={pick} aria-label="Word list file" />

      {file && preview && (
        <div className="rounded-lg border border-gray-200 p-3 space-y-3 text-sm">
          <p><span className="font-medium">{file.name}</span>: {SOURCE_NAMES[file.layout.source]}. Importing into {language.name}.</p>
          <label className="flex items-center gap-2"><input type="checkbox" checked={file.layout.hasHeader} onChange={(e) => setLayout({ hasHeader: e.target.checked })} /> First row is a header</label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {FIELDS.map((field) => (
              <label key={field} className="flex flex-col gap-1">
                <span className="text-xs text-gray-600">{FIELD_LABELS[field]}</span>
                <select aria-label={`${field} column`} value={file.layout.mapping[field] ?? ""} onChange={(e) => setColumn(field, e.target.value)} className="border border-gray-300 rounded px-2 py-1">
                  <option value="">(none)</option>
                  {columns.map((col) => <option key={col} value={col}>{header?.[col] ? `${col + 1}: ${header[col]}` : `Column ${col + 1}`}</option>)}
                </select>
              </label>
            ))}
          </div>
          <table className="w-full text-left text-xs">
            <thead><tr className="text-gray-500"><th>Word</th><th>Meaning</th><th>Status</th></tr></thead>
            <tbody>{preview.items.slice(0, 5).map((i) => <tr key={i.word}><td>{i.word}</td><td className="truncate max-w-40">{i.meaning}</td><td>{statusLabel(i.status)}</td></tr>)}</tbody>
          </table>
          <p className="text-gray-600">{preview.items.length} words{preview.skippedLanguage ? `; ${preview.skippedLanguage} rows in other languages skipped` : ""}.</p>
          <div className="flex gap-2">
            <button type="button" disabled={busy || !preview.items.length} onClick={run} className="px-4 py-2 rounded-lg bg-orange-600 text-white hover:bg-orange-700 disabled:opacity-50">{busy ? "Importing…" : `Import ${preview.items.length} words`}</button>
            <button type="button" onClick={() => setFile(null)} className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50">Cancel</button>
          </div>
        </div>
      )}
      {message && <output className={`block text-sm ${message.error ? "text-red-600" : "text-green-700"}`}>{message.text}</output>}
    </div>
  )
}

export default WordListImport
