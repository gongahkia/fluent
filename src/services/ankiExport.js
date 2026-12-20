// loads sql.js (WebAssembly SQLite) only when an Anki export is requested
import { buildApkg } from "@/engine/anki.js"

let sqlPromise = null
async function loadSql() {
  sqlPromise ??= Promise.all([import("sql.js"), import("sql.js/dist/sql-wasm-browser.wasm?url")])
    .then(([mod, wasm]) => mod.default({ locateFile: () => wasm.default }))
    .catch((e) => { sqlPromise = null; throw e })
  return sqlPromise
}

export async function exportAnkiDeck(words, { languageName, fields }) {
  const { bytes, count } = await buildApkg(await loadSql(), words, { deckName: `Fluent::${languageName}`, fields, language: languageName })
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/zip" }))
  const link = document.createElement("a")
  link.href = url
  link.download = `fluent-${languageName.toLowerCase()}-${new Date().toISOString().split("T")[0]}.apkg`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return count
}
