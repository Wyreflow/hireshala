import { useState } from "react";
import { X, ChevronLeft, ChevronRight, Loader2, Calendar as CalendarIcon } from "lucide-react";
import toast from "react-hot-toast";
import { scheduleCandidateInterview } from "../../../services/recruiter/recruiter-candidate&interview";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const DAYS_OF_WEEK = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const getDayButtonClasses = (past, isSelected, isToday) => {
  if (past) {
    return "text-slate-300 cursor-not-allowed";
  }
  if (isSelected) {
    return "bg-[#1748E8] text-white font-bold shadow-sm";
  }
  if (isToday) {
    return "border border-[#1748E8] text-[#1748E8] font-bold hover:bg-blue-50";
  }
  return "text-slate-700 hover:bg-blue-50 hover:text-[#1748E8]";
};

const ScheduleInterviewCalendarModal = ({ candidate, onClose, onSuccess }) => {
  const [submitting, setSubmitting] = useState(false);
  const [selectedDateStr, setSelectedDateStr] = useState("");

  const today = new Date();
  const [calendarView, setCalendarView] = useState({
    year: today.getFullYear(),
    month: today.getMonth(),
  });

  if (!candidate) return null;

  const candidateName = candidate.name || candidate.candidateName || "Candidate";

  const handlePrevMonth = () => {
    setCalendarView((prev) => {
      if (prev.month === 0) {
        return { year: prev.year - 1, month: 11 };
      }
      return { year: prev.year, month: prev.month - 1 };
    });
  };

  const handleNextMonth = () => {
    setCalendarView((prev) => {
      if (prev.month === 11) {
        return { year: prev.year + 1, month: 0 };
      }
      return { year: prev.year, month: prev.month + 1 };
    });
  };

  const daysInMonth = new Date(calendarView.year, calendarView.month + 1, 0).getDate();
  const firstDayIndex = new Date(calendarView.year, calendarView.month, 1).getDay();

  const isPastDate = (day) => {
    const checkDate = new Date(calendarView.year, calendarView.month, day, 23, 59, 59);
    return checkDate < new Date();
  };

  const handleDateSelect = async (day) => {
    if (submitting || isPastDate(day)) return;

    const formattedMonth = String(calendarView.month + 1).padStart(2, "0");
    const formattedDay = String(day).padStart(2, "0");
    const dateStr = `${calendarView.year}-${formattedMonth}-${formattedDay}`;
    setSelectedDateStr(dateStr);

    const interviewDate = new Date(calendarView.year, calendarView.month, day, 10, 0, 0);
    if (interviewDate.getTime() <= Date.now()) {
      interviewDate.setTime(Date.now() + 2 * 60 * 60 * 1000);
    }

    setSubmitting(true);
    const toastId = toast.loading(`Scheduling interview for ${candidateName}...`);

    try {
      const payload = {
        applicationId: candidate.applicationId || candidate.id || candidate._id,
        scheduledAt: interviewDate.toISOString(),
      };

      const res = await scheduleCandidateInterview(payload);
      if (res.success) {
        toast.success(`Interview scheduled successfully for ${candidateName}!`, { id: toastId });
        onSuccess?.(candidate, dateStr);
        onClose?.();
      } else {
        toast.error(res.message || "Failed to schedule interview", { id: toastId });
      }
    } catch (err) {
      console.error("Interview schedule error:", err);
      toast.error("Error scheduling candidate interview", { id: toastId });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/40 animate-in fade-in duration-200">
      <div className="relative w-full max-w-[420px] rounded-2xl bg-white p-6 shadow-2xl animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#E2E8F0] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex size-10 items-center justify-center rounded-xl bg-blue-50 text-[#1748E8]">
              <CalendarIcon className="size-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#0F172A]">Schedule Interview</h3>
              <p className="text-xs text-[#64748B]">For candidate: <span className="font-semibold text-[#0F172A]">{candidateName}</span></p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#64748B] transition"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Calendar Month Selector */}
        <div className="mt-5 flex items-center justify-between px-1">
          <span className="text-base font-bold text-[#0F172A]">
            {MONTH_NAMES[calendarView.month]} {calendarView.year}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              disabled={submitting}
              className="flex size-8 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#64748B] hover:bg-[#F8FAFC] transition"
            >
              <ChevronLeft className="size-4" />
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              disabled={submitting}
              className="flex size-8 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#64748B] hover:bg-[#F8FAFC] transition"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>

        {/* Days Header */}
        <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs font-semibold text-[#94A3B8]">
          {DAYS_OF_WEEK.map((day) => (
            <div key={day} className="py-1">
              {day}
            </div>
          ))}
        </div>

        {/* Calendar Days Grid */}
        <div className="mt-2 grid grid-cols-7 gap-1.5 text-center text-sm">
          {/* Empty cells before month start */}
          {Array.from({ length: firstDayIndex }).map((_, idx) => (
            <div key={`empty-${idx}`} className="h-9" />
          ))}

          {/* Month Days */}
          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const day = idx + 1;
            const past = isPastDate(day);
            const formattedMonth = String(calendarView.month + 1).padStart(2, "0");
            const formattedDay = String(day).padStart(2, "0");
            const dateStr = `${calendarView.year}-${formattedMonth}-${formattedDay}`;

            const isSelected = selectedDateStr === dateStr;
            const isToday =
              day === today.getDate() &&
              calendarView.month === today.getMonth() &&
              calendarView.year === today.getFullYear();

            return (
              <button
                key={day}
                type="button"
                disabled={past || submitting}
                onClick={() => handleDateSelect(day)}
                className={`flex h-9 w-full items-center justify-center rounded-xl text-xs font-semibold transition-all ${getDayButtonClasses(
                  past,
                  isSelected,
                  isToday
                )}`}
              >
                {day}
              </button>
            );
          })}
        </div>

        {submitting && (
          <div className="mt-4 flex items-center justify-center gap-2 text-xs font-medium text-[#1748E8]">
            <Loader2 className="size-4 animate-spin" /> Scheduling interview...
          </div>
        )}

        {/* Modal Footer */}
        <div className="mt-6 flex justify-end gap-2 border-t border-[#E2E8F0] pt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] transition"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};

export default ScheduleInterviewCalendarModal;
