"use client";

import { useCallback, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Calculator,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileArchive,
  Loader2,
  Lock,
  LockOpen,
  ReceiptText,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { formatQAR } from "@/lib/utils";
import { formatMinutesLabel } from "@/lib/money/decimal";
import type {
  PayrollItemView,
  PayrollPeriodView,
} from "@/services/payroll-period.service";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function statusVariant(status: PayrollPeriodView["status"]) {
  if (status === "LOCKED") return "success" as const;
  if (status === "APPROVED" || status === "READY_FOR_REVIEW") return "brand" as const;
  if (status === "NEEDS_ATTENTION") return "danger" as const;
  return "default" as const;
}

function getCloseStep(status: PayrollPeriodView["status"]): number {
  switch (status) {
    case "LOCKED":
      return 5;
    case "APPROVED":
      return 4;
    case "READY_FOR_REVIEW":
      return 3;
    case "NEEDS_ATTENTION":
    case "DRAFT":
      return 2;
    default:
      return 1;
  }
}

export function PayrollClient({
  initialPeriod,
}: {
  initialPeriod: PayrollPeriodView;
}) {
  const [period, setPeriod] = useState<PayrollPeriodView>(initialPeriod);
  const [year, setYear] = useState(initialPeriod.year);
  const [month, setMonth] = useState(initialPeriod.month);
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<PayrollItemView | null>(null);
  const [confirmLockOpen, setConfirmLockOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState("");

  const loadPeriod = useCallback(async (y: number, m: number) => {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/payroll/periods?year=${y}&month=${m}`, {
        cache: "no-store",
      });
      const payload = (await res.json().catch(() => ({}))) as {
        period?: PayrollPeriodView;
        error?: string;
      };
      if (!res.ok || !payload.period) {
        throw new Error(payload.error ?? "Failed to load payroll");
      }
      setPeriod(payload.period);
      setYear(payload.period.year);
      setMonth(payload.period.month);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load payroll");
    } finally {
      setLoading(false);
    }
  }, []);

  function shiftMonth(delta: number) {
    const dt = new Date(Date.UTC(year, month - 1 + delta, 1));
    loadPeriod(dt.getUTCFullYear(), dt.getUTCMonth() + 1);
  }

  async function handleGeneratePreview() {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch("/api/payroll/periods/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year, month }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        period?: PayrollPeriodView;
        error?: string;
      };
      if (!res.ok || !payload.period) {
        setError(payload.error ?? "Failed to generate preview");
        return;
      }
      setPeriod(payload.period);
      setNotice(
        payload.period.validationSummary?.blockerCount
          ? `Preview updated with ${payload.period.validationSummary.blockerCount} blocker(s) requiring resolution.`
          : "Payroll preview generated and ready for review."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove() {
    if (!period.id) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/payroll/periods/${period.id}/approve`, {
        method: "POST",
      });
      const payload = (await res.json().catch(() => ({}))) as {
        period?: PayrollPeriodView;
        error?: string;
      };
      if (!res.ok || !payload.period) {
        setError(payload.error ?? "Unable to approve payroll");
        return;
      }
      setPeriod(payload.period);
      setNotice("Payroll approved. Lock when ready to freeze snapshots.");
    } finally {
      setBusy(false);
    }
  }

  async function handleLock() {
    if (!period.id) return;
    setConfirmLockOpen(false);
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/payroll/periods/${period.id}/lock`, {
        method: "POST",
      });
      const payload = (await res.json().catch(() => ({}))) as {
        period?: PayrollPeriodView;
        error?: string;
      };
      if (!res.ok || !payload.period) {
        setError(payload.error ?? "Unable to lock payroll");
        return;
      }
      setPeriod(payload.period);
      setNotice("Payroll finalized and locked for this month.");
    } finally {
      setBusy(false);
    }
  }

  async function handleReopen() {
    if (!period.id) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/payroll/periods/${period.id}/reopen`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reopenReason }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        period?: PayrollPeriodView;
        error?: string;
      };
      if (!res.ok || !payload.period) {
        setError(payload.error ?? "Unable to reopen payroll");
        return;
      }
      setReopenOpen(false);
      setReopenReason("");
      setPeriod(payload.period);
      setNotice("Payroll reopened to DRAFT and recorded in audit log.");
    } finally {
      setBusy(false);
    }
  }

  const departments = useMemo(() => {
    const set = new Set<string>();
    for (const i of period.items) if (i.department) set.add(i.department);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [period.items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return period.items.filter((item) => {
      if (department && item.department !== department) return false;
      if (q) {
        const hit =
          item.employeeCode.toLowerCase().includes(q) ||
          item.fullName.toLowerCase().includes(q) ||
          (item.department?.toLowerCase().includes(q) ?? false);
        if (!hit) return false;
      }
      return true;
    });
  }, [period.items, search, department]);

  const blockers = period.validationSummary?.employeesWithBlockers ?? [];
  const warnings = period.validationSummary?.employeesWithWarnings ?? [];
  const closeStep = getCloseStep(period.status);

  return (
    <div className="space-y-5">
      {/* Header & Close Actions */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-foreground">
              Monthly Payroll
            </h1>
            <Badge dot variant={statusVariant(period.status)}>
              {period.status.replaceAll("_", " ")}
            </Badge>
          </div>
          <p className="text-[13px] text-muted font-mono">
            {period.periodStart} → {period.periodEnd}
            {period.lockedBy && (
              <span className="ml-2 font-sans text-subtle">
                · Locked by {period.lockedBy}
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center overflow-hidden rounded-[7px] border border-border-strong bg-surface shadow-[0_1px_1px_rgba(14,17,22,0.04)]">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="border-r border-border px-2.5 py-2 text-muted hover:bg-surface-hover hover:text-foreground cursor-pointer"
              aria-label="Previous month"
              disabled={loading || busy}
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
              disabled={loading || busy}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {period.status !== "LOCKED" && (
            <Button onClick={handleGeneratePreview} disabled={busy || loading}>
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              {period.id ? "Recalculate" : "Generate Preview"}
            </Button>
          )}

          {period.status === "READY_FOR_REVIEW" && (
            <Button variant="dark" onClick={handleApprove} disabled={busy}>
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              Approve Payroll
            </Button>
          )}

          {period.status === "APPROVED" && (
            <Button variant="dark" onClick={() => setConfirmLockOpen(true)} disabled={busy}>
              <Lock className="h-3.5 w-3.5" />
              Lock Period
            </Button>
          )}

          {(period.status === "LOCKED" || period.status === "APPROVED") && (
            <Button
              variant="secondary"
              onClick={() => setReopenOpen(true)}
              disabled={busy}
            >
              <LockOpen className="h-3.5 w-3.5" />
              Reopen
            </Button>
          )}
        </div>
      </div>

      {/* Horizontal Payroll Close Pipeline Stepper */}
      <div className="grid grid-cols-2 divide-x divide-y divide-border overflow-hidden rounded-[9px] border border-border bg-surface text-[12px] sm:grid-cols-4 sm:divide-y-0">
        {[
          { num: 1, label: "Calculate Preview" },
          { num: 2, label: "Clear Blockers" },
          { num: 3, label: "Approve Totals" },
          { num: 4, label: "Finalize & Lock" },
        ].map((step) => {
          const done = closeStep > step.num;
          const active = closeStep === step.num;
          return (
            <div
              key={step.num}
              className={`flex items-center gap-2.5 px-4 py-2.5 ${
                active ? "bg-brand-soft/60" : ""
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10.5px] font-bold ${
                  done
                    ? "bg-success text-white"
                    : active
                      ? "bg-brand text-white"
                      : "border border-border-strong bg-surface-muted text-subtle"
                }`}
              >
                {done ? <Check className="h-3 w-3" strokeWidth={2.5} /> : step.num}
              </span>
              <span
                className={`truncate font-semibold ${
                  done || active ? "text-foreground" : "text-subtle"
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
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

      {/* Blockers & Warnings */}
      {blockers.length > 0 && (
        <div className="space-y-2 rounded-[9px] border border-danger-border bg-danger-soft px-4 py-3.5">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-danger">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>
              Approval blocked — {period.validationSummary?.blockerCount} issue(s) across {blockers.length} employee(s)
            </span>
          </div>
          <ul className="list-disc space-y-1 pl-6 text-[12px] text-danger">
            {blockers.slice(0, 12).map((b) => (
              <li key={b.employeeId}>
                <strong>
                  {b.employeeCode} · {b.fullName}:
                </strong>{" "}
                {b.messages.join(" ")}
              </li>
            ))}
          </ul>
          {blockers.length > 12 && (
            <p className="pl-6 text-[12px] text-danger">
              …and {blockers.length - 12} more employee(s). Resolve missing attendance or salaries and recalculate.
            </p>
          )}
        </div>
      )}

      {warnings.length > 0 && (
        <div className="space-y-1.5 rounded-[9px] border border-warning-border bg-warning-soft px-4 py-3">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-warning">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Review warnings ({period.validationSummary?.warningCount})
            </span>
          </div>
          <ul className="list-disc space-y-1 pl-6 text-[12px] text-warning">
            {warnings.slice(0, 8).map((w) => (
              <li key={w.employeeId}>
                <strong>
                  {w.employeeCode} · {w.fullName}:
                </strong>{" "}
                {w.messages.join(" ")}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* High-Contrast Totals Ledger Strip */}
      <div className="grid grid-cols-2 divide-x divide-y divide-border overflow-hidden rounded-[10px] border border-border bg-surface shadow-[0_1px_2px_rgba(14,17,22,0.03)] lg:grid-cols-5 lg:divide-y-0">
        <div className="px-4 py-4">
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
            Employees
          </div>
          <div className="mt-1.5 text-[22px] font-semibold leading-none tabular-nums text-foreground">
            {period.totals.employeeCount}
          </div>
        </div>
        <div className="px-4 py-4">
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
            Basic Salary
          </div>
          <div className="mt-1.5 text-[18px] font-semibold leading-none tabular-nums text-foreground">
            {formatQAR(period.totals.basicSalaryTotal)}
          </div>
        </div>
        <div className="px-4 py-4">
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
            Deductions
          </div>
          <div className="mt-1.5 text-[18px] font-semibold leading-none tabular-nums text-danger">
            −{formatQAR(period.totals.absenceDeductionTotal)}
          </div>
        </div>
        <div className="px-4 py-4">
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
            Approved OT ({formatMinutesLabel(period.totals.overtimeMinutesTotal)})
          </div>
          <div className="mt-1.5 text-[18px] font-semibold leading-none tabular-nums text-success">
            +{formatQAR(period.totals.overtimeAmountTotal)}
          </div>
        </div>
        <div className="col-span-2 bg-rail px-5 py-4 text-white lg:col-span-1">
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#7aa2ff]">
            Net Payroll Total
          </div>
          <div className="mt-1.5 text-[20px] font-semibold leading-none tabular-nums">
            {formatQAR(period.totals.netSalaryTotal)}
          </div>
        </div>
      </div>

      {/* Unified Payroll Table Card */}
      <div className="overflow-hidden rounded-[10px] border border-border bg-surface shadow-[0_1px_2px_rgba(14,17,22,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-muted/50 px-4 py-3">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ID, name, department..."
                className="h-8 pl-8 text-[12.5px]"
              />
            </div>
            <div className="w-44">
              <Select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="h-8 text-[12.5px]"
              >
                <option value="">All departments</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {period.id && period.items.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex overflow-hidden rounded-[6px] border border-border-strong bg-surface">
                <a
                  href={`/api/reports/payroll?year=${year}&month=${month}&format=pdf`}
                  className="inline-flex h-8 items-center gap-1 border-r border-border px-2.5 text-[11.5px] font-semibold text-secondary hover:bg-surface-hover hover:text-foreground"
                >
                  <Download className="h-3 w-3" /> PDF
                </a>
                <a
                  href={`/api/reports/payroll?year=${year}&month=${month}&format=xlsx`}
                  className="inline-flex h-8 items-center gap-1 border-r border-border px-2.5 text-[11.5px] font-semibold text-secondary hover:bg-surface-hover hover:text-foreground"
                >
                  <Download className="h-3 w-3" /> XLSX
                </a>
                <a
                  href={`/api/reports/payroll?year=${year}&month=${month}&format=csv`}
                  className="inline-flex h-8 items-center gap-1 px-2.5 text-[11.5px] font-semibold text-secondary hover:bg-surface-hover hover:text-foreground"
                >
                  <Download className="h-3 w-3" /> CSV
                </a>
              </div>
              <a
                href={`/api/payroll/periods/${period.id}/payslips/zip`}
                className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-brand-border bg-brand-soft px-3 text-[11.5px] font-semibold text-brand hover:bg-[#e1e8ff]"
              >
                <FileArchive className="h-3.5 w-3.5" />
                Payslips ZIP
              </a>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="border-b border-border bg-surface-muted/80">
              <tr>
                <th className="px-4 py-2.5 th-label">Employee</th>
                <th className="px-3 py-2.5 th-label text-right">Basic Salary</th>
                <th className="px-3 py-2.5 th-label text-right">Pres</th>
                <th className="px-3 py-2.5 th-label text-right">Abs</th>
                <th className="px-3 py-2.5 th-label text-right">OFF</th>
                <th className="px-3 py-2.5 th-label text-right">Deduction</th>
                <th className="px-3 py-2.5 th-label text-right">Approved OT</th>
                <th className="px-3 py-2.5 th-label text-right">Net Salary</th>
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
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-16 text-center">
                    <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-muted text-subtle">
                      <ReceiptText className="h-5 w-5" />
                    </div>
                    <p className="mt-3 text-[13.5px] font-semibold text-foreground">
                      {period.id
                        ? "No matching payroll rows"
                        : `No payroll preview for ${MONTH_NAMES[month - 1]} ${year}`}
                    </p>
                    <p className="mt-1 text-[12.5px] text-muted">
                      Click &ldquo;Generate Preview&rdquo; to calculate exact QAR salaries from attendance and approved overtime.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const hasBlocker = item.calculationBreakdown.issues.some(
                    (i) => i.severity === "BLOCKER"
                  );
                  return (
                    <tr
                      key={item.id}
                      className={
                        hasBlocker
                          ? "bg-danger-soft/35 hover:bg-danger-soft/55"
                          : "hover:bg-surface-hover/60"
                      }
                    >
                      <td className="px-4 py-2.5">
                        <div className="text-[13px] font-semibold text-foreground">
                          {item.fullName}
                        </div>
                        <div className="flex items-center gap-2 font-mono text-[11px] text-subtle">
                          <span>{item.employeeCode}</span>
                          {item.calculationBreakdown.unmarkedDays > 0 && (
                            <span className="font-sans font-semibold text-danger">
                              · {item.calculationBreakdown.unmarkedDays} unmarked
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right text-[13px] tabular-nums text-secondary">
                        {formatQAR(item.basicSalarySnapshot)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-[12px] tabular-nums text-muted">
                        {item.presentDays}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-[12px] tabular-nums text-muted">
                        {item.absentDays}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-[12px] font-semibold tabular-nums text-brand">
                        {item.weeklyOffDays}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right text-[13px] tabular-nums text-danger">
                        {formatQAR(item.absenceDeduction)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right text-[13px] tabular-nums text-success">
                        {formatQAR(item.overtimeAmount)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right text-[13.5px] font-semibold tabular-nums text-foreground">
                        {formatQAR(item.netSalary)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setSelectedItem(item)}
                          >
                            <Calculator className="h-3.5 w-3.5 text-brand" />
                            Explain
                          </Button>
                          {period.id && (
                            <a
                              href={`/api/payroll/periods/${period.id}/payslips/${item.employeeId}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-border-strong bg-surface text-secondary hover:bg-surface-hover hover:text-foreground"
                              title="Download PDF Payslip"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Receipt-Style Calculation Breakdown Modal */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1116]/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[12px] border border-border bg-surface shadow-[0_24px_60px_-14px_rgba(14,17,22,0.35)]">
            <div className="flex items-start justify-between border-b border-border px-6 py-4">
              <div>
                <h2 className="text-[15.5px] font-semibold tracking-[-0.015em] text-foreground">
                  How was this salary calculated?
                </h2>
                <p className="mt-0.5 text-[12px] text-muted">
                  <span className="font-mono font-semibold text-secondary">
                    {selectedItem.employeeCode}
                  </span>{" "}
                  · {selectedItem.fullName} · {MONTH_NAMES[month - 1]} {year}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="rounded-[6px] p-1.5 text-subtle hover:bg-surface-hover hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-5 overflow-y-auto p-6 text-[12.5px]">
              <div className="grid grid-cols-2 divide-x divide-y divide-border overflow-hidden rounded-[8px] border border-border bg-surface-muted/50 sm:grid-cols-3 sm:divide-y-0">
                <div className="p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">
                    Basic Salary
                  </div>
                  <div className="mt-1 font-semibold tabular-nums text-foreground">
                    {formatQAR(selectedItem.basicSalarySnapshot)}
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">
                    Calculation Basis
                  </div>
                  <div className="mt-1 font-mono font-semibold tabular-nums text-foreground">
                    {selectedItem.divisorSnapshot} days
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">
                    Daily Rate
                  </div>
                  <div className="mt-1 font-mono font-semibold tabular-nums text-foreground">
                    {formatQAR(selectedItem.dailyRateSnapshot)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-6 gap-y-2 rounded-[8px] border border-border-subtle bg-surface-muted/30 px-4 py-3 text-[12px] sm:grid-cols-4">
                <div>
                  <span className="text-subtle">Present:</span>{" "}
                  <strong className="tabular-nums text-foreground">
                    {selectedItem.presentDays}
                  </strong>
                </div>
                <div>
                  <span className="text-subtle">Absent:</span>{" "}
                  <strong className="tabular-nums text-danger">
                    {selectedItem.absentDays}
                  </strong>
                </div>
                <div>
                  <span className="text-subtle">Weekly OFF:</span>{" "}
                  <strong className="tabular-nums text-brand">
                    {selectedItem.weeklyOffDays} (paid)
                  </strong>
                </div>
                <div>
                  <span className="text-subtle">Leave (P/U):</span>{" "}
                  <strong className="tabular-nums text-foreground">
                    {selectedItem.paidLeaveDays}/{selectedItem.unpaidLeaveDays}
                  </strong>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
                  Calculation Summary
                </div>
                <div className="divide-y divide-border-subtle rounded-[8px] border border-border">
                  {selectedItem.calculationBreakdown.steps.map((step, i) => (
                    <div
                      key={i}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
                    >
                      <div>
                        <div className="font-semibold text-foreground">
                          {step.label}
                        </div>
                        <div className="font-mono text-[11px] text-subtle">
                          {step.formula}
                        </div>
                      </div>
                      <div className="font-mono font-semibold tabular-nums text-foreground">
                        {step.result}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {selectedItem.calculationBreakdown.unmarkedDates.length > 0 && (
                <div className="rounded-[8px] border border-danger-border bg-danger-soft px-3.5 py-2.5 text-[12px] text-danger">
                  <strong>Unmarked dates blocking finalization:</strong>{" "}
                  <span className="font-mono">
                    {selectedItem.calculationBreakdown.unmarkedDates.join(", ")}
                  </span>
                </div>
              )}

              {selectedItem.calculationBreakdown.approvedOvertimeItems.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
                    Included Approved Overtime
                  </div>
                  <div className="divide-y divide-border-subtle rounded-[8px] border border-border text-[12px]">
                    {selectedItem.calculationBreakdown.approvedOvertimeItems.map(
                      (ot) => (
                        <div
                          key={ot.id}
                          className="flex items-center justify-between px-4 py-2"
                        >
                          <span className="font-mono text-muted">
                            {ot.date} · {ot.category} · {ot.durationMinutes}m ({ot.method})
                          </span>
                          <span className="font-semibold tabular-nums text-foreground">
                            {formatQAR(ot.amount)}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rail-border bg-rail px-6 py-4 text-white">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#7aa2ff]">
                  Net Salary Payable
                </div>
                <div className="text-[20px] font-semibold tabular-nums">
                  {formatQAR(selectedItem.netSalary)}
                </div>
              </div>
              {period.id && (
                <a
                  href={`/api/payroll/periods/${period.id}/payslips/${selectedItem.employeeId}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-[7px] bg-brand px-4 text-[12.5px] font-semibold text-white hover:bg-brand-hover"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download PDF Payslip
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lock Modal */}
      {confirmLockOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1116]/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md space-y-4 rounded-[12px] border border-border bg-surface p-6 shadow-[0_20px_50px_-12px_rgba(14,17,22,0.28)]">
            <h2 className="text-[15px] font-semibold text-foreground">
              Lock {MONTH_NAMES[month - 1]} {year} payroll?
            </h2>
            <p className="text-[13px] leading-relaxed text-muted">
              Locking finalizes this month&apos;s salaries, attendance, and overtime. Future salary or rate changes will not affect finalized figures.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setConfirmLockOpen(false)}
              >
                Cancel
              </Button>
              <Button variant="dark" size="sm" onClick={handleLock}>
                <Lock className="h-3.5 w-3.5" />
                Confirm Lock
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Reopen Modal */}
      {reopenOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1116]/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md space-y-4 rounded-[12px] border border-border bg-surface p-6 shadow-[0_20px_50px_-12px_rgba(14,17,22,0.28)]">
            <h2 className="text-[15px] font-semibold text-foreground">
              Reopen {MONTH_NAMES[month - 1]} {year} payroll
            </h2>
            <p className="text-[13px] text-muted">
              Provide a clear reason. This change will be recorded in the history log.
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="reopen-reason">Reason *</Label>
              <Textarea
                id="reopen-reason"
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="e.g. Correcting late-reported overtime entry..."
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setReopenOpen(false);
                  setReopenReason("");
                }}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                disabled={reopenReason.trim().length < 5 || busy}
                onClick={handleReopen}
              >
                Reopen to Draft
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
