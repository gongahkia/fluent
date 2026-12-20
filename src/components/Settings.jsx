import {
  ArrowLeft,
  BookOpen,
  Check,
  Database,
  Globe,
  Moon,
  Sparkles,
  Sun,
} from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/contexts/AuthContext"
import { updateUserProfile } from "@/services/localDatabaseService"
import DataTab from "./Profile/DataTab"
import DictionariesTab from "./Profile/DictionariesTab"
import AiTab from "./Profile/AiTab"
import { WEBLLM_MODELS } from "@/engine/ai.js"
import LearningTab from "./Profile/LearningTab"

const Settings = ({ userProfile, onProfileUpdate, onBack, initialTab = "learning" }) => {
  const { currentUser } = useAuth()
  // FIXED: Add active tab state for tab navigation
  const [activeTab, setActiveTab] = useState(initialTab)
  const [formData, setFormData] = useState({
    nativeLanguage: userProfile?.nativeLanguages?.[0] || "English",
    targetLanguage: userProfile?.targetLanguage || "Japanese",
    learningLevel: userProfile?.level || "3",
    // Appearance settings
    theme: userProfile?.settings?.appearance?.theme || "auto",
    // Learning settings
    intermediateMode: userProfile?.settings?.learning?.intermediateMode ?? true,
    onlineLookup: userProfile?.settings?.learning?.onlineLookup ?? "auto", // see onlineState() in src/engine/lookup.js
    onlineConsent: userProfile?.settings?.learning?.onlineConsent, // undefined until the learner chooses
    aiEnabled: userProfile?.settings?.learning?.aiEnabled ?? false, // optional on-device AI, off until the user sets it up
    aiEngine: userProfile?.settings?.learning?.aiEngine ?? "auto",
    aiModel: userProfile?.settings?.learning?.aiModel ?? WEBLLM_MODELS[0].id,
  })

  const [isLoading, setIsLoading] = useState(false)
  const [showSuccessPopup, setShowSuccessPopup] = useState(false)

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target
    if (name === "theme") {
      const preferred = value
      const resolved =
        preferred === "auto"
          ? window.matchMedia?.("(prefers-color-scheme: dark)")?.matches
            ? "dark"
            : "light"
          : preferred

      const isDark = resolved === "dark"
      document.documentElement.classList.toggle("dark", isDark)
      document.body?.classList?.toggle?.("dark", isDark)
      try {
        localStorage.setItem("fluent:theme", preferred)
      } catch {
        // ignore
      }
    }

    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }))
  }

  const handleSave = async () => {
    if (!currentUser) return

    setIsLoading(true)

    try {

      const profileUpdates = {
        nativeLanguage: formData.nativeLanguage,
        targetLanguage: formData.targetLanguage,
        level: parseInt(formData.learningLevel, 10),
        settings: {
          appearance: {
            theme: formData.theme,
          },
          learning: {
            ...userProfile?.settings?.learning, // keep learning settings this form doesn't show
            intermediateMode: Boolean(formData.intermediateMode),
            onlineLookup: formData.onlineLookup,
            onlineConsent: formData.onlineConsent,
            aiEnabled: Boolean(formData.aiEnabled),
            aiEngine: formData.aiEngine,
            aiModel: formData.aiModel,
          },
        },
      }

      const result = await updateUserProfile(currentUser.id, profileUpdates)
      if (!result.success) throw new Error(result.error)
      onProfileUpdate(profileUpdates)

      setIsLoading(false)
      setShowSuccessPopup(true)
      setTimeout(() => {
        setShowSuccessPopup(false)
      }, 2000)
    } catch (error) {
      console.error("Error saving settings:", error)
      setIsLoading(false)
      alert("Error saving settings. Please try again.")
    }
  }

  const settingsSections = [
    {
      id: "learning",
      title: "Learning",
      icon: Globe,
      component: (
        <LearningTab
          formData={formData}
          handleInputChange={handleInputChange}
          showIntermediateModeToggle
        />
      ),
    },
    {
      id: "appearance",
      title: "Appearance",
      icon: formData.theme === "dark" ? Moon : Sun,
      items: [
        {
          label: "Theme",
          type: "select",
          name: "theme",
          value: formData.theme,
          options: [
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
            { value: "auto", label: "Auto" },
          ],
        },
      ],
    },
    {
      id: "dictionaries",
      title: "Dictionaries",
      icon: BookOpen,
      component: <DictionariesTab formData={formData} handleInputChange={handleInputChange} setOnlineConsent={(onlineConsent) => setFormData((f) => ({ ...f, onlineConsent }))} />,
    },
    {
      id: "ai",
      title: "AI",
      icon: Sparkles,
      component: <AiTab formData={formData} handleInputChange={handleInputChange} />,
    },
    {
      id: "data",
      title: "Data",
      icon: Database,
      component: <DataTab />,
    },
  ]

  return (
    <div className="min-h-screen bg-white">
      <header className="bg-white/95 backdrop-blur border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14">
            <div className="flex items-center gap-3">
              <button type="button"
                onClick={onBack}
                aria-label="Back to saved words"
                className="p-2 -ml-2 hover:bg-gray-50 rounded text-gray-600 hover:text-gray-900"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h1 className="text-xl font-bold text-gray-900">Settings</h1>
            </div>
            <Button
              onClick={handleSave}
              disabled={isLoading}
              className="bg-orange-600 hover:bg-orange-700 text-white rounded font-semibold"
            >
              {isLoading ? (
                <div className="flex items-center space-x-2">
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  <span>Saving…</span>
                </div>
              ) : (
                <span>Save changes</span>
              )}
            </Button>
          </div>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 md:grid md:grid-cols-[176px_1fr] md:gap-10">
        <div className="border-b border-gray-200 md:border-b-0 md:pt-8">
          <nav
            className="flex overflow-x-auto md:flex-col md:sticky md:top-20"
            aria-label="Settings sections"
          >
            {settingsSections.map((section) => {
              const Icon = section.icon
              return (
                <button type="button"
                  key={section.id}
                  onClick={() => setActiveTab(section.id)}
                  aria-current={activeTab === section.id ? "page" : undefined}
                  className={`
                    flex items-center gap-2 shrink-0 px-3 py-3 md:py-2 text-sm text-left border-b-2 md:border-b-0 md:border-l-2
                    ${
                      activeTab === section.id
                        ? "border-gray-900 text-gray-900 font-semibold"
                        : "border-transparent text-gray-600 hover:text-gray-900"
                    }
                  `}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  <span>{section.title}</span>
                </button>
              )
            })}
          </nav>
        </div>

      <div className="py-8 pb-24 md:pb-12 min-w-0">
        <div className="space-y-6">
          {/* FIXED: Only render the active tab's content */}
          {settingsSections
            .filter((section) => section.id === activeTab)
            .map((section) => {
              return (
                <section
                  key={section.id}
                  aria-labelledby={`settings-${section.id}`}
                >
                  <h2 id={`settings-${section.id}`} className="text-[22px] font-bold text-gray-900 mb-6">
                    {section.title}
                  </h2>

                  <div>
                    {section.component ? (
                      section.component
                    ) : (
                      <div className="space-y-4">
                        {section.items?.map((item) => (
                          <div key={item.name} className="space-y-2">
                            <label htmlFor={`setting-${item.name}`} className="block text-sm font-medium text-gray-700">
                              {item.label}
                            </label>
                            {item.type === "input" && (
                              <input id={`setting-${item.name}`}
                                type="text"
                                name={item.name}
                                value={item.value}
                                onChange={handleInputChange}
                                placeholder={item.placeholder}
                                disabled={item.disabled}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-ink-blue focus:border-transparent disabled:bg-gray-100 disabled:cursor-not-allowed transition-all duration-300"
                              />
                            )}
                            {item.type === "textarea" && (
                              <textarea id={`setting-${item.name}`}
                                name={item.name}
                                value={item.value}
                                onChange={handleInputChange}
                                placeholder={item.placeholder}
                                rows="3"
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-ink-blue focus:border-transparent transition-all duration-300"
                              />
                            )}
                            {item.type === "checkbox" && (
                              <div className="flex items-center">
                                <input id={`setting-${item.name}`}
                                  type="checkbox"
                                  name={item.name}
                                  checked={item.checked}
                                  onChange={handleInputChange}
                                  className="w-4 h-4 text-orange-600 border-gray-300 rounded focus:ring-ink-blue transition-all duration-300"
                                />
                                <label htmlFor={`setting-${item.name}`} className="ml-3 text-sm text-gray-600">
                                  {item.help}
                                </label>
                              </div>
                            )}
                            {item.type === "select" && (
                              <select id={`setting-${item.name}`}
                                name={item.name}
                                value={item.value}
                                onChange={handleInputChange}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-ink-blue focus:border-transparent transition-all duration-300"
                              >
                                {item.options?.map((option) => (
                                  <option
                                    key={option.value}
                                    value={option.value}
                                  >
                                    {option.label}
                                  </option>
                                ))}
                              </select>
                            )}
                            {item.help && item.type !== "checkbox" && (
                              <p className="text-xs text-gray-500">
                                {item.help}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              )
            })}

        </div>
      </div>
      </div>

      {showSuccessPopup && (
        <output className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded bg-gray-900 px-4 py-2.5 text-sm text-[var(--background)] shadow-[0_12px_32px_rgba(27,34,51,.2)]">
          <Check className="w-4 h-4" aria-hidden="true" /> Settings saved
        </output>
      )}

    </div>
  )
}

export default Settings
