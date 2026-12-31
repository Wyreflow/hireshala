import { memo, useState, useMemo, useRef, useEffect, useCallback } from "react";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { AdminModal } from "../../../../components/admin/common";
import {
  ADMIN_PORTAL_MODULES,
  computeAccessSummary,
  normalizePermissions,
} from "../subAdminModules";
import {
  FRONTEND_TO_BACKEND_MODULE_MAP,
  getLocalToday,
  isDateOnlyBeforeToday,
  parseLocalDateOnly,
} from "../subAdminAdapter";

const formatIsoToDisplay = (iso) => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
};

const EXPIRY_PAST_ERROR =
  "Expiry date cannot be earlier than the current date.";

const INPUT_BASE =
  "w-full px-3.5 py-2.5 text-[13.5px] bg-white border rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1565D8]/15 transition disabled:bg-slate-50 disabled:text-slate-600 disabled:cursor-default";

const getInputClass = (hasError) =>
  `${INPUT_BASE} ${
    hasError
      ? "border-rose-400 focus:border-rose-500"
      : "border-slate-200 focus:border-[#1565D8]"
  }`;

const FormField = memo(function FormField({ label, htmlFor, required, error, children }) {
  return (
    <div>
      {htmlFor ? (
        <label
          htmlFor={htmlFor}
          aria-label={typeof label === "string" ? label : "Form field"}
          className="block text-[12px] font-medium text-slate-600 mb-1.5 select-none"
        >
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      ) : (
        <span className="block text-[12px] font-medium text-slate-600 mb-1.5 select-none">
          {label} {required && <span className="text-rose-500">*</span>}
        </span>
      )}
      {children}
      {error && <p className="text-[11.5px] text-rose-500 mt-1">{error}</p>}
    </div>
  );
});

const ExpiryDatePicker = memo(function ExpiryDatePicker({
  value,
  onChange,
  error,
}) {
  const [open, setOpen] = useState(false);
  const [viewDate, setViewDate] = useState(
    () => parseLocalDateOnly(value) || new Date()
  );
  const pickerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (e) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [open]);

  const today = getLocalToday();

  const selectedDate = useMemo(() => parseLocalDateOnly(value), [value]);

  const { days, monthName } = useMemo(() => {
    const monthStart = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1);
    const firstDay = monthStart.getDay();
    const daysInMonth = new Date(
      viewDate.getFullYear(),
      viewDate.getMonth() + 1,
      0
    ).getDate();

    const list = [];
    for (let i = 0; i < firstDay; i += 1) list.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) list.push(d);

    return {
      days: list,
      monthName: viewDate.toLocaleString("en-US", {
        month: "long",
        year: "numeric",
      }),
    };
  }, [viewDate]);

  const changeMonth = (amount) => {
    setViewDate(
      new Date(viewDate.getFullYear(), viewDate.getMonth() + amount, 1)
    );
  };

  const handleDateSelect = (day) => {
    if (!day) return;
    const pickedDate = new Date(
      viewDate.getFullYear(),
      viewDate.getMonth(),
      day
    );
    pickedDate.setHours(0, 0, 0, 0);
    if (pickedDate.getTime() < getLocalToday().getTime()) return;
    const dayStr = String(day).padStart(2, "0");
    const monthStr = String(viewDate.getMonth() + 1).padStart(2, "0");
    onChange(`${viewDate.getFullYear()}-${monthStr}-${dayStr}`);
    setOpen(false);
  };

  const displayValue = formatIsoToDisplay(value);

  return (
    <div className="relative" ref={pickerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full px-3.5 py-2.5 text-[13.5px] bg-white border rounded-xl flex items-center justify-between text-left transition cursor-pointer select-none focus:outline-none focus:ring-2 focus:ring-[#1565D8]/15 disabled:bg-slate-50 disabled:text-slate-600 disabled:cursor-default ${
          error
            ? "border-rose-400 focus:border-rose-500"
            : "border-slate-200 hover:border-slate-300 focus:border-[#1565D8]"
        }`}
      >
        <span
          className={
            displayValue ? "text-slate-800 font-normal" : "text-slate-400"
          }
        >
          {displayValue || "dd/mm/yyyy"}
        </span>
        <Calendar size={16} className="text-slate-400 shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 bottom-full mb-2 sm:bottom-auto sm:top-full sm:mt-1.5 z-50 w-[280px] bg-white rounded-2xl border border-slate-200 shadow-xl p-3.5 font-['Inter',sans-serif]">
          <div className="flex items-center justify-between mb-3">
            <button
              type="button"
              onClick={() => changeMonth(-1)}
              className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 transition cursor-pointer"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="text-[13px] font-semibold text-slate-800">
              {monthName}
            </span>
            <button
              type="button"
              onClick={() => changeMonth(1)}
              className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 transition cursor-pointer"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="grid grid-cols-7 text-center text-[11px] font-medium text-slate-400 mb-1.5">
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {days.map((day, idx) => {
              if (!day) return <div key={`empty-${idx}`} />;
              const thisDate = new Date(
                viewDate.getFullYear(),
                viewDate.getMonth(),
                day
              );
              thisDate.setHours(0, 0, 0, 0);
              const isPast = thisDate.getTime() < today.getTime();
              const isSelected =
                selectedDate && thisDate.getTime() === selectedDate.getTime();
              const isToday = thisDate.getTime() === today.getTime();

              return (
                <button
                  key={`day-${day}`}
                  type="button"
                  disabled={isPast}
                  onClick={() => handleDateSelect(day)}
                  className={`h-7 w-7 text-[12px] rounded-lg flex items-center justify-center transition ${
                    isPast
                      ? "text-slate-300 cursor-not-allowed"
                      : isSelected
                        ? "bg-[#1565D8] text-white font-semibold cursor-pointer"
                        : isToday
                          ? "border border-[#1565D8] text-[#1565D8] font-medium hover:bg-slate-100 cursor-pointer"
                          : "text-slate-700 hover:bg-slate-100 cursor-pointer"
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
});

const PermissionRow = memo(function PermissionRow({
  module,
  perm,
  isReadOnly = false,
  onTogglePage,
  onToggleField,
}) {
  const isPageGranted = Boolean(perm?.page);

  return (
    <tr className="hover:bg-slate-50/70 transition-colors">
      <td className="py-3 px-4">
        <div className="inline-flex items-center gap-3 select-none">
          <input
            id={`module-page-${module.id}`}
            type="checkbox"
            checked={isPageGranted}
            onChange={() => onTogglePage(module.id)}
            className={`w-4 h-4 rounded border-slate-300 text-[#1565D8] focus:ring-[#1565D8]/20 accent-[#1565D8] shrink-0 ${
              isReadOnly ? "cursor-default" : "cursor-pointer"
            }`}
          />
          <label
            htmlFor={`module-page-${module.id}`}
            className={`flex flex-wrap items-center gap-2 ${
              isReadOnly ? "cursor-default" : "cursor-pointer"
            }`}
          >
            <span className="text-[13px] font-medium text-slate-700">
              {module.label}
            </span>
            <span className="text-[11px] text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md">
              {module.group}
            </span>
          </label>
        </div>
      </td>

      <td className="py-3 px-4 whitespace-nowrap">
        {isPageGranted ? (
          <span className="text-[12.5px] font-medium text-emerald-600">
            Granted
          </span>
        ) : (
          <span className="text-[12.5px] font-normal text-slate-400">
            Not granted
          </span>
        )}
      </td>

      {["view", "edit"].map((field) => (
        <td key={field} className="py-3 px-4 whitespace-nowrap">
          <div
            className={`inline-flex items-center gap-2 select-none ${
              isReadOnly
                ? isPageGranted
                  ? "cursor-default"
                  : "cursor-default opacity-45 pointer-events-none"
                : isPageGranted
                  ? "cursor-pointer"
                  : "cursor-not-allowed opacity-45 pointer-events-none"
            }`}
          >
            <input
              id={`module-${field}-${module.id}`}
              type="checkbox"
              disabled={!isPageGranted}
              checked={Boolean(perm?.[field])}
              onChange={() => onToggleField(module.id, field)}
              className="w-4 h-4 rounded border-slate-300 text-[#1565D8] focus:ring-[#1565D8]/20 accent-[#1565D8] disabled:cursor-not-allowed"
            />
            <label
              htmlFor={`module-${field}-${module.id}`}
              className={`text-[13px] capitalize ${
                isReadOnly
                  ? isPageGranted
                    ? "text-slate-600 cursor-default"
                    : "text-slate-400 cursor-default"
                  : isPageGranted
                    ? "text-slate-600 cursor-pointer"
                    : "text-slate-400"
              }`}
            >
              {field}
            </label>
          </div>
        </td>
      ))}
    </tr>
  );
});

const validatePasswordFields = (password, confirmPassword, isEdit, errors) => {
  if (isEdit && !password) return;
  if (!password) {
    errors.password = "Password is required";
  } else if (password.length < 8 || password.length > 128) {
    errors.password = "Password must be between 8 and 128 characters";
  }
  if (!confirmPassword && !isEdit) {
    errors.confirmPassword = "Confirm password is required";
  } else if (password !== confirmPassword) {
    errors.confirmPassword = "Passwords do not match";
  }
};

const hasSelectedSupportedPermission = (permissions) =>
  Object.entries(permissions).some(
    ([moduleId, perm]) =>
      Boolean(FRONTEND_TO_BACKEND_MODULE_MAP[moduleId]) &&
      Boolean(perm?.page || perm?.view || perm?.edit)
  );

const SUBADMIN_FULLNAME_MAX = 120;
const SUBADMIN_FULLNAME_REGEX = /^[A-Za-z][A-Za-z\s.'-]{1,119}$/;
const SUBADMIN_EMAIL_REGEX = /^[A-Za-z0-9][A-Za-z0-9._%+-]{0,62}[A-Za-z0-9]@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;

const validateSubAdminForm = (
  formData,
  permissions,
  isEdit,
  initialExpiryDate = ""
) => {
  const errors = {};
  const trimmedName = formData.fullName.trim();
  if (!trimmedName) {
    errors.fullName = "Full name is required";
  } else if (trimmedName.length < 2 || trimmedName.length > SUBADMIN_FULLNAME_MAX) {
    errors.fullName = `Full name must be between 2 and ${SUBADMIN_FULLNAME_MAX} characters`;
  } else if (!SUBADMIN_FULLNAME_REGEX.test(trimmedName)) {
    errors.fullName = "Full name must contain letters only (no numbers)";
  }

  const trimmedEmail = formData.email.trim();
  if (!trimmedEmail) {
    errors.email = "Email ID is required";
  } else if (
    trimmedEmail.length > 254 ||
    trimmedEmail.includes("..") ||
    !SUBADMIN_EMAIL_REGEX.test(trimmedEmail)
  ) {
    errors.email = "Please enter a valid email address";
  }

  if (!formData.roleId) {
    errors.roleId = "Role is required";
  }

  validatePasswordFields(
    formData.password,
    formData.confirmPassword,
    isEdit,
    errors
  );

  if (!formData.expiryDate) {
    errors.expiryDate = "Expiry date is required";
  } else if (!parseLocalDateOnly(formData.expiryDate)) {
    errors.expiryDate = "Invalid expiry date.";
  } else if (
    (!isEdit || formData.expiryDate !== initialExpiryDate) &&
    isDateOnlyBeforeToday(formData.expiryDate)
  ) {
    errors.expiryDate = EXPIRY_PAST_ERROR;
  }

  if (!isEdit && !hasSelectedSupportedPermission(permissions)) {
    errors.permissions = "Please select at least one supported module permission";
  }

  return errors;
};

const buildInitialFormData = (initialData, roles) => {
  const safeRoles = Array.isArray(roles) ? roles : [];
  const matchedRole =
    !initialData?.roleId && initialData?.role
      ? safeRoles.find((r) => r.name === initialData.role)
      : null;

  return {
    fullName: initialData?.name || "",
    email: initialData?.email || "",
    roleId: initialData?.roleId || matchedRole?.id || "",
    password: "",
    confirmPassword: "",
    expiryDate: initialData?.date || "",
    accountStatus: initialData
      ? initialData.isActive
        ? "Active"
        : "Inactive"
      : "Active",
    canExportCsv: Boolean(initialData?.canExportCsv),
  };
};

export default function CreateSubAdminModal({
  isOpen = true,
  mode = "create",
  initialData = null,
  roles = [],
  rolesLoading = false,
  onClose,
  onSave,
  onDelete,
  onRequestEdit,
  onCancelEdit,
}) {
  const isView = mode === "view";
  const isEdit = mode === "edit";
  const isExistingAccount = isView || isEdit;

  const [formData, setFormData] = useState(() =>
    buildInitialFormData(initialData, roles)
  );

  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [permissions, setPermissions] = useState(() =>
    normalizePermissions(initialData?.permissions)
  );

  // Roles are loaded asynchronously. In view/edit mode the account may already have
  // a role name but no role id yet; resolve it from the loaded roles during
  // render so display and saving do not fail with "Role is required".
  const initialRoleName = initialData?.role || "";
  const resolvedRoleId =
    formData.roleId ||
    (isExistingAccount && initialRoleName && roles.length
      ? roles.find((role) => role.name === initialRoleName)?.id || ""
      : "");

  const { selectedPagesCount, viewAccessCount, editAccessCount } =
    useMemo(() => {
      let pages = 0;
      let view = 0;
      let edit = 0;

      Object.values(permissions).forEach((perm) => {
        if (perm.page || perm.view || perm.edit) pages += 1;
        if (perm.view) view += 1;
        if (perm.edit) edit += 1;
      });

      return {
        selectedPagesCount: pages,
        viewAccessCount: view,
        editAccessCount: edit,
      };
    }, [permissions]);

  const handleChange = useCallback((field, value) => {
    const nextValue =
      field === "fullName"
        ? String(value ?? "").replace(/[^A-Za-z\s.'-]/g, "")
        : value;
    setFormData((prev) => ({ ...prev, [field]: nextValue }));
    setErrors((prev) => (prev[field] ? { ...prev, [field]: "" } : prev));
  }, []);

  const handleEmailBlur = useCallback(() => {
    const trimmedEmail = formData.email.trim();
    if (!trimmedEmail) return;
    if (
      trimmedEmail.length > 254 ||
      trimmedEmail.includes("..") ||
      !SUBADMIN_EMAIL_REGEX.test(trimmedEmail)
    ) {
      setErrors((prev) => ({
        ...prev,
        email: "Please enter a valid email address",
      }));
    }
  }, [formData.email]);

  const handleToggleModulePage = useCallback((moduleId) => {
    setPermissions((prev) => {
      const current = prev[moduleId] || {
        page: false,
        view: false,
        edit: false,
      };
      const nextState = !current.page;
      return {
        ...prev,
        [moduleId]: {
          page: nextState,
          view: nextState ? current.view : false,
          edit: nextState ? current.edit : false,
        },
      };
    });
    setErrors((prev) => (prev.permissions ? { ...prev, permissions: "" } : prev));
  }, []);

  const handleTogglePermissionField = useCallback((moduleId, field) => {
    setPermissions((prev) => {
      const current = prev[moduleId] || {
        page: false,
        view: false,
        edit: false,
      };
      if (!current.page) return prev;
      return {
        ...prev,
        [moduleId]: {
          ...current,
          [field]: !current[field],
        },
      };
    });
    setErrors((prev) => (prev.permissions ? { ...prev, permissions: "" } : prev));
  }, []);

  const handleSetAllPermissions = useCallback((grantAll) => {
    const updated = {};
    ADMIN_PORTAL_MODULES.forEach((mod) => {
      updated[mod.id] = { page: grantAll, view: grantAll, edit: grantAll };
    });
    setPermissions(updated);
    setErrors((prev) => (prev.permissions ? { ...prev, permissions: "" } : prev));
  }, []);

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (isSubmitting) return;

    const formWithRole = { ...formData, roleId: resolvedRoleId };
    const newErrors = validateSubAdminForm(
      formWithRole,
      permissions,
      isEdit,
      initialData?.date || ""
    );
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const ok = onSave
        ? await onSave({
            ...formWithRole,
            id: initialData?.id,
            rawPermissions: initialData?.rawPermissions,
            permissions,
            accessSummary: computeAccessSummary(permissions),
          })
        : true;

      if (ok) {
        onClose?.();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelEditClick = useCallback(() => {
    setFormData(buildInitialFormData(initialData, roles));
    setPermissions(normalizePermissions(initialData?.permissions));
    setErrors({});
    setShowPassword(false);
    if (onCancelEdit) {
      onCancelEdit();
    } else {
      onClose?.();
    }
  }, [initialData, roles, onCancelEdit, onClose]);

  const isStatusActive = formData.accountStatus === "Active";

  const modalFooter = (
    <div className="w-full flex flex-wrap items-center justify-between gap-2.5">
      <div>
        {isExistingAccount && onDelete && initialData && (
          <button
            type="button"
            onClick={() => onDelete(initialData)}
            disabled={isSubmitting}
            className="px-4 py-2 text-[13.5px] font-semibold text-rose-600 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-xl transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            Delete
          </button>
        )}
      </div>
      <div className="flex items-center gap-2.5 ml-auto">
        {isView ? (
          <>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition cursor-pointer"
            >
              Close
            </button>
            {onRequestEdit && (
              <button
                type="button"
                onClick={() => onRequestEdit(initialData)}
                className="px-5 py-2 text-[13.5px] font-semibold text-white bg-[#012C95] hover:bg-[#002068] rounded-xl shadow-xs transition cursor-pointer active:scale-[0.98]"
              >
                Edit
              </button>
            )}
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={isEdit && onCancelEdit ? handleCancelEditClick : onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="px-5 py-2 text-[13.5px] font-semibold text-white bg-[#012C95] hover:bg-[#002068] rounded-xl shadow-xs transition cursor-pointer active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSubmitting
                ? isEdit
                  ? "Saving..."
                  : "Creating..."
                : isEdit
                  ? "Save Changes"
                  : "Create Account"}
            </button>
          </>
        )}
      </div>
    </div>
  );

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="max-w-4xl"
      title={isExistingAccount ? "Sub Admin Account Details" : "Create Sub Admin Account"}
      footer={modalFooter}
    >
      <form onSubmit={handleSubmit}>
        <fieldset disabled={isView} className="space-y-6">
        {/* SECTION 1: ACCOUNT DETAILS */}
        <div>
          <h3 className="text-[14px] font-semibold text-slate-800 mb-3.5">
            Account Details
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
            <FormField label="Full Name" htmlFor="subadmin-full-name" required error={errors.fullName}>
              <input
                id="subadmin-full-name"
                type="text"
                value={formData.fullName}
                onChange={(e) => handleChange("fullName", e.target.value)}
                placeholder="Enter full name"
                className={getInputClass(errors.fullName)}
              />
            </FormField>

            <FormField label="Email ID" htmlFor="subadmin-email" required error={errors.email}>
              <input
                id="subadmin-email"
                type="email"
                maxLength={254}
                value={formData.email}
                onChange={(e) => handleChange("email", e.target.value)}
                onBlur={handleEmailBlur}
                placeholder="Enter email address"
                className={getInputClass(errors.email)}
              />
            </FormField>

            {/* TODO: Mobile Number hidden until backend supports a mobile field. */}

            <FormField label="Role" htmlFor="subadmin-role" required error={errors.roleId}>
              <select
                id="subadmin-role"
                value={resolvedRoleId}
                onChange={(e) => handleChange("roleId", e.target.value)}
                disabled={rolesLoading && roles.length === 0}
                className={`${getInputClass(errors.roleId)} cursor-pointer`}
              >
                <option value="">
                  {rolesLoading ? "Loading roles..." : "Select a role"}
                </option>
                {initialData?.roleId &&
                  initialData?.role &&
                  !roles.some((r) => r.id === initialData.roleId) && (
                    <option value={initialData.roleId}>
                      {initialData.role}
                    </option>
                  )}
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
            </FormField>

            {!isView && (
              <>
                <FormField
                  label={isExistingAccount ? "New Password" : "Password"}
                  htmlFor="subadmin-password"
                  required={!isExistingAccount}
                  error={errors.password}
                >
                  <div className="flex items-center gap-2">
                    <input
                      id="subadmin-password"
                      type={showPassword ? "text" : "password"}
                      value={formData.password}
                      onChange={(e) => handleChange("password", e.target.value)}
                      placeholder={
                        isExistingAccount
                          ? "Leave blank to keep current"
                          : "Minimum 8 characters"
                      }
                      className={getInputClass(errors.password)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="px-3.5 py-2.5 text-[13px] font-medium text-slate-600 hover:text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition cursor-pointer shrink-0"
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </FormField>

                <FormField
                  label={
                    isExistingAccount
                      ? "Confirm New Password"
                      : "Confirm Password"
                  }
                  htmlFor="subadmin-confirm-password"
                  required={!isExistingAccount}
                  error={errors.confirmPassword}
                >
                  <input
                    id="subadmin-confirm-password"
                    type="password"
                    value={formData.confirmPassword}
                    onChange={(e) =>
                      handleChange("confirmPassword", e.target.value)
                    }
                    placeholder={
                      isExistingAccount
                        ? "Confirm new password"
                        : "Re-enter password"
                    }
                    className={getInputClass(errors.confirmPassword)}
                  />
                </FormField>
              </>
            )}

            <FormField label="Expiry Date" required error={errors.expiryDate}>
              <ExpiryDatePicker
                value={formData.expiryDate}
                onChange={(val) => handleChange("expiryDate", val)}
                error={errors.expiryDate}
              />
            </FormField>

            <FormField label="Account Status">
              {isExistingAccount ? (
                <div className="flex items-center gap-3 h-[42px]">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isStatusActive}
                    onClick={() =>
                      handleChange(
                        "accountStatus",
                        isStatusActive ? "Inactive" : "Active"
                      )
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 ${
                      isStatusActive ? "bg-emerald-600" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-200 ${
                        isStatusActive ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                  <span className="text-[13.5px] font-medium text-slate-800">
                    {formData.accountStatus}
                  </span>
                </div>
              ) : (
                <select
                  value={formData.accountStatus}
                  onChange={(e) =>
                    handleChange("accountStatus", e.target.value)
                  }
                  className="w-full px-3.5 py-2.5 text-[13.5px] bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#1565D8]/15 focus:border-[#1565D8] transition cursor-pointer"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              )}
            </FormField>

            <FormField label="Export CSV Access">
              <div className="flex items-center gap-3 h-[42px]">
                <button
                  type="button"
                  role="switch"
                  aria-label="Allow Export CSV"
                  aria-checked={Boolean(formData.canExportCsv)}
                  onClick={() =>
                    handleChange("canExportCsv", !formData.canExportCsv)
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-[#1565D8]/20 ${
                    formData.canExportCsv ? "bg-[#1565D8]" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-200 ${
                      formData.canExportCsv ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
                <span className="text-[13.5px] font-medium text-slate-800">
                  {formData.canExportCsv ? "Allowed" : "Restricted"}
                </span>
              </div>
            </FormField>
          </div>
        </div>

        {/* SECTION 2: MODULE / ASSIGN PERMISSIONS */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-[14px] font-semibold text-slate-800">
              {isEdit ? "Assign Permissions" : "Module Permissions"}
            </h3>
            {!isView && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSetAllPermissions(true)}
                  className="px-3 py-1.5 text-[12.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition cursor-pointer"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => handleSetAllPermissions(false)}
                  className="px-3 py-1.5 text-[12.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition cursor-pointer"
                >
                  Clear All
                </button>
              </div>
            )}
          </div>

          <div className="border border-slate-200/90 rounded-xl overflow-x-auto bg-white">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider select-none">
                  <th className="py-3 px-4 whitespace-nowrap">
                    Admin Portal Page
                  </th>
                  <th className="py-3 px-4 whitespace-nowrap">Page Access</th>
                  <th className="py-3 px-4 whitespace-nowrap">View Access</th>
                  <th className="py-3 px-4 whitespace-nowrap">Edit Access</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px] text-slate-700">
                {ADMIN_PORTAL_MODULES.map((module) => (
                  <PermissionRow
                    key={module.id}
                    module={module}
                    perm={permissions[module.id]}
                    isReadOnly={isView}
                    onTogglePage={handleToggleModulePage}
                    onToggleField={handleTogglePermissionField}
                  />
                ))}
              </tbody>
            </table>
          </div>

          <div className="text-[12.5px] text-slate-500 mt-2.5 select-none">
            {selectedPagesCount} pages selected • {viewAccessCount} view access •{" "}
            {editAccessCount} edit access
          </div>
          {errors.permissions && (
            <p className="text-[11.5px] text-rose-500 mt-1.5">
              {errors.permissions}
            </p>
          )}
        </div>

        <button type="submit" className="hidden" />
        </fieldset>
      </form>
    </AdminModal>
  );
}
