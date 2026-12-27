import { useState, useMemo } from 'react';
import { X, Target, Loader2 } from 'lucide-react';
import ConfirmModal from '../../../components/Common_ui/Modal/ConfirmModal';

export default function SetTargetModal({
  isOpen = true,
  onClose,
  hr,
  onSave,
  onSaveTarget,
  reportPeriod = '',
}) {
  const currentMonthLabel = useMemo(() => {
    return new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }, []);

  // Generate target month options (current month, next month, and prior 2 months)
  const monthOptions = useMemo(() => {
    const options = [];
    const now = new Date();
        // Next month & Current month
    const nextM = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    options.push(
      nextM.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      currentMonthLabel
    );
    // Prior months
    for (let i = 1; i <= 3; i++) {
      const priorM = new Date(now.getFullYear(), now.getMonth() - i, 1);
      options.push(priorM.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }));
    }
    return options;
  }, [currentMonthLabel]);

  // Initial target month resolves "This month" / empty to current calendar month (e.g. "November 2026")
  const initialMonth = useMemo(() => {
    if (!reportPeriod || reportPeriod === 'This month' || reportPeriod === 'Today' || reportPeriod === 'All time' || reportPeriod === 'This year') {
      return currentMonthLabel;
    }
    return reportPeriod;
  }, [reportPeriod, currentMonthLabel]);

  // Read manager name from stored session or fallback
  const managerName = useMemo(() => {
    try {
      const rawUser = localStorage.getItem('user');
      if (rawUser) {
        const parsed = JSON.parse(rawUser);
        return parsed.fullName || parsed.name || 'Vikram Sharma';
      }
    } catch {
      // ignore
    }
    return 'Vikram Sharma';
  }, []);

  const [targetValue, setTargetValue] = useState(() => hr?.target || 100);
  const [reportMonth, setReportMonth] = useState(initialMonth);
  const [note, setNote] = useState(() => hr ? `Monthly target updated for ${hr.name}` : 'Monthly target updated');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  if (!isOpen || !hr) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    setShowConfirm(true);
  };

  const handleConfirmSave = async () => {
    const saveFn = onSave || onSaveTarget;
    if (saveFn) {
      try {
        setIsSubmitting(true);
        await saveFn({
          hrId: hr.id || hr.hrId || hr._id,
          newTarget: Number(targetValue),
          reportMonth,
          changedBy: managerName,
          note: note.trim(),
        });
        setShowConfirm(false);
        onClose();
      } catch (err) {
        console.error('Failed to save target:', err);
      } finally {
        setIsSubmitting(false);
      }
    } else {
      setShowConfirm(false);
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs font-['Inter',sans-serif]"
    >
      <div className="relative w-full max-w-md max-h-[90vh] flex flex-col bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3 border-b border-slate-100 min-w-0 shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Target size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-base font-bold text-slate-900 leading-tight break-words [overflow-wrap:anywhere]">
                Set Target — {hr.name}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 break-words [overflow-wrap:anywhere]">{hr.managedHiringHrId || hr.hrId || 'HR Account'}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close set target modal"
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer disabled:opacity-50 shrink-0"
          >
            <X size={17} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 min-w-0 overflow-y-auto overflow-x-hidden break-words [overflow-wrap:anywhere]">
          {/* Target Month Dropdown */}
          <div>
            <label htmlFor="target-report-month" className="block text-xs font-medium text-slate-700 mb-1">
              Target Month
            </label>
            <select
              id="target-report-month"
              disabled={isSubmitting}
              value={reportMonth}
              onChange={(e) => setReportMonth(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-blue-500 focus:ring-1 focus:ring-blue-100 outline-none text-slate-800 bg-white cursor-pointer disabled:bg-slate-50 font-medium"
            >
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {m} {m === currentMonthLabel ? '(Current Month)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Previous Target (Read-Only) */}
            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1">
                Previous Target
              </span>
              <div className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50 text-slate-600 font-semibold select-none">
                {hr.target ?? 100} applications
              </div>
            </div>

            {/* New Target Applications (Editable) */}
            <div>
              <label htmlFor="target-new-val" className="block text-xs font-medium text-slate-700 mb-1">
                New Target Applications <span className="text-rose-500">*</span>
              </label>
              <input
                id="target-new-val"
                type="number"
                required
                min="1"
                step="1"
                disabled={isSubmitting}
                value={targetValue}
                onChange={(e) => setTargetValue(e.target.value)}
                placeholder="e.g. 120"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-blue-500 focus:ring-1 focus:ring-blue-100 outline-none text-slate-900 font-bold disabled:bg-slate-50"
              />
            </div>
          </div>

          {/* Changed By (Manager Name - Read-Only) */}
          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1">
              Changed By (Manager)
            </span>
            <div className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50 text-slate-700 font-medium select-none">
              {managerName}
            </div>
          </div>

          {/* Audit Note / Reason */}
          <div>
            <label htmlFor="target-audit-note" className="block text-xs font-medium text-slate-700 mb-1">
              Audit Note / Reason (Optional)
            </label>
            <input
              id="target-audit-note"
              type="text"
              maxLength={180}
              disabled={isSubmitting}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Revised target based on current hiring requirements"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-blue-500 focus:ring-1 focus:ring-blue-100 outline-none text-slate-800 disabled:bg-slate-50"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-4.5 py-2 text-xs font-semibold text-white bg-[#0066FF] hover:bg-blue-600 rounded-lg transition-colors cursor-pointer shadow-xs disabled:opacity-50"
            >
              {isSubmitting && <Loader2 size={13} className="animate-spin" />}
              <span>{isSubmitting ? 'Saving...' : 'Save Target'}</span>
            </button>
          </div>
        </form>
      </div>
      <ConfirmModal
        isOpen={showConfirm}
        onClose={() => setShowConfirm(false)}
        onConfirm={handleConfirmSave}
        isLoading={isSubmitting}
        title="Confirm Target Update"
        message={`Are you sure you want to update the monthly target for ${hr?.name || 'this HR'} to ${targetValue} (${reportMonth})?`}
        confirmLabel="Yes, Update"
      />
    </div>
  );
}

