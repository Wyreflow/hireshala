import { Eye } from "lucide-react";
import ApplicationsCountButton from "./ApplicationsCountButton";
import ViewButton from "./ViewButton";

export default function OpportunityMetricsCells({
  show = true,
  item,
  totalApplications,
  totalViews,
  onOpenApplications,
  onView,
}) {
  const resolvedApplications =
    totalApplications ?? item?.activity?.totalApplications ?? item?.application ?? 0;
  const resolvedViews = totalViews ?? item?.views ?? 0;

  return (
    <>
      {show && (
        <>
          <td className="px-3 py-2.5 text-center whitespace-nowrap">
            <ApplicationsCountButton
              total={resolvedApplications}
              onClick={() => (item ? onOpenApplications?.(item) : onOpenApplications?.())}
            />
          </td>
          <td className="px-3 py-2.5 text-center whitespace-nowrap">
            <span
              title="Total Views"
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-200/80 bg-slate-50/90 px-2.5 py-1 text-[12px] font-medium text-slate-700 tabular-nums"
            >
              <Eye className="size-3.5 text-[#2563EB]/80 shrink-0" />
              <span>{resolvedViews}</span>
            </span>
          </td>
        </>
      )}
      {onView && (
        <td className="px-3 py-2 text-center whitespace-nowrap sticky right-0 bg-white group-hover:bg-[#F6F9FE] border-l border-slate-100/90 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.04)] z-10 transition-colors">
          <ViewButton
            onClick={() => (item ? onView(item) : onView())}
            label="View"
          />
        </td>
      )}
    </>
  );
}
