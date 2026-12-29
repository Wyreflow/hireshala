import { useMemo, useState } from "react";
import {
  Check,
  ClipboardCheck,
  Copy,
  HelpCircle,
  Info,
  Lightbulb,
  Search,
  ShieldCheck,
} from "lucide-react";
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
  const [copiedCode, setCopiedCode] = useState(false);
  const [glossarySearch, setGlossarySearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("ALL");

  const isGlossaryMode = !eventType;
  const singleInfo = eventType ? getThreatExplanation(eventType, category) : null;

  const glossaryCategories = useMemo(() => {
    const cats = new Set();
    Object.values(THREAT_DESCRIPTIONS).forEach((item) => {
      if (item?.category) cats.add(item.category);
    });
    return ["ALL", ...Array.from(cats)];
  }, []);

  const glossaryEntries = useMemo(() => {
    const all = Object.entries(THREAT_DESCRIPTIONS);
    const q = glossarySearch.trim().toLowerCase();
    return all.filter(([code, item]) => {
      if (activeCategory !== "ALL" && item?.category !== activeCategory) {
        return false;
      }
      if (!q) return true;
      return [code, item.title, item.category, item.meaning, item.whatToCheck]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [glossarySearch, activeCategory]);

  const handleCopyCode = async () => {
    if (!eventType || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(eventType);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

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
      className="!rounded-xl border-slate-200/90 shadow-xl"
      footer={
        <div className="flex items-center justify-between w-full">
          <span className="text-[11px] text-slate-400">
            {isGlossaryMode
              ? `Showing ${glossaryEntries.length} of ${Object.keys(THREAT_DESCRIPTIONS).length} threat definitions`
              : "Security Triage Reference"}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-[#005DF6] hover:bg-blue-700 text-white text-xs font-semibold transition cursor-pointer"
          >
            Got it
          </button>
        </div>
      }
    >
      {!isGlossaryMode && singleInfo && (
        <div className="space-y-3.5">
          {/* Metadata strip */}
          <div className="flex flex-wrap items-center gap-2 p-3 rounded-lg bg-slate-50/90 border border-slate-200/80">
            {severity && <SeverityBadge value={severity} />}

            {singleInfo.category && (
              <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200/90 text-[11px] font-medium text-slate-600">
                {singleInfo.category}
              </span>
            )}

            <button
              type="button"
              onClick={handleCopyCode}
              title="Copy event code"
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white hover:bg-slate-100 border border-slate-200/90 font-mono text-[11px] font-semibold text-slate-700 transition cursor-pointer"
            >
              <span>{eventType}</span>
              {copiedCode ? (
                <Check className="w-3 h-3 text-emerald-600" />
              ) : (
                <Copy className="w-3 h-3 text-slate-400" />
              )}
            </button>

            {ruleId && (
              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[10.5px] font-mono text-slate-500">
                {ruleId}
              </span>
            )}
          </div>

          {/* What This Means */}
          <div className="p-3.5 rounded-lg bg-white border border-slate-200/90 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              <Info className="w-3.5 h-3.5 text-[#005DF6]" />
              <span>What This Means</span>
            </div>
            <p className="text-[13.5px] font-medium text-slate-800 leading-relaxed">
              {singleInfo.meaning}
            </p>
          </div>

          {/* Example Scenario */}
          {singleInfo.example && (
            <div className="p-3.5 rounded-lg bg-amber-50/50 border border-amber-200/70 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 uppercase tracking-wider">
                <Lightbulb className="w-3.5 h-3.5 text-amber-600" />
                <span>Example Scenario</span>
              </div>
              <p className="text-[13px] text-slate-700 leading-relaxed">
                {singleInfo.example}
              </p>
            </div>
          )}

          {/* What Admin Should Check */}
          {singleInfo.whatToCheck && (
            <div className="p-3.5 rounded-lg bg-[#EFF6FF]/80 border border-[#BFDBFE] space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#1D4ED8] uppercase tracking-wider">
                <ClipboardCheck className="w-3.5 h-3.5 text-[#1D4ED8]" />
                <span>What Admin Should Check</span>
              </div>
              <p className="text-[13px] font-medium text-slate-800 leading-relaxed">
                {singleInfo.whatToCheck}
              </p>
            </div>
          )}
        </div>
      )}

      {isGlossaryMode && (
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={glossarySearch}
              onChange={(e) => setGlossarySearch(e.target.value)}
              placeholder="Search threat title, code, category, or triage steps..."
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-[#005DF6] focus:outline-none text-xs text-slate-700 transition"
            />
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {glossaryCategories.map((cat) => {
              const isSelected = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
                    isSelected
                      ? "bg-[#005DF6] text-white shadow-2xs"
                      : "bg-slate-100 hover:bg-slate-200/80 text-slate-600"
                  }`}
                >
                  {cat === "ALL" ? "All Categories" : cat.replaceAll("_", " ")}
                </button>
              );
            })}
          </div>

          <div className="space-y-2.5 max-h-[52vh] overflow-y-scroll pr-2 light-scrollbar">
            {glossaryEntries.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                No threat definitions match "{glossarySearch}".
              </div>
            ) : (
              glossaryEntries.map(([code, item]) => (
                <div
                  key={code}
                  className="p-3.5 rounded-lg border border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50/40 transition space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-slate-900">
                      {item.title}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {item.category && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-[10.5px] font-medium text-slate-600">
                          {item.category}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded bg-slate-50 border border-slate-200 text-[10px] font-mono text-slate-500">
                        {code}
                      </span>
                    </div>
                  </div>
                  <p className="text-[12.5px] text-slate-700 leading-relaxed">
                    {item.meaning}
                  </p>
                  {item.whatToCheck && (
                    <div className="px-2.5 py-1.5 rounded-md bg-[#EFF6FF]/70 border border-[#BFDBFE]/70 text-[11.5px] text-[#1E40AF]">
                      <span className="font-semibold">Admin Check:</span>{" "}
                      {item.whatToCheck}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </AdminModal>
  );
}
