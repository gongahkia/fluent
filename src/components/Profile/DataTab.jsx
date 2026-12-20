import { Download, Upload } from "lucide-react"
import { useRef, useState } from "react"
import { exportUserData, importUserData } from "@/services/localDatabaseService"
import WordListImport from "./WordListImport"

// backup and restore of everything Fluent stores in this browser
const DataTab = () => {
  const fileRef = useRef(null)
  const [message, setMessage] = useState(null)

  const handleExport = async () => {
    const result = await exportUserData()
    if (!result.success) return setMessage({ error: true, text: `Export failed: ${result.error}` })
    const blob = new Blob([JSON.stringify(result.data, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `fluent-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    setMessage({ text: `Exported ${result.data.dictionary.length} words.` })
  }

  const handleImport = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = "" // allow picking the same file again
    if (!file) return
    let result
    try {
      result = await importUserData(await file.text(), "merge")
    } catch (error) {
      result = { success: false, error: error.message }
    }
    if (!result.success) return setMessage({ error: true, text: `Import failed: ${result.error}` })
    setMessage({ text: `Imported ${result.data.words} words. Reloading…` })
    setTimeout(() => window.location.reload(), 800) // profile and settings are read at startup
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">
        Your words, flashcard progress and settings are stored only in this browser. Export a backup to keep them safe or move them to another browser.
      </p>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={handleExport} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-orange-600 text-white hover:bg-orange-700 transition-colors">
          <Download className="w-4 h-4" /> Export backup
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} className="flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors">
          <Upload className="w-4 h-4" /> Import backup
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={handleImport} aria-label="Backup file" />
      </div>
      <p className="text-xs text-gray-500">Importing merges with what's here; entries with the same ID are overwritten.</p>
      {message && <p className={`text-sm ${message.error ? "text-red-600" : "text-green-700"}`}>{message.text}</p>}
      <WordListImport />
    </div>
  )
}

export default DataTab
