import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { Link } from "react-router-dom";

const PROFILE_STEPS = ["Personal", "Academics", "Work Experience", "Career Preferences", "Resume / CV"];

const PROFILE_STEP_PATHS = [
  "/personal-info",
  "/academic-credentials",
  "/work-experience",
  "/career-preferences",
  "/resume-upload",
];

const FURTHEST_STEP_KEY = "onboarding_furthest_step";

// On phones only, these labels get an explicit line break so they wrap the
// same way every time instead of depending on the column width.
const MOBILE_LINE_BREAKS = {
  "Work Experience": ["Work", "Experience"],
  "Career Preferences": ["Career", "Preferences"],
  "Resume / CV": ["Resume /", "CV"],
};

// Circle styling per state — pulled out so the JSX below stays flat.
const getCircleStyle = (isCompleted, isActive) => {
  if (isCompleted) return "bg-[#012C95] text-white border-2 border-[#012C95]";
  if (isActive) return "bg-white text-[#012C95] border-2 border-[#012C95] ring-2 ring-[#D6E4FF]";
  return "bg-white text-[#7A7A7A] border-2 border-[#C3C6D5]";
};

// Label styling per state.
const getLabelStyle = (isCompleted, isActive) => {
  if (isActive) return "text-[#012C95] font-semibold";
  if (isCompleted) return "text-[#012C95]";
  return "text-[#575F6B]";
};

// currentStep is zero-based: 0 = Personal, 1 = Academics, ...
function Stepper({ currentStep = 0, steps = PROFILE_STEPS, paths = PROFILE_STEP_PATHS }) {
  // Remember the furthest step the user has ever reached, so steps they've
  // already filled stay unlocked (forward and back) — but unfilled steps
  // ahead of them stay locked.
  const [furthestStep, setFurthestStep] = useState(() => {
    try {
      const stored = Number(localStorage.getItem(FURTHEST_STEP_KEY));
      return Number.isFinite(stored) ? Math.max(stored, currentStep) : currentStep;
    } catch (e) {
      console.error("Failed to read onboarding progress from localStorage:", e);
      return currentStep;
    }
  });

  const nextFurthest = Math.max(furthestStep, currentStep);
  if (nextFurthest !== furthestStep) {
    setFurthestStep(nextFurthest);
  }

  useEffect(() => {
    try {
      localStorage.setItem(FURTHEST_STEP_KEY, String(furthestStep));
    } catch (e) {
      console.error("Failed to save onboarding progress to localStorage:", e);
    }
  }, [furthestStep]);

  return (
    // items-start so a two-line label on phones doesn't drag the circles out of line
    <div className="flex items-start md:items-center justify-between mb-6 md:mb-8 -mx-1 md:-mx-4 lg:-mx-6">
      {steps.map((step, index) => {
        const isCompleted = index < currentStep;
        const isActive = index === currentStep;
        const isClickable = !isActive && index <= furthestStep;
        const mobileLines = MOBILE_LINE_BREAKS[step] || [step];

        const content = (
          <>
            {/* 32px circle on phones, original 40px from 768px up */}
            <div
              className={`w-8 h-8 md:w-10 md:h-10 rounded-full flex items-center justify-center text-[13px] md:text-base font-semibold z-[1] shrink-0 ${getCircleStyle(
                isCompleted,
                isActive
              )}`}
            >
              {isCompleted ? (
                <Check className="w-[15px] h-[15px] md:w-[18px] md:h-[18px]" strokeWidth={3} />
              ) : (
                index + 1
              )}
            </div>

            <p
              className={`mt-1 md:mt-1.5 text-[11px] md:text-sm text-center leading-tight md:leading-normal ${getLabelStyle(
                isCompleted,
                isActive
              )}`}
            >
              {/* Phones: fixed line breaks */}
              <span className="md:hidden">
                {mobileLines.map((line) => (
                  <span key={line} className="block whitespace-nowrap">
                    {line}
                  </span>
                ))}
              </span>

              {/* Laptop: the plain string, exactly as before */}
              <span className="hidden md:inline">{step}</span>
            </p>
          </>
        );

        return (
          <div key={step} className="flex-1 min-w-0 flex flex-col items-center relative">
            {/* Connector offsets differ because the circle sizes differ */}
            {index !== steps.length - 1 && (
              <div
                className="absolute top-4 left-[calc(50%+18px)] w-[calc(100%-36px)]
                           md:left-[calc(50%+20px)] md:w-[calc(100%-40px)]
                           border-t-2 border-dashed border-[#D9D9D9] z-0"
              />
            )}

            {isClickable && paths[index] ? (
              <Link to={paths[index]} className="flex flex-col items-center w-full">
                {content}
              </Link>
            ) : (
              content
            )}
          </div>
        );
      })}
    </div>
  );
}

export default Stepper;