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
import { FluentLogo } from "@/components/ui/FluentLogo"
import { useAuth } from "@/contexts/AuthContext"
import { updateUserProfile } from "@/services/localDatabaseService"
import DataTab from "./Profile/DataTab"
import DictionariesTab from "./Profile/DictionariesTab"
import AiTab from "./Profile/AiTab"
import { WEBLLM_MODELS } from "@/engine/ai.js"
import LearningTab from "./Profile/LearningTab"

const Settings = ({ userProfile, onProfileUpdate, onBack }) => {
  const { currentUser } = useAuth()
  // FIXED: Add active tab state for tab navigation
  const [activeTab, setActiveTab] = useState("learning")
  const [formData, setFormData] = useState({
    nativeLanguage: userProfile?.nativeLanguages?.[0] || "English",
    targetLanguage: userProfile?.targetLanguage || "Japanese",
    learningLevel: userProfile?.level || "3",
    // Appearance settings
    theme: userProfile?.settings?.appearance?.theme || "light",
    // Learning settings
    intermediateMode: userProfile?.settings?.learning?.intermediateMode ?? true,
    onlineLookup: userProfile?.settings?.learning?.onlineLookup ?? "auto", // see onlineAllowed() in src/engine/lookup.js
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
      title: "Learning Preferences",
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
      component: <DictionariesTab formData={formData} handleInputChange={handleInputChange} />,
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
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center space-x-4">
              <button type="button"
                onClick={onBack}
                className="p-2 hover:bg-gray-100 rounded-lg transition-all duration-300"
              >
                <ArrowLeft className="w-5 h-5 text-gray-600" />
              </button>
              <div className="w-7 h-7">
                <FluentLogo
                  variant="short"
                  className="w-full h-full"
                  alt="Fluent"
                />
              </div>
              <h1 className="text-xl font-semibold text-gray-900">Settings</h1>
            </div>
            <Button
              onClick={handleSave}
              disabled={isLoading}
              className="bg-orange-600 hover:bg-orange-700 text-white transition-all duration-300"
            >
              {isLoading ? (
                <div className="flex items-center space-x-2">
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  <span>Saving...</span>
                </div>
              ) : (
                <span>Save Changes</span>
              )}
            </Button>
          </div>
        </div>
      </header>

      {/* FIXED: Added tab navigation */}
      <div className="bg-white border-b border-gray-200 sticky top-16 z-10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav
            className="flex space-x-2 sm:space-x-8"
            aria-label="Settings tabs"
          >
            {settingsSections.map((section) => {
              const Icon = section.icon
              return (
                <button type="button"
                  key={section.id}
                  onClick={() => setActiveTab(section.id)}
                  className={`
                    flex items-center space-x-2 py-4 px-1 border-b-2 font-medium text-sm transition-colors
                    ${
                      activeTab === section.id
                        ? "border-orange-500 text-orange-600"
                        : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                    }
                  `}
                >
                  <Icon className="w-4 h-4" />
                  <span className="hidden sm:inline">{section.title}</span>
                </button>
              )
            })}
          </nav>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24">
        <div className="space-y-6">
          {/* FIXED: Only render the active tab's content */}
          {settingsSections
            .filter((section) => section.id === activeTab)
            .map((section) => {
              const Icon = section.icon
              return (
                <div
                  key={section.id}
                  className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden"
                >
                  <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
                    <div className="flex items-center space-x-3">
                      <Icon className="w-5 h-5 text-gray-600" />
                      <h2 className="text-lg font-semibold text-gray-900">
                        {section.title}
                      </h2>
                    </div>
                  </div>

                  <div className="p-6">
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
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent disabled:bg-gray-100 disabled:cursor-not-allowed transition-all duration-300"
                              />
                            )}
                            {item.type === "textarea" && (
                              <textarea id={`setting-${item.name}`}
                                name={item.name}
                                value={item.value}
                                onChange={handleInputChange}
                                placeholder={item.placeholder}
                                rows="3"
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all duration-300"
                              />
                            )}
                            {item.type === "checkbox" && (
                              <div className="flex items-center">
                                <input id={`setting-${item.name}`}
                                  type="checkbox"
                                  name={item.name}
                                  checked={item.checked}
                                  onChange={handleInputChange}
                                  className="w-4 h-4 text-orange-600 border-gray-300 rounded focus:ring-orange-500 transition-all duration-300"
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
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all duration-300"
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
                </div>
              )
            })}

        </div>
      </div>

      {/* Success Popup */}
      {showSuccessPopup && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 animate-fadeIn">
          <div className="bg-white rounded-lg p-8 max-w-sm w-full mx-4 text-center animate-scaleIn">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Check className="w-10 h-10 text-green-600" />
            </div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">
              Settings Saved!
            </h3>
            <p className="text-gray-600">
              Your changes have been saved successfully.
            </p>
          </div>
        </div>
      )}

    </div>
  )
}

export default Settings
