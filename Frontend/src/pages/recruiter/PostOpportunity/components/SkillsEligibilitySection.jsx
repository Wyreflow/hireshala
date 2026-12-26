import { lazy, Suspense } from "react";
import SkillsSection from "./SkillsSection";
import { richTextToSkillsArray } from "../postingHelpers";

const RichTextArea = lazy(() => import("./RichTextArea"));

const richTextFallback = (
  <div className="h-[180px] w-full animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
);

export default function SkillsEligibilitySection({
  formData,
  setFormData,
  setSkills,
  requiredSkillsError,
  handleInputChange,
  hasUserEditedRef,
  eligibilityPlaceholder,
}) {
  const updateRequiredSkills = (value) => {
    hasUserEditedRef.current = true;
    setFormData((previous) => ({ ...previous, requiredSkills: value }));
    setSkills(richTextToSkillsArray(value));
  };

  return (
    <div className="space-y-5">
      <div>
        <SkillsSection
          value={formData.requiredSkills}
          onChange={updateRequiredSkills}
          error={requiredSkillsError}
        />
      </div>

      <div>
        <Suspense fallback={richTextFallback}>
          <RichTextArea
            label="Preferred Qualifications"
            value={formData.preferredQual}
            onChange={(value) => handleInputChange("preferredQual", value)}
            placeholder="List preferred degrees, certifications, experience, or additional qualifications..."
            maxLength={4000}
          />
        </Suspense>
      </div>

      <div>
        <label
          htmlFor="eligibility"
          className="block text-xs font-semibold text-slate-700 mb-1 select-none"
        >
          Who Can Apply? <span className="text-red-500">*</span>
        </label>
        <textarea
          id="eligibility"
          rows={3}
          value={formData.eligibility}
          maxLength={1000}
          onChange={(event) => handleInputChange("eligibility", event.target.value)}
          placeholder={eligibilityPlaceholder}
          className="w-full bg-white border border-[#D1D5DB] hover:border-[#9CA3AF] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 rounded-xl p-3 text-xs text-slate-800 placeholder:text-slate-400 outline-none transition-all duration-200 resize-none"
          required
        />
        <div className="flex justify-between items-center text-[11px] text-slate-400 mt-1">
          <span>Clearly explain who is eligible to apply.</span>
          <span>{formData.eligibility.length}/1000 characters</span>
        </div>
      </div>
    </div>
  );
}
