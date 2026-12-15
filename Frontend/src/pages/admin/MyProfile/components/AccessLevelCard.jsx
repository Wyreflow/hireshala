import { KeyRound, CheckCircle2 } from "lucide-react";
import { normalizeRole } from "../../../../utils/helper/roleUtils";
import { ADMIN_PORTAL_MODULES } from "../../SubAdminManagement/subAdminModules";
import { apiPermissionsToUi } from "../../SubAdminManagement/subAdminAdapter";

const getRoleLabel = (user) => {
  const role = typeof user?.role === "object" ? user.role?.name : user?.role;
  if (!role) return "Not available";
  const normalizedRole = normalizeRole(role);
  if (normalizedRole === "subadmin") return "Sub-admin";
  if (normalizedRole === "superadmin") return "Super Admin";
  if (normalizedRole === "admin") return "Admin";
  return String(role).replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
};

const getModules = (permissions) => {
  const normalizedPermissions = Array.isArray(permissions)
    ? apiPermissionsToUi(permissions)
    : permissions && typeof permissions === "object"
      ? permissions
      : {};
  return ADMIN_PORTAL_MODULES.filter((module) => {
    const p = normalizedPermissions[module.id];
    return p && (p.page || p.view || p.edit);
  }).map((m) => m.label);
};

const AccessLevelCard = ({ profile, loading }) => {
  const user = profile && typeof profile === "object" ? profile : {};
  const roleLabel = getRoleLabel(user);
  const modules = getModules(user.permissions);

  return (
    <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-xs">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-[#EEF4FF] text-[#0052D4] flex items-center justify-center shrink-0">
          <KeyRound className="w-5 h-5 text-[#0052D4]" />
        </div>
        <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">Access Level</h2>
      </div>

      <div className="mt-4">
        <span className="text-xs font-semibold text-slate-400 block mb-1.5">Role</span>
        <span className="bg-[#0052D4] text-white font-bold text-xs px-4 py-1.5 rounded-full inline-block shadow-2xs">
          {loading ? "Loading..." : roleLabel}
        </span>

        <div className="border-t border-slate-100 my-4"></div>

        <span className="text-xs font-bold text-slate-500 block mb-3">Granted Modules</span>
        {loading ? (
          <p className="text-sm text-slate-500">Loading access...</p>
        ) : modules.length > 0 ? (
          <div className="space-y-2.5">
            {modules.map((label) => (
              <div key={label} className="flex items-center gap-2.5 text-slate-700 font-semibold text-xs sm:text-sm">
                <CheckCircle2 className="w-4.5 h-4.5 text-[#0052D4]" />
                <span>{label}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">No module access available.</p>
        )}
      </div>
    </div>
  );
};

export default AccessLevelCard;
