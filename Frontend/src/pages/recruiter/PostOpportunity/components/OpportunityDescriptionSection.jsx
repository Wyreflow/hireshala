import { lazy, Suspense } from "react";

const RichTextArea = lazy(() => import("./RichTextArea"));

const richTextFallback = (
  <div className="h-[180px] w-full animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
);

export default function OpportunityDescriptionSection({
  formData,
  handleInputChange,
  descriptionLabel,
  descriptionPlaceholder,
  descriptionMaxLength,
  descriptionError,
}) {
  return (
    <div className="space-y-6">
      <div>
        <Suspense fallback={richTextFallback}>
          <RichTextArea
            label={descriptionLabel}
            value={formData.aboutRole}
            onChange={(value) => handleInputChange("aboutRole", value)}
            placeholder={descriptionPlaceholder}
            maxLength={descriptionMaxLength}
            required
            error={descriptionError}
          />
        </Suspense>
      </div>
    </div>
  );
}
