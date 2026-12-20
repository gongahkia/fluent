import { useState } from "react";
import { FluentLogo } from "@/components/ui/FluentLogo";
import { DEFAULT_TARGET_LANGUAGE, LANGUAGES } from "../../config/languages";
import { TARGET_LANGUAGE_OPTIONS } from "./Profile/LearningTab";

const LEVELS = [ // names match learningLevels in config/translationMappings.json
  { level: 1, name: "Beginner", about: "A few hundred words. Short, simple sentences." },
  { level: 2, name: "Intermediate", about: "Everyday topics, looking up a word in most sentences." },
  { level: 3, name: "Advanced", about: "Most of a news article, with a few lookups per paragraph." },
  { level: 4, name: "Expert", about: "Novels and opinion pieces, with the odd lookup." },
  { level: 5, name: "Native", about: "Nearly everything. You want the rare words." },
];
const JAPANESE_SAMPLES = { // how a page reads at each level with English support on
  1: "I went to the スーパー today. I bought りんご and パン.",
  2: "This morning, I visited a カフェ near my house and talked with my 友達.",
  3: "On Sunday, I went to the 公園 with my 家族. We saw many さくらの花.",
  4: "Last week, I attended a にほんごの勉強会 at the 図書館.",
  5: "さいきん、わたしは現代日本文学に興味があります。",
};
const nativeNameOf = (name) => Object.values(LANGUAGES).find((l) => l.name === name)?.nativeName || name;

// first run: pick a language, then a level; both can be changed later in Settings
const Onboarding = ({ onComplete }) => {
  const [step, setStep] = useState(1);
  const [targetLanguage, setTargetLanguage] = useState(DEFAULT_TARGET_LANGUAGE);
  const [level, setLevel] = useState(2);

  const finish = () => onComplete({ nativeLanguages: ["English"], targetLanguage, level, levelName: LEVELS[level - 1].name });

  return (
    <div className="min-h-screen bg-white">
      <div className="mx-auto max-w-xl px-6 py-10 sm:py-16">
        <div className="flex items-center justify-between">
          <FluentLogo variant="full" className="h-8 w-auto" alt="Fluent" />
          <span className="text-sm text-gray-600">Step {step} of 2</span>
        </div>

        {step === 1 && (
          <fieldset className="mt-12">
            <legend className="text-[28px] leading-tight font-bold text-gray-900">Which language are you learning?</legend>
            <p className="mt-2 text-gray-600">Fluent marks the words you know and don't know on pages in this language, and gives meanings in English.</p>
            <div className="mt-8 border-t border-gray-200">
              {TARGET_LANGUAGE_OPTIONS.map((opt) => (
                <label key={opt.value} className={`flex cursor-pointer items-baseline gap-4 border-b border-gray-200 px-2 py-4 ${targetLanguage === opt.value ? "bg-gray-50 shadow-[inset_3px_0_0_var(--color-gray-900)]" : "hover:bg-gray-50"}`}>
                  <input type="radio" name="target" value={opt.value} checked={targetLanguage === opt.value} onChange={() => setTargetLanguage(opt.value)} className="sr-only" />
                  <span className="tl w-28 shrink-0 text-2xl text-gray-900" lang={Object.values(LANGUAGES).find((l) => l.name === opt.value)?.id}>{nativeNameOf(opt.value)}</span>
                  <span className="flex-1 font-semibold text-gray-900">{opt.value}</span>
                  <span className="text-sm text-gray-600" title={opt.tierDescription}>{opt.tier} support</span>
                </label>
              ))}
            </div>
            <button type="button" onClick={() => setStep(2)} className="mt-8 w-full rounded bg-orange-600 px-4 py-3 font-semibold text-white hover:bg-orange-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-blue">
              Continue
            </button>
          </fieldset>
        )}

        {step === 2 && (
          <fieldset className="mt-12">
            <legend className="text-[28px] leading-tight font-bold text-gray-900">How much {targetLanguage} can you read?</legend>
            <p className="mt-2 text-gray-600">This sets how much help you get at first. Your saved and known words adjust it as you go.</p>
            <div className="mt-8 border-t border-gray-200">
              {LEVELS.map((l) => (
                <label key={l.level} className={`block cursor-pointer border-b border-gray-200 px-2 py-4 ${level === l.level ? "bg-gray-50 shadow-[inset_3px_0_0_var(--color-gray-900)]" : "hover:bg-gray-50"}`}>
                  <input type="radio" name="level" value={l.level} checked={level === l.level} onChange={() => setLevel(l.level)} className="sr-only" />
                  <span className="font-semibold text-gray-900">{l.name}</span>
                  <span className="block text-gray-600">{l.about}</span>
                  {targetLanguage === "Japanese" && <span className="tl mt-2 block border-l-2 border-marker pl-3 text-gray-800" lang="ja">{JAPANESE_SAMPLES[l.level]}</span>}
                </label>
              ))}
            </div>
            <div className="mt-8 flex items-center gap-4">
              <button type="button" onClick={() => setStep(1)} className="px-2 py-3 text-gray-600 underline decoration-gray-300 underline-offset-4 hover:text-gray-900">Back</button>
              <button type="button" onClick={finish} className="flex-1 rounded bg-orange-600 px-4 py-3 font-semibold text-white hover:bg-orange-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-blue">
                Start reading
              </button>
            </div>
          </fieldset>
        )}
      </div>
    </div>
  );
};

export default Onboarding;
