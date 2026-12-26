import { lazy, Suspense } from "react";

const RichTextArea = lazy(() => import("./RichTextArea"));

const richTextFallback = (
  <div className="h-[180px] w-full animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
);

export default function OpportunityDescriptionSection({
  formData,
  handleInputChange,
  aboutLabel,
  aboutPlaceholder,
  aboutMaxLength,
  aboutError,
  responsibilitiesLabel,
  responsibilitiesPlaceholder,
  responsibilitiesMaxLength,
  responsibilitiesError,
}) {
  return (
    <div className="space-y-6">
      <div>
        <Suspense fallback={richTextFallback}>
          <RichTextArea
            label={aboutLabel}
            value={formData.aboutRole}
            onChange={(value) => handleInputChange("aboutRole", value)}
            placeholder={aboutPlaceholder}
            maxLength={aboutMaxLength}
            required
            error={aboutError}
          />
        </Suspense>
      </div>

      <div>
        <Suspense fallback={richTextFallback}>
          <RichTextArea
            label={responsibilitiesLabel}
            value={formData.rolesResp}
            onChange={(value) => handleInputChange("rolesResp", value)}
            placeholder={responsibilitiesPlaceholder}
            maxLength={responsibilitiesMaxLength}
            required
            error={responsibilitiesError}
          />
        </Suspense>
      </div>
    </div>
  );
}
