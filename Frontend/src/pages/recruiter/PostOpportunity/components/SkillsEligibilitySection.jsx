import { lazy, Suspense } from "react";
import { richTextToSkillsArray } from "../postingHelpers";

const RichTextArea = lazy(() => import("./RichTextArea"));

const richTextFallback = (
  <div className="h-[180px] w-full animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
);

export default function SkillsEligibilitySection({
  formData,
  setFormData,
  setSkills,
  hasUserEditedRef,
}) {
  const updatePreferredAndSkills = (value) => {
    if (hasUserEditedRef) {
      hasUserEditedRef.current = true;
    }
    setFormData((previous) => ({
      ...previous,
      preferredQual: value,
      requiredSkills: value,
    }));
    if (setSkills) {
      setSkills(richTextToSkillsArray(value));
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <Suspense fallback={richTextFallback}>
          <RichTextArea
            label="Preferred Qualifications & Required Skills"
            value={formData.preferredQual || formData.requiredSkills}
            onChange={updatePreferredAndSkills}
            placeholder="List preferred degrees, certifications, experience, and required technical or soft skills..."
            maxLength={4000}
          />
        </Suspense>
      </div>
    </div>
  );
}
