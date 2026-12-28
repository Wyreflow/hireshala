import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  getCandidateFeedback,
  updateCandidateFeedback,
} from "../../../services/admin/candidate-feedback.service";

export default function CandidateFeedbackSection({
  candidateId = null,
  userId = null,
  email = null,
  initialFeedback = "",
  onSaved,
}) {
  const lookupKey = `${candidateId || ""}|${userId || ""}|${email || ""}|${initialFeedback || ""}`;
  const [prevLookupKey, setPrevLookupKey] = useState(lookupKey);
  const [feedback, setFeedback] = useState(initialFeedback || "");
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  if (lookupKey !== prevLookupKey) {
    setPrevLookupKey(lookupKey);
    setFeedback(initialFeedback || "");
  }

  const hasLookup = Boolean(candidateId || userId || email);

  useEffect(() => {
    if (!hasLookup) return undefined;
    let active = true;
    const load = async () => {
      setIsLoading(true);
      try {
        const res = await getCandidateFeedback({ candidateId, userId, email });
        if (!active || !res?.success) return;
        const payload = res.data?.data || res.data || {};
        if (typeof payload.feedbackNotes === "string") {
          setFeedback(payload.feedbackNotes);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [hasLookup, candidateId, userId, email]);

  const handleSave = async () => {
    if (!hasLookup || isSaving) return;
    setIsSaving(true);
    try {
      const res = await updateCandidateFeedback({
        candidateId,
        userId,
        email,
        feedbackNotes: feedback.trim(),
      });
      if (!res?.success) {
        toast.error(res?.message || "Failed to save candidate feedback");
        return;
      }
      toast.success("Candidate feedback saved");
      onSaved?.(feedback.trim());
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-2.5 pt-2 border-t border-slate-100">
      <div>
        <h4 className="text-sm font-bold text-slate-900">Candidate Feedback</h4>
        <p className="text-xs text-slate-500 mt-0.5">
          Feedback is shared across this candidate&apos;s record. Any update here will appear wherever this candidate is viewed.
        </p>
      </div>
      <div>
        <label className="block text-[11px] font-medium text-slate-500 mb-1.5">
          Feedback / internal notes
        </label>
        <textarea
          rows={3}
          value={feedback}
          disabled={isLoading || isSaving}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="Add feedback or internal notes for this candidate..."
          maxLength={2000}
          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 disabled:bg-slate-50"
        />
      </div>
      <div className="flex justify-end">
        <button
          type="button"
          disabled={!hasLookup || isLoading || isSaving}
          onClick={handleSave}
          className="px-4 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSaving ? "Saving..." : "Save feedback"}
        </button>
      </div>
    </div>
  );
}
