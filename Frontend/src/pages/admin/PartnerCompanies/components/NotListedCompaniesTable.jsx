import { useMemo } from "react";
import { ExternalLink } from "lucide-react";
import AdminDataTable from "../../../../components/admin/common/AdminDataTable";
import ViewButton from "../../../../components/admin/common/ViewButton";
import { usePagination } from "../../../../components/admin/common/usePagination";
import { safeExternalUrl } from "../../../../utils/security/safeExternalUrl";

export default function NotListedCompaniesTable({
  companies = [],
  onDeleteCompany,
  onAddToList,
  onViewCompany,
}) {
  const { startIndex, currentRecords, paginationProps } = usePagination(
    companies,
    [companies],
  );

  const columns = useMemo(
    () => [
      {
        key: "sNo",
        label: "S.NO",
        headerClassName: "py-3 px-3 text-center w-12 font-medium text-slate-400 whitespace-nowrap",
        cellClassName: "py-2.5 px-3 text-center font-normal text-slate-400 whitespace-nowrap",
        render: (_, idx) => startIndex + idx + 1,
      },
      {
        key: "companyName",
        label: "COMPANY NAME",
        headerClassName: "py-3 px-3 font-medium text-slate-400 whitespace-nowrap",
        cellClassName: "py-2.5 px-3 font-normal text-slate-700 whitespace-nowrap",
      },
      {
        key: "recruiterName",
        label: "RECRUITER NAME",
        headerClassName: "py-3 px-3 font-medium text-slate-400 whitespace-nowrap",
        cellClassName: "py-2.5 px-3 font-normal text-slate-500 whitespace-nowrap",
      },
      {
        key: "website",
        label: "WEBSITE",
        headerClassName: "py-3 px-3 font-medium text-slate-400 whitespace-nowrap",
        cellClassName: "py-2.5 px-3 whitespace-nowrap font-normal",
        render: (row) => {
          const safeWebsiteUrl = safeExternalUrl(row.website);
          return safeWebsiteUrl ? (
            <a
              href={safeWebsiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 hover:text-blue-700 hover:underline inline-flex items-center gap-1 font-normal"
            >
              {row.website}
              <ExternalLink size={11} className="opacity-70" />
            </a>
          ) : (
            <span className="text-slate-500">{row.website || "—"}</span>
          );
        },
      },
      {
        key: "delete",
        label: "DELETE BUTTON",
        headerClassName: "py-3 px-3 text-center font-medium text-slate-400 whitespace-nowrap",
        cellClassName: "py-2.5 px-3 text-center whitespace-nowrap",
        render: (row) => (
          <button
            type="button"
            onClick={() => onDeleteCompany?.(row)}
            title="Remove company from list (existing recruiters and jobs remain intact)"
            className="px-3 py-1 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 text-[10px] font-normal border border-rose-200/60 transition cursor-pointer active:scale-95"
          >
            Delete
          </button>
        ),
      },
      {
        key: "addToList",
        label: "ADD TO LIST BUTTON",
        headerClassName: "py-3 px-3 text-center font-medium text-slate-400 whitespace-nowrap",
        cellClassName: "py-2.5 px-3 text-center whitespace-nowrap",
        render: (row) => (
          <button
            type="button"
            onClick={() => onAddToList?.(row)}
            className="px-3.5 py-1 rounded-full bg-[#00875A] hover:bg-[#00724c] text-white text-[10px] font-normal shadow-2xs transition cursor-pointer active:scale-95"
          >
            Add to List
          </button>
        ),
      },
      {
        key: "view",
        label: "VIEW BUTTON",
        stickyRight: true,
        cellClassName:
          "py-2 px-3 text-center whitespace-nowrap sticky right-0 bg-white group-hover:bg-[#F6F9FE] border-l border-slate-100/90 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.05)] z-10 transition-colors",
        render: (row) => <ViewButton onClick={() => onViewCompany?.(row)} label="View" />,
      },
    ],
    [startIndex, onDeleteCompany, onAddToList, onViewCompany]
  );

  return (
    <AdminDataTable
      columns={columns}
      data={currentRecords}
      rowKey={(row, idx) => row.id || idx}
      emptyText="No pending companies waiting for approval."
      variant="card"
      title="Not Listed Companies (Pending Approvals)"
      badge={
        <span className="px-2.5 py-0.5 bg-amber-50 text-amber-700 rounded-full text-[11px] font-normal border border-amber-200/60">
          Pending: {companies.length}
        </span>
      }
      paginationProps={paginationProps}
    />
  );
}
