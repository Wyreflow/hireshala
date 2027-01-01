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
    <section>
      <div className="flex items-start gap-3 pb-4 mb-6 border-b border-slate-100">
        <span className="w-8 h-8 rounded-lg bg-[#EFF4FF] text-[#155EEF] font-bold text-sm flex items-center justify-center shrink-0 shadow-2xs">
          03
        </span>
        <div>
          <h3 className="text-base font-bold text-slate-900">Preferred Qualifications &amp; Required Skills</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Specify preferred qualifications and required skills for applicants.
          </p>
        </div>
      </div>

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
    </section>
  );
}
