import { Settings as SettingsIcon } from "lucide-react";
import { useState, useEffect } from "react";
import DictionaryWithPractice from "./components/DictionaryWithPractice";
import Onboarding from "./components/Onboarding";
import Settings from "./components/Settings";
import MobileBottomBar from "./components/MobileBottomBar";
import LoadingScreen from "./components/ui/LoadingScreen";
import ErrorBoundary from "./components/ui/ErrorBoundary";
import { FluentLogo } from "./components/ui/FluentLogo";
import Toast from "./components/ui/Toast";
import { useAuth } from "./contexts/AuthContext";
import {
  removeWordFromDictionary as removeWordFromDb,
  onDictionaryChange,
  getUserDictionary,
  getUserProfile,
  updateUserProfile,
} from "./services/localDatabaseService";
import { prewarmTranslationCacheFromDictionary } from "./lib/wordDatabase";
import { addToastListener } from "./lib/toastBus";
import { DEFAULT_TARGET_LANGUAGE } from "../config/languages";
import "./App.css";

function App() {
  const { currentUser, userProfile, setUserProfile } = useAuth();
  const [showLoadingScreen, setShowLoadingScreen] = useState(true);
  const [showPostOnboardingLoading, setShowPostOnboardingLoading] = useState(false);
  const [currentView, setCurrentView] = useState("dictionary"); // 'dictionary', 'flashcards' or 'settings'
  const [userDictionary, setUserDictionary] = useState([]);
  const [toastState, setToastState] = useState(null);

  // Apply appearance theme (light/dark/auto) globally
  useEffect(() => {
    const preferred =
      userProfile?.settings?.appearance?.theme ||
      localStorage.getItem("fluent:theme") ||
      "light"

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
  }, [userProfile?.settings?.appearance?.theme])

  // Global toast host (used by translation errors and other non-component code)
  useEffect(() => {
    return addToastListener((detail) => {
      if (!detail?.message) return;
      setToastState({ message: detail.message, icon: detail.icon, duration: detail.duration });
    });
  }, []);

  // Load dictionary and keep it in sync with local storage
  useEffect(() => {
    const targetLanguage = DEFAULT_TARGET_LANGUAGE
    const apply = (words) => {
      setUserDictionary(words);
      prewarmTranslationCacheFromDictionary(words, targetLanguage);
    };
    getUserDictionary(currentUser.id, targetLanguage).then((result) => {
      if (result.success) apply(result.data);
    });
    return onDictionaryChange(currentUser.id, apply, targetLanguage);
  }, [currentUser]);

  const hasCompletedOnboarding =
    userProfile?.onboardingCompleted === true ||
    Boolean(userProfile?.level && userProfile?.targetLanguage && userProfile?.nativeLanguages?.length);

  const handleOnboardingComplete = async (profile) => {
    const profileWithFlag = { ...profile, onboardingCompleted: true, completedAt: new Date().toISOString() };
    const result = await updateUserProfile(currentUser.id, profileWithFlag);
    if (!result.success) {
      alert('Failed to save your profile. Please try again.');
      return;
    }
    const refreshed = await getUserProfile(currentUser.id);
    setUserProfile(refreshed.success ? refreshed.data : (prev) => ({ ...prev, ...profileWithFlag }));
    setShowPostOnboardingLoading(true);
  };

  const handleProfileUpdate = (updatedProfile) => {
    setUserProfile((prev) => ({ ...prev, ...updatedProfile })); // Settings persists before calling this
    setCurrentView("dictionary");
  };

  const removeWordFromDictionary = async (wordId) => {
    await removeWordFromDb(currentUser.id, wordId); // onDictionaryChange refreshes state
  };

  if (showLoadingScreen) {
    return <LoadingScreen onLoadingComplete={() => setShowLoadingScreen(false)} />;
  }

  if (showPostOnboardingLoading) {
    return (
      <LoadingScreen
        onLoadingComplete={() => {
          setShowPostOnboardingLoading(false);
          setCurrentView("dictionary");
        }}
        showText={true}
      />
    );
  }

  return (
    <>
      {toastState && (
        <Toast
          message={toastState.message}
          icon={toastState.icon}
          duration={toastState.duration}
          onClose={() => setToastState(null)}
        />
      )}
      <ErrorBoundary onError={(error) => console.error("App render error:", error)}>
        {!hasCompletedOnboarding ? (
          <Onboarding onComplete={handleOnboardingComplete} />
        ) : currentView === "settings" ? (
          <div className="min-h-screen bg-gray-50 pb-20">
            <Settings
              userProfile={userProfile}
              onProfileUpdate={handleProfileUpdate}
              onBack={() => setCurrentView("dictionary")}
            />
            <MobileBottomBar currentView={currentView} onNavigate={setCurrentView} />
          </div>
        ) : (
          <div className="min-h-screen bg-gray-50">
            <header className="bg-white border-b border-gray-200 sticky top-0 z-50">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex items-center justify-between h-16">
                  <div className="flex items-center space-x-2">
                    <div className="w-8 h-8">
                      <FluentLogo variant="short" className="w-full h-full" alt="Fluent" />
                    </div>
                    <span className="px-2 py-0.5 bg-orange-100 text-orange-700 text-xs font-semibold rounded-full border border-orange-300">
                      BETA
                    </span>
                  </div>
                  <button
                    type="button"
                    className="p-2 rounded-full hover:bg-gray-100 transition-colors"
                    aria-label="Settings"
                    onClick={() => setCurrentView("settings")}
                  >
                    <SettingsIcon className="w-5 h-5 text-gray-700" />
                  </button>
                </div>
              </div>
            </header>

            <main className="max-w-4xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8 pb-[calc(5rem+env(safe-area-inset-bottom))]">
              <DictionaryWithPractice
                userDictionary={userDictionary}
                onRemoveWord={removeWordFromDictionary}
                userProfile={userProfile}
              />
            </main>

            <MobileBottomBar currentView={currentView} onNavigate={setCurrentView} />
          </div>
        )}
      </ErrorBoundary>
    </>
  );
}

export default App;
