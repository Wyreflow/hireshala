import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const mockApi = vi.hoisted(() => ({
  getSecurityStats: vi.fn(),
  listSecurityEvents: vi.fn(),
  getSecurityEventDetail: vi.fn(),
  exportSecurityEventsBlob: vi.fn(),
  listSecurityIncidents: vi.fn(),
  getSecurityIncidentDetail: vi.fn(),
  updateSecurityIncidentStatus: vi.fn(),
  assignSecurityIncident: vi.fn(),
  updateSecurityIncidentLegalHold: vi.fn(),
  addSecurityIncidentNote: vi.fn(),
  getSecurityAnalytics: vi.fn(),
  listFlaggedIps: vi.fn(),
  listSecurityCheckpoints: vi.fn(),
  verifySecurityChain: vi.fn(),
  createSecurityCheckpoint: vi.fn(),
  getRecentSecurityAlerts: vi.fn(),
  listSubAdmins: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastWarn: vi.fn(),
}));

const authState = vi.hoisted(() => ({
  user: null,
}));

vi.mock("react-hot-toast", () => {
  const fn = Object.assign((msg, opts) => mockApi.toastWarn(msg, opts), {
    success: (msg, opts) => mockApi.toastSuccess(msg, opts),
    error: (msg, opts) => mockApi.toastError(msg, opts),
  });
  return { default: fn };
});

vi.mock("../../../services/admin/securityMonitoringService", () => ({
  getSecurityStats: mockApi.getSecurityStats,
  listSecurityEvents: mockApi.listSecurityEvents,
  getSecurityEventDetail: mockApi.getSecurityEventDetail,
  exportSecurityEventsBlob: mockApi.exportSecurityEventsBlob,
  listSecurityIncidents: mockApi.listSecurityIncidents,
  getSecurityIncidentDetail: mockApi.getSecurityIncidentDetail,
  updateSecurityIncidentStatus: mockApi.updateSecurityIncidentStatus,
  assignSecurityIncident: mockApi.assignSecurityIncident,
  updateSecurityIncidentLegalHold: mockApi.updateSecurityIncidentLegalHold,
  addSecurityIncidentNote: mockApi.addSecurityIncidentNote,
  getSecurityAnalytics: mockApi.getSecurityAnalytics,
  listFlaggedIps: mockApi.listFlaggedIps,
  listSecurityCheckpoints: mockApi.listSecurityCheckpoints,
  verifySecurityChain: mockApi.verifySecurityChain,
  createSecurityCheckpoint: mockApi.createSecurityCheckpoint,
  getRecentSecurityAlerts: mockApi.getRecentSecurityAlerts,
  getSecurityAlertStreamUrl: () => "http://localhost:5000/api/v1/admin/security/alerts/stream",
}));

vi.mock("../../../services/admin/sub-admin.service", () => ({
  listSubAdmins: mockApi.listSubAdmins,
}));

vi.mock("../../../utils/helper/tokenStorage", () => ({
  tokenStorage: {
    getVerifiedUser: () => authState.user,
  },
}));

import SecurityLogs from "./SecurityLogs";

class MockEventSource {
  static instances = [];
  constructor(url, opts) {
    this.url = url;
    this.withCredentials = Boolean(opts?.withCredentials);
    this.readyState = 1;
    this.listeners = new Map();
    this.closed = false;
    MockEventSource.instances.push(this);
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
  }
  removeEventListener(type, fn) {
    this.listeners.get(type)?.delete(fn);
  }
  emit(type, payload) {
    const handlers = this.listeners.get(type);
    if (!handlers) return;
    const evt = payload ? { data: JSON.stringify(payload) } : {};
    handlers.forEach((h) => h(evt));
  }
  close() {
    this.closed = true;
    this.readyState = 2;
  }
}

const ADMIN_USER = {
  _id: "65f1a2b3c4d5e6f708090001",
  role: "admin",
  name: "Super Admin",
  email: "admin@wyreflow.com",
};

const sampleStats = {
  windowHours: 24,
  events: {
    total: 42,
    bySeverity: { LOW: 18, MEDIUM: 12, HIGH: 9, CRITICAL: 3 },
    byPortal: { student: 20, recruiter: 10 },
    byCategory: { AUTH: 18, INJECTION: 12, SSRF: 4 },
  },
  incidents: {
    total: 5,
    openCount: 2,
    investigatingCount: 1,
    activeHighRiskCount: 2,
  },
};

const sampleEvent = {
  eventId: "evt-sec-99887766",
  partitionKey: "2026-12",
  sequence: 7,
  category: "SSRF",
  subcategory: "RESTRICTED_TARGET",
  eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
  severity: "HIGH",
  riskScore: 52,
  actor: { portal: "student", role: "student", accountRef: "user:student_1" },
  request: { method: "POST", path: "/api/v1/candidate/resume-url", statusCode: 400, ipHash: "iphash_abc123456789" },
  resource: { type: "RESUME_URL", summary: "Blocked internal network URL attempt" },
  evidence: { ruleId: "APP_SSRF_RESTRICTED_TARGET", metadata: { blockedCategory: "loopback" } },
  integrity: { prevHash: "abc", eventHash: "def" },
  occurredAt: "2026-12-28T01:00:00.000Z",
};

const sampleIncident = {
  _id: "65f1a2b3c4d5e6f708090999",
  dedupKey: "dedup-inc-1",
  title: "High Risk Escalation on student portal",
  category: "SSRF",
  eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
  severity: "HIGH",
  status: "OPEN",
  riskLevel: "HIGH",
  currentRiskScore: 76,
  incidentSource: "RISK_ESCALATION",
  portal: "student",
  legalHold: false,
  eventCount: 4,
  contributingSignals: ["APP_SSRF_RESTRICTED_TARGET"],
  firstSeenAt: "2026-12-28T00:50:00.000Z",
  lastSeenAt: "2026-12-28T01:00:00.000Z",
};

describe("SecurityLogs Dashboard (Task 11)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    MockEventSource.instances = [];
    globalThis.EventSource = MockEventSource;
    authState.user = ADMIN_USER;

    mockApi.getSecurityStats.mockResolvedValue({ success: true, data: sampleStats });
    mockApi.listSecurityEvents.mockResolvedValue({
      success: true,
      data: {
        events: [sampleEvent],
        pagination: { currentPage: 1, limit: 20, totalRecords: 1, totalPages: 1 },
      },
    });
    mockApi.getSecurityEventDetail.mockResolvedValue({
      success: true,
      data: {
        event: sampleEvent,
        incident: sampleIncident,
        investigationNotes: [{ noteId: "n1", actionType: "RISK_ESCALATED", note: "Opened" }],
      },
    });
    mockApi.listSecurityIncidents.mockResolvedValue({
      success: true,
      data: {
        incidents: [sampleIncident],
        pagination: { currentPage: 1, limit: 20, totalRecords: 1, totalPages: 1 },
      },
    });
    mockApi.getSecurityIncidentDetail.mockResolvedValue({
      success: true,
      data: {
        incident: sampleIncident,
        notes: [{ noteId: "n1", actionType: "RISK_ESCALATED", authorRole: "system", note: "Auto-escalated" }],
        relatedEvents: [sampleEvent],
      },
    });
    mockApi.updateSecurityIncidentStatus.mockResolvedValue({ success: true, data: {} });
    mockApi.assignSecurityIncident.mockResolvedValue({ success: true, data: {} });
    mockApi.updateSecurityIncidentLegalHold.mockResolvedValue({ success: true, data: {} });
    mockApi.addSecurityIncidentNote.mockResolvedValue({ success: true, data: {} });
    mockApi.listFlaggedIps.mockResolvedValue({
      success: true,
      data: {
        flaggedIps: [
          {
            ipHash: "iphash_flagged_998877",
            eventCount: 12,
            highCount: 4,
            criticalCount: 1,
            liveRiskScore: 72,
            liveRiskLevel: "HIGH",
            categories: ["AUTH", "SSRF"],
            portals: ["student"],
            lastSeenAt: "2026-12-28T01:00:00.000Z",
          },
        ],
        pagination: { currentPage: 1, limit: 20, totalRecords: 1, totalPages: 1 },
      },
    });
    mockApi.getSecurityAnalytics.mockResolvedValue({
      success: true,
      data: {
        windowHours: 24,
        timeline: [{ _id: { hour: "2026-12-28T01:00:00Z", severity: "HIGH" }, count: 4 }],
        topRules: [{ _id: "APP_SSRF_RESTRICTED_TARGET", count: 4, highOrCritical: 4 }],
        topCategories: [{ _id: "SSRF", count: 4 }],
        topCorrelations: [{ _id: "INJECTION_PLUS_SSRF_OR_UPLOAD", count: 2 }],
      },
    });
    mockApi.listSecurityCheckpoints.mockResolvedValue({
      success: true,
      data: {
        checkpoints: [
          {
            checkpointId: "cp-1",
            partitionKey: "2026-12",
            fromSeq: 1,
            toSeq: 7,
            eventCount: 7,
            headHash: "0123456789abcdef0123456789abcdef",
            externalAnchor: { status: "ANCHORED", anchored: true },
            createdAt: "2026-12-28T01:05:00.000Z",
          },
        ],
        chainHeads: [{ _id: "2026-12", lastSeq: 7, lastHash: "0123456789abcdef" }],
        pagination: { currentPage: 1, limit: 20, totalRecords: 1, totalPages: 1 },
      },
    });
    mockApi.verifySecurityChain.mockResolvedValue({
      success: true,
      data: {
        status: "VERIFIED",
        partitionKey: "2026-12",
        verifiedCount: 7,
        checkpointsVerified: 1,
        transactionGuaranteeAvailable: true,
        anomalies: [],
      },
    });
    mockApi.createSecurityCheckpoint.mockResolvedValue({ success: true, data: { checkpointId: "cp-2" } });
    mockApi.getRecentSecurityAlerts.mockResolvedValue({ success: true, data: { alerts: [] } });
    mockApi.listSubAdmins.mockResolvedValue({
      success: true,
      data: { data: { subAdmins: [{ user: "65f1a2b3c4d5e6f708090055", fullName: "SOC Analyst" }] } },
    });
  });

  afterEach(() => {
    cleanup();
    delete globalThis.EventSource;
  });

  it("renders portal tabs, KPI metrics from backend stats, events table, and event detail modal without raw IPs", async () => {
    render(<SecurityLogs />);

    for (const label of [
      "All Portals",
      "Student",
      "Recruiter",
      "Sub Admin",
      "Manager Portal",
      "Premium HR Manager Portal",
      "Admin Portal",
      "Public",
    ]) {
      expect(screen.getByRole("option", { name: label })).toBeInTheDocument();
    }

    await waitFor(() => {
      expect(screen.getByText("42")).toBeInTheDocument();
    });
    expect(screen.getByText("Total Security Events")).toBeInTheDocument();
    expect(screen.getByText("Critical Threats")).toBeInTheDocument();
    expect(screen.getByText("SSRF_RESTRICTED_TARGET_ATTEMPT")).toBeInTheDocument();

    // Switch portal dropdown triggers backend query with selected portal
    fireEvent.change(screen.getByLabelText("Filter by portal"), {
      target: { value: "premium_hr_manager_portal" },
    });
    expect(
      screen.getByRole("heading", { name: "Premium HR Manager Portal Security Logs" }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(mockApi.listSecurityEvents).toHaveBeenCalledWith(
        expect.objectContaining({ portal: "premium_hr_manager_portal" }),
      );
    });

    // Open Event Detail Modal
    fireEvent.click(screen.getByRole("button", { name: "Inspect" }));
    await waitFor(() => {
      expect(screen.getByText("Immutable Security Event Detail")).toBeInTheDocument();
    });
    expect(screen.getByText("Blocked internal network URL attempt")).toBeInTheDocument();
  });

  it("applies search, severity/category filters, page size, and clear filters on backend events query", async () => {
    render(<SecurityLogs />);
    await waitFor(() => expect(mockApi.listSecurityEvents).toHaveBeenCalled());

    fireEvent.change(screen.getByLabelText("Filter events by severity"), {
      target: { value: "CRITICAL" },
    });
    await waitFor(() => {
      expect(mockApi.listSecurityEvents).toHaveBeenCalledWith(
        expect.objectContaining({ severity: "CRITICAL", page: 1 }),
      );
    });

    fireEvent.change(screen.getByLabelText("Rows per page"), {
      target: { value: "50" },
    });
    await waitFor(() => {
      expect(mockApi.listSecurityEvents).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 50 }),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    await waitFor(() => {
      expect(mockApi.listSecurityEvents).toHaveBeenLastCalledWith(
        expect.objectContaining({ severity: "", limit: 20, page: 1 }),
      );
    });
  });

  it("supports incident investigation (status confirm, assignment, legal hold, notes) and hides all containment actions", async () => {
    render(<SecurityLogs />);
    fireEvent.click(screen.getByRole("button", { name: "Incidents" }));

    await waitFor(() => {
      expect(screen.getByText("High Risk Escalation on student portal")).toBeInTheDocument();
    });

    // Ensure no suspension, session revocation, or IP blocking buttons exist
    expect(screen.queryByRole("button", { name: /suspend|revoke|block ip/i })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Investigate" }));
    await waitFor(() => {
      expect(screen.getByText("Incident Investigation Workbench")).toBeInTheDocument();
    });

    // Status update with confirmation
    fireEvent.change(screen.getByLabelText("Incident status"), {
      target: { value: "RESOLVED" },
    });
    fireEvent.change(screen.getByLabelText("Status change note"), {
      target: { value: "Verified false alarm with candidate." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Review Status Change" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm Update" }));

    await waitFor(() => {
      expect(mockApi.updateSecurityIncidentStatus).toHaveBeenCalledWith(
        sampleIncident._id,
        { status: "RESOLVED", note: "Verified false alarm with candidate." },
      );
    });

    // Assign analyst
    fireEvent.change(screen.getByLabelText("Assign analyst"), {
      target: { value: "65f1a2b3c4d5e6f708090055" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Assignment" }));
    await waitFor(() => {
      expect(mockApi.assignSecurityIncident).toHaveBeenCalledWith(
        sampleIncident._id,
        expect.objectContaining({ assignedTo: "65f1a2b3c4d5e6f708090055" }),
      );
    });

    // Legal hold toggle with confirm
    fireEvent.change(screen.getByLabelText("Legal hold reason"), {
      target: { value: "Preserve evidence for audit" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enable Legal Hold" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm Legal Hold" }));
    await waitFor(() => {
      expect(mockApi.updateSecurityIncidentLegalHold).toHaveBeenCalledWith(
        sampleIncident._id,
        { legalHold: true, reason: "Preserve evidence for audit" },
      );
    });

    // Add investigation note
    fireEvent.change(screen.getByLabelText("Append Investigation Note (Immutable Journal)"), {
      target: { value: "Escalation note saved." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add Note" }));
    await waitFor(() => {
      expect(mockApi.addSecurityIncidentNote).toHaveBeenCalledWith(
        sampleIncident._id,
        { note: "Escalation note saved." },
      );
    });
  });

  it("renders Flagged IPs (privacy-safe), Analytics charts, CSV export, and Chain Integrity verification", async () => {
    globalThis.URL.createObjectURL = vi.fn(() => "blob:mock-url");
    globalThis.URL.revokeObjectURL = vi.fn();
    mockApi.exportSecurityEventsBlob.mockResolvedValue({
      success: true,
      data: { blob: new Blob(["eventId\ne1"], { type: "text/csv" }), filename: "events.csv" },
    });

    render(<SecurityLogs />);

    // Export CSV works for authorized Admin and omits `page` (rejected by backend strict schema)
    await waitFor(() => expect(screen.getByRole("button", { name: "Export CSV" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));
    await waitFor(() => {
      expect(mockApi.exportSecurityEventsBlob).toHaveBeenCalledTimes(1);
    });
    const exportCallArg = mockApi.exportSecurityEventsBlob.mock.calls[0][0];
    expect("page" in exportCallArg).toBe(false);
    expect(exportCallArg.format).toBe("csv");

    // Flagged IPs view
    fireEvent.click(screen.getByRole("button", { name: "Flagged IPs" }));
    await waitFor(() => {
      expect(screen.getByText("iphash_flagged_998…")).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /block ip/i })).toBeNull();

    // Analytics view
    fireEvent.click(screen.getByRole("button", { name: "Analytics" }));
    await waitFor(() => {
      expect(screen.getByText("Hourly Security Event Trends")).toBeInTheDocument();
      expect(screen.getByText("INJECTION_PLUS_SSRF_OR_UPLOAD")).toBeInTheDocument();
    });

    // Integrity view
    fireEvent.click(screen.getByRole("button", { name: "Chain Integrity" }));
    await waitFor(() => {
      expect(screen.getByText("Signed Security Checkpoints")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify Hash Chain" }));
    await waitFor(() => {
      expect(screen.getByText("Chain Verification Status: VERIFIED")).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Create Signed Checkpoint" })).toBeInTheDocument();
  });

  it("manages SSE connection lifecycle, deduplicates alerts, handles reconnect, and cleans up on unmount", async () => {
    const { unmount } = render(<SecurityLogs />);
    await waitFor(() => expect(MockEventSource.instances.length).toBe(1));
    await waitFor(() => expect(mockApi.getSecurityStats).toHaveBeenCalled());
    const es = MockEventSource.instances[0];

    act(() => {
      es.emit("connected", { status: "connected" });
    });
    expect(screen.getByText("SSE Connected")).toBeInTheDocument();

    const alertPayload = {
      alertId: "alert-live-1",
      severity: "CRITICAL",
      title: "Critical Refresh Replay Spike",
      summary: "Replay detected on student portal.",
      occurredAt: "2026-12-28T01:10:00.000Z",
    };

    // Emit duplicate alertId twice -> deduplicated cleanly
    act(() => {
      es.emit("security-alert", alertPayload);
      es.emit("security-alert", alertPayload);
    });

    expect(screen.getByRole("button", { name: "Live Alerts (1)" })).toBeInTheDocument();
    expect(mockApi.toastError).toHaveBeenCalledTimes(1);

    // Simulate closed error -> transitions to SSE Reconnecting
    act(() => {
      es.readyState = 2;
      es.emit("error");
    });
    expect(screen.getByText("SSE Reconnecting")).toBeInTheDocument();

    unmount();
    expect(es.closed).toBe(true);
  });

  it("enforces fail-closed RBAC for unprivileged users and read-only sub-admins", async () => {
    // 1. Sub-admin WITHOUT audit-logs:view cannot view dashboard or open SSE
    authState.user = {
      _id: "65f1a2b3c4d5e6f708090077",
      role: "subadmin",
      permissions: [{ module: "dashboard", actions: ["view"] }],
      canExportCsv: false,
    };
    const { unmount } = render(<SecurityLogs />);
    expect(screen.getByText("Access Restricted")).toBeInTheDocument();
    expect(MockEventSource.instances.length).toBe(0);
    expect(mockApi.getSecurityStats).not.toHaveBeenCalled();
    unmount();

    // 2. Sub-admin WITH audit-logs:view ONLY (no edit, no canExportCsv, not full admin)
    authState.user = {
      _id: "65f1a2b3c4d5e6f708090088",
      role: "subadmin",
      permissions: [{ module: "audit-logs", actions: ["view"] }],
      canExportCsv: false,
    };
    render(<SecurityLogs />);
    await waitFor(() => expect(screen.getByText("42")).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Export CSV" })).toBeNull();

    // Open Integrity tab -> Create Signed Checkpoint MUST be hidden for sub-admins
    fireEvent.click(screen.getByRole("button", { name: "Chain Integrity" }));
    await waitFor(() => expect(screen.getByText("Signed Security Checkpoints")).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Create Signed Checkpoint" })).toBeNull();
  });

  it("displays resolved account name, portal ID, and email across tables and detail modals", async () => {
    const actorProfile = {
      userId: "65f1a2b3c4d5e6f708090099",
      accountId: "HSS998877",
      name: "Ayush Sharma",
      email: "ayush@example.com",
      role: "candidate",
    };
    const eventWithProfile = { ...sampleEvent, actorProfile };
    const incidentWithProfile = { ...sampleIncident, actorProfile };

    mockApi.listSecurityEvents.mockResolvedValue({
      success: true,
      data: {
        events: [eventWithProfile],
        pagination: { currentPage: 1, limit: 20, totalRecords: 1, totalPages: 1 },
      },
    });
    mockApi.getSecurityEventDetail.mockResolvedValue({
      success: true,
      data: { event: eventWithProfile, incident: incidentWithProfile, investigationNotes: [] },
    });
    mockApi.listSecurityIncidents.mockResolvedValue({
      success: true,
      data: {
        incidents: [incidentWithProfile],
        pagination: { currentPage: 1, limit: 20, totalRecords: 1, totalPages: 1 },
      },
    });
    mockApi.getSecurityIncidentDetail.mockResolvedValue({
      success: true,
      data: { incident: incidentWithProfile, notes: [], relatedEvents: [eventWithProfile] },
    });

    render(<SecurityLogs />);

    await waitFor(() => {
      expect(screen.getByText("Ayush Sharma")).toBeInTheDocument();
      expect(screen.getByText("HSS998877 · ayush@example.com")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Inspect" }));
    await waitFor(() => {
      expect(screen.getByText("Account Name")).toBeInTheDocument();
      expect(screen.getByText("ayush@example.com")).toBeInTheDocument();
      expect(screen.getByText("Evidence Summary (Why This Triggered)")).toBeInTheDocument();
    });
  });

  it("opens plain-English threat explanation modal via info icon and Threat Guide header button", async () => {
    render(<SecurityLogs />);
    await waitFor(() => {
      expect(
        screen.getByText("Internal Network / Cloud Metadata Access Blocked (SSRF)"),
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Explain SSRF_RESTRICTED_TARGET_ATTEMPT" }),
    );
    await waitFor(() => {
      expect(screen.getByText("What This Means")).toBeInTheDocument();
      expect(screen.getByText("What Admin Should Check")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Threat Guide" }));
    await waitFor(() => {
      expect(screen.getByText("Security Threat Guide")).toBeInTheDocument();
      expect(
        screen.getByText("Database Query Attack Attempt (SQL Injection)"),
      ).toBeInTheDocument();
    });
  });

  it("renders multi-page pagination controls and advances pages via CommonPagination totalItems mapping", async () => {
    const paginatedEvent = {
      _id: "evt-page-1",
      eventId: "event-uuid-page-1",
      timestamp: "2026-12-27T10:00:00.000Z",
      category: "SSRF",
      subcategory: "SSRF_RESTRICTED_TARGET_ATTEMPT",
      eventType: "SSRF_RESTRICTED_TARGET_ATTEMPT",
      severity: "HIGH",
      riskScore: 75,
      riskLevel: "HIGH",
      portal: "student",
      incidentSource: "DIRECT_DETECTION",
      request: {
        method: "POST",
        path: "/api/v1/candidate/resume/fetch",
        statusCode: 400,
        ipHash: "abc123def4567890",
      },
      evidence: { ruleId: "APP_SSRF_RESTRICTED_TARGET" },
    };

    mockApi.listSecurityEvents.mockResolvedValue({
      success: true,
      data: {
        events: [paginatedEvent],
        pagination: { currentPage: 1, limit: 20, totalRecords: 45, totalPages: 3 },
      },
    });
    mockApi.listSecurityIncidents.mockResolvedValue({
      success: true,
      data: {
        incidents: [
          {
            _id: "inc-page-1",
            title: "Multi-page Incident",
            portal: "student",
            severity: "HIGH",
            riskLevel: "HIGH",
            currentRiskScore: 75,
            status: "OPEN",
            incidentSource: "DIRECT_DETECTION",
            legalHold: false,
            eventCount: 2,
          },
        ],
        pagination: { currentPage: 1, limit: 20, totalRecords: 25, totalPages: 2 },
      },
    });
    mockApi.listFlaggedIps.mockResolvedValue({
      success: true,
      data: {
        flaggedIps: [
          {
            ipHash: "abc123def4567890",
            maskedIpPrefix: "abc123de...",
            highestRiskScore: 75,
            riskLevel: "HIGH",
            eventCount: 3,
            activeIncidentCount: 1,
            portals: ["student"],
          },
        ],
        pagination: { currentPage: 1, limit: 20, totalRecords: 22, totalPages: 2 },
      },
    });

    render(<SecurityLogs />);

    const page2Btn = await screen.findByRole("button", { name: "Page 2" });
    expect(page2Btn).toBeEnabled();
    expect(screen.queryByText("No results found")).toBeNull();

    fireEvent.click(page2Btn);
    await waitFor(() => {
      expect(mockApi.listSecurityEvents).toHaveBeenCalledWith(
        expect.objectContaining({ page: 2, limit: 20 }),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Incidents" }));
    const incPage2Btn = await screen.findByRole("button", { name: "Page 2" });
    fireEvent.click(incPage2Btn);
    await waitFor(() => {
      expect(mockApi.listSecurityIncidents).toHaveBeenCalledWith(
        expect.objectContaining({ page: 2, limit: 20 }),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Flagged IPs" }));
    const ipPage2Btn = await screen.findByRole("button", { name: "Page 2" });
    fireEvent.click(ipPage2Btn);
    await waitFor(() => {
      expect(mockApi.listFlaggedIps).toHaveBeenCalledWith(
        expect.objectContaining({ page: 2, limit: 20 }),
      );
    });
  });

  it("moves older logs to the separate Cleared Logs view on Clear All Logs and restores them cleanly", async () => {
    localStorage.removeItem("hireshala_security_logs_cleared_before");
    const { unmount } = render(<SecurityLogs />);

    await waitFor(() => expect(mockApi.listSecurityEvents).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: /Cleared Logs/i })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Clear All Logs" }));

    await waitFor(() => {
      const lastCall =
        mockApi.listSecurityEvents.mock.calls[mockApi.listSecurityEvents.mock.calls.length - 1][0];
      expect(typeof lastCall.startDate).toBe("string");
      expect(lastCall.startDate.length).toBeGreaterThan(10);
    });
    expect(screen.queryByRole("button", { name: "View Cleared Logs" })).toBeNull();

    unmount();
    render(<SecurityLogs initialView="cleared_logs" />);

    expect(
      await screen.findByRole("heading", { name: "Cleared Security Logs Archive" }),
    ).toBeInTheDocument();

    await waitFor(() => {
      const lastCall =
        mockApi.listSecurityEvents.mock.calls[mockApi.listSecurityEvents.mock.calls.length - 1][0];
      expect(typeof lastCall.endDate).toBe("string");
      expect(lastCall.endDate.length).toBeGreaterThan(10);
    });

    fireEvent.click(screen.getByRole("button", { name: "Restore All Logs" }));

    expect(
      await screen.findByRole("heading", { name: "Security Logs & Threat Monitoring" }),
    ).toBeInTheDocument();
    localStorage.removeItem("hireshala_security_logs_cleared_before");
  });
});
