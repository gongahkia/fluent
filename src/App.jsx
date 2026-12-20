import { Settings as SettingsIcon } from "lucide-react";
import { useState, useEffect } from "react";
import DictionaryWithPractice from "./components/DictionaryWithPractice";
import Onboarding from "./components/Onboarding";
import Settings from "./components/Settings";
import MobileBottomBar from "./components/MobileBottomBar";
import LoadingScreen from "./components/ui/LoadingScreen";
import ErrorBoundary from "./components/ui/ErrorBoundary";
import { KatoLogo } from "./components/ui/KatoLogo";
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
  const [currentView, setCurrentView] = useState(() => (location.hash === "#online-lookup" ? "settings" : "dictionary")); // 'dictionary', 'flashcards' or 'settings'; the word card links to #online-lookup
  const [userDictionary, setUserDictionary] = useState([]);
  const [toastState, setToastState] = useState(null);

  // Apply appearance theme (light/dark/auto) globally
  useEffect(() => {
    const preferred =
      userProfile?.settings?.appearance?.theme ||
      localStorage.getItem("fluent:theme") ||
      "auto"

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
          <div className="min-h-screen bg-white pb-20 md:pb-0">
            <Settings
              userProfile={userProfile}
              onProfileUpdate={handleProfileUpdate}
              onBack={() => setCurrentView("dictionary")}
              initialTab={location.hash === "#online-lookup" ? "dictionaries" : "learning"}
            />
            <MobileBottomBar currentView={currentView} onNavigate={setCurrentView} />
          </div>
        ) : (
          <div className="min-h-screen bg-white">
            <header className="bg-white/95 backdrop-blur border-b border-gray-200 sticky top-0 z-50">
              <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between h-14">
                <KatoLogo variant="full" className="h-7 w-auto text-gray-900" />
                <nav className="flex items-center gap-1" aria-label="Main">
                  <span className="hidden md:inline-block px-3 py-2 text-sm font-semibold text-gray-900 shadow-[inset_0_-2px_0_var(--color-gray-900)]" aria-current="page">Saved words</span>
                  <button
                    type="button"
                    className="flex items-center gap-2 px-3 py-2 text-sm text-gray-600 rounded hover:text-gray-900 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-ink-blue"
                    aria-label="Settings"
                    onClick={() => setCurrentView("settings")}
                  >
                    <SettingsIcon className="w-4 h-4 md:hidden" aria-hidden="true" />
                    <span className="hidden md:inline">Settings</span>
                  </button>
                </nav>
              </div>
            </header>

            <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-10">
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
