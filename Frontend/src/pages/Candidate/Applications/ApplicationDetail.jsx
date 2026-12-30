import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  MapPin,
  Wallet,
} from "lucide-react";
import Loader from "../../../components/Common_ui/Loader/Loader";
import CompanyLogo from "../../../features/internships/components/CompanyLogo";
import { getApplicationById } from "../../../services/candidate/applicationServices";
import { sanitizeHtml } from "../../../utils/helper/sanitizeHtml";
import {
  extractCompanyName,
  extractLogoUrl,
  formatArrayText,
  formatLocationStr,
  formatPackageStr,
  formatPrettyDate,
} from "../../../utils/helper/detailsDataHelper";
import { isManagedOpportunity } from "../../../utils/helper/opportunityFormatter";
import usePremiumOpportunityPrice from "../../../hooks/usePremiumOpportunityPrice";
import useCooldownClock from "../../../hooks/useCooldownClock";
import {
  evaluatePremiumReapplyState,
  formatReapplyCooldownLabel,
  getCooldownUnlockTimestampMs,
  isOpportunityClosedForReapply,
} from "../../../utils/helper/reapplyCooldown";
import getApplicationStatus, {
  applyOpportunityStatusToRecord,
  getApplicationOpportunityId,
  mergeCachedApplicationMeta,
  resolveCandidateApplicationStatus,
  subscribeApplicationLiveSync,
} from "./utils/applicationStatus";

const DetailList = ({ title, items }) => (
  <section className="rounded-2xl border border-slate-200 bg-white px-5 py-6 shadow-[0_2px_10px_rgba(15,23,42,0.04)] sm:px-7 min-w-0">
    <h2 className="font-hanken text-base font-bold text-[#0F172A] sm:text-lg">{title}</h2>
    <div className="mt-4 space-y-2.5 min-w-0">
      {items.map((item) => (
        <div key={item.key} className="flex items-start gap-3 rounded-xl p-2 hover:bg-slate-50 min-w-0">
          <BadgeCheck className="mt-0.5 size-4 shrink-0 text-[#0052CC]" />
          <span className="font-hanken text-sm leading-relaxed text-[#475569] min-w-0 flex-1 wrap-anywhere">{item.text}</span>
        </div>
      ))}
    </div>
  </section>
);

/**
 * Shows the JD (job/internship description) a candidate applied to, together
 * with the current status of that application.
 */
const ApplicationDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [application, setApplication] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const opportunityIdRef = useRef("");

  useEffect(() => {
    let isActive = true;
    opportunityIdRef.current = "";

    const loadApplication = async ({ silent = false } = {}) => {
      if (!id) {
        setError("Invalid application link.");
        setIsLoading(false);
        return;
      }

      if (!silent) {
        setIsLoading(true);
        setError("");
      }

      try {
        const result = await getApplicationById(id);
        if (!isActive) return;

        if (!result?.success) {
          if (!silent) {
            setError(result?.message || "We couldn't load this application. Please try again.");
            setApplication(null);
          }
          return;
        }

        const payload = result?.data;
        const data =
          payload && typeof payload === "object" && "data" in payload
            ? payload.data
            : payload;
        if (!data || typeof data !== "object" || Array.isArray(data)) {
          if (!silent) {
            setError("Application not found.");
            setApplication(null);
          }
          return;
        }

        opportunityIdRef.current = getApplicationOpportunityId(data);
        setError("");
        setApplication(data);
      } catch (err) {
        if (!isActive || silent) return;
        setError(err?.message || "Something went wrong while loading this application.");
        setApplication(null);
      } finally {
        if (isActive && !silent) setIsLoading(false);
      }
    };

    void loadApplication();

    const unsubscribeSync = subscribeApplicationLiveSync({
      isActive: () => isActive,
      matchesOpportunityId: (targetId) =>
        !opportunityIdRef.current || opportunityIdRef.current === targetId,
      onPatchStatus: (targetId, nextStatus) => {
        setApplication((prev) => applyOpportunityStatusToRecord(prev, targetId, nextStatus));
      },
      onRefresh: () => void loadApplication({ silent: true }),
    });

    return () => {
      isActive = false;
      unsubscribeSync();
    };
  }, [id]);

  const details = useMemo(() => {
    const isJob = application?.applicationType === "JOB" || Boolean(application?.jobId);
    const opportunity = application?.jobId || application?.internshipId || {};

    // Same fields the public opportunity detail page uses. "about" is stored as HTML.
    const aboutText =
      opportunity?.about ||
      opportunity?.aboutTheRole ||
      opportunity?.aboutRole ||
      opportunity?.description ||
      "";
    const responsibilities = formatArrayText(
      opportunity?.roleResponsibilities ||
        opportunity?.rolesAndResponsibilities ||
        opportunity?.keyResponsibilities ||
        []
    );
    const requirements = formatArrayText(opportunity?.requirements || []);
    const preferred = formatArrayText(
      opportunity?.preferred ||
        opportunity?.preferredQualifications ||
        opportunity?.preferredQualification ||
        []
    );
    const eligibility = formatArrayText(opportunity?.eligibility || []);

    // Stable keys for repeated lines (no array index).
    const toItems = (lines) => {
      const counts = new Map();
      return lines.map((text) => {
        const occurrence = counts.get(text) ?? 0;
        counts.set(text, occurrence + 1);
        return { key: `${text}#${occurrence}`, text };
      });
    };

    const statusHistory = Array.isArray(application?.statusHistory)
      ? application.statusHistory
      : [];
    const statusCounts = new Map();
    const statusItems = statusHistory.map((entry) => {
      const base = `${entry?.status ?? "STATUS"}-${entry?.changedAt ?? ""}`;
      const occurrence = statusCounts.get(base) ?? 0;
      statusCounts.set(base, occurrence + 1);
      return { ...entry, key: `${base}#${occurrence}` };
    });

    const resolved = mergeCachedApplicationMeta(application?._id || id, {
      title: opportunity?.title || application?.jobTitle || application?.opportunityTitle || "",
      fallbackTitle: isJob ? "Job Opening" : "Internship",
      companyName: extractCompanyName(opportunity, application),
      logo: extractLogoUrl(opportunity, application),
      location: formatLocationStr(opportunity?.location) || "India",
      hasLocation: Boolean(opportunity?.location),
      salary: formatPackageStr(opportunity?.package, opportunity?.stipend, opportunity?.internshipType),
      hasSalary: Boolean(opportunity?.package || opportunity?.stipend),
      opportunityId: getApplicationOpportunityId(application),
    });

    return {
      isJob,
      isManaged: Boolean(application?.isManaged || isManagedOpportunity(opportunity)),
      opportunity,
      opportunityId: resolved.opportunityId,
      title: resolved.title,
      companyName: resolved.companyName,
      logo: resolved.logo,
      location: resolved.location,
      salary: resolved.salary,
      aboutText,
      responsibilityItems: toItems(responsibilities),
      requirementItems: toItems(requirements),
      preferredItems: toItems(preferred),
      eligibilityItems: toItems(eligibility),
      statusItems,
      appliedOn: formatPrettyDate(application?.createdAt || application?.appliedAt),
    };
  }, [application, id]);

  const statusMeta = resolveCandidateApplicationStatus(application);
  const { reapplyCooldownValue, reapplyCooldownUnit } = usePremiumOpportunityPrice();
  const reapplyUnlockMs = useMemo(() => {
    if (!details.isManaged || !application || statusMeta.isOpportunityUnavailable) {
      return null;
    }
    return getCooldownUnlockTimestampMs(application, {
      value: reapplyCooldownValue,
      unit: reapplyCooldownUnit,
    });
  }, [
    application,
    details.isManaged,
    statusMeta.isOpportunityUnavailable,
    reapplyCooldownValue,
    reapplyCooldownUnit,
  ]);
  const nowMs = useCooldownClock(
    reapplyUnlockMs,
    `${reapplyCooldownValue}:${reapplyCooldownUnit}`
  );
  const reapplyState = useMemo(() => {
    if (!details.isManaged || !application || statusMeta.isOpportunityUnavailable) {
      return null;
    }
    return evaluatePremiumReapplyState(application, new Date(nowMs), {
      value: reapplyCooldownValue,
      unit: reapplyCooldownUnit,
    });
  }, [
    application,
    details.isManaged,
    statusMeta.isOpportunityUnavailable,
    nowMs,
    reapplyCooldownValue,
    reapplyCooldownUnit,
  ]);
  const isClosedForReapply = useMemo(() => {
    if (!reapplyState?.isRejected) return false;
    return isOpportunityClosedForReapply(application, details.opportunity);
  }, [application, details.opportunity, reapplyState]);
  const reapplyPath = useMemo(() => {
    if (!details.opportunityId) return "";
    return `/student/premium-opportunities/${details.isJob ? "job" : "internship"}/apply/${details.opportunityId}`;
  }, [details.isJob, details.opportunityId]);

  if (isLoading) {
    return (
      <main className="box-border flex min-h-screen w-full items-center justify-center bg-white">
        <Loader showText text="Loading application details..." />
      </main>
    );
  }

  if (error || !application) {
    return (
      <main className="box-border min-h-screen w-full bg-white">
        <div className="mx-auto flex max-w-2xl flex-col items-center px-6 py-16 text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[#B91C1C]">
            <AlertCircle className="size-7" />
          </div>
          <h1 className="mt-4 font-hanken text-xl font-bold text-slate-900">
            {error || "Application not found"}
          </h1>
          <button
            type="button"
            onClick={() => navigate("/student/applications")}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#013280] px-5 py-2.5 font-hanken text-sm font-semibold text-white transition hover:bg-[#002566] cursor-pointer"
          >
            <ArrowLeft className="size-4" /> Back to Applications
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="box-border min-h-screen w-full bg-white">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-5 py-6 sm:px-8">
        {/* Back navigation */}
        <button
          type="button"
          onClick={() => navigate("/student/applications")}
          className="inline-flex w-fit items-center gap-2 font-hanken text-sm font-semibold text-[#0052CC] transition hover:text-[#003280] cursor-pointer"
        >
          <ArrowLeft className="size-4" /> Back to Applications
        </button>

        {/* Status banner */}
        <section className="rounded-2xl border border-[#C7DCFF] bg-[#F8FAFF] px-5 py-5 sm:px-7">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-hanken text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Application Status
              </p>
              <div className="mt-2 flex items-center gap-2.5">
                <span
                  className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 font-hanken text-sm font-semibold ${statusMeta.className}`}
                >
                  <span className={`size-2 rounded-full ${statusMeta.dotClassName}`} />
                  {statusMeta.label}
                </span>
              </div>
              <p className="mt-2 font-hanken text-xs text-slate-500">
                Applied on {details.appliedOn}
              </p>
              {statusMeta.isOpportunityUnavailable && (
                <p
                  data-testid="candidate-opportunity-deleted-banner"
                  className="mt-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 font-hanken text-xs font-medium text-[#B91C1C]"
                >
                  This {details.isJob ? "job" : "internship"} post has been deleted and is no longer active.
                </p>
              )}
              {reapplyState?.isRejected && !statusMeta.isOpportunityUnavailable && (
                isClosedForReapply ? (
                  <p
                    data-testid="reapply-closed-banner"
                    className="mt-3 rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 font-hanken text-xs font-medium text-slate-600"
                  >
                    This Premium Opportunity is closed or expired and is no longer accepting re-applications.
                  </p>
                ) : reapplyState.inCooldown ? (
                  <p
                    data-testid="reapply-cooldown-banner"
                    className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 font-hanken text-xs font-medium text-amber-900"
                  >
                    {formatReapplyCooldownLabel(reapplyState)}
                  </p>
                ) : null
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {reapplyState?.canReapply && !isClosedForReapply && !statusMeta.isOpportunityUnavailable && reapplyPath && (
                <button
                  type="button"
                  onClick={() =>
                    navigate(reapplyPath, {
                      state: {
                        isReapply: true,
                        selectedSlug: details.opportunityId,
                        jobData: details.opportunity,
                        internshipData: details.opportunity,
                      },
                    })
                  }
                  className="rounded-lg bg-[#0046BD] px-3.5 py-1.5 font-hanken text-xs font-semibold text-white shadow-xs transition hover:bg-[#003796] cursor-pointer"
                >
                  Re-Apply
                </button>
              )}
              {details.isManaged && (
                <span className="rounded-lg bg-amber-50 px-3 py-1.5 font-hanken text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
                  Premium Opportunity
                </span>
              )}
              <span className="rounded-lg bg-white px-3 py-1.5 font-hanken text-xs font-semibold text-[#475569] ring-1 ring-[#E2E8F0]">
                {details.isJob ? "Job Application" : "Internship Application"}
              </span>
            </div>
          </div>
        </section>

        {/* Opportunity summary (JD header) */}
        <section className="rounded-2xl border border-slate-200 bg-white px-5 py-6 shadow-[0_2px_10px_rgba(15,23,42,0.04)] sm:px-7 min-w-0">
          <div className="flex items-start gap-4 min-w-0">
            <CompanyLogo
              company={details.companyName}
              logo={details.logo}
              item={details.opportunity}
              className="size-14 shrink-0 rounded-xl border border-slate-100 shadow-xs sm:size-16"
            />
            <div className="min-w-0 flex-1">
              <h1 className="font-hanken text-xl font-bold leading-snug text-[#0F172A] sm:text-2xl wrap-anywhere">
                {details.title}
              </h1>
              <p className="mt-1 flex items-center gap-1.5 font-hanken text-sm font-medium text-[#475569] min-w-0">
                <Building2 className="size-4 shrink-0 text-slate-400" />
                <span className="min-w-0 wrap-anywhere">{details.companyName}</span>
              </p>
              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 font-hanken text-sm text-[#475569]">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-4 text-slate-400" /> {details.location}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Wallet className="size-4 text-slate-400" /> {details.salary}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <BriefcaseBusiness className="size-4 text-slate-400" />
                  {details.isJob ? "Full-Time" : "Internship"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="size-4 text-slate-400" />
                  Applied {details.appliedOn}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* About the role — same sections and HTML handling as the public opportunity page */}
        <section className="rounded-2xl border border-slate-200 bg-white px-5 py-6 shadow-[0_2px_10px_rgba(15,23,42,0.04)] sm:px-7 min-w-0">
          <h2 className="font-hanken text-base font-bold text-[#0F172A] sm:text-lg">
            About the Role
          </h2>
          <div className="mt-4 text-sm leading-relaxed text-[#475569] whitespace-pre-line min-w-0 wrap-anywhere">
            {details.aboutText ? (
              /<[a-z][\s\S]*>/i.test(details.aboutText) ? (
                <div
                  className="[&_p]:mb-2.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_ol]:list-decimal [&_ol]:pl-5"
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(details.aboutText) }}
                />
              ) : (
                details.aboutText
              )
            ) : (
              <p className="font-hanken text-slate-400">
                No description provided for this role.
              </p>
            )}
          </div>
        </section>

        {details.responsibilityItems.length > 0 && (
          <DetailList title="Role Responsibilities" items={details.responsibilityItems} />
        )}
        {details.requirementItems.length > 0 && (
          <DetailList title="Requirements & Qualifications" items={details.requirementItems} />
        )}
        {details.preferredItems.length > 0 && (
          <DetailList title="Preferred Qualifications" items={details.preferredItems} />
        )}
        {details.eligibilityItems.length > 0 && (
          <DetailList title="Eligibility" items={details.eligibilityItems} />
        )}

        {/* Status timeline */}
        {details.statusItems.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white px-5 py-6 shadow-[0_2px_10px_rgba(15,23,42,0.04)] sm:px-7">
            <h2 className="font-hanken text-base font-bold text-[#0F172A] sm:text-lg">
              Status Timeline
            </h2>
            <ol className="mt-5 space-y-5">
              {details.statusItems.map((entry, index) => {
                const entryMeta = getApplicationStatus(entry?.status);
                return (
                  <li key={entry.key} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <span className={`mt-1 size-2.5 shrink-0 rounded-full ${entryMeta.dotClassName}`} />
                      {index < details.statusItems.length - 1 && (
                        <span className="mt-1 w-px flex-1 bg-slate-200" />
                      )}
                    </div>
                    <div className="pb-1 min-w-0 flex-1">
                      <p className="font-hanken text-sm font-semibold text-[#0F172A] wrap-anywhere">
                        {entryMeta.label}
                      </p>
                      <p className="mt-0.5 font-hanken text-xs text-slate-400">
                        {formatPrettyDate(entry?.changedAt)}
                      </p>
                      {entry?.note && (
                        <p className="mt-1 font-hanken text-xs text-[#475569] wrap-anywhere">{entry.note}</p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        )}
      </div>
    </main>
  );
};

export default ApplicationDetail;
