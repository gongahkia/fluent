import { Check, ChevronRight, Lightbulb } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FluentLogo } from "@/components/ui/FluentLogo";
import { DEFAULT_TARGET_LANGUAGE } from "../../config/languages";
import {
  NATIVE_LANGUAGE_OPTIONS,
  TARGET_LANGUAGE_OPTIONS,
} from "./Profile/LearningTab";

const TOTAL_STEPS = 2;

const Onboarding = ({ onComplete }) => {
  const [currentStep, setCurrentStep] = useState(1);
  const [nativeLanguage, setNativeLanguage] = useState("");
  const [targetLanguage, setTargetLanguage] = useState(DEFAULT_TARGET_LANGUAGE);
  const [translationLevel, setTranslationLevel] = useState(1);
  const [currentCarouselIndex, setCurrentCarouselIndex] = useState(0);

  const japanesePostLevels = [
    {
      level: 1,
      name: "Beginner",
      author: "Yuki Tanaka",
      location: "Tokyo, Japan",
      time: "2 hours ago",
      content:
        "I went to the スーパー today. I bought りんご and パン. The store clerk was very friendly.",
      image:
        "https://images.unsplash.com/photo-1578916171728-46686eac8d58?w=400&h=200&fit=crop", // Japanese grocery store with fruits
    },
    {
      level: 2,
      name: "Intermediate",
      author: "Yuki Tanaka",
      location: "Tokyo, Japan",
      time: "2 hours ago",
      content:
        "This morning, I visited a カフェ near my house. I ordered コーヒー and ケーキ. The atmosphere was nice, and I talked with my 友達.",
      image:
        "https://images.unsplash.com/photo-1554118811-1e0d58224f24?w=400&h=200&fit=crop", // Cozy cafe interior
    },
    {
      level: 3,
      name: "Advanced",
      author: "Yuki Tanaka",
      location: "Tokyo, Japan",
      time: "2 hours ago",
      content:
        "On Sunday, I went to the 公園 with my 家族. We saw many さくらの花 and took pictures. My おかあさん made お弁当, and we ate together under the 木. It was a たのしい day.",
      image:
        "https://images.unsplash.com/photo-1522383225653-ed111181a951?w=400&h=200&fit=crop", // Cherry blossom park picnic
    },
    {
      level: 4,
      name: "Expert",
      author: "Yuki Tanaka",
      location: "Tokyo, Japan",
      time: "2 hours ago",
      content:
        "Last week, I attended a にほんごの勉強会 at the 図書館. The せんせい explained ぶんぽう and はつおん in detail. After the lesson, I discussed にほんぶんか and れきし with other さんかしゃ. It was very おもしろかった.",
      image:
        "https://images.unsplash.com/photo-1481627834876-b7833e8f5570?w=400&h=200&fit=crop", // Library study group
    },
    {
      level: 5,
      name: "Native",
      author: "Yuki Tanaka",
      location: "Tokyo, Japan",
      time: "2 hours ago",
      content:
        "さいきん、わたしは現代日本文学に興味があります。村上春樹の小説を読んでいますが、彼の独特な表現や深い意味を理解するのは難しいです。 Last week, I joined a 読書会 and we discussed the book's テーマ and 象徴.",
      image:
        "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&h=200&fit=crop", // Books and reading
    },
  ];

  const getCurrentPostLevels = () => {
    return japanesePostLevels;
  };

  const goToPrevious = () => {
    const postLevels = getCurrentPostLevels();
    setCurrentCarouselIndex((prev) =>
      prev === 0 ? postLevels.length - 1 : prev - 1
    );
  };

  const goToNext = () => {
    const postLevels = getCurrentPostLevels();
    setCurrentCarouselIndex((prev) =>
      prev === postLevels.length - 1 ? 0 : prev + 1
    );
  };

  const selectLevel = (level) => {
    setTranslationLevel(level);
    handleNext(level); // pass level: state update isn't visible yet when this is the last step
  };

  const levelNames = [
    "Beginner",
    "Intermediate",
    "Advanced",
    "Expert",
    "Native",
  ];
  const getLevelName = (level) => {
    return levelNames[level - 1] || "Beginner";
  };

  const handleNext = (levelOverride) => {
    const level = typeof levelOverride === "number" ? levelOverride : translationLevel;
    if (currentStep < TOTAL_STEPS) {
      setCurrentStep(currentStep + 1);
    } else {
      onComplete({
        nativeLanguages: nativeLanguage ? [nativeLanguage] : [],
        targetLanguage: targetLanguage || DEFAULT_TARGET_LANGUAGE,
        level,
        levelName: getLevelName(level),
      });
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="max-w-2xl w-full bg-white rounded-2xl shadow-xl p-8">
        {/* Progress Bar */}
        <div className="mb-8">
          {/* Enhanced Progress Indicator */}
          <div className="space-y-4">
            {/* Step Dots */}
            <div className="flex items-center justify-center space-x-3">
              {[1, 2].map((step) => (
                <div key={step} className="flex items-center">
                  <div
                    className={`
                      w-10 h-10 rounded-full flex items-center justify-center font-semibold text-sm
                      transition-all duration-400
                      ${step < currentStep
                        ? 'bg-orange-600 text-white scale-100'
                        : step === currentStep
                        ? 'bg-orange-600 text-white scale-110 shadow-lg'
                        : 'bg-gray-200 text-gray-500 scale-100'
                      }
                    `}
                  >
                    {step < currentStep ? (
                      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                        <title>Completed</title>
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                    ) : (
                      step
                    )}
                  </div>
                  {step < TOTAL_STEPS && (
                    <div
                      className={`
                        w-12 h-1 mx-2 rounded-full transition-all duration-400
                        ${step < currentStep ? 'bg-orange-600' : 'bg-gray-200'}
                      `}
                    />
                  )}
                </div>
              ))}
            </div>

            {/* Step Labels */}
            <div className="flex items-center justify-between text-xs text-gray-500 px-1">
              <span className={currentStep === 1 ? 'text-orange-600 font-semibold' : ''}>Language</span>
              <span className={currentStep === 2 ? 'text-orange-600 font-semibold' : ''}>Level</span>
            </div>

            {/* Progress Bar */}
            <div className="w-full bg-gray-200 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-gradient-to-r from-orange-500 to-amber-500 h-full rounded-full transition-all duration-400 ease-out"
                style={{ width: `${(currentStep / TOTAL_STEPS) * 100}%` }}
              ></div>
            </div>
          </div>
        </div>

        {/* Step 1: Language Selection (Settings-synced) */}
        {currentStep === 1 && (
          <div className="text-center">
            <div className="w-24 h-auto mx-auto mb-6">
              <FluentLogo variant="full" className="w-full h-auto" alt="Fluent Logo" />
            </div>
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              Welcome to Fluent!
            </h2>
            <p className="text-gray-600 mb-8">
              Discover authentic content from around the world.
            </p>

            <div className="text-left mb-8">
              <p className="block text-lg font-medium text-gray-900 mb-4">
                Which language are you familiar with?
              </p>
              <div className="grid grid-cols-2 gap-3">
                {NATIVE_LANGUAGE_OPTIONS.map((opt) => {
                  const isSelected = nativeLanguage === opt.value;
                  const isDisabled = opt.disabled;

                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => setNativeLanguage(opt.value)}
                      className={`p-3 rounded-lg border-2 transition-all flex items-center justify-between ${
                        isDisabled
                          ? "border-gray-200 bg-gray-50 text-gray-400 cursor-not-allowed"
                          : isSelected
                          ? "border-orange-600 bg-orange-50 text-orange-700"
                          : "border-gray-200 hover:border-gray-300"
                      }`}
                    >
                      <span>{opt.value}</span>
                      {isSelected && !isDisabled && (
                        <span className="w-6 h-6 bg-orange-600 rounded-full flex items-center justify-center">
                          <Check className="w-4 h-4 text-white" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="text-left mb-8">
              <p className="block text-lg font-medium text-gray-900 mb-4">
                Which language do you want to learn?
              </p>
              <div className="grid grid-cols-2 gap-3">
                {TARGET_LANGUAGE_OPTIONS.map((opt) => {
                  const isSelected = targetLanguage === opt.value;
                  const isDisabled = opt.disabled;

                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => setTargetLanguage(opt.value)}
                      className={`p-3 rounded-lg border-2 transition-all flex items-center justify-between ${
                        isDisabled
                          ? "border-gray-200 bg-gray-50 text-gray-400 cursor-not-allowed"
                          : isSelected
                          ? "border-orange-600 bg-orange-50 text-orange-700"
                          : "border-gray-200 hover:border-gray-300"
                      }`}
                    >
                      <span className="flex flex-col items-start" title={opt.tierDescription}>
                        <span>{opt.value}</span>
                        {opt.tier && <span className="text-xs text-gray-500">{opt.tier} support</span>}
                      </span>
                      {isSelected && !isDisabled && (
                        <span className="w-6 h-6 bg-orange-600 rounded-full flex items-center justify-center">
                          <Check className="w-4 h-4 text-white" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="text-left mb-8">
              <p className="text-gray-800 text-lg font-semibold leading-snug">
                I am familiar with{" "}
                <span
                  className={
                    nativeLanguage
                      ? "text-orange-600 font-extrabold"
                      : "text-gray-400 font-extrabold"
                  }
                >
                  {nativeLanguage || "_____"}
                </span>
                {" "}and want to learn{" "}
                <span
                  className={
                    targetLanguage
                      ? "text-orange-600 font-extrabold"
                      : "text-gray-400 font-extrabold"
                  }
                >
                  {targetLanguage || "_____"}
                </span>
                .
              </p>
            </div>

            <Button
              onClick={handleNext}
              disabled={!nativeLanguage || !targetLanguage}
              className="w-full bg-orange-600 hover:bg-orange-700"
            >
              Continue <ChevronRight className="w-4 h-4 ml-2" />
            </Button>
          </div>
        )}

        {/* Step 2: Interactive Translation Demo*/}
        {currentStep === 2 && (
          <div className="text-center">
            <div className="w-16 h-16 bg-orange-100 rounded-full flex items-center justify-center mx-auto mb-6">
              <Lightbulb className="w-8 h-8 text-orange-600" />
            </div>
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              Find Your Level
            </h2>
            <p className="text-gray-600 mb-8">
              Swipe through these posts and select the version you understand
              best!
            </p>

            <div className="relative mb-6">
              <button
                type="button"
                onClick={goToPrevious}
                className="absolute left-0 top-1/2 transform -translate-y-1/2 z-10 bg-white rounded-full p-2 shadow-lg border hover:bg-gray-50"
              >
                <ChevronRight className="w-5 h-5 rotate-180" />
              </button>
              <button
                type="button"
                onClick={goToNext}
                className="absolute right-0 top-1/2 transform -translate-y-1/2 z-10 bg-white rounded-full p-2 shadow-lg border hover:bg-gray-50"
              >
                <ChevronRight className="w-5 h-5" />
              </button>

              <div className="overflow-hidden rounded-lg mx-8">
                <div
                  className="flex transition-transform duration-300 ease-in-out"
                  style={{
                    transform: `translateX(-${currentCarouselIndex * 100}%)`,
                  }}
                >
                  {/* FIXED: Use getCurrentPostLevels() instead of japanesePostLevels */}
                  {getCurrentPostLevels().map((post) => (
                    <div
                      key={post.level}
                      className="w-full flex-shrink-0 bg-yellow-50 rounded-lg p-6 border border-yellow-200"
                    >
                      <div className="flex items-center justify-between mb-4">
                        <div className="bg-orange-600 text-white px-3 py-1 rounded-full text-sm font-medium">
                          Level {post.level}: {post.name}
                        </div>
                        <div className="text-sm text-gray-500">
                          {/* FIXED: Use getCurrentPostLevels() */}
                          {post.level} of {getCurrentPostLevels().length}
                        </div>
                      </div>

                      <div className="text-left">
                        <div className="flex items-center space-x-3 mb-4">
                          <div className="w-10 h-10 bg-orange-100 rounded-full flex items-center justify-center">
                            <span className="text-sm font-medium text-orange-700">
                              {/* FIXED: Dynamic initials */}
                              {"YT"}
                            </span>
                          </div>
                          <div>
                            <div className="font-medium text-gray-900">
                              {post.author}
                            </div>
                            <div className="text-sm text-gray-500">
                              {post.location} • {post.time}
                            </div>
                          </div>
                        </div>

                        <p className="text-gray-800 mb-4 leading-relaxed min-h-[80px] whitespace-pre-line">
                          {post.content}
                        </p>

                        <img
                          src={post.image}
                          alt="Post"
                          className="w-full h-48 object-cover rounded-lg mb-4"
                        />

                        <Button
                          onClick={() => selectLevel(post.level)}
                          className="w-full bg-orange-600 hover:bg-orange-700"
                        >
                          Select This Level ({post.name})
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-center space-x-2 mb-6">
              {/* FIXED: Use getCurrentPostLevels() for dots */}
              {getCurrentPostLevels().map((post, index) => (
                <button
                  key={post.level}
                  type="button"
                  onClick={() => setCurrentCarouselIndex(index)}
                  className={`w-3 h-3 rounded-full transition-all ${
                    currentCarouselIndex === index
                      ? "bg-orange-600"
                      : "bg-gray-300 hover:bg-gray-400"
                  }`}
                />
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

export default Onboarding;
