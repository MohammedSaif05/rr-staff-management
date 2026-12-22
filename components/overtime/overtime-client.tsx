"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  Loader2,
  Lock,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { formatQAR } from "@/lib/utils";
import { formatMinutesLabel } from "@/lib/money/decimal";
import type {
  OvertimeEntryView,
  OvertimeRuleSnapshot,
} from "@/services/overtime.service";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { EmployeeCombobox } from "@/components/ui/employee-combobox";

interface OvertimeListData {
  year: number;
  month: number;
  isPeriodLocked: boolean;
  summary: {
    totalEntries: number;
    pendingCount: number;
    pendingMinutes: number;
    pendingAmount: string;
    approvedCount: number;
    approvedMinutes: number;
    approvedAmount: string;
    rejectedCount: number;
  };
  entries: OvertimeEntryView[];
  employees: Array<{
    id: string;
    employeeCode: string;
    fullName: string;
    department?: string | null;
  }>;
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function statusVariant(status: OvertimeEntryView["status"]) {
  if (status === "APPROVED") return "success" as const;
  if (status === "REJECTED") return "danger" as const;
  return "warning" as const;
}

export function OvertimeClient({
  initialData,
  todayIso,
}: {
  initialData: OvertimeListData;
  todayIso: string;
}) {
  const [data, setData] = useState<OvertimeListData>(initialData);
  const [year, setYear] = useState(initialData.year);
  const [month, setMonth] = useState(initialData.month);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [snapshotView, setSnapshotView] = useState<OvertimeRuleSnapshot | null>(
    null
  );

  const loadMonth = useCallback(
    async (y: number, m: number, st = statusFilter, cat = categoryFilter) => {
      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams({
          year: String(y),
          month: String(m),
          status: st,
          category: cat,
        });
        const res = await fetch(`/api/overtime?${qs.toString()}`, {
          cache: "no-store",
        });
        const payload = (await res.json().catch(() => ({}))) as OvertimeListData & {
          error?: string;
        };
        if (!res.ok) throw new Error(payload.error ?? "Failed to load overtime");
        setData(payload);
        setYear(payload.year);
        setMonth(payload.month);
        setSelectedIds([]);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load overtime");
      } finally {
        setLoading(false);
      }
    },
    [statusFilter, categoryFilter]
  );

  function shiftMonth(delta: number) {
    const dt = new Date(Date.UTC(year, month - 1 + delta, 1));
    loadMonth(dt.getUTCFullYear(), dt.getUTCMonth() + 1);
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function toggleSelectAll() {
    if (selectedIds.length === data.entries.length) setSelectedIds([]);
    else setSelectedIds(data.entries.map((e) => e.id));
  }

  async function handleSingleDecision(id: string, action: "APPROVE" | "REJECT") {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/overtime/${id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(payload.error ?? "Unable to update status");
        return;
      }
      await loadMonth(year, month);
      setNotice(`Entry ${action === "APPROVE" ? "approved" : "rejected"}.`);
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkDecision(action: "APPROVE" | "REJECT") {
    if (selectedIds.length === 0) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch("/api/overtime/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds, action }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        updated?: number;
        error?: string;
      };
      if (!res.ok) {
        setError(payload.error ?? "Unable to process bulk action");
        return;
      }
      await loadMonth(year, month);
      setNotice(
        `${payload.updated ?? 0} entry(s) ${action === "APPROVE" ? "approved" : "rejected"}.`
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/overtime/${id}`, { method: "DELETE" });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(payload.error ?? "Unable to delete entry");
        return;
      }
      await loadMonth(year, month);
      setNotice("Overtime entry removed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-foreground">
            Overtime
          </h1>
          <p className="text-[13px] text-muted">
            Track and approve extra hours · Only{" "}
            <strong className="text-foreground">Approved</strong> entries are included in monthly payroll.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center overflow-hidden rounded-[7px] border border-border-strong bg-surface shadow-[0_1px_1px_rgba(14,17,22,0.04)]">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="border-r border-border px-2.5 py-2 text-muted hover:bg-surface-hover hover:text-foreground cursor-pointer"
              aria-label="Previous month"
              disabled={loading}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[136px] px-3 text-center text-[13px] font-semibold text-foreground">
              {MONTH_NAMES[month - 1]} {year}
            </span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="border-l border-border px-2.5 py-2 text-muted hover:bg-surface-hover hover:text-foreground cursor-pointer"
              aria-label="Next month"
              disabled={loading}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <Button
            onClick={() => setShowAdd(true)}
            disabled={data.isPeriodLocked || data.employees.length === 0}
          >
            <Plus className="h-4 w-4" />
            Record Overtime
          </Button>
        </div>
      </div>

      {data.isPeriodLocked && (
        <div className="flex items-center gap-2 rounded-[8px] border border-danger-border bg-danger-soft px-4 py-3 text-[13px] font-medium text-danger">
          <Lock className="h-4 w-4 shrink-0" />
          <span>
            Payroll for {MONTH_NAMES[month - 1]} {year} is <strong>LOCKED</strong>. Entries are read-only until reopened.
          </span>
        </div>
      )}

      {/* Unified Divided Summary Strip */}
      <div className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-[10px] border border-border bg-surface shadow-[0_1px_2px_rgba(14,17,22,0.03)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="px-5 py-4">
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
            Approved Overtime ({data.summary.approvedCount})
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-[24px] font-semibold leading-none tracking-[-0.025em] tabular-nums text-success">
              {formatQAR(data.summary.approvedAmount)}
            </span>
            <span className="font-mono text-[11.5px] tabular-nums text-subtle">
              {formatMinutesLabel(data.summary.approvedMinutes)} ({data.summary.approvedMinutes}m)
            </span>
          </div>
        </div>
        <div className="px-5 py-4">
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
            Pending Approval ({data.summary.pendingCount})
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-[24px] font-semibold leading-none tracking-[-0.025em] tabular-nums text-warning">
              {formatQAR(data.summary.pendingAmount)}
            </span>
            <span className="font-mono text-[11.5px] tabular-nums text-subtle">
              {formatMinutesLabel(data.summary.pendingMinutes)} ({data.summary.pendingMinutes}m)
            </span>
          </div>
        </div>
        <div className="px-5 py-4">
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
            Rejected Entries
          </div>
          <div className="mt-2 text-[24px] font-semibold leading-none tracking-[-0.025em] tabular-nums text-foreground">
            {data.summary.rejectedCount}
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-[8px] border border-danger-border bg-danger-soft px-4 py-3 text-[13px] font-medium text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-[8px] border border-success-border bg-success-soft px-4 py-3 text-[13px] font-medium text-success"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Unified Overtime Ledger */}
      <div className="overflow-hidden rounded-[10px] border border-border bg-surface shadow-[0_1px_2px_rgba(14,17,22,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-muted/50 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-40">
              <Select
                className="h-8 text-[12.5px]"
                value={statusFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setStatusFilter(val);
                  loadMonth(year, month, val, categoryFilter);
                }}
              >
                <option value="ALL">All statuses</option>
                <option value="PENDING">Pending</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
              </Select>
            </div>
            <div className="w-44">
              <Select
                className="h-8 text-[12.5px]"
                value={categoryFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setCategoryFilter(val);
                  loadMonth(year, month, statusFilter, val);
                }}
              >
                <option value="ALL">All categories</option>
                <option value="NORMAL_DAY">Normal Day</option>
                <option value="WEEKLY_OFF">Weekly OFF</option>
                <option value="PUBLIC_HOLIDAY">Public Holiday</option>
              </Select>
            </div>
          </div>

          {selectedIds.length > 0 && !data.isPeriodLocked && (
            <div className="flex items-center gap-2 rounded-[7px] bg-rail px-3 py-1.5 text-white">
              <span className="text-[12px] font-medium tabular-nums">
                {selectedIds.length} selected
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleBulkDecision("APPROVE")}
                className="inline-flex h-6 items-center gap-1 rounded-[4px] bg-emerald-600 px-2 text-[11px] font-semibold text-white hover:bg-emerald-500 cursor-pointer"
              >
                <Check className="h-3 w-3" />
                Approve
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleBulkDecision("REJECT")}
                className="inline-flex h-6 items-center rounded-[4px] border border-rail-border px-2 text-[11px] font-medium text-rail-muted hover:text-white cursor-pointer"
              >
                Reject
              </button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="border-b border-border bg-surface-muted/80">
              <tr>
                <th className="w-10 px-4 py-2.5">
                  <input
                    type="checkbox"
                    aria-label="Select all entries"
                    checked={
                      data.entries.length > 0 &&
                      selectedIds.length === data.entries.length
                    }
                    onChange={toggleSelectAll}
                    disabled={data.isPeriodLocked}
                    className="h-4 w-4 rounded accent-brand"
                  />
                </th>
                <th className="px-3 py-2.5 th-label">Date</th>
                <th className="px-3 py-2.5 th-label">Employee</th>
                <th className="px-3 py-2.5 th-label">Category</th>
                <th className="px-3 py-2.5 th-label text-right">Duration</th>
                <th className="px-3 py-2.5 th-label">Applied Rate</th>
                <th className="px-3 py-2.5 th-label text-right">Amount</th>
                <th className="px-3 py-2.5 th-label">Status</th>
                <th className="px-4 py-2.5 th-label text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-14 text-center">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-brand" />
                  </td>
                </tr>
              ) : data.entries.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-16 text-center">
                    <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-muted text-subtle">
                      <Clock className="h-5 w-5" />
                    </div>
                    <p className="mt-3 text-[13.5px] font-semibold text-foreground">
                      No overtime entries for {MONTH_NAMES[month - 1]} {year}
                    </p>
                    <p className="mt-1 text-[12.5px] text-muted">
                      Record overtime in hours and minutes using employee-specific rates or manual amounts.
                    </p>
                  </td>
                </tr>
              ) : (
                data.entries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-surface-hover/60">
                    <td className="px-4 py-2.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(entry.id)}
                        onChange={() => toggleSelect(entry.id)}
                        disabled={data.isPeriodLocked}
                        className="h-4 w-4 rounded accent-brand"
                        aria-label={`Select entry for ${entry.employeeName}`}
                      />
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[12px] tabular-nums text-muted">
                      {entry.overtimeDate}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="text-[13px] font-semibold text-foreground">
                        {entry.employeeName}
                      </div>
                      <div className="font-mono text-[11px] text-subtle">
                        {entry.employeeCode}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-[12.5px] text-secondary">
                      {entry.overtimeCategory.replaceAll("_", " ")}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-[12.5px] tabular-nums">
                      <span className="font-semibold text-foreground">
                        {formatMinutesLabel(entry.durationMinutes)}
                      </span>{" "}
                      <span className="font-mono text-[11px] text-subtle">
                        ({entry.durationMinutes}m)
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-[12px]">
                      <button
                        type="button"
                        onClick={() => setSnapshotView(entry.appliedRuleSnapshot)}
                        className="inline-flex items-center gap-1 rounded-[5px] border border-brand-border bg-brand-soft/60 px-2 py-0.5 font-mono text-[11.5px] font-medium text-brand hover:bg-brand-soft cursor-pointer"
                      >
                        {entry.appliedRuleSnapshot.method === "FIXED_HOURLY"
                          ? `${entry.appliedRuleSnapshot.fixedHourlyRate}/hr`
                          : "Manual"}
                        <Info className="h-3 w-3" />
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-[13px] font-semibold tabular-nums text-foreground">
                      {formatQAR(entry.amount)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <Badge dot variant={statusVariant(entry.status)}>
                        {entry.status}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right">
                      {!data.isPeriodLocked && (
                        <div className="inline-flex items-center gap-1">
                          {entry.status !== "APPROVED" && (
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={busy}
                              onClick={() =>
                                handleSingleDecision(entry.id, "APPROVE")
                              }
                            >
                              Approve
                            </Button>
                          )}
                          {entry.status !== "REJECTED" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              onClick={() =>
                                handleSingleDecision(entry.id, "REJECT")
                              }
                            >
                              Reject
                            </Button>
                          )}
                          {entry.status !== "APPROVED" && (
                            <button
                              type="button"
                              onClick={() => handleDelete(entry.id)}
                              disabled={busy}
                              className="rounded-[5px] p-1.5 text-danger hover:bg-danger-soft cursor-pointer"
                              aria-label="Delete overtime entry"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showAdd && (
        <AddOvertimeModal
          employees={data.employees}
          defaultDate={todayIso}
          onClose={() => setShowAdd(false)}
          onCreated={() => {
            setShowAdd(false);
            loadMonth(year, month);
            setNotice("Overtime entry saved (Pending approval).");
          }}
        />
      )}

      {/* Frozen Rule Snapshot Receipt Dialog */}
      {snapshotView && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1116]/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md space-y-4 rounded-[12px] border border-border bg-surface p-6 shadow-[0_20px_50px_-12px_rgba(14,17,22,0.28)]">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-foreground">
                  Applied Rate Details
                </h2>
                <p className="mt-0.5 text-[12px] text-muted">
                  Saved when this entry was recorded. Later rate changes will not affect this amount.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSnapshotView(null)}
                className="rounded-[6px] p-1 text-subtle hover:bg-surface-hover hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="divide-y divide-border-subtle rounded-[8px] border border-border bg-surface-muted/50 text-[12.5px]">
              <div className="flex justify-between px-3.5 py-2.5">
                <dt className="text-muted">Method</dt>
                <dd className="font-mono font-medium text-foreground">
                  {snapshotView.method}
                </dd>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <dt className="text-muted">Category</dt>
                <dd className="font-medium text-foreground">
                  {snapshotView.category.replaceAll("_", " ")}
                </dd>
              </div>
              {snapshotView.fixedHourlyRate && (
                <div className="flex justify-between px-3.5 py-2.5">
                  <dt className="text-muted">Hourly Rate</dt>
                  <dd className="font-semibold tabular-nums text-foreground">
                    {formatQAR(snapshotView.fixedHourlyRate)}/hr
                  </dd>
                </div>
              )}
              <div className="flex justify-between px-3.5 py-2.5">
                <dt className="text-muted">Raw → Rounded</dt>
                <dd className="font-mono tabular-nums text-foreground">
                  {snapshotView.rawMinutes}m → {snapshotView.roundedMinutes}m
                </dd>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <dt className="text-muted">Rounding</dt>
                <dd className="text-secondary">
                  Nearest {snapshotView.roundingIncrementMinutes} min
                </dd>
              </div>
              <div className="flex justify-between bg-brand-soft/60 px-3.5 py-3">
                <dt className="font-semibold text-brand">Calculated Total</dt>
                <dd className="font-semibold tabular-nums text-brand">
                  {formatQAR(snapshotView.finalAmount)}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}

function AddOvertimeModal({
  employees,
  defaultDate,
  onClose,
  onCreated,
}: {
  employees: Array<{
    id: string;
    employeeCode: string;
    fullName: string;
    department?: string | null;
  }>;
  defaultDate: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [employeeId, setEmployeeId] = useState(employees[0]?.id ?? "");
  const [overtimeDate, setOvertimeDate] = useState(defaultDate);
  const [category, setCategory] = useState<
    "NORMAL_DAY" | "WEEKLY_OFF" | "PUBLIC_HOLIDAY"
  >("NORMAL_DAY");
  const [hours, setHours] = useState("2");
  const [minutes, setMinutes] = useState("0");
  const [methodOverride, setMethodOverride] = useState<"USE_RULE" | "MANUAL_AMOUNT">(
    "USE_RULE"
  );
  const [manualAmount, setManualAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalMinutes =
    Math.max(0, Math.floor(Number(hours) || 0)) * 60 +
    Math.max(0, Math.floor(Number(minutes) || 0));

  useEffect(() => {
    if (
      !employeeId ||
      !overtimeDate ||
      totalMinutes <= 0 ||
      methodOverride === "MANUAL_AMOUNT"
    ) {
      setPreviewText(null);
      return;
    }
    const controller = new AbortController();
    fetch(
      `/api/overtime/rule-preview?employeeId=${encodeURIComponent(employeeId)}&date=${encodeURIComponent(overtimeDate)}&minutes=${totalMinutes}&category=${category}`,
      { signal: controller.signal }
    )
      .then((res) => res.json())
      .then(
        (p: {
          hasRule?: boolean;
          rule?: { method: string; fixedHourlyRate: string | null } | null;
          estimatedAmount?: string | null;
          roundedMinutes?: number;
          roundingIncrementMinutes?: number;
        }) => {
          if (!p.hasRule) {
            setPreviewText(
              "No active rule configured for this category. Add one on the employee profile or switch to Manual Amount."
            );
          } else if (p.rule?.method === "FIXED_HOURLY" && p.estimatedAmount) {
            setPreviewText(
              `QAR ${p.rule.fixedHourlyRate}/hr · ${p.roundedMinutes} min (${p.roundingIncrementMinutes}m rounding) → ${formatQAR(p.estimatedAmount)}`
            );
          } else if (p.rule?.method === "MANUAL_AMOUNT") {
            setPreviewText(
              "This rule uses Manual Approved Amount. Enter the QAR amount below."
            );
          }
        }
      )
      .catch(() => {});
    return () => controller.abort();
  }, [employeeId, overtimeDate, totalMinutes, category, methodOverride]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (totalMinutes <= 0) {
      setError("Enter a duration greater than 0 minutes.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/overtime", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId,
          overtimeDate,
          durationMinutes: totalMinutes,
          overtimeCategory: category,
          methodOverride,
          manualAmount: methodOverride === "MANUAL_AMOUNT" ? manualAmount : null,
          notes,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(payload.error ?? "Unable to save overtime entry");
        setSubmitting(false);
        return;
      }
      onCreated();
    } catch {
      setError("Network error while saving overtime");
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1116]/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-[12px] border border-border bg-surface shadow-[0_20px_50px_-12px_rgba(14,17,22,0.28)]">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-foreground">
            Record Overtime Entry
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[6px] p-1.5 text-subtle hover:bg-surface-hover hover:text-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[7px] border border-danger-border bg-danger-soft px-3.5 py-2.5 text-[12.5px] font-medium text-danger"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="ot-emp">Employee *</Label>
            <EmployeeCombobox
              id="ot-emp"
              employees={employees}
              value={employeeId}
              onChange={setEmployeeId}
              placeholder="Search and select employee…"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ot-date">Date *</Label>
              <Input
                id="ot-date"
                type="date"
                required
                value={overtimeDate}
                onChange={(e) => setOvertimeDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ot-cat-sel">Category</Label>
              <Select
                id="ot-cat-sel"
                value={category}
                onChange={(e) => setCategory(e.target.value as typeof category)}
              >
                <option value="NORMAL_DAY">Normal Day</option>
                <option value="WEEKLY_OFF">Weekly OFF Day</option>
                <option value="PUBLIC_HOLIDAY">Public Holiday</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ot-hours">Hours</Label>
              <Input
                id="ot-hours"
                type="number"
                min={0}
                max={24}
                className="tabular-nums"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ot-mins">
                Minutes <span className="font-mono text-subtle">({totalMinutes}m total)</span>
              </Label>
              <Input
                id="ot-mins"
                type="number"
                min={0}
                max={59}
                className="tabular-nums"
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ot-mode">Calculation Method</Label>
            <Select
              id="ot-mode"
              value={methodOverride}
              onChange={(e) =>
                setMethodOverride(e.target.value as typeof methodOverride)
              }
            >
              <option value="USE_RULE">Use employee&apos;s active overtime rule</option>
              <option value="MANUAL_AMOUNT">Manual approved amount (QAR)</option>
            </Select>
          </div>

          {previewText && (
            <div className="rounded-[7px] border border-brand-border bg-brand-soft px-3.5 py-2.5 font-mono text-[12px] font-medium text-brand">
              {previewText}
            </div>
          )}

          {methodOverride === "MANUAL_AMOUNT" && (
            <div className="space-y-1.5">
              <Label htmlFor="ot-manual">Amount (QAR) *</Label>
              <Input
                id="ot-manual"
                required
                inputMode="decimal"
                placeholder="50.00"
                className="tabular-nums"
                value={manualAmount}
                onChange={(e) => setManualAmount(e.target.value)}
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="ot-notes">Notes</Label>
            <Textarea
              id="ot-notes"
              placeholder="Optional shift or site context"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Saving…" : "Save Entry (Pending)"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
