import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  Activity,
  AlertTriangle,
  Archive,
  ArrowLeft,
  BellRing,
  ChevronRight,
  Download,
  FileJson,
  HelpCircle,
  Info,
  Lock,
  Radio,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  AdminDataTable,
  AdminFilterTabs,
  AdminPageHeader,
  AdminSearchBar,
  AdminStatsGrid,
} from "../../../components/admin/common";
import { AdminNavigationContext } from "../../../components/admin/common/useRouteModalId";
import {
  addSecurityIncidentNote,
  assignSecurityIncident,
  createSecurityCheckpoint,
  exportSecurityEventsBlob,
  getSecurityAnalytics,
  getSecurityEventDetail,
  getSecurityIncidentDetail,
  getSecurityStats,
  listFlaggedIps,
  listSecurityCheckpoints,
  listSecurityEvents,
  listSecurityIncidents,
  updateSecurityIncidentLegalHold,
  updateSecurityIncidentStatus,
  verifySecurityChain,
} from "../../../services/admin/securityMonitoringService";
import { listSubAdmins } from "../../../services/admin/sub-admin.service";
import {
  canCurrentUserEditModule,
  canCurrentUserExportSecurityCsv,
  canCurrentUserViewModule,
  getStoredAuthUser,
  isFullAdminUser,
} from "../../../utils/helper/subAdminAccess";
import { useSecurityAlertsStream } from "./hooks/useSecurityAlertsStream";
import SeverityBadge from "./components/SeverityBadge";
import SecurityAnalyticsSection from "./components/SecurityAnalyticsSection";
import EventDetailModal from "./components/EventDetailModal";
import IncidentDetailModal from "./components/IncidentDetailModal";
import FlaggedIpsSection from "./components/FlaggedIpsSection";
import IntegritySection from "./components/IntegritySection";
import ThreatInfoModal from "./components/ThreatInfoModal";
import {
  getCategoryLabel,
  getThreatExplanation,
} from "./securityThreatDescriptions";

const PORTAL_TABS = [
  { id: "all", label: "All Portals" },
  { id: "student", label: "Student" },
  { id: "recruiter", label: "Recruiter" },
  { id: "sub_admin", label: "Sub Admin" },
  { id: "manager_portal", label: "Manager Portal" },
  { id: "premium_hr_manager_portal", label: "Premium HR Manager Portal" },
  { id: "admin", label: "Admin Portal" },
  { id: "public", label: "Public" },
];

const VIEW_TABS = [
  { id: "events", label: "Security Events" },
  { id: "incidents", label: "Incidents" },
  { id: "flagged_ips", label: "Flagged IPs" },
  { id: "analytics", label: "Analytics" },
  { id: "integrity", label: "Chain Integrity" },
];

const SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
const CATEGORIES = [
  "AUTH",
  "SESSION",
  "OTP",
  "RBAC",
  "INJECTION",
  "RATE_LIMIT",
  "PAYMENT",
  "WEBHOOK",
  "UPLOAD",
  "SSRF",
  "DATA_EXPORT",
  "INTEGRITY",
];
const INCIDENT_STATUSES = ["OPEN", "INVESTIGATING", "MITIGATED", "RESOLVED", "FALSE_POSITIVE"];
const RISK_LEVELS = ["LOW", "GUARDED", "ELEVATED", "HIGH", "CRITICAL"];

const formatDateTime = (val) => {
  if (!val) return "—";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleString();
};

const getSeverityRowAccent = (severity) => {
  switch (String(severity || "").toUpperCase()) {
    case "CRITICAL":
      return "border-l-[3px] border-l-rose-500";
    case "HIGH":
      return "border-l-[3px] border-l-orange-400";
    case "MEDIUM":
      return "border-l-[3px] border-l-amber-400";
    default:
      return "border-l-[3px] border-l-slate-200";
  }
};

const getRiskBarColor = (score) => {
  const n = Number(score) || 0;
  if (n >= 80) return "bg-rose-500";
  if (n >= 60) return "bg-orange-500";
  if (n >= 40) return "bg-amber-500";
  return "bg-emerald-500";
};

const getThreatIconTone = (severity) => {
  switch (String(severity || "").toUpperCase()) {
    case "CRITICAL":
      return "bg-rose-50 text-rose-600 border-rose-200/80";
    case "HIGH":
      return "bg-orange-50 text-orange-600 border-orange-200/80";
    case "MEDIUM":
      return "bg-amber-50 text-amber-600 border-amber-200/80";
    default:
      return "bg-slate-100 text-slate-600 border-slate-200/80";
  }
};

const getPortalPillClass = (portal) => {
  const key = String(portal || "").toLowerCase();
  if (key.includes("student")) return "bg-sky-50 text-sky-700 border-sky-200/80";
  if (key.includes("recruiter")) return "bg-indigo-50 text-indigo-700 border-indigo-200/80";
  if (key.includes("admin") || key.includes("manager")) {
    return "bg-violet-50 text-violet-700 border-violet-200/80";
  }
  return "bg-slate-100 text-slate-700 border-slate-200/80";
};

const getActorInitials = (nameOrEmail) => {
  const clean = String(nameOrEmail || "").trim();
  if (!clean) return "?";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return clean.slice(0, 2).toUpperCase();
};

const renderActorCell = (profile, fallback = "Unauthenticated") => {
  if (profile) {
    const primaryName = profile.companyName
      ? `${profile.name || profile.email} (${profile.companyName})`
      : profile.name || profile.email || profile.accountId;
    const subParts = [profile.accountId, profile.email].filter(Boolean).join(" · ");
    const initials = getActorInitials(profile.name || profile.email || profile.accountId);
    return (
      <div className="flex items-center gap-2.5 max-w-[235px]">
        <span className="w-7 h-7 rounded-full bg-slate-100 border border-slate-200/90 text-[10px] font-semibold text-slate-600 flex items-center justify-center shrink-0">
          {initials}
        </span>
        <div className="space-y-0.5 min-w-0">
          <p className="text-[12px] font-semibold text-slate-800 truncate" title={primaryName}>
            {primaryName}
          </p>
          {subParts && (
            <p className="text-[10px] font-mono text-slate-500 truncate" title={subParts}>
              {subParts}
            </p>
          )}
        </div>
      </div>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-[10px] font-mono text-slate-500 truncate max-w-[170px]" title={fallback}>
      {fallback}
    </span>
  );
};

const buildEffectiveEventFilters = (filters, view, clearedBeforeAt) => {
  if (!clearedBeforeAt) return filters;
  const clearedMs = new Date(clearedBeforeAt).getTime();
  if (Number.isNaN(clearedMs)) return filters;

  if (view === "events") {
    const activeCutoffMs = clearedMs + 1;
    const userStartMs = filters.startDate ? Date.parse(filters.startDate) : Number.NaN;
    const effectiveStartMs = !Number.isNaN(userStartMs)
      ? Math.max(userStartMs, activeCutoffMs)
      : activeCutoffMs;
    return {
      ...filters,
      startDate: new Date(effectiveStartMs).toISOString(),
    };
  }

  if (view === "cleared_logs") {
    let userEndMs = Number.NaN;
    if (filters.endDate) {
      const parsed = new Date(filters.endDate);
      if (!Number.isNaN(parsed.getTime())) {
        if (String(filters.endDate).length <= 10) {
          parsed.setUTCHours(23, 59, 59, 999);
        }
        userEndMs = parsed.getTime();
      }
    }
    const effectiveEndMs = !Number.isNaN(userEndMs)
      ? Math.min(userEndMs, clearedMs)
      : clearedMs;
    return {
      ...filters,
      endDate: new Date(effectiveEndMs).toISOString(),
    };
  }

  return filters;
};

export default function SecurityLogs({ initialView = "events" }) {
  const navigate = useContext(AdminNavigationContext);
  const [authUser, setAuthUser] = useState(() => getStoredAuthUser());

  useEffect(() => {
    const syncAuth = () => setAuthUser(getStoredAuthUser());
    window.addEventListener("hireshala:auth-verified", syncAuth);
    window.addEventListener("hireshala:auth-cleared", syncAuth);
    return () => {
      window.removeEventListener("hireshala:auth-verified", syncAuth);
      window.removeEventListener("hireshala:auth-cleared", syncAuth);
    };
  }, []);

  const canView = canCurrentUserViewModule("security_logs", authUser);
  const canEdit = canCurrentUserEditModule("security_logs", authUser);
  const canExport = canCurrentUserExportSecurityCsv(authUser);
  const isFullAdmin = isFullAdminUser(authUser);

  // Navigation / top-level filters
  const [activePortal, setActivePortal] = useState("all");
  const [activeView, setActiveView] = useState(initialView);
  const [windowHours, setWindowHours] = useState(24);
  const [showAlertsDrawer, setShowAlertsDrawer] = useState(false);
  const [clearedBeforeAt, setClearedBeforeAt] = useState(() => {
    try {
      return localStorage.getItem("hireshala_security_logs_cleared_before") || null;
    } catch {
      return null;
    }
  });

  // Stats KPI state
  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState(null);
  const [flaggedTotalCount, setFlaggedTotalCount] = useState(0);

  // Events state & filters
  const [eventsData, setEventsData] = useState({ events: [], pagination: null });
  const [eventsLoading, setEventsLoading] = useState(false);
  const [eventsError, setEventsError] = useState(null);
  const [eventFilters, setEventFilters] = useState({
    search: "",
    severity: "",
    category: "",
    ipHash: "",
    startDate: "",
    endDate: "",
    page: 1,
    limit: 20,
  });
  const [exporting, setExporting] = useState(false);

  // Incidents state & filters
  const [incidentsData, setIncidentsData] = useState({ incidents: [], pagination: null });
  const [incidentsLoading, setIncidentsLoading] = useState(false);
  const [incidentsError, setIncidentsError] = useState(null);
  const [incidentFilters, setIncidentFilters] = useState({
    search: "",
    status: "",
    severity: "",
    riskLevel: "",
    incidentSource: "",
    legalHold: "",
    startDate: "",
    endDate: "",
    page: 1,
    limit: 20,
  });

  // Flagged IPs state
  const [flaggedData, setFlaggedData] = useState({ flaggedIps: [], pagination: null });
  const [flaggedLoading, setFlaggedLoading] = useState(false);
  const [flaggedError, setFlaggedError] = useState(null);
  const [flaggedPage, setFlaggedPage] = useState(1);

  // Analytics state
  const [analyticsData, setAnalyticsData] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState(null);

  // Integrity state
  const [checkpointsData, setCheckpointsData] = useState(null);
  const [checkpointsLoading, setCheckpointsLoading] = useState(false);
  const [checkpointsError, setCheckpointsError] = useState(null);
  const [checkpointPage, setCheckpointPage] = useState(1);
  const [verificationResult, setVerificationResult] = useState(null);
  const [verifyingChain, setVerifyingChain] = useState(false);
  const [creatingCheckpoint, setCreatingCheckpoint] = useState(false);

  // Modals & investigation actions
  const [eventDetailModal, setEventDetailModal] = useState({
    open: false,
    loading: false,
    error: null,
    notFound: false,
    detail: null,
  });
  const [incidentModal, setIncidentModal] = useState({
    open: false,
    loading: false,
    error: null,
    detail: null,
  });
  const [threatInfoModal, setThreatInfoModal] = useState({
    open: false,
    eventType: null,
    category: null,
    severity: null,
    ruleId: null,
  });
  const [submittingIncidentAction, setSubmittingIncidentAction] = useState(false);
  const [assignableUsers, setAssignableUsers] = useState([]);

  const portalParam = activePortal === "all" ? undefined : activePortal;

  const loadStats = useCallback(async () => {
    if (!canView) return;
    setStatsLoading(true);
    setStatsError(null);
    const [statsRes, flaggedCountRes] = await Promise.all([
      getSecurityStats({ portal: portalParam, hours: windowHours }),
      listFlaggedIps({ portal: portalParam, hours: windowHours, page: 1, limit: 1 }),
    ]);

    if (statsRes.success) {
      setStats(statsRes.data);
    } else {
      setStatsError(statsRes.message || "Unable to load security KPI metrics.");
    }

    if (flaggedCountRes.success) {
      setFlaggedTotalCount(flaggedCountRes.data?.pagination?.totalRecords ?? 0);
    }
    setStatsLoading(false);
  }, [canView, portalParam, windowHours]);

  const loadEvents = useCallback(async () => {
    if (!canView) return;
    if (activeView === "cleared_logs" && !clearedBeforeAt) {
      setEventsData({ events: [], pagination: null });
      setEventsError(null);
      setEventsLoading(false);
      return;
    }
    setEventsLoading(true);
    setEventsError(null);
    const effectiveFilters = buildEffectiveEventFilters(
      eventFilters,
      activeView,
      clearedBeforeAt,
    );
    const res = await listSecurityEvents({
      portal: portalParam,
      ...effectiveFilters,
    });
    if (res.success) {
      setEventsData({
        events: Array.isArray(res.data?.events) ? res.data.events : [],
        pagination: res.data?.pagination || null,
      });
    } else {
      setEventsError(res.message || "Failed to load security events.");
    }
    setEventsLoading(false);
  }, [canView, portalParam, eventFilters, activeView, clearedBeforeAt]);

  const loadIncidents = useCallback(async () => {
    if (!canView) return;
    setIncidentsLoading(true);
    setIncidentsError(null);
    const res = await listSecurityIncidents({
      portal: portalParam,
      ...incidentFilters,
    });
    if (res.success) {
      setIncidentsData({
        incidents: Array.isArray(res.data?.incidents) ? res.data.incidents : [],
        pagination: res.data?.pagination || null,
      });
    } else {
      setIncidentsError(res.message || "Failed to load security incidents.");
    }
    setIncidentsLoading(false);
  }, [canView, portalParam, incidentFilters]);

  const loadFlaggedIps = useCallback(async () => {
    if (!canView) return;
    setFlaggedLoading(true);
    setFlaggedError(null);
    const res = await listFlaggedIps({
      portal: portalParam,
      hours: windowHours,
      page: flaggedPage,
      limit: 20,
    });
    if (res.success) {
      setFlaggedData({
        flaggedIps: Array.isArray(res.data?.flaggedIps) ? res.data.flaggedIps : [],
        pagination: res.data?.pagination || null,
      });
    } else {
      setFlaggedError(res.message || "Failed to load flagged IPs.");
    }
    setFlaggedLoading(false);
  }, [canView, portalParam, windowHours, flaggedPage]);

  const loadAnalytics = useCallback(async () => {
    if (!canView) return;
    setAnalyticsLoading(true);
    setAnalyticsError(null);
    const res = await getSecurityAnalytics({ portal: portalParam, hours: windowHours });
    if (res.success) {
      setAnalyticsData(res.data);
    } else {
      setAnalyticsError(res.message || "Failed to load security analytics.");
    }
    setAnalyticsLoading(false);
  }, [canView, portalParam, windowHours]);

  const loadCheckpoints = useCallback(async () => {
    if (!canView) return;
    setCheckpointsLoading(true);
    setCheckpointsError(null);
    const res = await listSecurityCheckpoints({ page: checkpointPage, limit: 20 });
    if (res.success) {
      setCheckpointsData(res.data);
    } else {
      setCheckpointsError(res.message || "Failed to load integrity checkpoints.");
    }
    setCheckpointsLoading(false);
  }, [canView, checkpointPage]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void loadStats();
    });
    return () => {
      cancelled = true;
    };
  }, [loadStats]);

  useEffect(() => {
    if (!canView) return undefined;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      if (activeView === "events" || activeView === "cleared_logs") void loadEvents();
      else if (activeView === "incidents") void loadIncidents();
      else if (activeView === "flagged_ips") void loadFlaggedIps();
      else if (activeView === "analytics") void loadAnalytics();
      else if (activeView === "integrity") void loadCheckpoints();
    });
    return () => {
      cancelled = true;
    };
  }, [
    canView,
    activeView,
    loadEvents,
    loadIncidents,
    loadFlaggedIps,
    loadAnalytics,
    loadCheckpoints,
  ]);

  // Load verified Admin / active Sub-Admin list for incident assignment dropdown
  useEffect(() => {
    if (!canEdit) return undefined;
    let cancelled = false;
    const loadAssignees = async () => {
      const list = [];
      const currentId = authUser?.id || authUser?._id;
      if (currentId) {
        const roleTag = isFullAdminUser(authUser) ? "Admin" : "Sub-Admin";
        list.push({
          id: String(currentId),
          label: `${authUser.name || authUser.fullName || authUser.email || "Current User"} (${roleTag} · Me)`,
        });
      }
      const res = await listSubAdmins({ status: true, limit: 50 });
      if (cancelled || !res.success) {
        setAssignableUsers(list);
        return;
      }
      const items = res.data?.data?.subAdmins || res.data?.subAdmins || [];
      if (Array.isArray(items)) {
        for (const item of items) {
          // `/events` & `/incidents/:id/assign` validate User._id (never SubAdminProfile._id)
          const uid =
            item.user?._id ||
            (typeof item.user === "string" ? item.user : null) ||
            item.userId ||
            null;
          if (!uid || list.some((u) => u.id === String(uid))) continue;
          const display = item.fullName || item.user?.email || item.email || String(uid);
          list.push({ id: String(uid), label: `${display} (Sub-Admin)` });
        }
      }
      setAssignableUsers(list);
    };
    void loadAssignees();
    return () => {
      cancelled = true;
    };
  }, [canEdit, authUser]);

  // Debounced refresh when live SSE alert arrives
  const sseRefreshTimerRef = useRef(null);
  const handleLiveAlert = useCallback(() => {
    if (sseRefreshTimerRef.current) return;
    sseRefreshTimerRef.current = setTimeout(() => {
      sseRefreshTimerRef.current = null;
      void loadStats();
      if (activeView === "events") void loadEvents();
      else if (activeView === "incidents") void loadIncidents();
    }, 800);
  }, [activeView, loadStats, loadEvents, loadIncidents]);

  useEffect(
    () => () => {
      if (sseRefreshTimerRef.current) clearTimeout(sseRefreshTimerRef.current);
    },
    [],
  );

  const { connectionStatus, alerts: liveAlerts, streamError } = useSecurityAlertsStream({
    enabled: canView,
    onAlert: handleLiveAlert,
  });

  const handlePortalChange = (portalId) => {
    setActivePortal(portalId);
    setEventFilters((prev) => ({ ...prev, page: 1 }));
    setIncidentFilters((prev) => ({ ...prev, page: 1 }));
    setFlaggedPage(1);
  };

  const handleOpenEventDetail = async (eventId) => {
    setEventDetailModal({ open: true, loading: true, error: null, notFound: false, detail: null });
    const res = await getSecurityEventDetail(eventId);
    if (res.success) {
      setEventDetailModal({
        open: true,
        loading: false,
        error: null,
        notFound: false,
        detail: res.data,
      });
    } else {
      setEventDetailModal({
        open: true,
        loading: false,
        error: res.message || "Failed to fetch security event detail.",
        notFound: res.error?.status === 404,
        detail: null,
      });
    }
  };

  const handleOpenIncidentDetail = async (incidentId) => {
    setEventDetailModal((prev) => ({ ...prev, open: false }));
    setIncidentModal({ open: true, loading: true, error: null, detail: null });
    const res = await getSecurityIncidentDetail(incidentId);
    if (res.success) {
      setIncidentModal({ open: true, loading: false, error: null, detail: res.data });
    } else {
      setIncidentModal({
        open: true,
        loading: false,
        error: res.message || "Failed to fetch security incident.",
        detail: null,
      });
    }
  };

  const refreshAfterIncidentChange = async (incidentId) => {
    const [detailRes] = await Promise.all([
      getSecurityIncidentDetail(incidentId),
      loadIncidents(),
      loadStats(),
    ]);
    if (detailRes.success) {
      setIncidentModal((prev) => ({ ...prev, detail: detailRes.data }));
    }
  };

  const handleUpdateIncidentStatus = async (incidentId, payload) => {
    setSubmittingIncidentAction(true);
    const res = await updateSecurityIncidentStatus(incidentId, payload);
    setSubmittingIncidentAction(false);
    if (!res.success) {
      toast.error(res.message || "Unable to update incident status.");
      return false;
    }
    toast.success("Incident status updated.");
    await refreshAfterIncidentChange(incidentId);
    return true;
  };

  const handleAssignIncident = async (incidentId, payload) => {
    setSubmittingIncidentAction(true);
    const res = await assignSecurityIncident(incidentId, payload);
    setSubmittingIncidentAction(false);
    if (!res.success) {
      toast.error(res.message || "Unable to assign incident.");
      return false;
    }
    toast.success("Incident assignment updated.");
    await refreshAfterIncidentChange(incidentId);
    return true;
  };

  const handleToggleLegalHold = async (incidentId, payload) => {
    setSubmittingIncidentAction(true);
    const res = await updateSecurityIncidentLegalHold(incidentId, payload);
    setSubmittingIncidentAction(false);
    if (!res.success) {
      toast.error(res.message || "Unable to update legal hold.");
      return false;
    }
    toast.success("Legal hold updated.");
    await refreshAfterIncidentChange(incidentId);
    return true;
  };

  const handleAddIncidentNote = async (incidentId, payload) => {
    setSubmittingIncidentAction(true);
    const res = await addSecurityIncidentNote(incidentId, payload);
    setSubmittingIncidentAction(false);
    if (!res.success) {
      toast.error(res.message || "Unable to add investigation note.");
      return false;
    }
    toast.success("Investigation note recorded.");
    await refreshAfterIncidentChange(incidentId);
    return true;
  };

  const handleExportCsv = async () => {
    if (!canExport || exporting) return;
    setExporting(true);
    const effectiveFilters = buildEffectiveEventFilters(
      eventFilters,
      activeView,
      clearedBeforeAt,
    );
    const res = await exportSecurityEventsBlob({
      portal: portalParam,
      search: effectiveFilters.search,
      severity: effectiveFilters.severity,
      category: effectiveFilters.category,
      ipHash: effectiveFilters.ipHash,
      startDate: effectiveFilters.startDate,
      endDate: effectiveFilters.endDate,
      limit: 500,
      format: "csv",
    });
    setExporting(false);

    if (!res.success) {
      toast.error(res.message || "CSV export failed.");
      return;
    }

    const blob = res.data?.blob;
    if (blob && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.data.filename || "security-events.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Security events CSV downloaded.");
    }
  };

  const backToActiveSecurityLogs = () => {
    setEventFilters((prev) => ({ ...prev, page: 1 }));
    if (navigate) {
      navigate("/admin/security-logs");
    } else {
      setActiveView("events");
    }
  };

  const handleDownloadJson = () => {
    const list = eventsData.events || [];
    const payload = {
      exportedAt: new Date().toISOString(),
      view: activeView,
      portal: activePortal,
      count: list.length,
      events: list,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const prefix = activeView === "cleared_logs" ? "cleared-security-events" : "security-events";
      a.download = `${prefix}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`Downloaded ${list.length} security log(s) as JSON.`);
    }
  };

  const handleClearLogsView = () => {
    const nowIso = new Date().toISOString();
    try {
      localStorage.setItem("hireshala_security_logs_cleared_before", nowIso);
    } catch {
      // Ignore storage quota/privacy mode errors
    }
    setClearedBeforeAt(nowIso);
    setEventFilters((prev) => ({ ...prev, page: 1 }));
    toast.success("Older logs moved to Cleared Logs (immutable audit trail preserved).");
  };

  const handleRestoreLogsView = () => {
    try {
      localStorage.removeItem("hireshala_security_logs_cleared_before");
    } catch {
      // Ignore storage errors
    }
    setClearedBeforeAt(null);
    setEventFilters((prev) => ({ ...prev, page: 1 }));
    toast.success("Restored full security log history.");
    if (activeView === "cleared_logs") {
      backToActiveSecurityLogs();
    }
  };

  const handleVerifyChain = async (payload) => {
    setVerifyingChain(true);
    const res = await verifySecurityChain(payload);
    setVerifyingChain(false);
    if (!res.success) {
      toast.error(res.message || "Chain verification failed.");
      return;
    }
    setVerificationResult(res.data);
  };

  const handleCreateCheckpoint = async (payload) => {
    if (!isFullAdmin) return;
    setCreatingCheckpoint(true);
    const res = await createSecurityCheckpoint(payload);
    setCreatingCheckpoint(false);
    if (!res.success) {
      toast.error(res.message || "Failed to create signed checkpoint.");
      return;
    }
    toast.success("Signed security checkpoint created.");
    await loadCheckpoints();
  };

  const currentPortalTab = useMemo(
    () => PORTAL_TABS.find((t) => t.id === activePortal) || PORTAL_TABS[0],
    [activePortal],
  );

  const portalHeading =
    activePortal === "all"
      ? "Security Monitoring Overview"
      : `${currentPortalTab.label} Security Logs`;

  const kpiStats = useMemo(() => {
    if (!stats) return [];
    const openInc = Number(stats.incidents?.openCount || 0);
    const invInc = Number(stats.incidents?.investigatingCount || 0);
    return [
      {
        id: "total-events",
        title: "Total Security Events",
        value: Number(stats.events?.total || 0),
        subtext: `Last ${stats.windowHours || windowHours}h window`,
        tone: "primary",
        icon: Activity,
      },
      {
        id: "critical-threats",
        title: "Critical Threats",
        value: Number(stats.events?.bySeverity?.CRITICAL || 0),
        subtext: "Immediate triage required",
        tone: "danger",
        icon: ShieldAlert,
      },
      {
        id: "high-threats",
        title: "High-Severity Threats",
        value: Number(stats.events?.bySeverity?.HIGH || 0),
        subtext: "Elevated security signals",
        tone: "warning",
        icon: AlertTriangle,
      },
      {
        id: "active-incidents",
        title: "Open Incidents",
        value: openInc + invInc,
        subtext: `${Number(stats.incidents?.activeHighRiskCount || 0)} High/Critical risk`,
        tone: "indigo",
        icon: Lock,
      },
      {
        id: "flagged-ips",
        title: "Flagged IP Hashes",
        value: Number(flaggedTotalCount || 0),
        subtext: "Privacy-safe keyed hashes",
        tone: "slate",
        icon: ShieldCheck,
      },
    ];
  }, [stats, flaggedTotalCount, windowHours]);

  const eventColumns = useMemo(
    () => [
      {
        key: "occurredAt",
        label: "Time & ID",
        cellClassName: "py-3.5 px-4 align-middle whitespace-nowrap",
        render: (row) => (
          <div className="space-y-1">
            <p className="text-[12px] font-semibold text-slate-800 tabular-nums">
              {formatDateTime(row.occurredAt)}
            </p>
            <span
              className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 font-mono text-[10px] border border-slate-200/70"
              title={row.eventId}
            >
              #{String(row.eventId || "").slice(0, 10)}
            </span>
          </div>
        ),
      },
      {
        key: "eventType",
        label: "Threat / Activity",
        cellClassName: "py-3.5 px-4 align-middle",
        render: (row) => {
          const info = getThreatExplanation(row.eventType, row.category);
          return (
            <div className="flex items-start gap-2.5 max-w-[340px]">
              <span
                className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${getThreatIconTone(
                  row.severity,
                )}`}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
              </span>
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <p
                    className="text-[12.5px] font-semibold text-slate-900 group-hover:text-[#005DF6] transition-colors truncate"
                    title={info.title}
                  >
                    {info.title}
                  </p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setThreatInfoModal({
                        open: true,
                        eventType: row.eventType,
                        category: row.category,
                        severity: row.severity,
                        ruleId: row.evidence?.ruleId || null,
                      });
                    }}
                    aria-label={`Explain ${row.eventType}`}
                    title={info.meaning}
                    className="shrink-0 p-0.5 rounded-full text-slate-400 hover:text-[#005DF6] hover:bg-blue-50 transition cursor-pointer"
                  >
                    <Info className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p
                  className="text-[11.5px] text-slate-600 leading-snug line-clamp-2 whitespace-normal"
                  title={info.meaning}
                >
                  {info.shortMeaning || info.meaning}
                </p>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="shrink-0 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">
                    {getCategoryLabel(row.category)}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400 truncate" title={row.eventType}>
                    {row.eventType}
                  </span>
                </div>
              </div>
            </div>
          );
        },
      },
      {
        key: "severity",
        label: "Severity & Risk",
        cellClassName: "py-3.5 px-4 align-middle whitespace-nowrap",
        render: (row) => {
          const score = Math.min(100, Math.max(0, Number(row.riskScore ?? 0)));
          return (
            <div className="space-y-1.5">
              <SeverityBadge value={row.severity} />
              <div className="flex items-center gap-2">
                <div className="w-16 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${getRiskBarColor(score)}`}
                    style={{ width: `${score}%` }}
                  />
                </div>
                <span className="text-[10.5px] text-slate-600 font-semibold tabular-nums">
                  {score}/100
                </span>
              </div>
            </div>
          );
        },
      },
      {
        key: "portal",
        label: "Portal & Network",
        cellClassName: "py-3.5 px-4 align-middle whitespace-nowrap",
        render: (row) => (
          <div className="space-y-1">
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium capitalize ${getPortalPillClass(
                row.actor?.portal,
              )}`}
            >
              {String(row.actor?.portal || "—").replaceAll("_", " ")}
            </span>
            <p
              className="font-mono text-[10px] text-slate-400"
              title={row.request?.ipHash || ""}
            >
              {row.request?.ipHash ? `IP ${String(row.request.ipHash).slice(0, 8)}…` : "—"}
            </p>
          </div>
        ),
      },
      {
        key: "actor",
        label: "Account / Actor",
        cellClassName: "py-3.5 px-4 align-middle",
        render: (row) =>
          renderActorCell(
            row.actorProfile,
            row.actor?.emailMasked || row.actor?.accountRef || "Unauthenticated",
          ),
      },
      {
        key: "actions",
        label: "Action",
        stickyRight: true,
        render: (row) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void handleOpenEventDetail(row.eventId);
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#005DF6]/25 bg-[#EFF6FF]/80 text-[#005DF6] group-hover:bg-[#005DF6] group-hover:text-white group-hover:border-[#005DF6] transition-all cursor-pointer whitespace-nowrap"
          >
            <span>Inspect</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        ),
      },
    ],
    [],
  );

  const incidentColumns = useMemo(
    () => [
      {
        key: "title",
        label: "Incident",
        cellClassName: "py-3.5 px-4 align-middle",
        render: (row) => {
          const info = getThreatExplanation(row.eventType, row.category);
          return (
            <div className="space-y-1 max-w-xs">
              <div className="flex items-start gap-1.5">
                <p
                  className="text-[12.5px] font-semibold text-slate-900 group-hover:text-[#005DF6] transition-colors truncate"
                  title={row.title}
                >
                  {row.title}
                </p>
                {row.eventType && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setThreatInfoModal({
                        open: true,
                        eventType: row.eventType,
                        category: row.category,
                        severity: row.severity,
                        ruleId: null,
                      });
                    }}
                    aria-label={`Explain ${row.eventType}`}
                    title={info.meaning}
                    className="mt-0.5 shrink-0 p-0.5 rounded-full text-slate-400 hover:text-[#005DF6] hover:bg-blue-50 transition cursor-pointer"
                  >
                    <Info className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">
                  {getCategoryLabel(row.category)}
                </span>
                <span className="text-[10px] text-slate-400">
                  {row.incidentSource === "RISK_ESCALATION"
                    ? "Combined Risk Alert"
                    : "Rule Threshold Alert"}
                </span>
              </div>
            </div>
          );
        },
      },
      {
        key: "severity",
        label: "Severity",
        cellClassName: "py-3.5 px-4 align-middle whitespace-nowrap",
        render: (row) => <SeverityBadge value={row.severity} />,
      },
      {
        key: "status",
        label: "Status",
        cellClassName: "py-3.5 px-4 align-middle whitespace-nowrap",
        render: (row) => <SeverityBadge value={row.status} />,
      },
      {
        key: "riskLevel",
        label: "Risk Level",
        cellClassName: "py-3.5 px-4 align-middle whitespace-nowrap",
        render: (row) => {
          const score = Math.min(100, Math.max(0, Number(row.currentRiskScore ?? 0)));
          return (
            <div className="space-y-1">
              <div className="flex items-center gap-1.5">
                <SeverityBadge value={row.riskLevel || "LOW"} />
                <span className="text-[11px] font-semibold text-slate-700 tabular-nums">
                  {score}
                </span>
              </div>
              <div className="w-16 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full ${getRiskBarColor(score)}`}
                  style={{ width: `${score}%` }}
                />
              </div>
            </div>
          );
        },
      },
      {
        key: "portal",
        label: "Portal",
        cellClassName: "py-3.5 px-4 align-middle whitespace-nowrap",
        render: (row) => (
          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100/90 border border-slate-200/80 text-[11px] font-medium text-slate-700 capitalize">
            {String(row.portal || "—").replaceAll("_", " ")}
          </span>
        ),
      },
      {
        key: "actor",
        label: "Account / Actor",
        cellClassName: "py-3.5 px-4 align-middle",
        render: (row) =>
          renderActorCell(
            row.actorProfile,
            row.primaryIpHash ? `IP ${String(row.primaryIpHash).slice(0, 12)}…` : "Scope-based",
          ),
      },
      {
        key: "legalHold",
        label: "Hold",
        cellClassName: "py-3.5 px-4 align-middle whitespace-nowrap",
        render: (row) =>
          row.legalHold ? (
            <SeverityBadge value="CRITICAL" label="Hold" />
          ) : (
            <span className="text-[11px] text-slate-400">None</span>
          ),
      },
      {
        key: "lastSeenAt",
        label: "Last Seen",
        cellClassName: "py-3.5 px-4 align-middle whitespace-nowrap",
        render: (row) => (
          <span className="text-[11.5px] font-medium text-slate-600 tabular-nums">
            {formatDateTime(row.lastSeenAt)}
          </span>
        ),
      },
      {
        key: "actions",
        label: "Action",
        stickyRight: true,
        render: (row) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void handleOpenIncidentDetail(row._id);
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#005DF6]/25 bg-[#EFF6FF]/80 text-[#005DF6] group-hover:bg-[#005DF6] group-hover:text-white group-hover:border-[#005DF6] transition-all cursor-pointer whitespace-nowrap"
          >
            <span>Investigate</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        ),
      },
    ],
    [],
  );

  if (!canView) {
    return (
      <div className="w-full min-h-screen pb-12 font-['Inter',sans-serif]">
        <div className="max-w-3xl mx-auto mt-10 rounded-2xl border border-rose-200 bg-white p-8 text-center space-y-3">
          <div className="mx-auto w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-semibold text-slate-800">
            Access Restricted
          </h1>
          <p className="text-sm text-slate-500">
            Your account does not hold the required Audit Logs view permission to inspect Security Monitoring telemetry.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen pb-12 font-['Inter',sans-serif]">
      <div className="max-w-7xl mx-auto space-y-5">
        <AdminPageHeader
          icon={activeView === "cleared_logs" ? Archive : ShieldCheck}
          title={
            activeView === "cleared_logs"
              ? "Cleared Security Logs Archive"
              : "Security Logs & Threat Monitoring"
          }
          subtitle={
            activeView === "cleared_logs"
              ? "Access historical logs moved out of the active Security Events view. Immutable hash-chained records remain intact."
              : "Monitor immutable hash-chained security events, risk-scored incidents, flagged IPs, and real-time alerts."
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {activeView === "cleared_logs" ? (
                <>
                  <button
                    type="button"
                    onClick={backToActiveSecurityLogs}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 text-[#005DF6]" />
                    Back to Security Logs
                  </button>
                  {clearedBeforeAt && (
                    <button
                      type="button"
                      onClick={handleRestoreLogsView}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restore All Logs
                    </button>
                  )}
                </>
              ) : (
                <span
                  aria-label="Live alert stream status"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border ${
                    connectionStatus === "connected"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : connectionStatus === "reconnecting" || connectionStatus === "connecting"
                        ? "bg-amber-50 text-amber-700 border-amber-200"
                        : "bg-slate-100 text-slate-600 border-slate-200"
                  }`}
                >
                  <Radio className="w-3.5 h-3.5" />
                  {connectionStatus === "connected"
                    ? "SSE Connected"
                    : connectionStatus === "reconnecting"
                      ? "SSE Reconnecting"
                      : connectionStatus === "connecting"
                        ? "SSE Connecting"
                        : "SSE Offline"}
                </span>
              )}

              <button
                type="button"
                onClick={() =>
                  setThreatInfoModal({
                    open: true,
                    eventType: null,
                    category: null,
                    severity: null,
                    ruleId: null,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5 text-[#005DF6]" />
                Threat Guide
              </button>

              {activeView !== "cleared_logs" && (
                <button
                  type="button"
                  onClick={() => setShowAlertsDrawer((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5 text-[#005DF6]" />
                  Live Alerts ({liveAlerts.length})
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  void loadStats();
                  if (activeView === "events" || activeView === "cleared_logs") void loadEvents();
                  else if (activeView === "incidents") void loadIncidents();
                  else if (activeView === "flagged_ips") void loadFlaggedIps();
                  else if (activeView === "analytics") void loadAnalytics();
                  else if (activeView === "integrity") void loadCheckpoints();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#005DF6] text-white hover:bg-blue-700 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </button>
            </div>
          }
        />

        {streamError && (
          <div
            role="status"
            className="px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center justify-between"
          >
            <span>{streamError}</span>
          </div>
        )}

        {/* Live SSE Alerts Panel */}
        {showAlertsDrawer && (
          <section
            aria-label="Real-time security alerts"
            className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-3 shadow-2xs"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-800">
                Real-Time Security Alerts
              </h2>
              <button
                type="button"
                onClick={() => setShowAlertsDrawer(false)}
                className="text-xs text-slate-500 hover:text-slate-700 cursor-pointer"
              >
                Hide
              </button>
            </div>
            {liveAlerts.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">
                No recent real-time alerts received yet.
              </p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {liveAlerts.map((alert) => (
                  <div
                    key={alert.alertId}
                    className="p-3 rounded-xl border border-slate-200/70 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <SeverityBadge value={alert.severity} />
                        <span className="font-semibold text-slate-800">{alert.title}</span>
                      </div>
                      <p className="text-slate-600">{alert.summary}</p>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {formatDateTime(alert.occurredAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* KPI Cards */}
        {statsError ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 flex items-center justify-between gap-4 text-xs text-rose-700">
            <span>{statsError}</span>
            <button
              type="button"
              onClick={loadStats}
              className="px-3 py-1 rounded-lg bg-white border border-rose-200 font-medium cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : statsLoading && !stats ? (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5" aria-busy="true">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-24 rounded-2xl border border-slate-200/80 bg-white animate-pulse"
              />
            ))}
          </div>
        ) : (
          <AdminStatsGrid stats={kpiStats} columns="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5" />
        )}

        {/* Portal Filter, View Switcher & Stats Window */}
        <div className="bg-white rounded-xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-3.5">
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-semibold text-slate-900">
                {activeView === "cleared_logs"
                  ? "Cleared Logs Archive"
                  : portalHeading}
              </h2>
              {activeView === "events" && eventsData.pagination && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#EFF6FF] border border-[#BFDBFE]/80 text-[#1D4ED8] text-[11px] font-semibold tabular-nums">
                  {eventsData.pagination.totalRecords} records
                </span>
              )}
              {activeView === "cleared_logs" && clearedBeforeAt && eventsData.pagination && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200/80 text-amber-800 text-[11px] font-semibold tabular-nums">
                  {eventsData.pagination.totalRecords} cleared
                </span>
              )}
              {activeView === "incidents" && incidentsData.pagination && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#EFF6FF] border border-[#BFDBFE]/80 text-[#1D4ED8] text-[11px] font-semibold tabular-nums">
                  {incidentsData.pagination.totalRecords} incidents
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label htmlFor="sec-portal-filter" className="text-[11px] font-medium text-slate-500">
                  Portal:
                </label>
                <select
                  id="sec-portal-filter"
                  aria-label="Filter by portal"
                  value={activePortal}
                  onChange={(e) => handlePortalChange(e.target.value)}
                  className="h-8 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-white focus:bg-white focus:border-[#005DF6] focus:outline-none px-2.5 text-xs font-medium text-slate-700 transition cursor-pointer"
                >
                  {PORTAL_TABS.map((tab) => (
                    <option key={tab.id} value={tab.id}>
                      {tab.label}
                    </option>
                  ))}
                </select>
              </div>

              {activeView !== "cleared_logs" && (
                <div className="flex items-center gap-2">
                  <label htmlFor="sec-window-hours" className="text-[11px] font-medium text-slate-500">
                    Stats Window:
                  </label>
                  <select
                    id="sec-window-hours"
                    value={windowHours}
                    onChange={(e) => setWindowHours(Number(e.target.value))}
                    className="h-8 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-white focus:bg-white focus:border-[#005DF6] focus:outline-none px-2.5 text-xs font-medium text-slate-700 transition cursor-pointer"
                  >
                    <option value={24}>24 Hours</option>
                    <option value={72}>3 Days</option>
                    <option value={168}>7 Days</option>
                    <option value={720}>30 Days</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {activeView === "cleared_logs" ? (
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <Archive className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  {clearedBeforeAt
                    ? `Showing logs recorded on or before ${formatDateTime(clearedBeforeAt)}`
                    : "No cleared log cutoff active."}
                </span>
              </div>
            ) : (
              <AdminFilterTabs
                tabs={VIEW_TABS}
                activeTab={activeView}
                onTabChange={setActiveView}
              />
            )}
            {(activeView === "events" || (activeView === "cleared_logs" && clearedBeforeAt)) && (
              <div className="flex flex-wrap items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  disabled={(eventsData.events || []).length === 0}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50 transition cursor-pointer shrink-0"
                >
                  <FileJson className="w-3.5 h-3.5 text-[#005DF6]" />
                  Download JSON
                </button>
                {canExport && (
                  <button
                    type="button"
                    disabled={exporting}
                    onClick={() => {
                      void handleExportCsv();
                    }}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 transition cursor-pointer shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {exporting ? "Exporting..." : "Export CSV"}
                  </button>
                )}
                {activeView === "events" && (
                  <button
                    type="button"
                    onClick={handleClearLogsView}
                    title="Move older logs to the separate Cleared Logs page (immutable DB audit trail remains intact)"
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-rose-200 bg-rose-50/80 text-rose-700 text-xs font-semibold hover:bg-rose-100 transition cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear All Logs
                  </button>
                )}
              </div>
            )}
          </div>

          {/* VIEW 1 & CLEARED ARCHIVE: SECURITY EVENTS */}
          {activeView === "cleared_logs" && !clearedBeforeAt && (
            <div className="py-14 px-6 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 space-y-3">
              <div className="mx-auto w-11 h-11 rounded-xl bg-white border border-slate-200 text-slate-500 flex items-center justify-center">
                <Archive className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-800">
                  No Cleared Logs Yet
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  When you click <strong>Clear All Logs</strong> in Security Events, older logs move here so you can browse, inspect, or export them separately without affecting the active view.
                </p>
              </div>
              <button
                type="button"
                onClick={backToActiveSecurityLogs}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#005DF6] text-white text-xs font-semibold hover:bg-blue-700 transition cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Go to Active Security Logs
              </button>
            </div>
          )}

          {(activeView === "events" || (activeView === "cleared_logs" && Boolean(clearedBeforeAt))) && (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-[220px] flex-1">
                  <AdminSearchBar
                    value={eventFilters.search}
                    onChange={(val) =>
                      setEventFilters((prev) => ({ ...prev, search: val, page: 1 }))
                    }
                    placeholder="Search name, email, ID, eventId, ruleId, path..."
                  />
                </div>

                <select
                  aria-label="Filter events by severity"
                  value={eventFilters.severity}
                  onChange={(e) =>
                    setEventFilters((prev) => ({ ...prev, severity: e.target.value, page: 1 }))
                  }
                  className="h-9 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-white focus:bg-white focus:border-[#005DF6] focus:outline-none px-2.5 text-xs font-medium text-slate-700 transition cursor-pointer"
                >
                  <option value="">All Severities</option>
                  {SEVERITIES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter events by category"
                  value={eventFilters.category}
                  onChange={(e) =>
                    setEventFilters((prev) => ({ ...prev, category: e.target.value, page: 1 }))
                  }
                  className="h-9 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-white focus:bg-white focus:border-[#005DF6] focus:outline-none px-2.5 text-xs font-medium text-slate-700 transition cursor-pointer"
                >
                  <option value="">All Threat Types</option>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {getCategoryLabel(c)} ({c})
                    </option>
                  ))}
                </select>

                <input
                  type="date"
                  aria-label="Events start date"
                  value={eventFilters.startDate}
                  onChange={(e) =>
                    setEventFilters((prev) => ({ ...prev, startDate: e.target.value, page: 1 }))
                  }
                  className="h-9 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-white focus:bg-white focus:border-[#005DF6] focus:outline-none px-2.5 text-xs text-slate-700 transition"
                />
                <input
                  type="date"
                  aria-label="Events end date"
                  value={eventFilters.endDate}
                  onChange={(e) =>
                    setEventFilters((prev) => ({ ...prev, endDate: e.target.value, page: 1 }))
                  }
                  className="h-9 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-white focus:bg-white focus:border-[#005DF6] focus:outline-none px-2.5 text-xs text-slate-700 transition"
                />

                <button
                  type="button"
                  onClick={() =>
                    setEventFilters({
                      search: "",
                      severity: "",
                      category: "",
                      ipHash: "",
                      startDate: "",
                      endDate: "",
                      page: 1,
                      limit: 20,
                    })
                  }
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-800 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Clear
                </button>
              </div>

              {eventFilters.ipHash && (
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-xs text-blue-800">
                  <span>Filtered IP Hash: {eventFilters.ipHash.slice(0, 16)}…</span>
                  <button
                    type="button"
                    onClick={() =>
                      setEventFilters((prev) => ({ ...prev, ipHash: "", page: 1 }))
                    }
                    className="font-semibold hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-50/80 border border-slate-200/80 text-[11px] text-slate-600">
                <span className="font-semibold text-slate-700 mr-1">Severity Guide:</span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white border border-rose-200/80 text-rose-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                  <strong>CRITICAL</strong> Act immediately
                </span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white border border-orange-200/80 text-orange-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
                  <strong>HIGH</strong> Investigate soon
                </span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white border border-amber-200/80 text-amber-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                  <strong>MEDIUM</strong> Suspicious
                </span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-600">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                  <strong>LOW</strong> Informational
                </span>
                <span className="ml-auto text-slate-500">
                  Tip: Click any <Info className="w-3 h-3 inline text-[#005DF6]" /> icon for a simple explanation
                </span>
              </div>

              {eventsError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {eventsError}
                </div>
              )}

              <AdminDataTable
                variant="card"
                scrollContainerClassName="overflow-x-auto light-scrollbar"
                theadRowClassName="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider select-none"
                columns={eventColumns}
                data={eventsData.events}
                rowKey={(row) => row.eventId || row._id}
                onRowClick={(row) => {
                  void handleOpenEventDetail(row.eventId);
                }}
                rowClassName={(row, idx) =>
                  `${getSeverityRowAccent(row.severity)} ${
                    idx % 2 === 1 ? "bg-slate-50/40" : "bg-white"
                  } hover:bg-[#EFF6FF]/60 transition-colors cursor-pointer group`
                }
                isLoading={eventsLoading}
                loadingText="Loading immutable security events..."
                emptyText="No security events match the selected filters."
                paginationProps={
                  eventsData.pagination
                    ? {
                        currentPage: eventsData.pagination.currentPage,
                        totalPages: eventsData.pagination.totalPages,
                        totalItems: eventsData.pagination.totalRecords,
                        rowsPerPage: eventsData.pagination.limit,
                        pageSizeOptions: [10, 20, 50, 100],
                        itemLabel: "events",
                        onPageChange: (nextPage) =>
                          setEventFilters((prev) => ({ ...prev, page: nextPage })),
                        onRowsPerPageChange: (nextSize) =>
                          setEventFilters((prev) => ({ ...prev, limit: nextSize, page: 1 })),
                      }
                    : null
                }
              />
            </div>
          )}

          {/* VIEW 2: INCIDENTS */}
          {activeView === "incidents" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="min-w-[200px] flex-1">
                  <AdminSearchBar
                    value={incidentFilters.search}
                    onChange={(val) =>
                      setIncidentFilters((prev) => ({ ...prev, search: val, page: 1 }))
                    }
                    placeholder="Search name, email, ID, title, signals..."
                  />
                </div>

                <select
                  aria-label="Filter incidents by status"
                  value={incidentFilters.status}
                  onChange={(e) =>
                    setIncidentFilters((prev) => ({ ...prev, status: e.target.value, page: 1 }))
                  }
                  className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-700"
                >
                  <option value="">All Statuses</option>
                  {INCIDENT_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter incidents by risk level"
                  value={incidentFilters.riskLevel}
                  onChange={(e) =>
                    setIncidentFilters((prev) => ({
                      ...prev,
                      riskLevel: e.target.value,
                      page: 1,
                    }))
                  }
                  className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-700"
                >
                  <option value="">All Risk Levels</option>
                  {RISK_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter incidents by legal hold"
                  value={incidentFilters.legalHold}
                  onChange={(e) =>
                    setIncidentFilters((prev) => ({
                      ...prev,
                      legalHold: e.target.value,
                      page: 1,
                    }))
                  }
                  className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-700"
                >
                  <option value="">All Legal Holds</option>
                  <option value="true">Legal Hold Active</option>
                  <option value="false">No Legal Hold</option>
                </select>

                <button
                  type="button"
                  onClick={() =>
                    setIncidentFilters({
                      search: "",
                      status: "",
                      severity: "",
                      riskLevel: "",
                      incidentSource: "",
                      legalHold: "",
                      startDate: "",
                      endDate: "",
                      page: 1,
                      limit: 20,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Clear
                </button>
              </div>

              {incidentsError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {incidentsError}
                </div>
              )}

              <AdminDataTable
                variant="card"
                scrollContainerClassName="overflow-x-auto light-scrollbar"
                theadRowClassName="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider select-none"
                columns={incidentColumns}
                data={incidentsData.incidents}
                rowKey={(row) => row._id || row.dedupKey}
                onRowClick={(row) => {
                  void handleOpenIncidentDetail(row._id);
                }}
                rowClassName={(row, idx) =>
                  `${getSeverityRowAccent(row.severity)} ${
                    idx % 2 === 1 ? "bg-slate-50/40" : "bg-white"
                  } hover:bg-[#EFF6FF]/60 transition-colors cursor-pointer group`
                }
                isLoading={incidentsLoading}
                loadingText="Loading security incidents..."
                emptyText="No security incidents match the selected filters."
                paginationProps={
                  incidentsData.pagination
                    ? {
                        currentPage: incidentsData.pagination.currentPage,
                        totalPages: incidentsData.pagination.totalPages,
                        totalItems: incidentsData.pagination.totalRecords,
                        rowsPerPage: incidentsData.pagination.limit,
                        pageSizeOptions: [10, 20, 50, 100],
                        itemLabel: "incidents",
                        onPageChange: (nextPage) =>
                          setIncidentFilters((prev) => ({ ...prev, page: nextPage })),
                        onRowsPerPageChange: (nextSize) =>
                          setIncidentFilters((prev) => ({ ...prev, limit: nextSize, page: 1 })),
                      }
                    : null
                }
              />
            </div>
          )}

          {/* VIEW 3: FLAGGED IPS */}
          {activeView === "flagged_ips" && (
            <FlaggedIpsSection
              flaggedIps={flaggedData.flaggedIps}
              pagination={flaggedData.pagination}
              loading={flaggedLoading}
              error={flaggedError}
              onPageChange={setFlaggedPage}
              onFilterByIpHash={(ipHash) => {
                setEventFilters((prev) => ({ ...prev, ipHash, page: 1 }));
                setActiveView("events");
              }}
            />
          )}

          {/* VIEW 4: ANALYTICS */}
          {activeView === "analytics" && (
            <SecurityAnalyticsSection
              analytics={analyticsData}
              stats={stats}
              loading={analyticsLoading}
              error={analyticsError}
              onRetry={loadAnalytics}
            />
          )}

          {/* VIEW 5: INTEGRITY */}
          {activeView === "integrity" && (
            <IntegritySection
              checkpointsData={checkpointsData}
              loading={checkpointsLoading}
              error={checkpointsError}
              verificationResult={verificationResult}
              verifying={verifyingChain}
              creatingCheckpoint={creatingCheckpoint}
              isFullAdmin={isFullAdmin}
              onVerifyChain={handleVerifyChain}
              onCreateCheckpoint={handleCreateCheckpoint}
              onPageChange={setCheckpointPage}
            />
          )}
        </div>
      </div>

      {/* Immutable Event Detail Modal */}
      <EventDetailModal
        key={eventDetailModal.detail?.event?.eventId || (eventDetailModal.open ? "evt-open" : "evt-closed")}
        isOpen={eventDetailModal.open}
        onClose={() =>
          setEventDetailModal({
            open: false,
            loading: false,
            error: null,
            notFound: false,
            detail: null,
          })
        }
        detail={eventDetailModal.detail}
        loading={eventDetailModal.loading}
        error={eventDetailModal.error}
        notFound={eventDetailModal.notFound}
        onOpenIncident={handleOpenIncidentDetail}
      />

      {/* Mutable Incident Investigation Workbench Modal */}
      <IncidentDetailModal
        key={incidentModal.detail?.incident?._id || (incidentModal.open ? "inc-open" : "inc-closed")}
        isOpen={incidentModal.open}
        onClose={() =>
          setIncidentModal({ open: false, loading: false, error: null, detail: null })
        }
        detail={incidentModal.detail}
        loading={incidentModal.loading}
        error={incidentModal.error}
        canEdit={canEdit}
        assignableUsers={assignableUsers}
        submittingAction={submittingIncidentAction}
        onUpdateStatus={handleUpdateIncidentStatus}
        onAssign={handleAssignIncident}
        onToggleLegalHold={handleToggleLegalHold}
        onAddNote={handleAddIncidentNote}
      />
      {/* Threat Explanation / Glossary Modal */}
      <ThreatInfoModal
        isOpen={threatInfoModal.open}
        onClose={() =>
          setThreatInfoModal({
            open: false,
            eventType: null,
            category: null,
            severity: null,
            ruleId: null,
          })
        }
        eventType={threatInfoModal.eventType}
        category={threatInfoModal.category}
        severity={threatInfoModal.severity}
        ruleId={threatInfoModal.ruleId}
      />
    </div>
  );
}
