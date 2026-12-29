"use client";

import { useState, useCallback } from "react";
import {
  Calculator,
  CheckCircle2,
  Download,
  FileArchive,
  FileText,
  HelpCircle,
  Lock,
  Unlock,
  X,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type { PayCalculationStep } from "@/services/payroll-engine.service";

interface PayrollItemView {
  id: string;
  employeeId: string;
  supplierId: string;
  supplierName: string;
  salaryModel: "SPLIT_BASIC_OT" | "ALL_IN_DAILY";
  tCardNo: string;
  fullName: string;
  totalHours: string;
  presentDays: string;
  offDays: string;
  absentDays: number;
  noDutyDays: number;
  totalDays: string;
  divisorDays: number;
  monthlyPackage: string;
  basicPool: string | null;
  dailyRate: string;
  basicSalary: string;
  otHours: string;
  otHourlyRate: string | null;
  otSalary: string;
  addition: string;
  deduction: string;
  refreshment: string;
  totalSalary: string;
  exactFinalSalary: string;
  finalSalaryRounded: string;
  steps: PayCalculationStep[];
}

interface PayrollViewData {
  year: number;
  month: number;
  monthLabel: string;
  period: {
    id: string;
    status: "DRAFT" | "NEEDS_REVIEW" | "APPROVED" | "LOCKED";
    approvedBy: string | null;
    approvedAt: string | null;
    lockedBy: string | null;
    lockedAt: string | null;
    updatedAt: string;
  } | null;
  suppliers: Array<{ id: string; name: string; salaryModel: string }>;
  supplierSummaries: Array<{
    supplierId: string;
    supplierName: string;
    salaryModel: "SPLIT_BASIC_OT" | "ALL_IN_DAILY";
    workerCount: number;
    totalHours: string;
    basicSalary: string;
    otSalary: string;
    addition: string;
    deduction: string;
    refreshment: string;
    totalSalary: string;
    exactFinalSalary: string;
    finalSalaryRounded: string;
  }>;
  totals: {
    workerCount: number;
    totalHours: string;
    basicSalary: string;
    otSalary: string;
    addition: string;
    deduction: string;
    refreshment: string;
    totalSalary: string;
    exactFinalSalary: string;
    finalSalaryRounded: string;
  };
  items: PayrollItemView[];
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function money(val: string | number): string {
  return Number(val).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function PayrollClient({ initialData }: { initialData: PayrollViewData }) {
  const [data, setData] = useState<PayrollViewData>(initialData);
  const [year, setYear] = useState(initialData.year);
  const [month, setMonth] = useState(initialData.month);
  const [supplierId, setSupplierId] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [explainItem, setExplainItem] = useState<PayrollItemView | null>(null);
  const [adjEdits, setAdjEdits] = useState<
    Record<string, { addition: string; deduction: string; refreshment: string }>
  >({});
  const [savingItemId, setSavingItemId] = useState<string | null>(null);

  const loadPayroll = useCallback(
    async (opts?: { year?: number; month?: number; supplierId?: string }) => {
      const y = opts?.year ?? year;
      const m = opts?.month ?? month;
      const sup = opts?.supplierId ?? supplierId;
      const sp = new URLSearchParams({ year: String(y), month: String(m) });
      if (sup) sp.set("supplierId", sup);
      const res = await fetch(`/api/payroll/periods?${sp.toString()}`);
      if (res.ok) {
        setData(await res.json());
        setAdjEdits({});
      }
    },
    [year, month, supplierId]
  );

  async function calculatePayroll() {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/payroll/periods/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year, month }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: json.error ?? "Could not calculate payroll." });
        return;
      }
      setData(json);
      setSupplierId("");
      setAdjEdits({});
      setNotice({
        type: "ok",
        text: `Calculated payroll for ${json.totals.workerCount} worker${json.totals.workerCount === 1 ? "" : "s"}. Manual additions, deductions, and refreshments were preserved.`,
      });
    } catch {
      setNotice({ type: "err", text: "Network error while calculating payroll." });
    } finally {
      setBusy(false);
    }
  }

  async function saveAdjustment(it: PayrollItemView) {
    const edit = adjEdits[it.id];
    if (!edit) return;
    setSavingItemId(it.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/payroll/items/${it.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(edit),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: json.error ?? "Could not update adjustment." });
        return;
      }
      setAdjEdits((prev) => {
        const copy = { ...prev };
        delete copy[it.id];
        return copy;
      });
      await loadPayroll();
    } finally {
      setSavingItemId(null);
    }
  }

  async function runAction(action: "approve" | "lock" | "reopen") {
    if (!data.period) return;
    if (action === "reopen") {
      const confirmed = window.confirm(
        "Reopen this locked payroll month? This will allow editing adjustments and roster entries again."
      );
      if (!confirmed) return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/payroll/periods/${data.period.id}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "reopen" ? { reason: "Reopened by administrator" } : {}),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: json.error ?? `Could not ${action} payroll.` });
        return;
      }
      await loadPayroll();
      setNotice({
        type: "ok",
        text:
          action === "approve"
            ? "Payroll approved and ready to lock."
            : action === "lock"
              ? "Payroll finalized and locked."
              : "Payroll reopened for review.",
      });
    } finally {
      setBusy(false);
    }
  }

  const isLocked = data.period?.status === "LOCKED";
  const exportQs = new URLSearchParams({ year: String(year), month: String(month) });
  if (supplierId) exportQs.set("supplierId", supplierId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[22px] font-bold tracking-[-0.02em] text-foreground">
              Monthly Payroll — {data.monthLabel}
            </h1>
            {data.period && (
              <Badge
                variant={
                  data.period.status === "LOCKED"
                    ? "success"
                    : data.period.status === "APPROVED"
                      ? "brand"
                      : data.period.status === "NEEDS_REVIEW"
                        ? "warning"
                        : "default"
                }
              >
                {data.period.status.replace("_", " ")}
              </Badge>
            )}
          </div>
          <p className="mt-1 text-[13.5px] text-muted">
            Supplier-grouped salaries calculated from ETAS hours and paid OFF days with inline Addition, Deduction, and Refreshment editing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            className="w-[135px]"
            value={String(month)}
            onChange={(e) => {
              const m = Number(e.target.value);
              setMonth(m);
              loadPayroll({ month: m });
            }}
          >
            {MONTHS.map((name, idx) => (
              <option key={name} value={String(idx + 1)}>
                {name}
              </option>
            ))}
          </Select>
          <Select
            className="w-[96px]"
            value={String(year)}
            onChange={(e) => {
              const y = Number(e.target.value);
              setYear(y);
              loadPayroll({ year: y });
            }}
          >
            {[2024, 2025, 2026, 2027, 2028].map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </Select>
          {!isLocked && (
            <Button onClick={calculatePayroll} disabled={busy}>
              <Calculator className="h-4 w-4" />
              {busy
                ? "Calculating…"
                : data.period
                  ? "Recalculate"
                  : "Calculate Payroll"}
            </Button>
          )}
        </div>
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-[8px] border px-4 py-3 text-[13px] ${
            notice.type === "ok"
              ? "border-success/30 bg-success-soft text-success"
              : "border-danger/30 bg-danger-soft text-danger"
          }`}
        >
          {notice.type === "ok" && <CheckCircle2 className="h-4 w-4 shrink-0" />}
          {notice.text}
        </div>
      )}

      {/* Supplier Filter Tabs & Export Actions */}
      {data.period && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSupplierId("");
                loadPayroll({ supplierId: "" });
              }}
              className={`rounded-[6px] border px-3 py-1.5 text-[12px] font-semibold cursor-pointer ${
                supplierId === ""
                  ? "border-[#101218] bg-[#101218] text-white"
                  : "border-border-strong bg-surface text-secondary hover:bg-surface-hover"
              }`}
            >
              All Suppliers ({data.supplierSummaries.reduce((a, b) => a + b.workerCount, 0)})
            </button>
            {data.supplierSummaries.map((g) => (
              <button
                key={g.supplierId}
                type="button"
                onClick={() => {
                  setSupplierId(g.supplierId);
                  loadPayroll({ supplierId: g.supplierId });
                }}
                className={`rounded-[6px] border px-3 py-1.5 text-[12px] font-semibold cursor-pointer ${
                  supplierId === g.supplierId
                    ? "border-brand bg-brand text-white"
                    : "border-border-strong bg-surface text-secondary hover:bg-surface-hover"
                }`}
              >
                {g.supplierName} ({g.workerCount})
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href={`/api/reports/payroll?${exportQs.toString()}&format=xlsx`}
              className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-border-strong bg-surface px-3 text-[12px] font-medium text-foreground hover:bg-surface-hover"
            >
              <Download className="h-3.5 w-3.5 text-brand" />
              Excel Workbook
            </a>
            <a
              href={`/api/reports/payroll?${exportQs.toString()}&format=pdf`}
              className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-border-strong bg-surface px-3 text-[12px] font-medium text-foreground hover:bg-surface-hover"
            >
              <FileText className="h-3.5 w-3.5 text-brand" />
              Register PDF
            </a>
            <a
              href={`/api/payroll/periods/${data.period.id}/payslips/zip${supplierId ? `?supplierId=${supplierId}` : ""}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-border-strong bg-surface px-3 text-[12px] font-medium text-foreground hover:bg-surface-hover"
            >
              <FileArchive className="h-3.5 w-3.5 text-brand" />
              Payslips ZIP
            </a>
            {(data.period.status === "DRAFT" || data.period.status === "NEEDS_REVIEW") && (
              <Button size="sm" variant="secondary" onClick={() => runAction("approve")} disabled={busy}>
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approve
              </Button>
            )}
            {data.period.status === "APPROVED" && (
              <Button size="sm" onClick={() => runAction("lock")} disabled={busy}>
                <Lock className="h-3.5 w-3.5" />
                Lock Payroll
              </Button>
            )}
            {isLocked && (
              <Button size="sm" variant="secondary" onClick={() => runAction("reopen")} disabled={busy}>
                <Unlock className="h-3.5 w-3.5" />
                Reopen
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Totals Strip */}
      {data.period && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: "Basic / Base", value: data.totals.basicSalary },
            { label: "OT Salary", value: data.totals.otSalary },
            { label: "Additions", value: data.totals.addition },
            {
              label: "Deductions + Refr.",
              value: (
                Number(data.totals.deduction) + Number(data.totals.refreshment)
              ).toFixed(2),
            },
            {
              label: "Final Payable (Rounded)",
              value: data.totals.finalSalaryRounded,
              accent: true,
            },
          ].map((k) => (
            <Card
              key={k.label}
              className={k.accent ? "border-brand bg-[#101218] text-white" : ""}
            >
              <CardContent className="p-4">
                <div
                  className={`text-[11px] font-medium uppercase tracking-[0.04em] ${
                    k.accent ? "text-[#94a3b8]" : "text-muted"
                  }`}
                >
                  {k.label}
                </div>
                <div className="mt-1 font-mono text-[19px] font-bold tabular-nums">
                  QAR {money(k.value)}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Detailed Payroll Table */}
      <Card>
        <CardContent className="p-0">
          {!data.period || data.items.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <Calculator className="mb-3 h-8 w-8 text-subtle" />
              <p className="text-[14px] font-semibold text-foreground">
                Payroll has not been calculated for {data.monthLabel}
              </p>
              <p className="mt-1 max-w-md text-[12.5px] text-muted">
                First upload ETAS hours on the ETAS Import page, then click &ldquo;Calculate Payroll&rdquo; above.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12px]">
                <thead className="border-b border-border bg-surface-muted/80 text-[10.5px] font-semibold uppercase tracking-[0.04em] text-muted">
                  <tr>
                    <th className="px-3 py-2.5">Worker</th>
                    <th className="px-3 py-2.5">Supplier</th>
                    <th className="px-3 py-2.5 text-right">Hrs</th>
                    <th className="px-3 py-2.5 text-right">Days</th>
                    <th className="px-3 py-2.5 text-right">Basic</th>
                    <th className="px-3 py-2.5 text-right">OT</th>
                    <th className="px-3 py-2.5 text-right">Addition</th>
                    <th className="px-3 py-2.5 text-right">Deduction</th>
                    <th className="px-3 py-2.5 text-right">Refr.</th>
                    <th className="px-3 py-2.5 text-right">Final (QAR)</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {data.items.map((it) => {
                    const edit = adjEdits[it.id] ?? {
                      addition: it.addition,
                      deduction: it.deduction,
                      refreshment: it.refreshment,
                    };
                    const isDirty = Boolean(adjEdits[it.id]);
                    return (
                      <tr key={it.id} className="hover:bg-surface-hover/40">
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-foreground">{it.fullName}</div>
                          <div className="font-mono text-[10.5px] text-subtle">
                            {it.tCardNo}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-muted">
                          <div>{it.supplierName}</div>
                          <div className="text-[10px] text-subtle">
                            {it.salaryModel === "SPLIT_BASIC_OT" ? "Split+OT" : "All-In"}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {it.totalHours}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          <div>{Number(it.totalDays).toFixed(2)}</div>
                          <div className="text-[10px] text-subtle">
                            {Number(it.presentDays).toFixed(1)}+{Number(it.offDays).toFixed(0)}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {money(it.basicSalary)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-muted">
                          {it.salaryModel === "SPLIT_BASIC_OT" ? money(it.otSalary) : "—"}
                        </td>
                        <td className="px-2 py-2 text-right">
                          <Input
                            disabled={isLocked}
                            className="h-7 w-[72px] text-right font-mono text-[11.5px]"
                            value={edit.addition}
                            onChange={(e) =>
                              setAdjEdits((prev) => ({
                                ...prev,
                                [it.id]: { ...edit, addition: e.target.value },
                              }))
                            }
                          />
                        </td>
                        <td className="px-2 py-2 text-right">
                          <Input
                            disabled={isLocked}
                            className="h-7 w-[72px] text-right font-mono text-[11.5px]"
                            value={edit.deduction}
                            onChange={(e) =>
                              setAdjEdits((prev) => ({
                                ...prev,
                                [it.id]: { ...edit, deduction: e.target.value },
                              }))
                            }
                          />
                        </td>
                        <td className="px-2 py-2 text-right">
                          <Input
                            disabled={isLocked}
                            className="h-7 w-[72px] text-right font-mono text-[11.5px]"
                            value={edit.refreshment}
                            onChange={(e) =>
                              setAdjEdits((prev) => ({
                                ...prev,
                                [it.id]: { ...edit, refreshment: e.target.value },
                              }))
                            }
                          />
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          <div className="font-bold text-foreground">
                            {money(it.finalSalaryRounded)}
                          </div>
                          {it.exactFinalSalary !== it.finalSalaryRounded && (
                            <div className="text-[10px] text-subtle">
                              exact {money(it.exactFinalSalary)}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            {isDirty && (
                              <Button
                                size="sm"
                                className="h-7 px-2 text-[11px]"
                                disabled={savingItemId === it.id}
                                onClick={() => saveAdjustment(it)}
                              >
                                Save
                              </Button>
                            )}
                            <button
                              type="button"
                              title="View calculation steps"
                              onClick={() => setExplainItem(it)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-border-strong bg-surface text-muted hover:bg-surface-hover hover:text-brand cursor-pointer"
                            >
                              <HelpCircle className="h-3.5 w-3.5" />
                            </button>
                            <a
                              href={`/api/payroll/periods/${data.period!.id}/payslips/${it.employeeId}`}
                              title="Download PDF Payslip"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-border-strong bg-surface text-muted hover:bg-surface-hover hover:text-brand"
                            >
                              <FileText className="h-3.5 w-3.5" />
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Explain Calculation Modal */}
      {explainItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1116]/60 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-[12px] border border-border bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <h2 className="text-[15px] font-bold text-foreground">
                  {explainItem.fullName}
                </h2>
                <p className="text-[12px] text-muted">
                  {explainItem.tCardNo} · {explainItem.supplierName} ·{" "}
                  {explainItem.salaryModel === "SPLIT_BASIC_OT"
                    ? "Split Basic + OT"
                    : "All-In Daily Rate"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExplainItem(null)}
                className="rounded-md p-1 text-subtle hover:bg-surface-hover"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2.5 px-5 py-4">
              {explainItem.steps.map((st, idx) => (
                <div
                  key={idx}
                  className="flex items-start justify-between gap-3 border-b border-border-subtle pb-2 last:border-0"
                >
                  <div>
                    <div className="text-[12.5px] font-semibold text-foreground">
                      {st.label}
                    </div>
                    <div className="font-mono text-[11px] text-muted">{st.formula}</div>
                  </div>
                  <div className="font-mono text-[12.5px] font-bold text-foreground text-right whitespace-nowrap">
                    {st.result}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end border-t border-border px-5 py-3">
              <Button variant="secondary" size="sm" onClick={() => setExplainItem(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
