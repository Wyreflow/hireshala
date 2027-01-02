import { memo, useState } from "react";
import { ArrowLeft } from "lucide-react";

const getTodayIso = () => new Date().toISOString().slice(0, 10);

const getDefaultToIso = () => {
  const d = new Date();
  d.setMonth(d.getMonth() + 6);
  return d.toISOString().slice(0, 10);
};

const ManageRecruiterPlanView = ({
  recruiter,
  defaults,
  saving,
  onBack,
  onSave,
}) => {
  const defaultFree = defaults?.freeLimitPerMonth ?? 5;
  const defaultApp = defaults?.applicationLimitPerJob ?? 50;

  const [planType, setPlanType] = useState(recruiter.planType || "Default");
  const [customFreeLimit, setCustomFreeLimit] = useState(
    String(recruiter.customFreeLimit || 10)
  );
  const [customValidFrom, setCustomValidFrom] = useState(
    recruiter.customValidFrom || getTodayIso()
  );
  const [customValidTo, setCustomValidTo] = useState(
    recruiter.customValidTo || getDefaultToIso()
  );
  const [customAppLimitType, setCustomAppLimitType] = useState(
    recruiter.customAppLimitType || "Number"
  );
  const [customAppLimitNumber, setCustomAppLimitNumber] = useState(
    String(recruiter.customAppLimitNumber || 100)
  );
  const [customStatus, setCustomStatus] = useState(
    recruiter.customStatus || "Active"
  );
  const [formError, setFormError] = useState("");

  const used = Number(recruiter.freeJobsUsedThisMonth || 0);
  const limit = Number(recruiter.monthlyLimit || 0);
  const pct =
    !recruiter.isQuotaDisabled && limit > 0
      ? Math.min(100, Math.round((used / limit) * 100))
      : 0;

  let badgeClass =
    "px-3 py-1 rounded-full bg-slate-100 border border-slate-200/80 text-slate-600 text-xs font-medium";
  let badgeText = "Default Plan";
  if (recruiter.planType === "Custom") {
    badgeClass =
      "px-3 py-1 rounded-full bg-blue-50 border border-blue-200/70 text-[#005DF6] text-xs font-medium";
    badgeText = `Custom Plan (${recruiter.customStatusText || recruiter.customStatus})`;
  } else if (recruiter.planType === "Disabled") {
    badgeClass =
      "px-3 py-1 rounded-full bg-rose-50 border border-rose-200/70 text-rose-700 text-xs font-medium";
    badgeText = "Free Jobs Disabled";
  }

  const handlePlanModeChange = (mode) => {
    setPlanType(mode);
    setFormError("");
  };
const handleAppLimitChange = (type) => {
    setCustomAppLimitType(type);
    setFormError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    if (planType === "Custom") {
      const freeNum = Number.parseInt(customFreeLimit, 10);
      const appNum = Number.parseInt(customAppLimitNumber, 10);

      if (!freeNum || freeNum < 1) {
        setFormError(
          "Please enter a valid custom monthly free job limit (minimum 1)."
        );
        return;
      }
      if (!customValidFrom || !customValidTo) {
        setFormError(
          "Please select both Custom Validity From and To dates."
        );
        return;
      }
      if (customValidTo < customValidFrom) {
        setFormError(
          "Custom Validity To date must be on or after the From date."
        );
        return;
      }
      if (customAppLimitType === "Number" && (!appNum || appNum < 1)) {
        setFormError(
          "Please enter a valid numeric application limit per job or select Unlimited."
        );
        return;
      }

      await onSave(recruiter._id, {
        planType: "Custom",
        customFreeLimit: freeNum,
        customValidFrom,
        customValidTo,
        customAppLimitType,
        customAppLimitNumber,
        customStatus,
      });
      return;
    }

    await onSave(recruiter._id, { planType });
  };

  return (
    <div className="w-full space-y-5">
      {/* Compact Top Action Bar */}
      <div className="bg-white border border-slate-200/80 rounded-2xl px-4 sm:px-5 py-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-slate-700 text-xs font-medium transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to List</span>
          </button>
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-slate-900 tracking-tight">
              {recruiter.recruiterName} ({recruiter.uniqueId})
            </h2>
            <p className="text-xs text-slate-500 font-normal mt-0.5">
              {recruiter.companyName} · Configure individual job limits and plan
              status
            </p>
          </div>
        </div>

        <span className={badgeClass}>{badgeText}</span>
      </div>

      {/* Compact 2-Column Recruiter Information & Company Details */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Recruiter Information */}
        <section className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-3.5">
          <div className="border-b border-slate-100 pb-2.5 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 tracking-tight">
              Recruiter Information
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/70 text-emerald-700 text-[11px] font-medium">
              Active Account
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div className="bg-[#FAFBFD] border border-slate-200/70 rounded-xl p-3">
              <p className="text-[11px] font-medium text-slate-500">
                Unique ID
              </p>
              <p className="text-xs font-semibold text-blue-600 mt-1 break-all">
                {recruiter.uniqueId}
              </p>
            </div>
            <div className="bg-[#FAFBFD] border border-slate-200/70 rounded-xl p-3">
              <p className="text-[11px] font-medium text-slate-500">
                Recruiter Name
              </p>
              <p className="text-xs font-semibold text-slate-900 mt-1">
                {recruiter.recruiterName}
              </p>
              <p className="text-[10.5px] text-slate-400 mt-0.5">
                {recruiter.designation}
              </p>
            </div>
            <div className="bg-[#FAFBFD] border border-slate-200/70 rounded-xl p-3">
              <p className="text-[11px] font-medium text-slate-500">
                Mobile No
              </p>
              <p className="text-xs font-semibold text-slate-900 mt-1">
                {recruiter.mobile}
              </p>
            </div>
            <div className="bg-[#FAFBFD] border border-slate-200/70 rounded-xl p-3 col-span-2">
              <p className="text-[11px] font-medium text-slate-500">
                Email ID
              </p>
              <p className="text-xs font-semibold text-slate-900 mt-1 break-all">
                {recruiter.email}
              </p>
            </div>
            <div className="bg-[#FAFBFD] border border-slate-200/70 rounded-xl p-3">
              <p className="text-[11px] font-medium text-slate-500">
                Joined On
              </p>
              <p className="text-xs font-semibold text-slate-900 mt-1">
                {recruiter.joinedOn}
              </p>
            </div>
          </div>
        </section>

        {/* Company Details */}
        <section className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-3.5">
          <div className="border-b border-slate-100 pb-2.5 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 tracking-tight">
              Company Details
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200/70 text-[#005DF6] text-[11px] font-medium">
              Verified Employer
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div className="bg-[#FAFBFD] border border-slate-200/70 rounded-xl p-3 col-span-2">
              <p className="text-[11px] font-medium text-slate-500">
                Company Name
              </p>
              <p className="text-xs font-semibold text-slate-900 mt-1">
                {recruiter.companyName}
              </p>
            </div>
            <div className="bg-[#FAFBFD] border border-slate-200/70 rounded-xl p-3">
              <p className="text-[11px] font-medium text-slate-500">
                Company Size
              </p>
              <p className="text-xs font-semibold text-slate-900 mt-1">
                {recruiter.companySize}
              </p>
            </div>
            <div className="bg-[#FAFBFD] border border-slate-200/70 rounded-xl p-3">
              <p className="text-[11px] font-medium text-slate-500">
                Industry
              </p>
              <p className="text-xs font-semibold text-slate-900 mt-1">
                {recruiter.industry}
              </p>
            </div>
            <div className="bg-[#FAFBFD] border border-slate-200/70 rounded-xl p-3">
              <p className="text-[11px] font-medium text-slate-500">
                Location
              </p>
              <p className="text-xs font-semibold text-slate-900 mt-1">
                {recruiter.location}
              </p>
            </div>
            <div className="bg-[#FAFBFD] border border-slate-200/70 rounded-xl p-3 min-w-0">
              <p className="text-[11px] font-medium text-slate-500">
                GST / Reg. No
              </p>
              <p className="text-xs font-medium text-slate-800 mt-1 break-all">
                {recruiter.gstNumber}
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Compact Current Usage Summary */}
      <section className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-3.5">
        <div className="border-b border-slate-100 pb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 tracking-tight">
            Usage &amp; Posting Summary
          </h3>
          <span className="text-xs font-normal text-slate-500">
            Monthly free quota resets on the 1st of every month
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-[#FAFBFD] border border-slate-200/70 rounded-xl p-3.5 space-y-1.5">
            <p className="text-xs font-medium text-slate-500">
              Monthly Free Jobs Quota
            </p>
            <p
              className={`text-base font-semibold ${
                recruiter.isQuotaDisabled ? "text-rose-600" : "text-blue-600"
              }`}
            >
              {recruiter.isQuotaDisabled
                ? `0 / Disabled (${used} used)`
                : `${used} / ${limit} used`}
            </p>
            <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
              <div
                className={`h-full ${
                  recruiter.isQuotaDisabled ? "bg-rose-400" : "bg-[#005DF6]"
                } rounded-full transition-all duration-300`}
                style={{ width: `${recruiter.isQuotaDisabled ? 100 : pct}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-400">
              App Limit: {recruiter.applicationLimitText}
            </p>
          </div>

          <div className="bg-[#FAFBFD] border border-slate-200/70 rounded-xl p-3.5 space-y-1">
            <p className="text-xs font-medium text-slate-500">
              Total Free Jobs Posted
            </p>
            <p className="text-xl font-semibold text-slate-900">
              {recruiter.totalFreeJobsPosted}
            </p>
            <p className="text-[11px] text-slate-400">Overall lifetime total</p>
          </div>

          <div className="bg-[#FAFBFD] border border-slate-200/70 rounded-xl p-3.5 space-y-1">
            <p className="text-xs font-medium text-slate-500">
              Paid Jobs (This Month)
            </p>
            <p className="text-xl font-semibold text-emerald-600">
              {recruiter.paidJobsThisMonth}
            </p>
            <p className="text-[11px] text-slate-400">
              Current month paid posts
            </p>
          </div>

          <div className="bg-[#FAFBFD] border border-slate-200/70 rounded-xl p-3.5 space-y-1">
            <p className="text-xs font-medium text-slate-500">
              Paid Jobs (Total)
            </p>
            <p className="text-xl font-semibold text-slate-900">
              {recruiter.paidJobsTotal}
            </p>
            <p className="text-[11px] text-slate-400">All-time paid postings</p>
          </div>
        </div>
      </section>

{/* Compact Per-Recruiter Job Limit & Plan Configuration */}
      <form
        noValidate
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-4 min-w-0"
      >
        <div className="border-b border-slate-100 pb-3">
          <h3 className="text-sm font-semibold text-slate-900 tracking-tight">
            Job Limit &amp; Plan Configuration
          </h3>
          <p className="text-xs text-slate-500 font-normal mt-0.5">
            Set this recruiter to Default ({defaultFree} jobs/mo, {defaultApp}{" "}
            applications/job), Disable Free Jobs for this recruiter, or
            configure a Custom Plan.
          </p>
        </div>

        {/* 3 Plan Mode Selectors */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <label htmlFor="planModeDefault" className="relative h-full min-w-0 cursor-pointer block">
            <input
              id="planModeDefault"
              type="radio"
              name="planModeOption"
              value="Default"
              aria-label="Default Plan"
              checked={planType === "Default"}
              onChange={() => handlePlanModeChange("Default")}
              className="peer sr-only"
            />
            <div className="h-full p-3.5 rounded-2xl border border-slate-200/90 bg-[#FAFBFD] peer-checked:border-[#005DF6] peer-checked:ring-2 peer-checked:ring-[#005DF6]/15 peer-checked:bg-blue-50/30 transition-all space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900">
                  Default Plan
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700 text-[10.5px] font-medium">
                  Default
                </span>
              </div>
              <p className="text-[11px] text-slate-500 leading-snug">
                {defaultFree} free jobs/month &amp; {defaultApp}{" "}
                applications/job. Custom validity &amp; status set to NA.
              </p>
            </div>
          </label>

          <label htmlFor="planModeDisabled" className="relative h-full min-w-0 cursor-pointer block">
            <input
              id="planModeDisabled"
              type="radio"
              name="planModeOption"
              value="Disabled"
              aria-label="Disable Free Jobs"
              checked={planType === "Disabled"}
              onChange={() => handlePlanModeChange("Disabled")}
              className="peer sr-only"
            />
            <div className="h-full p-3.5 rounded-2xl border border-slate-200/90 bg-[#FAFBFD] peer-checked:border-rose-500 peer-checked:ring-2 peer-checked:ring-rose-500/15 peer-checked:bg-rose-50/40 transition-all space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900">
                  Disable Free Jobs
                </span>
                <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10.5px] font-medium">
                  Disabled
                </span>
              </div>
              <p className="text-[11px] text-slate-500 leading-snug">
                Disables free job posting for this individual recruiter (0 free
                jobs/month).
              </p>
            </div>
          </label>

          <label htmlFor="planModeCustom" className="relative h-full min-w-0 cursor-pointer block">
            <input
              id="planModeCustom"
              type="radio"
              name="planModeOption"
              value="Custom"
              aria-label="Custom Plan"
              checked={planType === "Custom"}
              onChange={() => handlePlanModeChange("Custom")}
              className="peer sr-only"
            />
            <div className="h-full p-3.5 rounded-2xl border border-slate-200/90 bg-[#FAFBFD] peer-checked:border-[#005DF6] peer-checked:ring-2 peer-checked:ring-[#005DF6]/15 peer-checked:bg-blue-50/30 transition-all space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900">
                  Custom Plan
                </span>
                <span className="px-2 py-0.5 rounded-full bg-blue-100 text-[#005DF6] text-[10.5px] font-medium">
                  Custom
                </span>
              </div>
              <p className="text-[11px] text-slate-500 leading-snug">
                Assign custom monthly job limit, numeric or Unlimited
                application cap, validity dates &amp; status.
              </p>
            </div>
          </label>
        </div>

        {/* Custom Plan Settings Panel */}
        {planType === "Custom" && (
          <div className="bg-[#FAFBFD] border border-blue-200/80 rounded-2xl p-4 sm:p-5 space-y-4 min-w-0">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="min-w-0">
                <label
                  htmlFor="inputCustomFreeLimit"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Free Job Limit (Monthly){" "}
                  <span className="text-rose-600">*</span>
                </label>
                <input
                  type="number"
                  id="inputCustomFreeLimit"
                  min={1}
                  max={10000}
                  value={customFreeLimit}
                  onChange={(e) => setCustomFreeLimit(e.target.value)}
                  placeholder="e.g., 15"
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-200/90 rounded-xl focus:outline-none focus:border-[#005DF6] focus:ring-2 focus:ring-[#005DF6]/15"
                />
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="inputValidFrom"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Custom Validity — From{" "}
                  <span className="text-rose-600">*</span>
                </label>
                <input
                  type="date"
                  id="inputValidFrom"
                  value={customValidFrom}
                  onChange={(e) => setCustomValidFrom(e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-200/90 rounded-xl focus:outline-none focus:border-[#005DF6] focus:ring-2 focus:ring-[#005DF6]/15"
                />
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="inputValidTo"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Custom Validity — To <span className="text-rose-600">*</span>
                </label>
                <input
                  type="date"
                  id="inputValidTo"
                  value={customValidTo}
                  onChange={(e) => setCustomValidTo(e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-200/90 rounded-xl focus:outline-none focus:border-[#005DF6] focus:ring-2 focus:ring-[#005DF6]/15"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Application Limit: Specific Number or Unlimited */}
              <div className="space-y-2 min-w-0">
                <p className="block text-xs font-medium text-slate-700">
                  Application Limit per Job{" "}
                  <span className="text-rose-600">*</span>
                </p>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={customAppLimitType === "Number"}
                    onClick={() => handleAppLimitChange("Number")}
                    className={`h-9 px-3 text-center text-xs font-medium rounded-xl border transition-colors cursor-pointer ${
                      customAppLimitType === "Number"
                        ? "bg-[#2563EB] text-white border-[#2563EB]"
                        : "border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    Specific Number
                  </button>

                  <button
                    type="button"
                    aria-pressed={customAppLimitType === "Unlimited"}
                    onClick={() => handleAppLimitChange("Unlimited")}
                    className={`h-9 px-3 text-center text-xs font-medium rounded-xl border transition-colors cursor-pointer ${
                      customAppLimitType === "Unlimited"
                        ? "bg-[#2563EB] text-white border-[#2563EB]"
                        : "border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    Unlimited
                  </button>
                </div>

                <div className="min-h-[36px]">
                  {customAppLimitType === "Number" ? (
                    <input
                      type="number"
                      id="inputCustomAppNumber"
                      aria-label="Max applications per job"
                      min={1}
                      max={100000}
                      value={customAppLimitNumber}
                      onChange={(e) => setCustomAppLimitNumber(e.target.value)}
                      placeholder="Max applications per job (e.g., 200)"
                      className="w-full h-9 px-3 text-xs bg-white border border-slate-200/90 rounded-xl focus:outline-none focus:border-[#005DF6] focus:ring-2 focus:ring-[#005DF6]/15"
                    />
                  ) : (
                    <p className="py-2 text-xs text-slate-500">
                      No per-job application cap will be applied.
                    </p>
                  )}
                </div>
              </div>

              {/* Custom Status: Active / Expired / Inactive */}
              <div className="space-y-2 min-w-0">
                <p className="block text-xs font-medium text-slate-700">
                  Custom Status <span className="text-rose-600">*</span>
                </p>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    aria-pressed={customStatus === "Active"}
                    onClick={() => setCustomStatus("Active")}
                    className={`h-9 px-2.5 text-center text-xs font-medium rounded-xl border transition-colors cursor-pointer ${
                      customStatus === "Active"
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    Active
                  </button>

                  <button
                    type="button"
                    aria-pressed={customStatus === "Expired"}
                    onClick={() => setCustomStatus("Expired")}
                    className={`h-9 px-2.5 text-center text-xs font-medium rounded-xl border transition-colors cursor-pointer ${
                      customStatus === "Expired"
                        ? "bg-amber-500 text-white border-amber-500"
                        : "border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    Expired
                  </button>

                  <button
                    type="button"
                    aria-pressed={customStatus === "Inactive"}
                    onClick={() => setCustomStatus("Inactive")}
                    className={`h-9 px-2.5 text-center text-xs font-medium rounded-xl border transition-colors cursor-pointer ${
                      customStatus === "Inactive"
                        ? "bg-rose-600 text-white border-rose-600"
                        : "border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    Inactive
                  </button>
                </div>

                <p className="text-[11px] text-slate-400">
                  Active custom plans apply custom limits; Expired or Inactive
                  custom plans pause custom quotas.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Form Error Feedback */}
        {formError && (
          <div className="bg-rose-50 border border-rose-200/80 rounded-xl px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {formError}
          </div>
        )}

        {/* Save & Back Actions */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onBack}
            disabled={saving}
            className="h-9 px-4 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={saving}
            className="h-9 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </div>
  );
};

export default memo(ManageRecruiterPlanView);
