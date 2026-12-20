// Japanese plugin: kuromoji morphemes grouped into learner-sized words (降り+まし+た → 降りました, lemma 降る)
import { createGenericPlugin } from "./generic.js"

const katakanaToHiragana = (s) => String(s || "").replace(/[\u30A1-\u30F6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))

const defaultGetTokenizer = async () => (await import("kuromojin")).getTokenizer() // browsers: set window.kuromojin.dicPath first (see src/main.jsx)

// a morpheme that belongs to the word before it
function attachesToPrevious(m, prev) {
  if (!prev) return false
  if (m.pos === "助動詞") return ["動詞", "形容詞", "助動詞"].includes(prev.pos) || (prev.pos === "名詞" && prev.pos_detail_1 === "形容動詞語幹")
  if (m.pos === "動詞" && (m.pos_detail_1 === "接尾" || m.pos_detail_1 === "非自立")) return prev.pos === "動詞" || prev.pos === "助動詞"
  if (m.pos === "名詞" && m.pos_detail_1 === "接尾") return prev.pos === "名詞"
  if (m.pos === "動詞" && m.basic_form === "する") return prev.pos === "名詞" && prev.pos_detail_1 === "サ変接続" // 禁酒+する
  if (m.pos === "助詞" && m.pos_detail_1 === "接続助詞" && (m.surface_form === "て" || m.surface_form === "で")) return prev.pos === "動詞" || prev.pos === "助動詞"
  return false
}

const isWordMorpheme = (m) => m.pos !== "記号" && m.pos !== "助詞" && !/^[\p{N}\s]+$/u.test(m.surface_form)

export function createJapanesePlugin({ name = "Japanese", characterRegex = "[\\u3040-\\u309F\\u30A0-\\u30FF\\u4E00-\\u9FAF]", getTokenizer = defaultGetTokenizer } = {}) {
  const base = createGenericPlugin({ code: "ja", name, characterRegex })
  let tokenizerPromise = null
  const tokenizer = () => {
    tokenizerPromise ??= getTokenizer().catch((e) => { tokenizerPromise = null; throw e })
    return tokenizerPromise
  }

  return {
    ...base,
    tier: "full",
    async segment(text) {
      const src = String(text ?? "")
      const morphemes = (await tokenizer()).tokenize(src)
      const groups = []
      let offset = 0
      for (const m of morphemes) {
        const found = src.indexOf(m.surface_form, offset) // kuromoji drops whitespace; recover offsets from the source
        const start = found === -1 ? offset : found
        const prevEnd = offset
        offset = start + m.surface_form.length
        const last = groups[groups.length - 1]
        if (start === prevEnd && last?.isWord && attachesToPrevious(m, last.parts[last.parts.length - 1])) {
          last.parts.push(m)
          last.text = src.slice(last.start, offset)
          last.end = offset
          continue
        }
        if (start > prevEnd) groups.push({ text: src.slice(prevEnd, start), start: prevEnd, end: start, isWord: false, parts: [] })
        groups.push({ text: m.surface_form, start, end: offset, isWord: isWordMorpheme(m), parts: [m] })
      }
      if (offset < src.length) groups.push({ text: src.slice(offset), start: offset, end: src.length, isWord: false, parts: [] })

      return groups.map(({ parts, ...g }) => {
        if (!g.isWord) return { ...g, lemma: null }
        const head = parts[0]
        const base = head.basic_form && head.basic_form !== "*" ? head.basic_form : head.surface_form
        const sahen = head.pos === "名詞" && head.pos_detail_1 === "サ変接続" && parts[1]?.basic_form === "する"
        const reading = parts.every((p) => p.reading) ? katakanaToHiragana(parts.map((p) => p.reading).join("")) : null
        return { ...g, lemma: sahen ? `${base}する` : base, reading, pos: head.pos }
      })
    },
  }
}
