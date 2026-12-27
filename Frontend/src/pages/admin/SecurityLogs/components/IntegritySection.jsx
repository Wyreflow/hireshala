import { useState } from "react";
import { CheckCircle2, LockKeyhole, ShieldAlert, ShieldCheck } from "lucide-react";
import { AdminDataTable } from "../../../../components/admin/common";
import SeverityBadge from "./SeverityBadge";

const getCurrentUtcPartition = () => new Date().toISOString().slice(0, 7);

export default function IntegritySection({
  checkpointsData,
  loading,
  error,
  verificationResult,
  verifying,
  creatingCheckpoint,
  isFullAdmin = false,
  onVerifyChain,
  onCreateCheckpoint,
  onPageChange,
}) {
  const [partitionKey, setPartitionKey] = useState(getCurrentUtcPartition);
  const [fromSeq, setFromSeq] = useState("1");
  const [requireExternalAnchor, setRequireExternalAnchor] = useState(false);

  const checkpoints = Array.isArray(checkpointsData?.checkpoints)
    ? checkpointsData.checkpoints
    : [];
  const chainHeads = Array.isArray(checkpointsData?.chainHeads)
    ? checkpointsData.chainHeads
    : [];
  const pagination = checkpointsData?.pagination || null;

  const handleVerifySubmit = (e) => {
    e.preventDefault();
    onVerifyChain?.({
      partitionKey: partitionKey.trim() || undefined,
      fromSeq: Number(fromSeq) || 1,
      requireExternalAnchor,
    });
  };

  const columns = [
    {
      key: "partitionKey",
      label: "Partition",
      render: (cp) => (
        <span className="font-mono text-xs font-medium text-slate-800">
          {cp.partitionKey}
        </span>
      ),
    },
    {
      key: "range",
      label: "Sequence Range",
      render: (cp) => (
        <span className="text-xs text-slate-700">
          #{cp.fromSeq} – #{cp.toSeq} ({cp.eventCount} events)
        </span>
      ),
    },
    {
      key: "headHash",
      label: "Head Hash",
      render: (cp) => (
        <span className="font-mono text-[11px] text-slate-600">
          {cp.headHash ? `${cp.headHash.slice(0, 16)}…` : "—"}
        </span>
      ),
    },
    {
      key: "externalAnchor",
      label: "External Anchor",
      render: (cp) => (
        <SeverityBadge
          value={cp.externalAnchor?.anchored ? "VERIFIED" : "UNVERIFIED"}
          label={cp.externalAnchor?.status || "NOT_CONFIGURED"}
        />
      ),
    },
    {
      key: "createdAt",
      label: "Signed At",
      render: (cp) => (
        <span className="text-[11px] text-slate-500 whitespace-nowrap">
          {cp.createdAt ? new Date(cp.createdAt).toLocaleString() : "—"}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {error && (
        <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-700">
          {error}
        </div>
      )}

      {/* Verification & Checkpoint Controls */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-4 space-y-4">
        <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-200/70 text-xs text-slate-700">
          <strong>Tamper-Proof Audit Check:</strong> Every security log is cryptographically sealed in numbered sequence (like sealed pages in a ledger). Run <strong>Verify Hash Chain</strong> to confirm no record was altered or deleted.
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <LockKeyhole className="w-4 h-4 text-[#005DF6]" />
            <h3 className="text-sm font-semibold text-slate-800">
              SHA-256 Hash-Chain Verification &amp; Signed Checkpoints
            </h3>
          </div>
          {isFullAdmin && (
            <button
              type="button"
              disabled={creatingCheckpoint}
              onClick={() =>
                onCreateCheckpoint?.({ partitionKey: partitionKey.trim() || undefined })
              }
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 text-white hover:bg-slate-900 disabled:opacity-50 cursor-pointer"
            >
              {creatingCheckpoint ? "Signing Checkpoint..." : "Create Signed Checkpoint"}
            </button>
          )}
        </div>

        <form
          onSubmit={handleVerifySubmit}
          className="flex flex-wrap items-end gap-3"
        >
          <div className="space-y-1">
            <label
              htmlFor="verify-partition-key"
              className="text-[11px] font-medium text-slate-600 block"
            >
              UTC Partition (YYYY-MM)
            </label>
            <input
              id="verify-partition-key"
              type="text"
              value={partitionKey}
              onChange={(e) => setPartitionKey(e.target.value)}
              placeholder="2026-12"
              className="w-32 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="verify-from-seq"
              className="text-[11px] font-medium text-slate-600 block"
            >
              Start Sequence
            </label>
            <input
              id="verify-from-seq"
              type="number"
              min={1}
              value={fromSeq}
              onChange={(e) => setFromSeq(e.target.value)}
              className="w-28 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 pb-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={requireExternalAnchor}
              onChange={(e) => setRequireExternalAnchor(e.target.checked)}
              className="rounded border-slate-300"
            />
            Require External Anchor
          </label>

          <button
            type="submit"
            disabled={verifying}
            className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[#005DF6] text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            {verifying ? "Verifying Chain..." : "Verify Hash Chain"}
          </button>
        </form>

        {verificationResult && (
          <div
            role="status"
            className={`p-3.5 rounded-xl border text-xs space-y-2 ${
              verificationResult.status === "VERIFIED"
                ? "bg-emerald-50/70 border-emerald-200 text-emerald-800"
                : verificationResult.status === "TAMPERED"
                  ? "bg-rose-50 border-rose-200 text-rose-800"
                  : "bg-amber-50 border-amber-200 text-amber-800"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold">
                {verificationResult.status === "VERIFIED" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : verificationResult.status === "TAMPERED" ? (
                  <ShieldAlert className="w-4 h-4 text-rose-600" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-amber-600" />
                )}
                <span>Chain Verification Status: {verificationResult.status}</span>
              </div>
              <SeverityBadge value={verificationResult.status} />
            </div>
            <p>
              Partition <strong>{verificationResult.partitionKey}</strong> · Verified Events:{" "}
              <strong>{verificationResult.verifiedCount ?? 0}</strong> · Checkpoints Verified:{" "}
              <strong>{verificationResult.checkpointsVerified ?? 0}</strong> · Transaction Guarantee:{" "}
              <strong>
                {verificationResult.transactionGuaranteeAvailable ? "Available" : "Unavailable"}
              </strong>
            </p>
            {Array.isArray(verificationResult.anomalies) &&
              verificationResult.anomalies.length > 0 && (
                <ul className="list-disc pl-5 space-y-1 text-[11px]">
                  {verificationResult.anomalies.map((anomaly, idx) => (
                    <li key={`${anomaly.type}-${idx}`}>
                      <strong>{anomaly.type}</strong>: {anomaly.message || anomaly.reason}
                    </li>
                  ))}
                </ul>
              )}
          </div>
        )}
      </div>

      {/* Active Partition Chain Heads */}
      {chainHeads.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {chainHeads.map((head) => (
            <div
              key={head._id}
              className="rounded-xl border border-slate-200/80 bg-white p-3 text-xs space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono font-semibold text-slate-800">{head._id}</span>
                <span className="text-slate-500">Seq #{head.lastSeq}</span>
              </div>
              <p className="font-mono text-[11px] text-slate-500 truncate">
                {head.lastHash}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Signed Checkpoints Table */}
      <AdminDataTable
        variant="card"
        title="Signed Security Checkpoints"
        columns={columns}
        data={checkpoints}
        rowKey={(row) => row.checkpointId || row._id}
        isLoading={loading}
        loadingText="Loading signed checkpoints..."
        emptyText="No security checkpoints signed yet."
        paginationProps={
          pagination
            ? {
                currentPage: pagination.currentPage,
                totalPages: pagination.totalPages,
                totalItems: pagination.totalRecords,
                rowsPerPage: pagination.limit,
                showPageSize: false,
                itemLabel: "checkpoints",
                onPageChange,
              }
            : null
        }
      />
    </div>
  );
}
