import { useState, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import {
  listSubAdmins,
  getSubAdminStats,
  getRoles,
  createSubAdmin,
  updateSubAdmin,
  deleteSubAdmin,
} from "../../../../services/admin/sub-admin.service";
import {
  adaptSubAdminFromApi,
  adaptSubAdminToApi,
  adaptStatsFromApi,
  adaptRolesFromApi,
} from "../subAdminAdapter";

const DEFAULT_STATS = {
  total: 0,
  active: 0,
  inactive: 0,
};

const clampPageSize = (size) =>
  Math.min(100, Math.max(1, Number(size) || 10));

export function useSubAdmins() {
  const [adminsList, setAdminsList] = useState([]);
  const [stats, setStats] = useState(DEFAULT_STATS);
  const [roles, setRoles] = useState([]);
  const [rolesLoading, setRolesLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [reloadKey, setReloadKey] = useState(0);

  // A filter change or a shrink in the result set can leave the page state
  // past the last available page. Derive the page actually in use instead of
  // syncing it back into state from an effect.
  const effectivePage = Math.min(currentPage, totalPages);

  // Debounce search input before hitting backend
  useEffect(() => {
    const trimmed = searchTerm.trim();
    if (trimmed === debouncedSearch) return undefined;
    const timer = setTimeout(() => {
      setDebouncedSearch(trimmed);
      setCurrentPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchTerm, debouncedSearch]);

  // Fetch roles once on mount
  useEffect(() => {
    let cancelled = false;

    const loadRoles = async () => {
      setRolesLoading(true);
      const res = await getRoles();
      if (cancelled) return;

      if (res.success) {
        const payload = res.data?.data ?? res.data;
        setRoles(adaptRolesFromApi(payload));
      } else {
        toast.error(res.message || "Failed to load roles");
      }
      setRolesLoading(false);
    };

    void loadRoles();
    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch stats on mount and after mutations/retry
  useEffect(() => {
    let cancelled = false;

    const loadStats = async () => {
      const res = await getSubAdminStats();
      if (cancelled) return;
      if (res.success) {
        const payload = res.data?.data ?? res.data ?? {};
        setStats(adaptStatsFromApi(payload));
      }
    };

    void loadStats();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  // Fetch paginated sub-admin list on filter, pagination, or reload change
  useEffect(() => {
    let cancelled = false;

    const loadSubAdmins = async () => {
      setLoading(true);
      setError("");

      const queryParams = {
        page: effectivePage,
        limit: clampPageSize(rowsPerPage),
      };
      if (debouncedSearch) {
        queryParams.search = debouncedSearch;
      }
      if (statusFilter === "Active") {
        queryParams.status = true;
      } else if (statusFilter === "Inactive") {
        queryParams.status = false;
      }

      const res = await listSubAdmins(queryParams);
      if (cancelled) return;

      if (res.success) {
        const payload = res.data?.data ?? res.data ?? {};
        const rawList = Array.isArray(payload.subAdmins)
          ? payload.subAdmins
          : [];
        const mapped = rawList.map(adaptSubAdminFromApi);
        const pagination = payload.pagination || {};

        setAdminsList(mapped);
        setTotalItems(
          Number.isFinite(Number(pagination.totalRecords))
            ? Number(pagination.totalRecords)
            : mapped.length
        );
        setTotalPages(
          Math.max(1, Number(pagination.totalPages) || 1)
        );
      } else {
        const errMsg = res.message || "Failed to load sub-admin accounts.";
        setError(errMsg);
        setAdminsList([]);
        setTotalItems(0);
        // Keep totalPages so Retry re-fetches the page the user was on.
      }

      setLoading(false);
    };

    void loadSubAdmins();
    return () => {
      cancelled = true;
    };
  }, [effectivePage, rowsPerPage, debouncedSearch, statusFilter, reloadKey]);

  const buildListQuery = useCallback(
    (page) => {
      const queryParams = { page, limit: 100 };
      if (debouncedSearch) queryParams.search = debouncedSearch;
      if (statusFilter === "Active") queryParams.status = true;
      else if (statusFilter === "Inactive") queryParams.status = false;
      return queryParams;
    },
    [debouncedSearch, statusFilter]
  );

  // CSV export must cover every matching account, not just the visible page.
  const fetchAllSubAdmins = useCallback(async () => {
    const first = await listSubAdmins(buildListQuery(1));
    if (!first.success) {
      throw new Error(first.message || "Failed to load sub-admin accounts.");
    }
    const firstPayload = first.data?.data ?? first.data ?? {};
    const collected = (Array.isArray(firstPayload.subAdmins) ? firstPayload.subAdmins : [])
      .map(adaptSubAdminFromApi);
    const pages = Math.max(1, Number(firstPayload.pagination?.totalPages) || 1);

    for (let page = 2; page <= pages; page += 1) {
      const res = await listSubAdmins(buildListQuery(page));
      if (!res.success) {
        throw new Error(res.message || "Failed to load sub-admin accounts.");
      }
      const payload = res.data?.data ?? res.data ?? {};
      (Array.isArray(payload.subAdmins) ? payload.subAdmins : [])
        .forEach((item) => collected.push(adaptSubAdminFromApi(item)));
    }
    return collected;
  }, [buildListQuery]);

  const retryFetch = useCallback(() => {
    setReloadKey((prev) => prev + 1);
  }, []);

  const handleSearchChange = useCallback((value) => {
    setSearchTerm(value);
  }, []);

  const handleStatusFilterChange = useCallback((value) => {
    setStatusFilter(value);
    setCurrentPage(1);
  }, []);

  const handleRowsPerPageChange = useCallback((nextSize) => {
    setRowsPerPage(clampPageSize(nextSize));
    setCurrentPage(1);
  }, []);

  const saveSubAdmin = useCallback(async (savedData, mode = "create") => {
    let payload;
    try {
      payload = adaptSubAdminToApi(savedData, mode);
    } catch (err) {
      toast.error(err?.message || "Invalid sub-admin form data.");
      return false;
    }

    const isEdit = mode === "edit" && Boolean(savedData?.id);

    const res = isEdit
      ? await updateSubAdmin(savedData.id, payload)
      : await createSubAdmin(payload);

    if (!res.success) {
      toast.error(
        res.message ||
          (isEdit
            ? "Failed to update sub-admin account."
            : "Failed to create sub-admin account.")
      );
      return false;
    }

    toast.success(
      isEdit
        ? "Sub-admin account updated successfully."
        : "Sub-admin account created successfully."
    );
    if (!isEdit) {
      setCurrentPage(1);
    }
    setReloadKey((prev) => prev + 1);
    return true;
  }, []);

  const removeSubAdmin = useCallback(async (id) => {
    if (!id) return false;
    const res = await deleteSubAdmin(id);
    if (!res?.success) {
      toast.error(res?.message || "Failed to delete sub-admin account.");
      return false;
    }
    toast.success("Sub-admin account deleted successfully.");
    setReloadKey((prev) => prev + 1);
    return true;
  }, []);

  return {
    admins: adminsList,
    allAdmins: adminsList,
    filteredAdmins: adminsList,
    stats,
    roles,
    rolesLoading,
    loading,
    error,
    totalItems,
    totalPages,
    currentPage: effectivePage,
    rowsPerPage,
    searchTerm,
    statusFilter,
    setCurrentPage,
    handleSearchChange,
    handleStatusFilterChange,
    handleRowsPerPageChange,
    saveSubAdmin,
    removeSubAdmin,
    retryFetch,
    fetchAllSubAdmins,
  };
}
