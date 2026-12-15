import { useMemo, useState } from "react";
import {
  User,
  Mail,
  Briefcase,
  CalendarDays,
  ShieldCheck,
  FileSpreadsheet,
  Pencil,
  X,
  Loader2,
} from "lucide-react";
import { normalizeRole } from "../../../../utils/helper/roleUtils";
import { ADMIN_PORTAL_MODULES } from "../../SubAdminManagement/subAdminModules";
import { apiPermissionsToUi, convertExpiryDate } from "../../SubAdminManagement/subAdminAdapter";

const getDisplayValue = (...values) => {
  const value = values.find(
    (candidate) => candidate !== null && candidate !== undefined && String(candidate).trim() !== ""
  );
  return value === undefined ? "Not available" : String(value);
};

const getRoleLabel = (user) => {
  const storedRole = typeof user?.role === "object" ? user.role?.name : user?.role;
  const role = storedRole || user?.userRole || user?.roleName;
  if (!role) return "Not available";
  const normalizedRole = normalizeRole(role);
  if (normalizedRole === "subadmin") return "Sub-admin";
  if (normalizedRole === "superadmin") return "Super Admin";
  if (normalizedRole === "admin") return "Admin";
  return String(role).replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
};

const getExpiryDate = (user) => {
  const expiry = convertExpiryDate(user?.expiryDate);
  if (!expiry.valid || !expiry.dateOnly) return "Not available";
  const [year, month, day] = expiry.dateOnly.split("-");
  return `${day}/${month}/${year}`;
};

const getAccountStatus = (user) => {
  const expiry = convertExpiryDate(user?.expiryDate);
  if (expiry.isExpired) return "Expired";
  if (typeof user?.status === "string" && user.status.trim()) return user.status;
  if (typeof user?.accountStatus === "string" && user.accountStatus.trim()) return user.accountStatus;
  if (typeof user?.isActive === "boolean") return user.isActive ? "Active" : "Inactive";
  return "Not available";
};

const getGrantedPermissions = (permissions) => {
  const normalizedPermissions = Array.isArray(permissions)
    ? apiPermissionsToUi(permissions)
    : permissions && typeof permissions === "object"
      ? permissions
      : {};
  return ADMIN_PORTAL_MODULES.flatMap((module) => {
    const permission = normalizedPermissions[module.id];
    if (!permission || !(permission.page || permission.view || permission.edit)) return [];
    const access = ["view", "edit"]
      .filter((action) => permission[action])
      .map((action) => action[0].toUpperCase() + action.slice(1));
    return [{ id: module.id, label: module.label, access: access.length ? access.join(", ") : "Page access" }];
  });
};

const Field = ({ icon: Icon, label, value }) => (
  <div className="flex items-start gap-3.5">
    <Icon className="w-4.5 h-4.5 text-slate-400 mt-1 shrink-0" />
    <div>
      <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">{label}</span>
      <span className="font-bold text-slate-900 text-sm sm:text-[15px] mt-0.5 block break-words">{value}</span>
    </div>
  </div>
);

const PersonalInfoCard = ({ profile, loading, error, saving, onRetry, onSaveName }) => {
  const user = profile && typeof profile === "object" ? profile : {};
  const [editing, setEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [localError, setLocalError] = useState("");

  const fullName = getDisplayValue(user.fullName, user.name, [user.firstName, user.lastName].filter(Boolean).join(" "));
  const normalizedRole = normalizeRole(typeof user?.role === "object" ? user.role?.name : user?.role);
  const canEditName = normalizedRole === 'subadmin';
  const permissions = useMemo(() => getGrantedPermissions(user.permissions), [user.permissions]);


  const openEdit = () => {
    setNameDraft(user.fullName || "");
    setLocalError("");
    setEditing(true);
  };

  const closeEdit = () => {
    if (saving) return;
    setEditing(false);
    setLocalError("");
    setNameDraft(user.fullName || "");
  };

  const submit = async (e) => {
    e.preventDefault();
    const trimmed = nameDraft.trim().replace(/\s+/g, " ");
    if (trimmed.length < 2) {
      setLocalError("Full name must be at least 2 characters.");
      return;
    }
    if (trimmed.length > 120) {
      setLocalError("Full name must be at most 120 characters.");
      return;
    }
    if (trimmed === (user.fullName || "").trim()) {
      setLocalError("No changes to save.");
      return;
    }
    setLocalError("");
    const result = await onSaveName?.(trimmed);
    if (result?.ok) {
      setEditing(false);
    } else if (result?.message) {
      setLocalError(result.message);
    }
  };

  const personalInfo = {
    fullName,
    email: getDisplayValue(user.email),
    role: getRoleLabel(user),
    accountStatus: getAccountStatus(user),
    expiryDate: getExpiryDate(user),
    csvAccess:
      typeof user.canExportCsv === "boolean" ? (user.canExportCsv ? "Allowed" : "Restricted") : "Not available",
  };

  return (
    <div className="bg-white rounded-2xl p-5 sm:p-7 border border-slate-200/80 shadow-xs">
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#EEF4FF] text-[#0052D4] flex items-center justify-center shrink-0">
            <User className="w-5 h-5 text-[#0052D4]" />
          </div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">Personal Information</h2>
        </div>

        <button
          type="button"
          onClick={openEdit}
          disabled={loading || !!error || !profile || !canEditName}
          className="h-[30px] rounded-[6px] border border-[#2563EB] text-[#2563EB] font-medium text-sm py-[4px] px-[12px] flex items-center justify-center gap-1.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Pencil className="w-3.5 h-3.5 text-[#2563EB] stroke-[2.2]" />
          <span>Edit</span>
        </button>
      </div>

      {loading ? (
        <div className="mt-6 flex items-center gap-2 text-sm text-slate-500" role="status" aria-live="polite">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading profile...</span>
        </div>
      ) : error ? (
        <div className="mt-6 rounded-xl border border-red-100 bg-red-50 p-4">
          <p className="text-sm text-red-700">{error}</p>
          <button type="button" onClick={onRetry} className="mt-3 text-sm font-semibold text-[#2563EB] underline">
            Retry
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-y-5 gap-x-12 mt-6">
            <div className="space-y-5">
              <Field icon={User} label="Full Name" value={personalInfo.fullName} />
              <Field icon={Mail} label="Email Address" value={personalInfo.email} />
              <Field icon={Briefcase} label="Role" value={personalInfo.role} />
            </div>
            <div className="space-y-5">
              <Field icon={CalendarDays} label="Expiry Date" value={personalInfo.expiryDate} />
              <Field icon={ShieldCheck} label="Account Status" value={personalInfo.accountStatus} />
              <Field icon={FileSpreadsheet} label="Export CSV Access" value={personalInfo.csvAccess} />
            </div>

            <div className="md:col-span-2">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Module Permissions</span>
              {permissions.length > 0 ? (
                <ul className="flex flex-wrap gap-2 mt-2">
                  {permissions.map((permission) => (
                    <li key={permission.id} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-700">
                      <span className="font-semibold">{permission.label}</span>
                      <span className="text-slate-500"> — {permission.access}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="font-bold text-slate-900 text-sm sm:text-[15px] mt-0.5 block">Not available</span>
              )}
            </div>
          </div>

          {editing && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" role="dialog" aria-modal="true" aria-label="Edit profile">
              <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
                <div className="flex items-center justify-between gap-4">
                  <h3 className="text-lg font-bold text-slate-900">Edit Profile</h3>
                  <button type="button" onClick={closeEdit} className="text-slate-400 hover:text-slate-600" aria-label="Close">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <form className="mt-5 space-y-4" onSubmit={submit}>
                  <label className="block">
                    <span className="text-sm font-medium text-slate-700">Full Name</span>
                    <input
                      type="text"
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      maxLength={120}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                      placeholder="Enter full name"
                      autoFocus
                    />
                  </label>
                  {localError ? <p className="text-sm text-red-600">{localError}</p> : null}
                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button type="button" onClick={closeEdit} disabled={saving} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                      Cancel
                    </button>
                    <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-50">
                      {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                      Save
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default PersonalInfoCard;
