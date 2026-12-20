import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Download,
  Edit2,
  FileText,
  Filter,
  Search,
  Shuffle,
  Tag,
  Trash2,
} from "lucide-react"
import { useEffect, useId, useState } from "react"
import { getLanguageByName, getLevelColor, getLevelName } from "@config/languages"
import { PronunciationButton } from "./ui/PronunciationButton"
import { exportAnkiDeck } from "@/services/ankiExport.js"

const Dictionary = ({ userDictionary, onRemoveWord, onUpdateWord, userProfile, onOpenPractice }) => {
  // Get language configuration
  const targetLanguage = userProfile?.targetLanguage || "Japanese"
  const fieldId = useId() // unique ids linking labels to form fields
  const languageConfig = getLanguageByName(targetLanguage)
  const langLabels = languageConfig.uiLabels
  const langFields = languageConfig.dictionaryFields
  const [expandedWord, setExpandedWord] = useState(null)

  // Helper function to clean {{WORD:X}} markers from example sentences
  const cleanExampleText = (text) => {
    if (!text) return ''
    // Remove all {{WORD:X}} or {{word:X}} markers, leaving the surrounding text intact
    return text.replace(/\{\{(WORD|word):\s*\d+\}\}\s*/g, '')
  }
  const [sortBy, setSortBy] = useState("date") // 'level', 'date', 'alphabetical', 'mastery'
  const [searchQuery, setSearchQuery] = useState("")
  const [filterLevel, setFilterLevel] = useState("all")
  const [filterTag, setFilterTag] = useState("all")
  const [showFilters, setShowFilters] = useState(false)
  const [editingWord, setEditingWord] = useState(null)
  const [editForm, setEditForm] = useState({})
  const [showExportDropdown, setShowExportDropdown] = useState(false)

  // Close export dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (showExportDropdown && !event.target.closest('.export-dropdown')) {
        setShowExportDropdown(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showExportDropdown])

  // Get unique tags from dictionary
  const getAllTags = () => {
    const tags = new Set()
    for (const word of userDictionary) {
      if (Array.isArray(word.tags)) for (const tag of word.tags) tags.add(tag)
    }
    return Array.from(tags)
  }

  const getFilteredWords = () => {
    let words = [...userDictionary]

    // Search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase()
      words = words.filter(word => {
        const targetWord = word[langFields.word] || word.japanese || ""
        const reading = word[langFields.reading] || word.hiragana || ""
        const meaning = word[langFields.meaning] || word.english || ""

        return targetWord.toLowerCase().includes(query) ||
               reading.toLowerCase().includes(query) ||
               meaning.toLowerCase().includes(query)
      })
    }

    // Level filter
    if (filterLevel !== "all") {
      const level = parseInt(filterLevel, 10)
      words = words.filter(word => word.level === level)
    }

    // Tag filter
    if (filterTag !== "all") {
      words = words.filter(word =>
        word.tags?.includes(filterTag)
      )
    }

    return words
  }

  const getSortedWords = () => {
    const words = getFilteredWords()

    switch (sortBy) {
      case "level":
        return words.sort((a, b) => a.level - b.level)
      case "date":
        return words.sort(
          (a, b) => new Date(b.dateAdded) - new Date(a.dateAdded)
        )
      case "alphabetical":
        return words.sort((a, b) => {
          const aWord = a[langFields.word] || a.japanese || ""
          const bWord = b[langFields.word] || b.japanese || ""
          return aWord.localeCompare(bWord)
        })
      case "mastery":
        // Sort by review data if available
        return words.sort((a, b) => {
          const aInterval = a.reviewData?.interval || 0
          const bInterval = b.reviewData?.interval || 0
          return bInterval - aInterval
        })
      default:
        return words
    }
  }

  const sortedWords = getSortedWords()

  const removeWord = (wordId) => {
    if (confirm('Are you sure you want to remove this saved word?')) {
      onRemoveWord(wordId)
    }
  }

  const toggleExpanded = (wordId) => {
    setExpandedWord(expandedWord === wordId ? null : wordId)
  }

  const startEditing = (word) => {
    setEditingWord(word.id)
    setEditForm({
      [langFields.word]: word[langFields.word] || word.japanese || '',
      [langFields.reading]: word[langFields.reading] || word.hiragana || '',
      [langFields.meaning]: word[langFields.meaning] || word.english || '',
      example: word.example || '',
      exampleEn: word.exampleEn || '',
      notes: word.notes || '',
      tags: word.tags?.join(', ') || ''
    })
  }

  const saveEdit = () => {
    if (onUpdateWord && editingWord) {
      onUpdateWord(editingWord, {
        ...editForm,
        tags: editForm.tags.split(',').map(t => t.trim()).filter(t => t)
      })
      setEditingWord(null)
      setEditForm({})
    }
  }

  const cancelEdit = () => {
    setEditingWord(null)
    setEditForm({})
  }

  // Export dictionary as JSON
  const exportDictionary = () => {
    const dataStr = JSON.stringify(userDictionary, null, 2)
    const dataBlob = new Blob([dataStr], { type: 'application/json' })
    const url = URL.createObjectURL(dataBlob)
    const link = document.createElement('a')
    link.href = url
    link.download = `saved-words-${new Date().toISOString().split('T')[0]}.json`
    link.click()
    URL.revokeObjectURL(url)
    setShowExportDropdown(false)
  }

  // Export as CSV
  const exportCSV = () => {
    const headers = [langLabels.wordLabel, langLabels.readingLabel, 'English', 'Level', 'Example', 'Translation', 'Source', 'Date Added']
    const rows = userDictionary.map(word => [
      word[langFields.word] || word.japanese || '',
      word[langFields.reading] || word.hiragana || '',
      word[langFields.meaning] || word.english || '',
      word.level,
      word.example || '',
      word.exampleEn || '',
      word.source || '',
      word.dateAdded
    ])

    const csv = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n')

    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `saved-words-${new Date().toISOString().split('T')[0]}.csv`
    link.click()
    URL.revokeObjectURL(url)
    setShowExportDropdown(false)
  }

  // Export as an Anki deck (.apkg)
  const [ankiStatus, setAnkiStatus] = useState("")
  const exportAnki = async () => {
    setShowExportDropdown(false)
    setAnkiStatus("Building Anki deck…")
    try {
      const count = await exportAnkiDeck(userDictionary, { languageName: languageConfig.name || targetLanguage, fields: langFields })
      setAnkiStatus(`Anki deck with ${count} card${count === 1 ? "" : "s"} downloaded. In Anki: File → Import.`)
    } catch (e) {
      console.error("Anki export failed:", e)
      setAnkiStatus(`Anki export failed: ${e.message}`)
    }
  }

  // Export as TXT
  const exportTXT = () => {
    const lines = userDictionary.map(word => {
      const wordText = word[langFields.word] || word.japanese || ''
      const reading = word[langFields.reading] || word.hiragana || ''
      const meaning = word[langFields.meaning] || word.english || ''
      const example = word.example ? `\n  Example: ${word.example}` : ''
      const exampleEn = word.exampleEn ? `\n  Translation: ${word.exampleEn}` : ''

      return `${wordText} (${reading})\n  Meaning: ${meaning}${example}${exampleEn}\n`
    })

    const txt = lines.join('\n')
    const blob = new Blob([txt], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `saved-words-${new Date().toISOString().split('T')[0]}.txt`
    link.click()
    URL.revokeObjectURL(url)
    setShowExportDropdown(false)
  }

  const getStats = () => {
    const byLevel = {
      1: sortedWords.filter(w => w.level === 1).length,
      2: sortedWords.filter(w => w.level === 2).length,
      3: sortedWords.filter(w => w.level === 3).length,
      4: sortedWords.filter(w => w.level === 4).length,
      5: sortedWords.filter(w => w.level === 5).length,
    }

    const mature = userDictionary.filter(w =>
      w.reviewData && w.reviewData.interval >= 21
    ).length

    return { byLevel, mature, total: userDictionary.length }
  }

  const stats = getStats()

  return (
    <div className="max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="text-left">
          <h1 className="text-2xl font-bold text-gray-900">
            Saved Words
          </h1>
          <p className="text-sm text-gray-600">
            {stats.total} words
          </p>
        </div>
        <div className="flex items-center gap-2">
            {/* Export Dropdown */}
            <div className="relative export-dropdown">
              <button type="button"
                onClick={() => setShowExportDropdown(!showExportDropdown)}
                className="flex items-center gap-1 px-3 py-2 text-sm bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                title="Export"
              >
                <Download className="w-4 h-4" />
                <span className="hidden sm:inline">Export</span>
                <ChevronDown className="w-3 h-3" />
              </button>

              {showExportDropdown && (
                <div className="absolute right-0 mt-2 w-32 bg-white border border-gray-300 rounded-lg shadow-lg z-10">
                  <button type="button"
                    onClick={exportCSV}
                    className="w-full flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors rounded-t-lg"
                  >
                    <FileText className="w-4 h-4" />
                    CSV
                  </button>
                  <button type="button"
                    onClick={exportDictionary}
                    className="w-full flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    <FileText className="w-4 h-4" />
                    JSON
                  </button>
                  <button type="button"
                    onClick={exportTXT}
                    className="w-full flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    <FileText className="w-4 h-4" />
                    TXT
                  </button>
                  <button type="button"
                    onClick={exportAnki}
                    className="w-full flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors rounded-b-lg"
                  >
                    <FileText className="w-4 h-4" />
                    Anki deck (.apkg)
                  </button>
                </div>
              )}
              {ankiStatus && <output className="absolute right-0 mt-2 w-72 text-xs text-gray-600 bg-white border border-gray-200 rounded p-2 shadow z-10">{ankiStatus}</output>}
            </div>

            {/* Practice Button */}
            {onOpenPractice && (
              <button type="button"
                onClick={onOpenPractice}
                className="flex items-center gap-1 px-3 py-2 text-sm bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
                title="Practice Quiz"
              >
                <Shuffle className="w-4 h-4" />
                <span className="hidden sm:inline">Practice</span>
              </button>
            )}
          </div>
        </div>

        {/* Search and Filters */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
          <div className="flex flex-col md:flex-row gap-4">
            {/* Search */}
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search words..."
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
              />
            </div>

            {/* Sort */}
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-600 whitespace-nowrap">Sort:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="text-sm border border-gray-300 rounded-lg px-3 py-2 bg-white"
              >
                <option value="date">Recently Added</option>
                <option value="alphabetical">A-Z ({targetLanguage})</option>
                <option value="level">Difficulty Level</option>
                <option value="mastery">Mastery</option>
              </select>
            </div>

            {/* Filter Toggle */}
            <button type="button"
              onClick={() => setShowFilters(!showFilters)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
                showFilters ? 'bg-orange-100 text-orange-700' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <Filter className="w-4 h-4" />
              Filters
            </button>
          </div>

          {/* Expandable Filters */}
          {showFilters && (
            <div className="mt-4 pt-4 border-t border-gray-200 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor={`${fieldId}-382`} className="block text-sm font-medium text-gray-700 mb-2">
                  Filter by Level
                </label>
                <select id={`${fieldId}-382`}
                  value={filterLevel}
                  onChange={(e) => setFilterLevel(e.target.value)}
                  className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 bg-white"
                >
                  <option value="all">All Levels</option>
                  <option value="1">Beginner</option>
                  <option value="2">Intermediate</option>
                  <option value="3">Advanced</option>
                  <option value="4">Expert</option>
                  <option value="5">Native</option>
                </select>
              </div>

              <div>
                <label htmlFor={`${fieldId}-400`} className="block text-sm font-medium text-gray-700 mb-2">
                  Filter by Tag
                </label>
                <select id={`${fieldId}-400`}
                  value={filterTag}
                  onChange={(e) => setFilterTag(e.target.value)}
                  className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 bg-white"
                >
                  <option value="all">All Tags</option>
                  {getAllTags().map(tag => (
                    <option key={tag} value={tag}>{tag}</option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Results Count */}
        {searchQuery || filterLevel !== 'all' || filterTag !== 'all' ? (
          <div className="text-sm text-gray-600 mb-4">
            Showing {sortedWords.length} of {stats.total} words
          </div>
        ) : null}

        {/* Dictionary Words */}
        <div className="space-y-3">
          {sortedWords.length === 0 && userDictionary.length === 0 ? (
            /* Empty state with helpful message */
            <div className="bg-white rounded-lg border border-gray-200 p-12 text-center animate-fadeIn">
              <div className="w-16 h-16 bg-orange-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <BookOpen className="w-8 h-8 text-orange-600" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Start Building Your Vocabulary
              </h3>
              <p className="text-gray-600 mb-4">
                Words you save while reading will appear here
              </p>
              <p className="text-sm text-gray-500">
                Saved words will appear here for easy review and practice
              </p>
            </div>
          ) : sortedWords.length === 0 ? (
            /* No results for current filters */
            <div className="bg-white rounded-lg border border-gray-200 p-8 text-center animate-fadeIn">
              <p className="text-gray-600">
                No words match your current filters. Try adjusting your search or filters.
              </p>
            </div>
          ) : (
            /* Render words */
            sortedWords.map((word) => (
            <div
              key={word.id}
              className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden hover:shadow-md transition-shadow"
            >
              {editingWord === word.id ? (
                /* Edit Mode */
                <div className="p-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                    <div>
                      <label htmlFor={`${fieldId}-462`} className="block text-xs font-medium text-gray-700 mb-1">
                        {langLabels.wordLabel}
                      </label>
                      <input id={`${fieldId}-462`}
                        type="text"
                        value={editForm[langFields.word] || ''}
                        onChange={(e) => setEditForm({...editForm, [langFields.word]: e.target.value})}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor={`${fieldId}-473`} className="block text-xs font-medium text-gray-700 mb-1">
                        {langLabels.readingLabel}
                      </label>
                      <input id={`${fieldId}-473`}
                        type="text"
                        value={editForm[langFields.reading] || ''}
                        onChange={(e) => setEditForm({...editForm, [langFields.reading]: e.target.value})}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor={`${fieldId}-484`} className="block text-xs font-medium text-gray-700 mb-1">
                        English
                      </label>
                      <input id={`${fieldId}-484`}
                        type="text"
                        value={editForm[langFields.meaning] || ''}
                        onChange={(e) => setEditForm({...editForm, [langFields.meaning]: e.target.value})}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor={`${fieldId}-495`} className="block text-xs font-medium text-gray-700 mb-1">
                        Tags (comma-separated)
                      </label>
                      <input id={`${fieldId}-495`}
                        type="text"
                        value={editForm.tags}
                        onChange={(e) => setEditForm({...editForm, tags: e.target.value})}
                        placeholder="grammar, verb, etc."
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label htmlFor={`${fieldId}-507`} className="block text-xs font-medium text-gray-700 mb-1">
                        Example Sentence
                      </label>
                      <textarea id={`${fieldId}-507`}
                        value={editForm.example}
                        onChange={(e) => setEditForm({...editForm, example: e.target.value})}
                        rows="2"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label htmlFor={`${fieldId}-518`} className="block text-xs font-medium text-gray-700 mb-1">
                        Translation
                      </label>
                      <textarea id={`${fieldId}-518`}
                        value={editForm.exampleEn}
                        onChange={(e) => setEditForm({...editForm, exampleEn: e.target.value})}
                        rows="2"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label htmlFor={`${fieldId}-529`} className="block text-xs font-medium text-gray-700 mb-1">
                        Notes
                      </label>
                      <textarea id={`${fieldId}-529`}
                        value={editForm.notes}
                        onChange={(e) => setEditForm({...editForm, notes: e.target.value})}
                        rows="2"
                        placeholder="Add your personal notes..."
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button type="button"
                      onClick={cancelEdit}
                      className="px-4 py-2 text-sm text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
                    >
                      Cancel
                    </button>
                    <button type="button"
                      onClick={saveEdit}
                      className="px-4 py-2 text-sm text-white bg-orange-600 rounded-lg hover:bg-orange-700"
                    >
                      Save Changes
                    </button>
                  </div>
                </div>
              ) : (
                /* View Mode */
                <div className="p-4">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <div className="flex items-center gap-2">
                          <div className="text-2xl font-bold text-gray-900">
                            {word[langFields.word] || word.japanese}
                          </div>
                          <PronunciationButton
                            text={word[langFields.word] || word.japanese}
                            language={targetLanguage}
                            size="sm"
                          />
                        </div>
                        <div className="text-lg text-gray-600">
                          {word[langFields.reading] || word.hiragana}
                        </div>
                        <span
                          className={`px-2 py-1 rounded-full text-white text-xs font-medium ${getLevelColor(languageConfig.id, word.level)}`}
                        >
                          {getLevelName(languageConfig.id, word.level)}
                        </span>
                        {word.reviewData && word.reviewData.interval >= 21 && (
                          <span className="px-2 py-1 rounded-full bg-amber-100 text-amber-700 text-xs font-medium">
                            Mature
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mb-2">
                        <div className="text-lg text-gray-800 font-medium">
                          {word[langFields.meaning] || word.english}
                        </div>
                        <PronunciationButton
                          text={word[langFields.meaning] || word.english}
                          language="English"
                          size="sm"
                        />
                      </div>
                      {word.tags && word.tags.length > 0 && (
                        <div className="flex gap-1 flex-wrap mb-2">
                          {word.tags.map((tag) => (
                            <span
                              key={tag}
                              className="inline-flex items-center gap-1 px-2 py-0.5 bg-gray-100 text-gray-700 rounded text-xs"
                            >
                              <Tag className="w-3 h-3" />
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button type="button"
                        onClick={() => startEditing(word)}
                        className="p-2 text-gray-400 hover:text-orange-600 transition-colors"
                        title="Edit"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button type="button"
                        onClick={() => toggleExpanded(word.id)}
                        className="p-2 text-gray-400 hover:text-gray-600 transition-colors"
                      >
                        {expandedWord === word.id ? (
                          <ChevronUp className="w-5 h-5" />
                        ) : (
                          <ChevronDown className="w-5 h-5" />
                        )}
                      </button>
                      <button type="button"
                        onClick={() => removeWord(word.id)}
                        className="p-2 text-red-400 hover:text-red-600 transition-colors"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {expandedWord === word.id && (
                    <div className="mt-4 pt-4 border-t border-gray-100 space-y-4">
                      {word.example && (
                        <div>
                          <h4 className="text-sm font-semibold text-gray-700 mb-2">
                            Example Sentence
                          </h4>
                          <div className="bg-gray-50 rounded-lg p-3">
                            <div className="flex items-start gap-2 mb-1">
                              <p className="text-gray-900 flex-1">{cleanExampleText(word.example)}</p>
                              <PronunciationButton
                                text={cleanExampleText(word.example)}
                                language={targetLanguage}
                                size="sm"
                              />
                            </div>
                            {word.exampleEn && (
                              <div className="flex items-start gap-2">
                                <p className="text-gray-600 text-sm flex-1">{cleanExampleText(word.exampleEn)}</p>
                                <PronunciationButton
                                  text={cleanExampleText(word.exampleEn)}
                                  language="English"
                                  size="sm"
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                      {word.notes && (
                        <div>
                          <h4 className="text-sm font-semibold text-gray-700 mb-2">
                            Personal Notes
                          </h4>
                          <div className="bg-yellow-50 rounded-lg p-3">
                            <p className="text-gray-800 text-sm">{word.notes}</p>
                          </div>
                        </div>
                      )}
                      {word.reviewData && (
                        <div className="grid grid-cols-2 gap-4 text-sm">
                          <div>
                            <h4 className="text-xs font-semibold text-gray-700 mb-1">
                              Review Interval
                            </h4>
                            <p className="text-gray-600">
                              {Math.round(word.reviewData.interval)} days
                            </p>
                          </div>
                          <div>
                            <h4 className="text-xs font-semibold text-gray-700 mb-1">
                              Next Review
                            </h4>
                            <p className="text-gray-600">
                              {new Date(word.reviewData.nextReview).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
            ))
          )}
        </div>

        {/* Old empty state removed - now handled above */}
        {false && sortedWords.length === 0 && (
          <div className="text-center py-12">
            <BookOpen className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              {searchQuery || filterLevel !== 'all' || filterTag !== 'all'
                ? "No words match your filters"
                : `No Saved Words Yet`}
            </h3>
            <p className="text-gray-600 mb-4">
              {searchQuery || filterLevel !== 'all' || filterTag !== 'all'
                ? "Try adjusting your search or filters"
                : `Start clicking on ${targetLanguage} words in posts to save them!`}
            </p>
            {!(searchQuery || filterLevel !== 'all' || filterTag !== 'all') && (
              <div className="bg-orange-50 border border-orange-200 rounded-lg p-4 max-w-md mx-auto">
                <div className="text-sm text-orange-800">
                  <strong>Tip:</strong> Click on any {targetLanguage} word in the news
                  feed to see its meaning, pronunciation, and save it
                  for later review.
                </div>
              </div>
            )}
          </div>
        )}
    </div>
  )
}

export default Dictionary
