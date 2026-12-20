#!/usr/bin/env node
// builds a Fluent dictionary pack (JSON Lines, gzipped) from JMdict or a kaikki.org Wiktionary extract
// usage: node tools/build-pack.mjs jmdict <JMdict_e(.gz)> -o data/packs/ja.fluentdict.gz
//        node tools/build-pack.mjs kaikki <kaikki-<Lang>.jsonl(.gz)> --language es -o data/packs/es.fluentdict.gz
import { createReadStream, createWriteStream } from "node:fs"
import { once } from "node:events"
import { createInterface } from "node:readline"
import { createGunzip, createGzip } from "node:zlib"
import { pipeline } from "node:stream/promises"
import { MAX_GLOSSES, MAX_SENSES, packHeader } from "../src/engine/dictionaryPack.js"

export const SOURCES = {
  jmdict: {
    source: "JMdict",
    license: "CC BY-SA 4.0",
    attribution: "JMdict, © Electronic Dictionary Research and Development Group (EDRDG), used under its licence",
    url: "https://www.edrdg.org/edrdg/licence.html",
  },
  kaikki: {
    source: "Wiktionary (via kaikki.org)",
    license: "CC BY-SA 4.0 and GFDL",
    attribution: "Wiktionary contributors; extracted by Tatu Ylonen's Wiktextract (kaikki.org)",
    url: "https://kaikki.org/",
  },
}

function lines(path) {
  const raw = createReadStream(path)
  return createInterface({ input: path.endsWith(".gz") ? raw.pipe(createGunzip()) : raw, crlfDelay: Number.POSITIVE_INFINITY })
}

// entries: Map lemma → { rank, senses[] }; lower rank (more common) senses come first
function add(entries, lemma, senses, rank) {
  const key = String(lemma || "").trim().toLowerCase()
  if (!key || !senses.length) return
  const e = entries.get(key) || { rank, senses: [] }
  e.rank = Math.min(e.rank, rank)
  e.senses.push(...senses.map((s) => ({ ...s, _rank: rank })))
  entries.set(key, e)
}

// ---------- JMdict (XML, one <entry> per word; entities like &v5r; name parts of speech) ----------
const xmlText = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&")
const all = (block, tag) => [...block.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "g"))].map((m) => m[1])

export function parseJmdictEntry(xml) {
  const kebs = [...xml.matchAll(/<k_ele>([\s\S]*?)<\/k_ele>/g)].map((m) => ({ text: xmlText(all(m[1], "keb")[0] || ""), common: /<ke_pri>/.test(m[1]) }))
  const rebs = [...xml.matchAll(/<r_ele>([\s\S]*?)<\/r_ele>/g)].map((m) => ({ text: xmlText(all(m[1], "reb")[0] || ""), common: /<re_pri>/.test(m[1]) }))
  let lastPos = ""
  const senses = []
  for (const s of all(xml, "sense")) {
    const pos = all(s, "pos").map((p) => p.replace(/^&|;$/g, "")).join(",") || lastPos // JMdict: pos carries over to following senses
    lastPos = pos
    const glosses = all(s, "gloss").map(xmlText).filter(Boolean).slice(0, MAX_GLOSSES)
    if (glosses.length) senses.push({ glosses, ...(pos ? { pos } : {}) })
  }
  return { kebs: kebs.filter((k) => k.text), rebs: rebs.filter((r) => r.text), senses } // each form keeps its own "common" flag
}

async function readJmdict(path, entries) {
  let buf = null
  let n = 0
  for await (const line of lines(path)) {
    if (line === "<entry>") buf = []
    else if (line === "</entry>" && buf) {
      const e = parseJmdictEntry(buf.join("\n"))
      buf = null
      if (!e.senses.length) continue
      const reading = (e.rebs.find((r) => r.common) || e.rebs[0])?.text
      const senses = e.senses.map((s) => ({ ...s, ...(reading ? { reading } : {}) }))
      for (const k of e.kebs) add(entries, k.text, senses, k.common ? 0 : 1) // 降る: common as ふる, rare as くだる
      for (const r of e.rebs) add(entries, r.text, senses, r.common ? 0.5 : 1.5) // kana spellings rank just below kanji ones
      n++
    } else if (buf) buf.push(line)
  }
  return n
}

// ---------- kaikki.org (one JSON object per word + part of speech) ----------
export function parseKaikkiLine(obj) {
  const out = []
  for (const s of obj.senses || []) {
    const glosses = (s.glosses || []).filter(Boolean)
    if (!glosses.length) continue
    const base = s.form_of?.[0]?.word
    if (base) {
      const what = glosses.filter((g) => !/:\s*$/.test(g)).join("; ") || glosses[0] // "inflection of casar:", "third-person …" → "third-person …"
      out.push({ glosses: [`${what.replace(/\s+of\s+\S+$/, "")} of ${base}`], base, pos: obj.pos })
    } else out.push({ glosses: [glosses[glosses.length - 1]], pos: obj.pos }) // kaikki nests sub-senses: the last gloss is the specific one
  }
  return out
}

async function readKaikki(path, entries, language) {
  let n = 0
  for await (const line of lines(path)) {
    if (!line.trim()) continue
    const obj = JSON.parse(line)
    if (language && obj.lang_code && obj.lang_code !== language) continue
    if (obj.pos === "name") continue // proper nouns ("Casas", a surname) would hide the common word once keys are lowercased
    const senses = parseKaikkiLine(obj)
    if (!senses.length) continue
    const formOnly = senses.every((s) => s.base)
    add(entries, obj.word, senses, formOnly ? 2 : 0) // base words first, inflected-form notes after
    n++
  }
  return n
}

async function writePack(out, header, entries) {
  const gz = createGzip({ level: 9 })
  const file = createWriteStream(out)
  const done = pipeline(gz, file)
  const write = async (s) => { if (!gz.write(s)) await once(gz, "drain") }
  await write(`${JSON.stringify({ ...header, entries: entries.size })}\n`)
  for (const [lemma, e] of [...entries].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const seen = new Set()
    const senses = e.senses.sort((a, b) => a._rank - b._rank).filter((s) => {
      const k = s.glosses.join("|") + (s.reading || "")
      return seen.has(k) ? false : seen.add(k)
    }).slice(0, MAX_SENSES).map(({ _rank, ...s }) => s)
    await write(`${JSON.stringify([lemma, senses])}\n`)
  }
  gz.end()
  await done
}

async function main(argv) {
  const [kind, input] = argv
  const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null }
  const out = opt("-o")
  if (!SOURCES[kind] || !input || !out) {
    console.error("usage: build-pack.mjs (jmdict|kaikki) <input> [--language xx] -o <out.fluentdict.gz>")
    process.exit(2)
  }
  const language = kind === "jmdict" ? "ja" : opt("--language")
  if (!language) throw new Error("--language is required for kaikki input")
  const entries = new Map()
  const t0 = Date.now()
  const read = kind === "jmdict" ? await readJmdict(input, entries) : await readKaikki(input, entries, language)
  await writePack(out, packHeader({ language, ...SOURCES[kind], entries: entries.size }), entries)
  console.log(`${kind}: read ${read} source entries → ${entries.size} lemmas in ${((Date.now() - t0) / 1000).toFixed(1)}s → ${out}`)
}

if (import.meta.url === `file://${process.argv[1]}`) main(process.argv.slice(2)).catch((e) => { console.error(e); process.exit(1) })
