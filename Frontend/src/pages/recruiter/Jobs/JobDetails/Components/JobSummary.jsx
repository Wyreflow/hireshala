import { formatPrettyDate } from "../../../../../utils/helper/detailsDataHelper";
import { sanitizeHtml } from "../../../../../utils/helper/sanitizeHtml";

const renderFormattedText = (content) => {
  if (!content) return null;
  if (typeof content === "string" && (content.includes("<") || content.includes(">"))) {
    return (
      <div
        className="font-inter font-normal text-sm leading-relaxed text-slate-600 [&_p]:mb-2 [&_h3]:mb-2 [&_h3]:mt-3 [&_h3]:font-bold [&_h3]:text-slate-900 [&_strong]:font-bold [&_b]:font-bold [&_em]:italic [&_i]:italic [&_u]:underline [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:mb-1"
        dangerouslySetInnerHTML={{ __html: sanitizeHtml(content) }}
      />
    );
  }
  return (
    <p className="font-inter font-normal text-sm leading-relaxed text-slate-600 whitespace-pre-line min-w-0 wrap-anywhere">
      {content}
    </p>
  );
};

const renderListItem = (item) => {
  if (!item) return null;
  if (typeof item === "string" && (item.includes("<") || item.includes(">"))) {
    return (
      <div
        className="font-inter font-normal text-sm leading-relaxed text-slate-600 [&_strong]:font-bold [&_b]:font-bold [&_em]:italic [&_i]:italic [&_u]:underline"
        dangerouslySetInnerHTML={{ __html: sanitizeHtml(item) }}
      />
    );
  }
  return <span className="wrap-anywhere">{item}</span>;
};

/**
 * JobSummary Component
 * Matches the updated design in Images 3 & 4:
 * Two columns:
 * - Left column (col-span-8):
 *   Card: Job Description / Internship Description
 *     - About the Role
 *     - Key Responsibilities (with bullet points)
 *     - Required Skills (with bullet points)
 *     - Requirements & Eligibility
 *     - Preferred Qualifications
 *     - Benefits & Perks
 *     - Additional Information
 * - Right column (col-span-4):
 *   Card 1: Job Details / Internship Details (Company, Job Type, Work Mode, Location, Salary, Posted On, Deadline)
 *   Card 2: Manage Job / Manage Internship (Publication status, Close/Reopen Job button, Subtext)
 */
const JobSummary = ({
  isIntern = false,
  aboutRole = "",
  requiredSkills = [],
  datePosted = "",
  applicationEndDate = "",
  estimatedPay = "",
  employmentType = "",
  keyResponsibilities = [],
  requirements = [],
  preferredQualifications = [],
  eligibility = [],
  additionalInfo = "",
  employeeBenefits = [],
  additionalEmployeeBenefits = "",
  additionalCompensation = "",
  company = "edunova",
  mode = "Remote",
  location = "",
  status = "Active",
  isClosed = false,
  canReopen = false,
  onToggleClose = () => {},
  isUpdatingStatus = false,
  paidMeta = null,
}) => {
  const formatTimestamp = (val) => {
    if (!val) return null;
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };
  const displayCompany = company || "edunova";
  const displayType = employmentType || (isIntern ? "Internship" : "Full Time");
  const displayMode = mode || "Remote";
  const displayLocation = location || "Bhopal, India";
  const displayPay = estimatedPay || (isIntern ? "₹20,000/month" : "₹3–5 LPA");

  const postedOnFormatted = formatPrettyDate(datePosted) || "25 Oct 2026";
  const deadlineFormatted = formatPrettyDate(applicationEndDate) || "05 Nov 2026";

  const rawStatus = String(status || "").toUpperCase();
  const isDeleted = rawStatus === "DELETED";
  const isRejected = rawStatus === "REJECTED";
  const isUnderReview = rawStatus.includes("REVIEW");
  const isCurrentlyClosed = isClosed || isDeleted || isRejected || rawStatus === "CLOSED";
  const publicationText = isDeleted
    ? "Deleted by Admin"
    : isRejected
      ? "Rejected"
      : isUnderReview
        ? "Under Review"
        : isCurrentlyClosed
          ? "Closed"
          : "Live";

  const defaultResponsibilities = [
    "Develop and maintain frontend and backend features.",
    "Integrate APIs, databases, and AI capabilities.",
    "Write readable, maintainable code and resolve issues.",
    "Collaborate with the team on product improvements.",
  ];

  const displayResponsibilities =
    keyResponsibilities && keyResponsibilities.length > 0
      ? keyResponsibilities
      : defaultResponsibilities;
  const responsibilitiesContent = Array.isArray(displayResponsibilities)
    ? displayResponsibilities.join("")
    : String(displayResponsibilities || "");
  const responsibilitiesAreRichText =
    /<[a-z][^>]*>/i.test(responsibilitiesContent);

  const displaySkills =
    requiredSkills && requiredSkills.length > 0 ? requiredSkills : [];

  // Requirements & Eligibility list/text
  const hasRequirements = requirements && requirements.length > 0;
  const hasEligibility = eligibility && eligibility.length > 0;
  const seenRequirements = new Set();
  const combinedReqEligibility = [
    ...(hasRequirements ? requirements : []),
    ...(hasEligibility ? eligibility : []),
  ].filter((item) => {
    const key =
      typeof item === "string"
        ? item.trim().replace(/\s+/g, " ").toLowerCase()
        : item;
    if (seenRequirements.has(key)) return false;
    seenRequirements.add(key);
    return true;
  });

  const emptyFieldText = "Not specified by company.";

  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-start min-w-0">
      {/* ── LEFT COLUMN: Job Description Card ── */}
      <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200/90 p-6 sm:p-7 shadow-2xs space-y-6 min-w-0">
        {/* Title */}
        <h2 className="text-base sm:text-lg font-bold text-slate-900">
          {isIntern ? "Internship Description" : "Job Description"}
        </h2>

        {/* 1. About the Role */}
        <div className="space-y-2 min-w-0">
          <h3 className="text-sm font-bold text-slate-900">
            {isIntern ? "About the Internship" : "About the Role"}
          </h3>
          <div className="text-sm text-slate-600 leading-relaxed font-normal min-w-0 wrap-anywhere">
            {aboutRole ? (
              renderFormattedText(aboutRole)
            ) : (
              <p className="text-sm text-slate-400 italic">Not specified by company.</p>
            )}
          </div>
        </div>

        {/* 2. Roles and Responsibilities */}
        <div className="space-y-2 min-w-0">
          <h3 className="text-sm font-bold text-slate-900">
            {isIntern ? "Roles & Responsibilities" : "Roles and Responsibility"}
          </h3>
          {responsibilitiesAreRichText ? (
            <div className="text-sm text-slate-600 leading-relaxed font-normal min-w-0 wrap-anywhere">
              {renderFormattedText(responsibilitiesContent)}
            </div>
          ) : (
            <ul className="space-y-1.5 text-sm text-slate-600 leading-relaxed font-normal min-w-0">
              {displayResponsibilities.map((resp, idx) => (
                <li key={idx} className="flex items-start gap-2.5 min-w-0">
                  <span className="text-slate-800 select-none shrink-0">•</span>
                  <span className="flex-1 min-w-0 wrap-anywhere">{renderListItem(resp)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* 3. Required Skills */}
        <div className="space-y-2 min-w-0">
          <h3 className="text-sm font-bold text-slate-900">Required Skills</h3>
          {displaySkills.length > 0 ? (
            <ul className="space-y-1.5 text-sm text-slate-600 leading-relaxed font-normal min-w-0">
              {displaySkills.map((skill, idx) => (
                <li key={idx} className="flex items-start gap-2.5 min-w-0">
                  <span className="text-slate-800 select-none shrink-0">•</span>
                  <span className="flex-1 min-w-0 wrap-anywhere">{renderListItem(skill)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-600 leading-relaxed font-normal min-w-0 wrap-anywhere">
              {emptyFieldText}
            </p>
          )}
        </div>

        {/* 4. Requirements & Eligibility */}
        <div className="space-y-2 min-w-0">
          <h3 className="text-sm font-bold text-slate-900">
            Requirements &amp; Who Can Apply
          </h3>
          {combinedReqEligibility.length > 0 ? (
            <ul className="space-y-1.5 text-sm text-slate-600 leading-relaxed font-normal min-w-0">
              {combinedReqEligibility.map((req, idx) => (
                <li key={idx} className="flex items-start gap-2.5 min-w-0">
                  <span className="text-slate-800 select-none shrink-0">•</span>
                  <span className="flex-1 min-w-0 wrap-anywhere">{renderListItem(req)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-600 leading-relaxed font-normal min-w-0 wrap-anywhere">
              {emptyFieldText}
            </p>
          )}
        </div>

        {/* 5. Preferred Qualifications */}
        <div className="space-y-2 min-w-0">
          <h3 className="text-sm font-bold text-slate-900">
            Preferred Qualifications
          </h3>
          {preferredQualifications && preferredQualifications.length > 0 ? (
            <ul className="space-y-1.5 text-sm text-slate-600 leading-relaxed font-normal min-w-0">
              {preferredQualifications.map((pref, idx) => (
                <li key={idx} className="flex items-start gap-2.5 min-w-0">
                  <span className="text-slate-800 select-none shrink-0">•</span>
                  <span className="flex-1 min-w-0 wrap-anywhere">{renderListItem(pref)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {/* 6. Benefits & Perks */}
        <div className="space-y-2 min-w-0">
          <h3 className="text-sm font-bold text-slate-900">
            Benefits &amp; Perks
          </h3>
          {employeeBenefits && employeeBenefits.length > 0 ? (
            <div className="space-y-2 min-w-0">
              <ul className="space-y-1.5 text-sm text-slate-600 leading-relaxed font-normal min-w-0">
                {employeeBenefits.map((b, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 min-w-0">
                    <span className="text-slate-800 select-none shrink-0">•</span>
                    <span className="flex-1 min-w-0 wrap-anywhere capitalize">{b.replace(/([A-Z])/g, " $1")}</span>
                  </li>
                ))}
                {additionalCompensation && (
                  <li className="flex items-start gap-2.5 min-w-0">
                    <span className="text-slate-800 select-none shrink-0">•</span>
                    <span className="flex-1 min-w-0 wrap-anywhere">{additionalCompensation}</span>
                  </li>
                )}
                {additionalEmployeeBenefits && (
                  <li className="flex items-start gap-2.5 min-w-0">
                    <span className="text-slate-800 select-none shrink-0">•</span>
                    <span className="flex-1 min-w-0 wrap-anywhere">{additionalEmployeeBenefits}</span>
                  </li>
                )}
              </ul>
            </div>
          ) : null}
        </div>

        {additionalInfo && (
          <div className="space-y-2 min-w-0">
            <h3 className="text-sm font-bold text-slate-900">
              Additional Information
            </h3>
            <div className="text-sm text-slate-600 leading-relaxed font-normal min-w-0 wrap-anywhere">
              {renderListItem(additionalInfo)}
            </div>
          </div>
        )}
      </div>

      {/* ── RIGHT COLUMN: Job Details & Manage Job Cards ── */}
      <div className="lg:col-span-4 space-y-6 min-w-0">
        {/* Card 1: Job Details */}
        <div className="bg-white rounded-xl border border-slate-200/90 p-6 shadow-2xs min-w-0">
          <h3 className="text-base font-bold text-slate-900 mb-5">
            {isIntern ? "Internship Details" : "Job Details"}
          </h3>

          <div className="space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-2 text-sm min-w-0">
              <span className="text-slate-500 font-normal shrink-0">Company</span>
              <span className="text-slate-900 font-semibold text-right min-w-0 wrap-anywhere">
                {displayCompany}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 text-sm min-w-0">
              <span className="text-slate-500 font-normal shrink-0">
                {isIntern ? "Type" : "Job Type"}
              </span>
              <span className="text-slate-900 font-semibold text-right min-w-0 wrap-anywhere">
                {displayType}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 text-sm min-w-0">
              <span className="text-slate-500 font-normal shrink-0">Work Mode</span>
              <span className="text-slate-900 font-semibold text-right min-w-0 wrap-anywhere">
                {displayMode}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 text-sm min-w-0">
              <span className="text-slate-500 font-normal shrink-0">Location</span>
              <span className="text-slate-900 font-semibold text-right min-w-0 wrap-anywhere">
                {displayLocation}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 text-sm min-w-0">
              <span className="text-slate-500 font-normal shrink-0">
                {isIntern ? "Stipend" : "Salary"}
              </span>
              <span className="text-slate-900 font-semibold text-right min-w-0 wrap-anywhere">
                {displayPay}
              </span>
            </div>

            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-500 font-normal">Posted On</span>
              <span className="text-slate-900 font-semibold text-right">
                {postedOnFormatted}
              </span>
            </div>

            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-500 font-normal">Deadline</span>
              <span className="text-slate-900 font-semibold text-right">
                {deadlineFormatted}
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Manage Job */}
        <div className="bg-white rounded-xl border border-slate-200/90 p-6 shadow-2xs">
          <h3 className="text-base font-bold text-slate-900 mb-4">
            {isIntern ? "Manage Internship" : "Manage Job"}
          </h3>

          <div className="flex items-center justify-between text-sm py-1">
            <span className="text-slate-500 font-normal">Publication</span>
            <span className="text-slate-900 font-semibold">
              {publicationText}
            </span>
          </div>

          {!isCurrentlyClosed && (
            <button
              type="button"
              onClick={onToggleClose}
              disabled={isUpdatingStatus}
              className="w-full mt-4 py-2.5 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-sm text-center transition-colors shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isIntern ? "Close Internship" : "Close Job"}
            </button>
          )}

          {isCurrentlyClosed && canReopen && (
            <button
              type="button"
              onClick={onToggleClose}
              disabled={isUpdatingStatus}
              className="w-full mt-4 py-2.5 px-4 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold text-sm text-center transition-colors shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isIntern ? "Activate Internship" : "Activate Job"}
            </button>
          )}

          {isCurrentlyClosed &&
            !canReopen &&
            !isDeleted &&
            !isRejected &&
            !isUnderReview &&
            paidMeta?.isPaid &&
            !paidMeta?.isManaged && (
              <button
                type="button"
                onClick={onToggleClose}
                disabled={
                  isUpdatingStatus ||
                  (paidMeta.remainingPaidDays !== null && paidMeta.remainingPaidDays <= 0)
                }
                className="w-full mt-4 py-2.5 px-4 rounded-lg bg-[#1D61E7] hover:bg-blue-700 text-white font-semibold text-sm text-center transition-colors shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {paidMeta.remainingPaidDays !== null && paidMeta.remainingPaidDays <= 0
                  ? "Paid Window Ended (0 days left)"
                  : `Reopen ${isIntern ? "Internship" : "Job"}${
                      paidMeta.remainingPaidDays !== null
                        ? ` (${paidMeta.remainingPaidDays}d left)`
                        : ""
                    }`}
              </button>
            )}

          <p className="text-xs text-slate-500 mt-3 font-normal leading-relaxed">
            {isDeleted
              ? "This listing was deleted by an administrator and is hidden from candidates."
              : isIntern
                ? "Closing an internship hides it from candidates."
                : "Closing a job hides it from candidates."}
          </p>
        </div>

        {paidMeta?.isPaid && !paidMeta?.isManaged && (
          <div className="bg-white rounded-xl border border-slate-200/90 p-6 shadow-2xs space-y-3">
            <h3 className="text-base font-bold text-slate-900">
              Paid Visibility &amp; Lifecycle
            </h3>
            <div className="space-y-2.5 text-sm">
              {paidMeta.remainingPaidDays !== null && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Remaining Days</span>
                  <span
                    className={`font-bold ${
                      paidMeta.remainingPaidDays > 0 ? "text-emerald-700" : "text-rose-600"
                    }`}
                  >
                    {paidMeta.remainingPaidDays}{" "}
                    {paidMeta.remainingPaidDays === 1 ? "day" : "days"}
                  </span>
                </div>
              )}
              {paidMeta.paidExpiresAt && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Paid Valid Till</span>
                  <span className="text-slate-900 font-semibold text-right">
                    {formatTimestamp(paidMeta.paidExpiresAt)}
                  </span>
                </div>
              )}
              {paidMeta.closedAt && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Closed / Expired On</span>
                  <span className="text-slate-900 font-semibold text-right">
                    {formatTimestamp(paidMeta.closedAt)}
                  </span>
                </div>
              )}
              {paidMeta.reopenedAt && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Last Reopened On</span>
                  <span className="text-slate-900 font-semibold text-right">
                    {formatTimestamp(paidMeta.reopenedAt)}
                  </span>
                </div>
              )}
              {Array.isArray(paidMeta.reopenHistory) && paidMeta.reopenHistory.length > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-1.5">
                  <span className="text-xs font-semibold text-slate-600 block">
                    Reopen History ({paidMeta.reopenHistory.length})
                  </span>
                  <div className="space-y-1.5">
                    {paidMeta.reopenHistory.map((entry, idx) => (
                      <div
                        key={idx}
                        className="text-xs bg-slate-50 border border-slate-200/80 rounded-lg p-2 text-slate-700"
                      >
                        <div className="font-semibold text-slate-800">
                          Reopened by {entry.reopenedByRole} · {formatTimestamp(entry.reopenedAt)}
                        </div>
                        {entry.closedAt && (
                          <div className="text-slate-500">
                            Closed: {formatTimestamp(entry.closedAt)}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default JobSummary;
