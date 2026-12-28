import { HelpCircle, ShieldCheck } from "lucide-react";
import { AdminModal } from "../../../../components/admin/common";
import {
  THREAT_DESCRIPTIONS,
  getThreatExplanation,
} from "../securityThreatDescriptions";
import SeverityBadge from "./SeverityBadge";

export default function ThreatInfoModal({
  isOpen,
  onClose,
  eventType = null,
  category = null,
  severity = null,
  ruleId = null,
}) {
  const isGlossaryMode = !eventType;
  const singleInfo = eventType ? getThreatExplanation(eventType, category) : null;
  const glossaryEntries = Object.entries(THREAT_DESCRIPTIONS);

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      icon={isGlossaryMode ? HelpCircle : ShieldCheck}
      title={isGlossaryMode ? "Security Threat Guide" : singleInfo.title}
      subtitle={
        isGlossaryMode
          ? "Plain-English guide to every alert and threat detected in HireShala Security Logs"
          : "Plain-English explanation and triage guidance"
      }
      maxWidth={isGlossaryMode ? "max-w-3xl" : "max-w-xl"}
    >
      {!isGlossaryMode && singleInfo && (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200/80">
            {severity && <SeverityBadge value={severity} />}
            <span className="font-mono font-semibold text-slate-700">{eventType}</span>
            {ruleId && (
              <span className="text-[11px] font-mono text-slate-400">· {ruleId}</span>
            )}
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              What This Means
            </p>
            <p className="text-sm text-slate-700 leading-relaxed">{singleInfo.meaning}</p>
          </div>

          {singleInfo.example && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Example Scenario
              </p>
              <p className="text-xs text-slate-600">{singleInfo.example}</p>
            </div>
          )}

          {singleInfo.whatToCheck && (
            <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200/70 space-y-1">
              <p className="text-[11px] font-semibold text-blue-700 uppercase tracking-wider">
                What Admin Should Check
              </p>
              <p className="text-xs text-slate-700 leading-relaxed">
                {singleInfo.whatToCheck}
              </p>
            </div>
          )}
        </div>
      )}

      {isGlossaryMode && (
        <div className="space-y-3 max-h-[65vh] overflow-y-auto pr-1">
          {glossaryEntries.map(([code, item]) => (
            <div
              key={code}
              className="p-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">{item.title}</span>
                <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-mono text-slate-500">
                  {item.category} · {code}
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{item.meaning}</p>
              {item.whatToCheck && (
                <p className="text-[11px] text-blue-700">
                  <strong>Check:</strong> {item.whatToCheck}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </AdminModal>
  );
}
