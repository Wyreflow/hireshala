import { useState } from "react";
import { useSafeTimeout } from "../../../../hooks/useSafeTimeout";
import { Eye, EyeOff, KeyRound, ShieldCheck, Copy, Check } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { changePassword } from "../../../../services/candidate/candidate-auth/candidate-change";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";
import toast from "react-hot-toast";
import ConfirmModal from "../../../../components/Common_ui/Modal/ConfirmModal";

const passwordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, "Please enter your current password"),

    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(50, "Password must not exceed 50 characters")
      .regex(
        /[A-Z]/,
        "Password must contain at least one uppercase letter"
      )
      .regex(
        /[a-z]/,
        "Password must contain at least one lowercase letter"
      )
      .regex(
        /\d/,
        "Password must contain at least one number"
      )
      .regex(
        /[@#$!%&*]/,
        "Password must contain at least one special character (@ # $ ! % & *)"
      ),

    confirmPassword: z
      .string()
      .min(1, "Please confirm your password"),
  })
  .refine(
    (data) => data.newPassword === data.confirmPassword,
    {
      message: "Passwords do not match",
      path: ["confirmPassword"],
    }
  );

const AccountCredentials = () => {
  const scheduleTimeout = useSafeTimeout();
  const [copied, setCopied] = useState(false);
  const recruiterInfo = tokenStorage.getRecruiterSignupInfo();
  const recruiterId = tokenStorage.getRecruiterUniqueId();
  const companyName = tokenStorage.getRecruiterCompanyName() || recruiterInfo.companyName || "Organization";
  const recruiterName = tokenStorage.getRecruiterFirstName()
    ? `${tokenStorage.getRecruiterFirstName()} ${tokenStorage.getRecruiterLastName()}`.trim()
    : "Recruiter";

  const handleCopyId = () => {
    if (recruiterId) {
      void navigator.clipboard.writeText(recruiterId);
      setCopied(true);
      scheduleTimeout(() => setCopied(false), 2000);
    }
  };

  const [showPassword, setShowPassword] = useState({
    current: false,
    new: false,
    confirm: false,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(passwordSchema),
    mode: "onBlur",
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const togglePassword = (field) => {
    setShowPassword((prev) => ({
      ...prev,
      [field]: !prev[field],
    }));
  };

  const [pendingPasswordData, setPendingPasswordData] = useState(null);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  const onSubmit = (data) => {
    setPendingPasswordData(data);
  };

  const handleConfirmPasswordChange = async () => {
    if (!pendingPasswordData) return;
    setIsUpdatingPassword(true);
    try {
      const response = await changePassword(pendingPasswordData);

      if (!response.success) {
        toast.error(response.message || "Failed to change password");
        return;
      }

      reset();
      setPendingPasswordData(null);

      setShowPassword({
        current: false,
        new: false,
        confirm: false,
      });

      toast.success("Password changed successfully!");
    } catch (error) {
      console.error("Failed to change password:", error);

      toast.error(
        error?.message || "Something went wrong while changing password"
      );
    } finally {
      setIsUpdatingPassword(false);
    }
  };
  return (
    <section className="w-full flex flex-col gap-5">
      {/* Heading */}
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
          Account &amp; Credentials
        </h1>

        <p className="mt-1 text-xs sm:text-sm text-slate-500 font-normal">
          Configure security clearances and manage active credentials
        </p>
      </div>

      {/* Recruiter Account Identification Card */}
      <div className="w-full rounded-xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-[#005DF6] flex items-center justify-center shrink-0 border border-blue-100">
              <ShieldCheck size={24} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                  {recruiterName}
                </h3>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 text-[#012C95]">
                  Recruiter
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                {companyName} · {recruiterInfo.email || "Active Recruiter Account"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-center bg-[#F8FAFC] border border-slate-200/80 px-3.5 py-2 rounded-lg">
            <div className="flex flex-col">
              <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
                Recruiter ID
              </span>
              <span className="font-mono font-bold text-sm text-[#005DF6]">
                {recruiterId}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopyId}
              className="ml-2 inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-md transition-colors cursor-pointer"
              title="Copy Recruiter ID"
            >
              {copied ? (
                <>
                  <Check size={12} className="text-emerald-600" />
                  <span className="text-emerald-600">Copied</span>
                </>
              ) : (
                <>
                  <Copy size={12} className="text-slate-500" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Card */}
      <div className="w-full rounded-xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs">
        {/* Card Header */}
        <div className="mb-6 flex items-center gap-2">
          <KeyRound
            size={18}
            strokeWidth={2}
            className="rotate-45 text-blue-600"
            aria-hidden="true"
          />

          <h2 className="text-sm sm:text-base font-semibold text-slate-800">
            Change Password
          </h2>
        </div>

        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
        >
          {/* Inputs */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {/* Current Password */}
            <PasswordInput
              id="currentPassword"
              label="Current Password"
              type={showPassword.current ? "text" : "password"}
              register={register}
              error={errors.currentPassword?.message}
              isVisible={showPassword.current}
              onToggle={() => togglePassword("current")}
            />

            {/* New Password */}
            <PasswordInput
              id="newPassword"
              label="New Secure Password"
              type={showPassword.new ? "text" : "password"}
              register={register}
              error={errors.newPassword?.message}
              isVisible={showPassword.new}
              onToggle={() => togglePassword("new")}
            />

            {/* Confirm Password */}
            <PasswordInput
              id="confirmPassword"
              label="Confirm New Password"
              type={showPassword.confirm ? "text" : "password"}
              register={register}
              error={errors.confirmPassword?.message}
              isVisible={showPassword.confirm}
              onToggle={() => togglePassword("confirm")}
            />
          </div>

          {/* Button */}
          <div className="mt-6 flex justify-start xl:justify-end">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-5 h-9 text-xs sm:text-sm font-medium text-white transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {isSubmitting
                ? "Updating Password..."
                : "Confirm New Password"}
            </button>
          </div>
        </form>
      </div>

      <ConfirmModal
        isOpen={Boolean(pendingPasswordData)}
        onClose={() => setPendingPasswordData(null)}
        onConfirm={handleConfirmPasswordChange}
        isLoading={isUpdatingPassword}
        title="Confirm Password Change"
        message="Are you sure you want to update your account password?"
        confirmLabel="Yes, Change Password"
      />
    </section>
  );
};

const PasswordInput = ({
  id,
  label,
  type,
  register,
  error,
  isVisible,
  onToggle,
}) => {
  return (
    <div className="w-full">
      <label
        htmlFor={id}
        className="mb-1.5 block text-xs sm:text-sm font-medium text-slate-700"
      >
        {label}
      </label>

      <div className="relative">
        <input
          id={id}
          type={type}
          autoComplete={
            id === "currentPassword"
              ? "current-password"
              : "new-password"
          }
          placeholder="Enter your password"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`h-10 w-full rounded-lg border bg-white px-3.5 pr-10 text-sm font-normal text-slate-800 outline-none transition placeholder:text-slate-400 ${
            error
              ? "border-red-400 focus:border-red-500 focus:ring-1 focus:ring-red-100"
              : "border-slate-200/90 focus:border-blue-500 focus:ring-1 focus:ring-blue-100"
          }`}
          {...register(id, {
            onChange: (e) => {
              e.target.value = e.target.value.replace(
                /[^A-Za-z0-9@#$!%&*]/g,
                ""
              );
            },
          })}
        />

        <button
          type="button"
          onClick={onToggle}
          aria-label={
            isVisible ? `Hide ${label}` : `Show ${label}`
          }
          className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#737B8B] transition hover:text-[#1F2937] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0069DC]"
        >
         {isVisible ? (
  <Eye size={20} aria-hidden="true" />
) : (
  <EyeOff size={20} aria-hidden="true" />
)}
        </button>
      </div>

      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-1.5 font-inter text-xs font-medium text-red-600"
        >
          {error}
        </p>
      )}
    </div>
  );
};

export default AccountCredentials;