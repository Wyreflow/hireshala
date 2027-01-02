import { Check } from "lucide-react";

const comparisonRows = [
  { feature: "Browse Jobs & Internships", free: true, paid: true },
  { feature: "Apply to Opportunities", free: true, paid: true },
  { feature: "Resume & Profile Support", free: false, paid: true },
  { feature: "Career Guidance", free: false, paid: true },
  { feature: "Opportunity Updates", free: false, paid: true },
  { feature: "Interview Support", free: false, paid: true },
  { feature: "Call / Email / WhatsApp", free: false, paid: true },
  { feature: "Support Duration", free: false, isDuration: true },
];

const CareerSupportDetails = ({ selectedPlan }) => {
  const journeyText = selectedPlan?.journeyText || "12-month";
  const accessTitle = selectedPlan?.accessTitle || "Access & Ongoing Mentorship";
  const accessDesc =
    selectedPlan?.description ||
    selectedPlan?.accessDesc ||
    "Ongoing support for this program.";
  const planName = selectedPlan?.name || "Career Support Plan";
  const supportDuration = selectedPlan?.supportDuration || "Selected Duration";

  // Dynamic feature list from admin configuration
  const customFeatures = Array.isArray(selectedPlan?.features) && selectedPlan.features.length > 0
    ? selectedPlan.features
    : [
        "Build ATS friendly resume & portfolio",
        "1 on 1 session with industry professionals",
        "Curated and notified for premium opportunities",
        "Direct support through calls, email and WhatsApp",
      ];

  const defaultIcons = [
    (
      <svg
        key="1"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect width="18" height="18" x="3" y="3" rx="2" />
        <path d="M7 8h10" />
        <path d="M7 12h10" />
        <path d="M7 16h6" />
      </svg>
    ),
    (
      <svg
        key="2"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="7" r="4" />
        <path d="M5.5 21a6.5 6.5 0 0 1 13 0" />
        <path d="M12 11v3" />
      </svg>
    ),
    (
      <svg
        key="3"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 2a3.5 3.5 0 0 0-3.5 3.5c0 1.2.6 2.3 1.5 2.9A3.5 3.5 0 0 0 6 12a3.5 3.5 0 0 0 5 3.1V21a1 1 0 0 0 2 0v-5.9A3.5 3.5 0 0 0 18 12a3.5 3.5 0 0 0-4-3.6c.9-.6 1.5-1.7 1.5-2.9A3.5 3.5 0 0 0 12 2z" />
      </svg>
    ),
    (
      <svg
        key="4"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
      </svg>
    ),
  ];

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      {/* ================= LEFT CARD: WHAT'S INCLUDED ================= */}
      <div className="flex flex-col justify-between rounded-[24px] border border-[#C7D0E0] bg-white p-4 sm:p-6 shadow-sm min-w-0">
        <div>
          {/* Header */}
          <div className="mb-6">
            <h2 className="text-xl font-bold text-[#172033]">
              What&apos;s Included in {planName}
            </h2>
            <p className="mt-1 text-xs text-[#667085]">
              {selectedPlan?.description || `Everything you need throughout your ${journeyText} career journey.`}
            </p>
          </div>

          {/* Grid of features */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {customFeatures.map((feat, index) => (
              <div
                key={feat}
                className="flex items-start gap-3 rounded-xl border border-[#E2E9FF] bg-[#F8FAFF] p-3.5 sm:p-4 transition-all duration-200 hover:border-[#0055FF]/30 hover:bg-[#EEF3FF] min-w-0"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EBF2FE] text-[#0055FF]">
                  {defaultIcons[index % defaultIcons.length]}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-[#172033] break-words">
                    {feat}
                  </h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#667085] break-words">
                    Included in your {planName}
                  </p>
                </div>
              </div>
            ))}

            {/* Access/Duration badge item */}
            <div className="flex items-start gap-3 rounded-xl border border-[#E2E9FF] bg-[#F8FAFF] p-3.5 sm:p-4 transition-all duration-200 hover:border-[#0055FF]/30 hover:bg-[#EEF3FF] min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EBF2FE] text-[#0055FF]">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="9" />
                  <polyline points="12 7 12 12 15 15" />
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-[#172033] break-words">
                  {accessTitle}
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-[#667085] break-words">
                  {accessDesc}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ================= RIGHT CARD: FREE VS CAREER SUPPORT ================= */}
      <div className="flex flex-col justify-between rounded-[24px] border border-[#C7D0E0] bg-white p-4 sm:p-6 shadow-sm min-w-0">
        <div>
          {/* Header */}
          <div className="mb-6">
            <h2 className="text-xl font-bold text-[#172033]">
              Free vs Career Support
            </h2>
            <p className="mt-1 text-xs text-[#667085]">
              See what additional support you get with {planName}.
            </p>
          </div>

          {/* Table */}
          <div className="w-full">
            {/* Table Header */}
            <div className="grid grid-cols-[1fr_80px_100px] items-center border-b border-[#E2E9FF] pb-3 px-2 sm:grid-cols-[1fr_90px_120px]">
              <span className="text-xs font-semibold tracking-wide text-[#526078]">
                Features
              </span>
              <span className="text-center text-xs font-semibold text-[#526078]">
                Free
              </span>
              <div className="flex justify-center">
                <span className="rounded-md bg-[#F4F7FF] px-3 py-1 text-xs font-bold text-[#172033]">
                  {planName}
                </span>
              </div>
            </div>

            {/* Table Rows */}
            <div className="divide-y divide-[#F0F4FA]">
              {comparisonRows.map((row) => (
                <div
                  key={row.feature}
                  className="grid grid-cols-[1fr_80px_100px] items-center py-2.5 px-2 transition-colors hover:bg-[#F8FAFD] sm:grid-cols-[1fr_90px_120px]"
                >
                  {/* Feature Name */}
                  <span className="text-xs font-medium text-[#172033]">
                    {row.feature}
                  </span>

                  {/* Free Column */}
                  <div className="flex items-center justify-center">
                    {row.free ? (
                      <Check
                        size={16}
                        strokeWidth={2.5}
                        className="text-[#0055FF]"
                      />
                    ) : (
                      <span className="font-medium text-[#94A3B8]">—</span>
                    )}
                  </div>

                  {/* Paid Plan Column */}
                  <div className="flex items-center justify-center rounded-md bg-[#F8FAFF]/70 py-1">
                    {row.isDuration ? (
                      <span className="text-xs font-medium text-[#172033]">
                        {supportDuration}
                      </span>
                    ) : (
                      <Check
                        size={16}
                        strokeWidth={2.5}
                        className="text-[#0055FF]"
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CareerSupportDetails;
