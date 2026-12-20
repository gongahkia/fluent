import {
  ArrowLeft,
  RotateCcw,
  Settings,
  Shuffle,
} from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { AI_TASKS, buildPrompt, parseCloze } from "@/engine/ai.js"
import { generate } from "@/services/aiService"
import { getLanguageByName } from "@config/languages"
import { useAuth } from "@/contexts/AuthContext"
import { formatInterval, isDue, isMature, isNew, previewIntervals, Rating, reviewCard, sentenceParts } from "@/engine/review.js"
import {
  getFlashcardProgress,
  migrateFlashcardData,
  saveFlashcardProgress,
} from "@/services/localDatabaseService"
import { PronunciationButton } from "./ui/PronunciationButton"

const Flashcards = ({ userDictionary, onUpdateWord, userProfile, onBack }) => {
  // Get language configuration
  const targetLanguage = userProfile?.targetLanguage || "Japanese"
  const learning = userProfile?.settings?.learning || {}
  const [cloze, setCloze] = useState(null) // { id, loading?, data?, error? } AI example for the current card only; never saved
  const languageConfig = getLanguageByName(targetLanguage)
  const _langLabels = languageConfig.uiLabels
  const langFields = languageConfig.dictionaryFields
  const { currentUser } = useAuth()

  // Helper function to clean {{WORD:X}} markers from example sentences
  const cleanExampleText = (text) => {
    if (!text) return ""
    // Remove all {{WORD:X}} or {{word:X}} markers, leaving the surrounding text intact
    return text.replace(/\{\{(WORD|word):\s*\d+\}\}\s*/g, "")
  }

  const [quizStarted, setQuizStarted] = useState(false)
  const [currentCardIndex, setCurrentCardIndex] = useState(0)
  const [showAnswer, setShowAnswer] = useState(false)
  const [cardData, setCardData] = useState({})
  const [studyMode, setStudyMode] = useState("all") // 'all', 'new', 'review', 'due'
  const [showSettings, setShowSettings] = useState(false)
  const [shuffledWords, setShuffledWords] = useState([])
  const [keybinds, setKeybinds] = useState({
    showAnswer: " ",
    again: "1",
    hard: "2",
    good: "3",
    easy: "4",
  })

  const RATING = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy } // FSRS via src/engine/review.js

  // Initialize card data from database
  useEffect(() => {
    if (!currentUser) return

    const loadFlashcardData = async () => {
      // Try to migrate localStorage data first (one-time migration)
      await migrateFlashcardData(currentUser.id)

      // Load flashcard progress from database
      const result = await getFlashcardProgress(currentUser.id)
      if (result.success) {
        setCardData(result.data)
      }
    }

    loadFlashcardData()
  }, [currentUser])

  // Shuffle array using Fisher-Yates algorithm
  const shuffleArray = (array) => {
    const shuffled = [...array]
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
    }
    return shuffled
  }

  // Convert user dictionary to flashcard format
  const createFlashcardsFromDictionary = () => {
    if (!userDictionary || userDictionary.length === 0) {
      return []
    }

    return userDictionary.map((word) => ({
      id: word.id,
      word: word[langFields.word] || word.japanese || "",
      reading:
        word[langFields.reading] || word.hiragana || "",
      meaning: word[langFields.meaning] || word.english || "",
      example: word.example,
      exampleTranslation: word.exampleEn,
      level: word.level,
      source: word.source,
      dateAdded: word.dateAdded,
      surface: word.surface, // form the word had in the saved sentence
      cardInfo: cardData[word.id] || {},
    }))
  }

  const allFlashcards = createFlashcardsFromDictionary()

  // Filter flashcards based on study mode
  const getFilteredFlashcards = () => {
    const now = new Date()

    switch (studyMode) {
      case "new": {
        // Words never studied before
        return allFlashcards.filter((card) => isNew(cardData[card.id]))
      }
      case "review": {
        // Words currently being reviewed (not mastered)
        return allFlashcards.filter((card) => !isNew(cardData[card.id]) && !isMature(cardData[card.id])) // not mastered (stability < 3 weeks)
      }
      case "due": {
        // Words that are due for review
        return allFlashcards.filter((card) => isNew(cardData[card.id]) || isDue(cardData[card.id], now)) // new cards are always due
      }
      default:
        return allFlashcards
    }
  }

  const handleStartQuiz = () => {
    const filtered = getFilteredFlashcards()
    const shuffled = shuffleArray(filtered)
    setShuffledWords(shuffled)
    setQuizStarted(true)
    setCurrentCardIndex(0)
    setShowAnswer(false)
  }

  const handleBackToStart = () => {
    setQuizStarted(false)
    setCurrentCardIndex(0)
    setShowAnswer(false)
    setShuffledWords([])
  }

  const flashcards = quizStarted ? shuffledWords : []
  const currentCard = flashcards[currentCardIndex]
  const intervals = currentCard ? previewIntervals(currentCard.cardInfo) : null // what each rating would schedule
  const label = (key) => (intervals ? formatInterval(intervals[RATING[key]]) : "")

  // optional AI: a fresh fill-in-the-blank sentence for the word on this card
  const makeCloze = async (card) => {
    setCloze({ id: card.id, loading: true })
    try {
      const reply = await generate(buildPrompt(AI_TASKS.CLOZE, { languageName: targetLanguage, word: card.word, level: userProfile?.level }), { engine: learning.aiEngine, modelId: learning.aiModel })
      const data = parseCloze(reply, card.word)
      setCloze(data ? { id: card.id, data } : { id: card.id, error: "The model's answer did not use the word; try again." })
    } catch (e) {
      setCloze({ id: card.id, error: e.message })
    }
  }

  const handleRating = async (rating) => {
    if (!currentCard || !currentUser) return

    const { progress: updatedInfo } = reviewCard(currentCard.cardInfo, RATING[rating])
    const newCardData = {
      ...cardData,
      [currentCard.id]: updatedInfo,
    }

    setCardData(newCardData)

    // Save to database
    await saveFlashcardProgress(currentUser.id, currentCard.id, updatedInfo)

    // Update word in dictionary if callback provided
    if (onUpdateWord) {
      onUpdateWord(currentCard.id, { reviewData: updatedInfo })
    }

    handleNext()
  }

  const handleNext = () => {
    if (flashcards.length === 0) return
    setShowAnswer(false)
    setCurrentCardIndex((prev) => (prev + 1) % flashcards.length)
  }

  const handleStudyModeChange = (newMode) => {
    setStudyMode(newMode)
    if (quizStarted) {
      // Restart quiz with new mode
      handleBackToStart()
    }
  }

  const resetProgress = async () => {
    if (
      confirm(
        "Are you sure you want to reset all progress? This cannot be undone."
      )
    ) {
      setCardData({})
      setCurrentCardIndex(0)
      setShowAnswer(false)
    }
  }

  const ratingRef = useRef(handleRating) // keyboard handler always calls the latest handleRating (it closes over the current card)
  ratingRef.current = handleRating

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyPress = (e) => {
      // Don't trigger if user is typing in an input
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")
        return

      if (!quizStarted) return

      if (!showAnswer && e.key === keybinds.showAnswer) {
        setShowAnswer(true)
        e.preventDefault()
      } else if (showAnswer) {
        if (e.key === keybinds.again) {
          ratingRef.current("again")
          e.preventDefault()
        } else if (e.key === keybinds.hard) {
          ratingRef.current("hard")
          e.preventDefault()
        } else if (e.key === keybinds.good) {
          ratingRef.current("good")
          e.preventDefault()
        } else if (e.key === keybinds.easy) {
          ratingRef.current("easy")
          e.preventDefault()
        }
      }
    }

    window.addEventListener("keydown", handleKeyPress)
    return () => window.removeEventListener("keydown", handleKeyPress)
  }, [showAnswer, keybinds, quizStarted])

  // Get statistics
  const getStats = () => {
    const total = allFlashcards.length
    const newCards = allFlashcards.filter((card) => isNew(cardData[card.id])).length
    const mature = allFlashcards.filter((card) => !isNew(cardData[card.id]) && isMature(cardData[card.id])).length
    const learning = total - newCards - mature

    return { total, newCards, learning, mature }
  }

  const stats = getStats()
  const keyName = (k) => (k === " " ? "Space" : k) // shown in labels and hints

  // Show initial view with Start Quiz button
  if (!quizStarted) {
    return (
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center gap-3 mb-2">
            {onBack && (
              <button type="button"
                onClick={onBack}
                className="p-2 text-gray-600 hover:text-gray-900 transition-colors rounded-lg hover:bg-gray-100"
                title="Back to Saved Words"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div>
              <h1 className="text-[28px] leading-tight font-bold text-gray-900">Practice</h1>
              <p className="text-gray-600 mt-1">
                Cards come back on a schedule (FSRS) based on how well you remembered them.
              </p>
            </div>
          </div>
        </div>

        {/* Statistics */}
        <div className="border-y border-gray-200 py-5 mb-8">
          <h2 className="sr-only">Your progress</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
            <div>
              <div className="text-2xl font-bold text-gray-900">
                {stats.total}
              </div>
              <div className="text-sm text-gray-600">Saved</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-ink-blue dark:text-[#8FA8FF]">
                {stats.newCards}
              </div>
              <div className="text-sm text-gray-600">New</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-orange-700 dark:text-[#FF8A5C]">
                {stats.learning}
              </div>
              <div className="text-sm text-gray-600">Learning</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-gray-900">
                {stats.mature}
              </div>
              <div className="text-sm text-gray-600">Well learned</div>
            </div>
          </div>
        </div>

        {/* Study Mode Selection */}
        <div className="mb-8">
          <h2 className="font-semibold text-gray-900 mb-3">
            What to practise
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-gray-200 border border-gray-200 rounded overflow-hidden">
            <button type="button"
              onClick={() => handleStudyModeChange("due")}
              aria-pressed={studyMode === "due"}
              className={`px-4 py-3 text-sm text-left transition-colors ${
                studyMode === "due"
                  ? "bg-gray-100 text-gray-900 shadow-[inset_0_-2px_0_var(--color-gray-900)]"
                  : "bg-white text-gray-700 hover:bg-gray-50"
              }`}
            >
              <div className="font-bold">Due</div>
              <div className="text-xs opacity-90">
                {
                  allFlashcards.filter((card) => {
                    if (!cardData[card.id]) return true
                    const nextReview = new Date(cardData[card.id].nextReview)
                    return nextReview <= new Date()
                  }).length
                }{" "}
                words
              </div>
            </button>
            <button type="button"
              onClick={() => handleStudyModeChange("new")}
              aria-pressed={studyMode === "new"}
              className={`px-4 py-3 text-sm text-left transition-colors ${
                studyMode === "new"
                  ? "bg-gray-100 text-gray-900 shadow-[inset_0_-2px_0_var(--color-gray-900)]"
                  : "bg-white text-gray-700 hover:bg-gray-50"
              }`}
            >
              <div className="font-bold">New</div>
              <div className="text-xs opacity-90">{stats.newCards} words</div>
            </button>
            <button type="button"
              onClick={() => handleStudyModeChange("review")}
              aria-pressed={studyMode === "review"}
              className={`px-4 py-3 text-sm text-left transition-colors ${
                studyMode === "review"
                  ? "bg-gray-100 text-gray-900 shadow-[inset_0_-2px_0_var(--color-gray-900)]"
                  : "bg-white text-gray-700 hover:bg-gray-50"
              }`}
            >
              <div className="font-bold">Review</div>
              <div className="text-xs opacity-90">{stats.learning} words</div>
            </button>
            <button type="button"
              onClick={() => handleStudyModeChange("all")}
              aria-pressed={studyMode === "all"}
              className={`px-4 py-3 text-sm text-left transition-colors ${
                studyMode === "all"
                  ? "bg-gray-100 text-gray-900 shadow-[inset_0_-2px_0_var(--color-gray-900)]"
                  : "bg-white text-gray-700 hover:bg-gray-50"
              }`}
            >
              <div className="font-bold">All</div>
              <div className="text-xs opacity-90">{stats.total} words</div>
            </button>
          </div>
        </div>

        {/* Start Quiz Button */}
        {getFilteredFlashcards().length > 0 ? (
          <div>
            <button type="button"
              onClick={handleStartQuiz}
              className="inline-flex items-center gap-3 px-6 py-3 bg-orange-600 text-white rounded font-semibold text-lg hover:bg-orange-700 transition-colors"
            >
              <Shuffle className="w-5 h-5" aria-hidden="true" />
              Start Random Quiz ({getFilteredFlashcards().length} words)
            </button>
          </div>
        ) : (
          <div className="py-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              {stats.total === 0
                ? "No saved words yet"
                : studyMode === "new"
                  ? "No new words"
                  : studyMode === "due"
                    ? "Nothing due right now"
                    : studyMode === "review"
                      ? "No words to review"
                      : "No words in this group"}
            </h3>
            <p className="text-gray-600">
              {stats.total === 0
                ? "Save words while you read (click a word, then Save to my words) and they appear here."
                : studyMode === "new"
                  ? "All words have been studied at least once."
                  : studyMode === "due"
                    ? "You're up to date. Cards come back when they're due."
                    : studyMode === "review"
                      ? "No words are currently in review."
                      : "Try selecting a different study mode."}
            </p>
          </div>
        )}
      </div>
    )
  }

  // Show flashcard study UI when quiz is started
  return (
    <div className="max-w-4xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h1 className="text-[28px] leading-tight font-bold text-gray-900">Practice</h1>
            <p className="text-gray-600">
              {studyMode === "all"
                ? "All words"
                : studyMode === "new"
                  ? "New words"
                  : studyMode === "due"
                    ? "Due for review"
                    : "Review"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button"
              onClick={() => setShowSettings(!showSettings)}
              className="p-2 text-gray-600 hover:text-gray-900 transition-colors"
              title="Settings"
            >
              <Settings className="w-5 h-5" />
            </button>
            <button type="button"
              onClick={resetProgress}
              className="flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span className="text-sm">Reset</span>
            </button>
            <button type="button"
              onClick={onBack || handleBackToStart}
              className="px-3 py-2 text-sm border border-gray-300 text-gray-800 rounded hover:bg-gray-50 transition-colors"
            >
              Exit Quiz
            </button>
          </div>
        </div>
      </div>

      <div>
        {/* Settings Modal */}
        {showSettings && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">
                Keyboard Shortcuts
              </h2>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-gray-700">Show Answer</span>
                  <input
                    type="text"
                    value={keybinds.showAnswer}
                    onChange={(e) =>
                      setKeybinds({ ...keybinds, showAnswer: e.target.value })
                    }
                    className="w-16 px-2 py-1 border border-gray-300 rounded text-center"
                    maxLength="1"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-700">Again</span>
                  <input
                    type="text"
                    value={keybinds.again}
                    onChange={(e) =>
                      setKeybinds({ ...keybinds, again: e.target.value })
                    }
                    className="w-16 px-2 py-1 border border-gray-300 rounded text-center"
                    maxLength="1"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-700">Hard</span>
                  <input
                    type="text"
                    value={keybinds.hard}
                    onChange={(e) =>
                      setKeybinds({ ...keybinds, hard: e.target.value })
                    }
                    className="w-16 px-2 py-1 border border-gray-300 rounded text-center"
                    maxLength="1"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-700">Good</span>
                  <input
                    type="text"
                    value={keybinds.good}
                    onChange={(e) =>
                      setKeybinds({ ...keybinds, good: e.target.value })
                    }
                    className="w-16 px-2 py-1 border border-gray-300 rounded text-center"
                    maxLength="1"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-700">Easy</span>
                  <input
                    type="text"
                    value={keybinds.easy}
                    onChange={(e) =>
                      setKeybinds({ ...keybinds, easy: e.target.value })
                    }
                    className="w-16 px-2 py-1 border border-gray-300 rounded text-center"
                    maxLength="1"
                  />
                </div>
              </div>
              <button type="button"
                onClick={() => setShowSettings(false)}
                className="mt-6 w-full bg-orange-600 text-white py-2 rounded-lg hover:bg-orange-700 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        )}

        {flashcards.length > 0 ? (
          <>
            {/* Progress Bar */}
            <div className="mb-8">
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm font-medium text-gray-700">
                  Card {currentCardIndex + 1} of {flashcards.length}
                </span>
                {currentCard.cardInfo.nextReview && (
                  <span className="text-sm text-gray-500">
                    Next review:{" "}
                    {new Date(
                      currentCard.cardInfo.nextReview
                    ).toLocaleDateString()}
                  </span>
                )}
              </div>
              <div className="w-full bg-gray-200 h-[3px]">
                <div
                  className="bg-gray-900 h-[3px] transition-[width] duration-300 motion-reduce:transition-none"
                  style={{
                    width: `${((currentCardIndex + 1) / flashcards.length) * 100}%`,
                  }}
                ></div>
              </div>
            </div>

            {/* Flashcard */}
            <div className="relative bg-white rounded border border-gray-200 shadow-[0_16px_40px_rgba(27,34,51,.10)] dark:shadow-none px-6 py-10 sm:px-10 mb-6 min-h-96 flex flex-col justify-center">
              <span aria-hidden="true" className="absolute -top-px right-10 w-3.5 h-7 bg-orange-500 [clip-path:polygon(0_0,100%_0,100%_100%,50%_74%,0_100%)]" />
              <div className="text-center">
                {currentCard.cardInfo.interval > 0 && (
                  <p className="mb-4 text-sm text-gray-600">Last gap: {Math.round(currentCard.cardInfo.interval)} days</p>
                )}

                <div className="mb-6">
                  <div className="flex items-center justify-center gap-3 mb-3">
                    <h2 className="tl text-6xl text-gray-900" lang={languageConfig.id}>
                      {currentCard.word}
                    </h2>
                    <PronunciationButton
                      text={currentCard.word}
                      language={targetLanguage}
                      size="lg"
                    />
                  </div>
                  <p className="tl text-xl text-gray-600" lang={languageConfig.id}>{currentCard.reading}</p>
                  {learning.aiEnabled && (cloze?.id !== currentCard.id ? (
                    <button type="button" onClick={() => makeCloze(currentCard)} className="mt-3 text-sm text-orange-700 underline">New example sentence (AI)</button>
                  ) : (
                    <div className="tl mt-6 border border-dashed border-gray-300 rounded p-3 text-gray-800" data-testid="ai-cloze">
                      {cloze.loading ? <p className="text-sm">Thinking… (on-device AI)</p> : cloze.error ? <p className="text-sm text-red-600">{cloze.error}</p> : (
                        <>
                          <p className="text-lg">{cloze.data.before}<mark className="bg-marker/45 text-gray-900 rounded-sm px-1">{showAnswer ? cloze.data.answer : "＿＿"}</mark>{cloze.data.after}</p>
                          {showAnswer && cloze.data.translation && <p className="font-sans text-sm text-gray-600 mt-1">{cloze.data.translation}</p>}
                          <p className="font-sans text-xs text-gray-500 mt-1">AI suggestion: may be wrong</p>
                        </>
                      )}
                    </div>
                  ))}
                  {currentCard.example && (
                    <div className="tl flex items-start justify-center gap-2 mt-6 text-xl leading-relaxed text-gray-800" data-testid="card-sentence" lang={languageConfig.id}>
                      <p>
                        {sentenceParts(cleanExampleText(currentCard.example), [currentCard.surface, currentCard.word]).map((part, i) =>
                          part.match ? <mark key="word" className="bg-marker/45 text-gray-900 rounded-sm px-0.5">{part.text}</mark> : <span key={i === 0 ? "before" : "after"}>{part.text}</span>)}
                      </p>
                      <PronunciationButton text={cleanExampleText(currentCard.example)} language={targetLanguage} size="sm" />
                    </div>
                  )}
                </div>

                {showAnswer ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-center gap-3 mb-4">
                      <div className="text-3xl font-semibold text-gray-900">
                        {currentCard.meaning}
                      </div>
                      <PronunciationButton
                        text={currentCard.meaning}
                        language="English"
                        size="default"
                      />
                    </div>
                    {currentCard.example && currentCard.exampleTranslation && (
                      <div className="bg-gray-50 rounded-lg p-4 mt-4">
                        {currentCard.exampleTranslation && (
                          <div className="flex items-start gap-2">
                            <p className="text-gray-600 text-sm flex-1">
                              {cleanExampleText(currentCard.exampleTranslation)}
                            </p>
                            <PronunciationButton
                              text={cleanExampleText(currentCard.exampleTranslation)}
                              language="English"
                              size="sm"
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <button type="button"
                    onClick={() => setShowAnswer(true)}
                    className="bg-orange-600 text-white px-8 py-4 rounded-lg font-medium hover:bg-orange-700 transition-colors text-lg"
                  >
                    Show answer
                  </button>
                )}
              </div>
            </div>

            {/* Controls */}
            <div className="flex justify-center gap-3">
              {showAnswer ? (
                <>
                  <button type="button"
                    onClick={() => handleRating("again")}
                    className="flex-1 max-w-xs bg-white text-gray-900 border border-gray-300 px-4 py-3 rounded font-medium hover:bg-gray-50 transition-colors"
                  >
                    <div className="text-lg font-bold">Again</div>
                    <div className="text-sm opacity-80">
                      {label("again")}, key {keyName(keybinds.again)}
                    </div>
                  </button>
                  <button type="button"
                    onClick={() => handleRating("hard")}
                    className="flex-1 max-w-xs bg-white text-gray-900 border border-gray-300 px-4 py-3 rounded font-medium hover:bg-gray-50 transition-colors"
                  >
                    <div className="text-lg font-bold">Hard</div>
                    <div className="text-sm opacity-80">
                      {label("hard")}, key {keyName(keybinds.hard)}
                    </div>
                  </button>
                  <button type="button"
                    onClick={() => handleRating("good")}
                    className="flex-1 max-w-xs bg-orange-600 text-white px-4 py-3 rounded font-medium hover:bg-orange-700 transition-colors"
                  >
                    <div className="text-lg font-bold">Good</div>
                    <div className="text-sm opacity-80">
                      {label("good")}, key {keyName(keybinds.good)}
                    </div>
                  </button>
                  <button type="button"
                    onClick={() => handleRating("easy")}
                    className="flex-1 max-w-xs bg-white text-gray-900 border border-gray-300 px-4 py-3 rounded font-medium hover:bg-gray-50 transition-colors"
                  >
                    <div className="text-lg font-bold">Easy</div>
                    <div className="text-sm opacity-80">
                      {label("easy")}, key {keyName(keybinds.easy)}
                    </div>
                  </button>
                </>
              ) : (
                <div className="text-center text-gray-500 text-sm">
                  <p>
                    Press{" "}
                    <kbd className="px-1.5 py-0.5 border border-b-2 border-gray-300 rounded text-gray-900 text-xs font-semibold">
                      {keyName(keybinds.showAnswer)}
                    </kbd>{" "}
                    to show the answer
                  </p>
                </div>
              )}
            </div>
          </>
        ) : (
          /* Empty State */
          <div className="text-center py-12">
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              No words to practise
            </h3>
            <p className="text-gray-600 mb-4">
              Save words while you read and they appear here.
            </p>
            <button type="button"
              onClick={handleBackToStart}
              className="text-orange-600 hover:text-orange-700 font-medium underline underline-offset-4"
            >
              Back
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export default Flashcards
