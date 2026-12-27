import { Eye } from "lucide-react";
import ApplicationsCountButton from "./ApplicationsCountButton";

export default function OpportunityMetricsCells({
  show = true,
  totalApplications = 0,
  totalViews = 0,
  onOpenApplications,
}) {
  if (!show) return null;
  return (
    <>
      <td className="px-3 py-2.5 text-center whitespace-nowrap">
        <ApplicationsCountButton
          total={totalApplications}
          onClick={onOpenApplications}
        />
      </td>
      <td className="px-3 py-2.5 text-center whitespace-nowrap">
        <span
          title="Total Views"
          className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-200/80 bg-slate-50/90 px-2.5 py-1 text-[12px] font-medium text-slate-700 tabular-nums"
        >
          <Eye className="size-3.5 text-[#2563EB]/80 shrink-0" />
          <span>{totalViews ?? 0}</span>
        </span>
      </td>
    </>
  );
}
