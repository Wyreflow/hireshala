import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, FileText } from "lucide-react";
import CompanyLogo from "../../../../features/internships/components/CompanyLogo";
import { resolveCandidateApplicationStatus } from "../utils/applicationStatus";
import CommonPagination from "../../../../components/admin/common/CommonPagination";
import usePremiumOpportunityPrice from "../../../../hooks/usePremiumOpportunityPrice";
import useCooldownClock from "../../../../hooks/useCooldownClock";
import {
  evaluatePremiumReapplyState,
  formatReapplyCooldownDate,
  formatReapplyCooldownShortUnit,
  getCooldownUnlockTimestampMs,
  isOpportunityClosedForReapply,
} from "../../../../utils/helper/reapplyCooldown";

/**
 * Table view of the candidate's applications, used for both jobs and internships.
 */
const ApplicationTable = ({ applications = [] }) => {
  const navigate = useNavigate();
  const { reapplyCooldownValue, reapplyCooldownUnit } = usePremiumOpportunityPrice();
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [prevApplications, setPrevApplications] = useState(applications);

  // Reset to first page when applications change (e.g. tab switch or search filter)
  if (applications !== prevApplications) {
    setPrevApplications(applications);
    setCurrentPage(1);
  }

  const totalItems = applications.length;
  const totalPages = Math.ceil(totalItems / rowsPerPage) || 0;
  const safeCurrentPage = totalPages > 0 ? Math.min(currentPage, totalPages) : 1;

  const paginatedApplications = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * rowsPerPage;
    return applications.slice(startIndex, startIndex + rowsPerPage);
  }, [applications, safeCurrentPage, rowsPerPage]);

  const cooldownUnlockTargets = useMemo(() => {
    const config = { value: reapplyCooldownValue, unit: reapplyCooldownUnit };
    return paginatedApplications
      .filter((app) => app?.isManaged)
      .map((app) =>
        getCooldownUnlockTimestampMs(app?.rawApplication || app, config)
      )
      .filter(Boolean);
  }, [paginatedApplications, reapplyCooldownValue, reapplyCooldownUnit]);

  const nowMs = useCooldownClock(
    cooldownUnlockTargets,
    `${reapplyCooldownValue}:${reapplyCooldownUnit}`
  );

  const openApplication = (application) => {
    navigate(`/student/applications/${application?._id || application?.id}`);
  };

  return (
    <div className="w-full overflow-hidden rounded-2xl border border-[#C7DCFF] bg-white shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
      <div className="w-full overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-[#F8FAFF]">
              <th scope="col" className="px-5 py-3.5 font-hanken text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                Opportunities
              </th>
              <th scope="col" className="px-4 py-3.5 font-hanken text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                Type
              </th>
              <th scope="col" className="px-4 py-3.5 font-hanken text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                Applied On
              </th>
              <th scope="col" className="px-4 py-3.5 font-hanken text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                Application Status
              </th>
              <th scope="col" className="px-5 py-3.5 text-right font-hanken text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                View Application
              </th>
            </tr>
          </thead>
          <tbody>
            {paginatedApplications.map((application) => {
              const statusMeta = resolveCandidateApplicationStatus(application);
              const key =
                application?._id ||
                application?.id ||
                application?.slug ||
                `${application?.companyName}-${application?.jobTitle}`;
              const isInternship =
                String(application?.type || "").toLowerCase() === "internship" ||
                String(application?.employmentType || "").toLowerCase().includes("intern");

              return (
                <tr
                  key={key}
                  className="border-b border-slate-100 last:border-b-0 transition-colors hover:bg-[#F8FAFF]"
                >
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <CompanyLogo
                        company={application?.companyName}
                        logo={application?.logo}
                        item={application}
                        className="size-11 shrink-0 rounded-lg border border-slate-100"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-hanken text-sm font-bold text-[#0F172A]">
                          {application?.jobTitle || "Opportunity"}
                        </p>
                        <p className="mt-0.5 truncate font-hanken text-xs text-[#64748B]">
                          {application?.companyName || "Company"}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-4 font-hanken text-xs font-medium text-[#475569]">
                    <div className="inline-flex items-center gap-1.5">
                      <span>{isInternship ? "Internship" : "Job"}</span>
                      {application?.isManaged && (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                          Premium
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-4 font-hanken text-xs font-medium text-[#475569]">
                    {application?.appliedDate || "Recently"}
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex flex-col items-start gap-1">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-hanken text-[11px] font-semibold ${statusMeta.className}`}
                      >
                        <span className={`size-1.5 rounded-full ${statusMeta.dotClassName}`} />
                        {statusMeta.label}
                      </span>
                      {application?.isManaged &&
                        !statusMeta.isOpportunityUnavailable &&
                        (() => {
                          const reapplyState = evaluatePremiumReapplyState(
                            application?.rawApplication || application,
                            new Date(nowMs),
                            { value: reapplyCooldownValue, unit: reapplyCooldownUnit }
                          );
                          if (!reapplyState.isRejected) return null;
                          if (isOpportunityClosedForReapply(application)) {
                            return (
                              <span className="font-hanken text-[11px] text-slate-400">
                                Opportunity closed
                              </span>
                            );
                          }
                          if (reapplyState.inCooldown) {
                            return (
                              <span className="font-hanken text-[11px] font-medium text-amber-700">
                                Re-apply in {formatReapplyCooldownShortUnit(reapplyState)} (on{" "}
                                {formatReapplyCooldownDate(reapplyState.reapplyAvailableAt)})
                              </span>
                            );
                          }
                          return (
                            <span className="font-hanken text-[11px] font-semibold text-[#0046BD]">
                              Re-Apply available
                            </span>
                          );
                        })()}
                    </div>
                  </td>
                  <td className="px-5 py-4 text-right">
                    <button
                      type="button"
                      onClick={() => openApplication(application)}
                      aria-label={`View application for ${application?.jobTitle || "opportunity"}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#EFF6FF] px-3 py-2 font-hanken text-xs font-semibold text-[#0052CC] transition hover:bg-[#DBEAFE] cursor-pointer"
                    >
                      <FileText className="size-4" />
                      View
                      <ArrowUpRight className="size-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {totalItems > 0 && (
        <CommonPagination
          currentPage={safeCurrentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          rowsPerPage={rowsPerPage}
          onPageChange={setCurrentPage}
          onRowsPerPageChange={(size) => {
            setRowsPerPage(size);
            setCurrentPage(1);
          }}
          pageSizeOptions={[5, 10, 20, 50]}
        />
      )}
    </div>
  );
};

export default ApplicationTable;
