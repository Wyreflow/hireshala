import { createEmptyPermissions } from "./subAdminModules";
import {
  FRONTEND_TO_BACKEND_MODULE_MAP,
  BACKEND_TO_FRONTEND_MODULES_MAP,
} from "../../../utils/helper/subAdminAccess";

// Re-exported for existing importers (CreateSubAdminModal, tests). The map
// itself lives in utils/helper/subAdminAccess so the sidebar, route guard
// and this adapter can never drift apart.
export { FRONTEND_TO_BACKEND_MODULE_MAP };

/**
 * Several frontend module ids can share one backend module. Their UI state
 * is combined with union semantics: granting any of them grants the module.
 */
const combineUiPermissions = (frontendIds, uiPermissions = {}) => {
  const combined = { page: false, view: false, edit: false };
  (frontendIds || []).forEach((id) => {
    const perm = uiPermissions?.[id];
    if (!perm) return;
    combined.page = combined.page || Boolean(perm.page || perm.view || perm.edit);
    combined.view = combined.view || Boolean(perm.view);
    combined.edit = combined.edit || Boolean(perm.edit);
  });
  return combined;
};

const formatDateOnly = (value) => {
  if (!value) return "";
  const str = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10);
  }
  const dt = new Date(str);
  return Number.isNaN(dt.getTime()) ? "" : dt.toISOString().slice(0, 10);
};

const padDateUnit = (value) => String(value).padStart(2, "0");

export function getLocalToday() {
  const dt = new Date();
  dt.setHours(0, 0, 0, 0);
  return dt;
}

export function parseLocalDateOnly(value) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setHours(0, 0, 0, 0);
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getFullYear() !== y ||
    dt.getMonth() !== m - 1 ||
    dt.getDate() !== d
  ) {
    return null;
  }
  return dt;
}

export function isDateOnlyBeforeToday(dateOnly) {
  const picked = parseLocalDateOnly(dateOnly);
  if (!picked) return false;
  return picked.getTime() < getLocalToday().getTime();
}

/**
 * Parse and convert an expiry date using browser local end-of-day semantics:
 * a selected YYYY-MM-DD date is valid through 23:59:59.999 local time.
 */
export function convertExpiryDate(value) {
  if (value === null || value === undefined) {
    return { iso: null, dateOnly: "", isExpired: false, valid: true };
  }
  const str = String(value).trim();
  if (!str) {
    return { iso: null, dateOnly: "", isExpired: false, valid: true };
  }

  let dt;
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const parsed = parseLocalDateOnly(str);
    if (!parsed) {
      return { iso: null, dateOnly: "", isExpired: false, valid: false };
    }
    dt = new Date(
      parsed.getFullYear(),
      parsed.getMonth(),
      parsed.getDate(),
      23,
      59,
      59,
      999
    );
  } else {
    dt = new Date(str);
    if (Number.isNaN(dt.getTime())) {
      return { iso: null, dateOnly: "", isExpired: false, valid: false };
    }
  }

  const dateOnly = `${dt.getFullYear()}-${padDateUnit(dt.getMonth() + 1)}-${padDateUnit(dt.getDate())}`;
  return {
    iso: dt.toISOString(),
    dateOnly,
    isExpired: dt.getTime() <= Date.now(),
    valid: true,
  };
}

// TODO: Backend supports "create" and "delete" actions, which have no UI control yet.
const uiPermToBackendActions = (perm) => {
  if (!perm || (!perm.page && !perm.view && !perm.edit)) return [];

  const actions = [];
  if (perm.view || (perm.page && !perm.edit)) {
    actions.push("view");
  }
  if (perm.edit) {
    actions.push("edit");
  }
  return actions;
};

// Start from existing backend actions, update only "view" and "edit" from UI,
// and preserve all other actions (e.g. "create", "delete") unchanged.
// When the admin cleared every UI control for the module, drop it entirely -
// otherwise invisible create/delete actions would keep the section granted.
const mergeActionsWithUi = (perm, rawActions = []) => {
  const actionSet = new Set(Array.isArray(rawActions) ? rawActions : []);
  if (!(perm?.page || perm?.view || perm?.edit)) return [];

  if (perm?.view) {
    actionSet.add("view");
  } else {
    actionSet.delete("view");
  }

  if (perm?.edit) {
    actionSet.add("edit");
  } else {
    actionSet.delete("edit");
  }

  return Array.from(actionSet);
};

/**
 * Convert backend permissions array [{ module, actions }] into the UI permissions map.
 */
export function apiPermissionsToUi(apiPermissions = []) {
  const uiPermissions = createEmptyPermissions();
  if (!Array.isArray(apiPermissions)) return uiPermissions;

  apiPermissions.forEach((entry) => {
    const frontendIds = BACKEND_TO_FRONTEND_MODULES_MAP[entry?.module];
    if (!frontendIds?.length) return;

    const actions = Array.isArray(entry.actions) ? entry.actions : [];
    const actionSet = new Set(actions);

    // TODO: Backend "create" and "delete" actions have no UI control yet.
    const mapped = {
      page: actionSet.size > 0,
      view: actionSet.has("view"),
      edit: actionSet.has("edit"),
    };
    frontendIds.forEach((frontendId) => {
      if (uiPermissions[frontendId]) {
        uiPermissions[frontendId] = { ...mapped };
      }
    });
  });

  return uiPermissions;
}

/**
 * Convert UI permissions map { [moduleId]: { page, view, edit } } into the backend array.
 * On edit, starts from rawPermissions, replaces only mapped modules with UI selections,
 * and preserves all unmapped backend modules unchanged.
 */
export function uiPermissionsToApi(uiPermissions = {}, rawPermissions = []) {
  const merged = [];
  const handledMappedModules = new Set();
  const seenRawModules = new Set();

  if (Array.isArray(rawPermissions)) {
    rawPermissions.forEach((entry) => {
      const backendModule = entry?.module;
      if (!backendModule || seenRawModules.has(backendModule)) return;
      seenRawModules.add(backendModule);

      const frontendIds = BACKEND_TO_FRONTEND_MODULES_MAP[backendModule];
      if (!frontendIds?.length) {
        merged.push({
          module: backendModule,
          actions: Array.isArray(entry.actions) ? [...entry.actions] : [],
        });
        return;
      }

      handledMappedModules.add(backendModule);
      const actions = mergeActionsWithUi(
        combineUiPermissions(frontendIds, uiPermissions),
        entry.actions
      );
      if (actions.length > 0) {
        merged.push({ module: backendModule, actions });
      }
    });
  }

  const emittedModules = new Set(handledMappedModules);
  Object.entries(FRONTEND_TO_BACKEND_MODULE_MAP).forEach(
    ([frontendId, backendModule]) => {
      if (emittedModules.has(backendModule)) return;
      emittedModules.add(backendModule);
      const frontendIds = BACKEND_TO_FRONTEND_MODULES_MAP[backendModule] || [
        frontendId,
      ];
      const actions = uiPermToBackendActions(
        combineUiPermissions(frontendIds, uiPermissions)
      );
      if (actions.length > 0) {
        merged.push({ module: backendModule, actions });
      }
    }
  );

  return merged;
}

/**
 * Map a backend sub-admin record to the UI row/modal shape.
 */
export function adaptSubAdminFromApi(item = {}) {
  const expiryDate = item.expiryDate ?? null;
  const expiry = convertExpiryDate(expiryDate);
  const expired = expiry.isExpired;
  const isActive = Boolean(item.isActive);

  let status = "Inactive";
  if (expired) {
    status = "Expired";
  } else if (isActive) {
    status = "Active";
  }

  const rawPermissions = Array.isArray(item.permissions)
    ? item.permissions
        .filter((p) => p?.module)
        .map((p) => ({
          module: p.module,
          actions: Array.isArray(p.actions) ? [...p.actions] : [],
        }))
    : [];

  return {
    id: item.id || item._id || "",
    name: item.fullName || "",
    email: item.email || "",
    // TODO: mobile has no backend field
    mobile: "",
    role: item.role?.name || "",
    roleId: item.role?.id || item.role?._id || "",
    createdAt: formatDateOnly(item.createdAt),
    date: expiry.dateOnly,
    isActive,
    status,
    canExportCsv: Boolean(item.canExportCsv),
    lastLogin: item.lastLogin || null,
    createdBy: item.createdBy || null,
    rawPermissions,
    permissions: apiPermissionsToUi(rawPermissions),
  };
}

/**
 * Map modal form data into the backend create/update payload.
 * Always includes the full `permissions` array so edits do not reset backend permissions to [].
 */
export function adaptSubAdminToApi(formData = {}, mode = "create") {
  const expiry = convertExpiryDate(formData.expiryDate);
  if (!expiry.valid) {
    throw new Error("Invalid expiry date.");
  }
  if (
    mode === "create" &&
    expiry.dateOnly &&
    isDateOnlyBeforeToday(expiry.dateOnly)
  ) {
    throw new Error("Expiry date cannot be earlier than the current date.");
  }

  const permissions = uiPermissionsToApi(
    formData.permissions,
    mode === "edit" ? formData.rawPermissions : []
  );

  if (mode === "create" && permissions.length === 0) {
    throw new Error("At least one module permission is required.");
  }

  const payload = {
    fullName: formData.fullName?.trim() || "",
    email: formData.email?.trim() || "",
    roleId: formData.roleId || "",
    expiryDate: expiry.iso,
    isActive: formData.accountStatus === "Active",
    canExportCsv: Boolean(formData.canExportCsv),
    permissions,
  };

  // TODO: mobile has no backend field, so formData.mobile is omitted from the payload.

  if (mode === "create" || formData.password) {
    payload.password = formData.password || "";
    payload.confirmPassword = formData.confirmPassword || "";
  }

  return payload;
}

/**
 * Map backend stats payload to the UI stat cards shape.
 */
export function adaptStatsFromApi(statsPayload = {}) {
  const active = Number(statsPayload?.activeSubAdmins) || 0;
  const inactive = Number(statsPayload?.inactiveSubAdmins) || 0;
  const rawTotal = statsPayload?.totalSubAdmins;
  const parsedTotal = Number(rawTotal);
  const total =
    rawTotal !== undefined &&
    rawTotal !== null &&
    rawTotal !== "" &&
    Number.isFinite(parsedTotal)
      ? parsedTotal
      : active + inactive;

  return {
    total,
    active,
    inactive,
    totalRoles: Number(statsPayload?.totalRoles) || 0,
    totalPermissionAssignments:
      Number(statsPayload?.totalPermissionAssignments) || 0,
  };
}

/**
 * Normalize backend roles response into [{ id, name }].
 */
export function adaptRolesFromApi(rolesPayload) {
  const rawList = Array.isArray(rolesPayload)
    ? rolesPayload
    : Array.isArray(rolesPayload?.roles)
      ? rolesPayload.roles
      : [];

  return rawList
    .map((role) => ({
      id: role?.id || role?._id || "",
      name: role?.name || "",
    }))
    .filter((role) => role.id && role.name);
}
