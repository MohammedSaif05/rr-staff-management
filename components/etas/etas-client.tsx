"use client";

import { useState, useCallback } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  Upload,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type { EtasPreviewResult } from "@/services/etas.service";

interface EtasPageData {
  year: number;
  month: number;
  monthLabel: string;
  isLocked: boolean;
  suppliers: Array<{ id: string; name: string }>;
  batches: Array<{
    id: string;
    fileName: string;
    supplierName: string;
    rowCount: number;
    matchedCount: number;
    unmatchedCount: number;
    uploadedBy: string;
    createdAt: string;
    warnings: string[];
  }>;
  summaries: Array<{
    id: string;
    employeeId: string;
    tCardNo: string;
    fullName: string;
    supplierId: string;
    supplierName: string;
    department: string | null;
    totalHours: string;
    presentDays: string;
    rosterOffDays: number;
    confirmedOffDays: string;
    rosterAbsentDays: number;
    rosterNoDutyDays: number;
    partialShiftCount: number;
    etasAbsentCount: number;
    mismatchFlags: string[];
  }>;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function EtasClient({ initialData }: { initialData: EtasPageData }) {
  const [data, setData] = useState<EtasPageData>(initialData);
  const [year, setYear] = useState(initialData.year);
  const [month, setMonth] = useState(initialData.month);
  const [supplierId, setSupplierId] = useState("");
  const [uploading, setUploading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [preview, setPreview] = useState<EtasPreviewResult | null>(null);
  const [offEdits, setOffEdits] = useState<Record<string, string>>({});
  const [savingOffId, setSavingOffId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadSummaries = useCallback(
    async (opts?: { year?: number; month?: number; supplierId?: string }) => {
      const y = opts?.year ?? year;
      const m = opts?.month ?? month;
      const sup = opts?.supplierId ?? supplierId;
      const sp = new URLSearchParams({ year: String(y), month: String(m) });
      if (sup) sp.set("supplierId", sup);
      const res = await fetch(`/api/etas?${sp.toString()}`);
      if (res.ok) {
        setData(await res.json());
        setOffEdits({});
      }
    },
    [year, month, supplierId]
  );

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setNotice(null);
    setPreview(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("year", String(year));
      fd.append("month", String(month));
      if (supplierId) fd.append("supplierId", supplierId);
      const res = await fetch("/api/etas/preview", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: json.error ?? "Could not read ETAS file." });
        return;
      }
      setPreview(json.preview);
    } catch {
      setNotice({ type: "err", text: "Network error while reading ETAS file." });
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleCommit() {
    if (!preview) return;
    setCommitting(true);
    setNotice(null);
    try {
      const res = await fetch("/api/etas/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preview, supplierId: supplierId || undefined }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: json.error ?? "Could not save ETAS import." });
        return;
      }
      setNotice({
        type: "ok",
        text: `Imported ETAS hours for ${json.result.importedWorkers} matched worker${json.result.importedWorkers === 1 ? "" : "s"}. Review OFF days below, then run Payroll.`,
      });
      setPreview(null);
      await loadSummaries();
    } catch {
      setNotice({ type: "err", text: "Network error while saving ETAS data." });
    } finally {
      setCommitting(false);
    }
  }

  async function saveOffDays(summaryId: string) {
    const val = offEdits[summaryId];
    if (val === undefined) return;
    setSavingOffId(summaryId);
    setNotice(null);
    try {
      const res = await fetch(`/api/etas/${summaryId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmedOffDays: val }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: json.error ?? "Could not update OFF days." });
        return;
      }
      setData((prev) => ({
        ...prev,
        summaries: prev.summaries.map((s) =>
          s.id === summaryId
            ? { ...s, confirmedOffDays: json.result.confirmedOffDays }
            : s
        ),
      }));
      setOffEdits((prev) => {
        const copy = { ...prev };
        delete copy[summaryId];
        return copy;
      });
    } finally {
      setSavingOffId(null);
    }
  }

  const tplQs = new URLSearchParams({ year: String(year), month: String(month) });
  if (supplierId) tplQs.set("supplierId", supplierId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[22px] font-bold tracking-[-0.02em] text-foreground">
              ETAS Hours Import &amp; Reconciliation
            </h1>
            {data.isLocked && (
              <Badge variant="success">
                <Lock className="mr-1 h-3 w-3 inline" />
                Payroll Locked
              </Badge>
            )}
          </div>
          <p className="mt-1 text-[13.5px] text-muted">
            Download a combined or per-supplier ETAS template, upload monthly hours, and verify against the shift roster before payroll.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/etas/template?${tplQs.toString()}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-border-strong bg-surface px-3.5 text-[12.5px] font-medium text-foreground hover:bg-surface-hover"
          >
            <Download className="h-4 w-4 text-brand" />
            Download {supplierId ? "Supplier" : "Combined"} Template
          </a>
          <Link
            href="/payroll"
            className="inline-flex h-9 items-center rounded-[7px] bg-brand px-3.5 text-[12.5px] font-semibold text-white hover:bg-brand-hover"
          >
            Go to Payroll
          </Link>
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

      {/* Filter & Upload Card */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <Select
              className="w-[140px]"
              value={String(month)}
              onChange={(e) => {
                const m = Number(e.target.value);
                setMonth(m);
                setPreview(null);
                loadSummaries({ month: m });
              }}
            >
              {MONTHS.map((name, idx) => (
                <option key={name} value={String(idx + 1)}>
                  {name}
                </option>
              ))}
            </Select>
            <Select
              className="w-[100px]"
              value={String(year)}
              onChange={(e) => {
                const y = Number(e.target.value);
                setYear(y);
                setPreview(null);
                loadSummaries({ year: y });
              }}
            >
              {[2024, 2025, 2026, 2027, 2028].map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </Select>
            <Select
              className="w-[190px]"
              value={supplierId}
              onChange={(e) => {
                setSupplierId(e.target.value);
                setPreview(null);
                loadSummaries({ supplierId: e.target.value });
              }}
            >
              <option value="">All Suppliers (Combined)</option>
              {data.suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>

          <label
            className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-[7px] bg-[#101218] px-4 text-[12.5px] font-semibold text-white hover:bg-[#1e2330] ${
              data.isLocked || uploading ? "pointer-events-none opacity-50" : ""
            }`}
          >
            <Upload className="h-4 w-4" />
            {uploading ? "Analyzing ETAS…" : "Upload ETAS .xlsx"}
            <input
              type="file"
              accept=".xlsx"
              className="sr-only"
              disabled={data.isLocked || uploading}
              onChange={handleUpload}
            />
          </label>
        </CardContent>
      </Card>

      {/* Live Preview Panel */}
      {preview && (
        <Card className="border-brand/40">
          <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3 border-b border-border bg-brand-soft/30">
            <div>
              <CardTitle className="text-[15px]">
                Preview: {preview.fileName}
              </CardTitle>
              <p className="mt-0.5 text-[12px] text-muted">
                Matched <strong>{preview.matchedCount}</strong> · Unmatched{" "}
                <strong>{preview.unmatchedCount}</strong> · Partial Shifts{" "}
                <strong>{preview.partialWorkerCount}</strong> · Mismatches{" "}
                <strong>{preview.mismatchWorkerCount}</strong>
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setPreview(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={committing || preview.matchedCount === 0}
                onClick={handleCommit}
              >
                {committing
                  ? "Saving…"
                  : `Confirm & Save ${preview.matchedCount} Workers`}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 p-4">
            {preview.warnings.length > 0 && (
              <div className="rounded-[7px] border border-warning/40 bg-warning-soft/50 p-3 text-[12px] text-foreground space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-warning">
                  <AlertTriangle className="h-4 w-4" />
                  Column header notice
                </div>
                {preview.warnings.map((w, idx) => (
                  <p key={idx}>{w}</p>
                ))}
              </div>
            )}

            <div className="overflow-x-auto max-h-[420px]">
              <table className="w-full text-left text-[12.5px]">
                <thead className="sticky top-0 border-b border-border bg-surface-muted text-[11px] font-semibold uppercase text-muted">
                  <tr>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">T-Card</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Supplier</th>
                    <th className="px-3 py-2 text-right">Total Hrs</th>
                    <th className="px-3 py-2 text-right">Present</th>
                    <th className="px-3 py-2 text-right">Roster OFF</th>
                    <th className="px-3 py-2 text-right">Partial</th>
                    <th className="px-3 py-2">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {preview.rows.map((r) => (
                    <tr key={`${r.rowNumber}-${r.tCardNo}`}>
                      <td className="px-3 py-2">
                        <Badge variant={r.matched ? "success" : "danger"}>
                          {r.matched ? "Matched" : "Unmatched"}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 font-mono font-medium">{r.tCardNo}</td>
                      <td className="px-3 py-2 font-medium text-foreground">
                        {r.employeeName ?? r.fileName}
                      </td>
                      <td className="px-3 py-2 text-muted">{r.supplierName ?? "—"}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {r.totalHours}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {Number(r.presentDays).toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                        {r.rosterOffDays}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {r.partialShiftCount}
                      </td>
                      <td className="px-3 py-2 text-[11.5px] text-warning">
                        {r.mismatchFlags.slice(0, 2).join("; ")}
                        {r.mismatchFlags.length > 2 ? ` (+${r.mismatchFlags.length - 2} more)` : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Saved Monthly Summaries */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-[15px]">
            Saved ETAS Hours — {data.monthLabel} ({data.summaries.length} workers)
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {data.summaries.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <FileSpreadsheet className="mb-2 h-8 w-8 text-subtle" />
              <p className="text-[14px] font-semibold text-foreground">
                No ETAS hours uploaded for {data.monthLabel}
              </p>
              <p className="mt-1 max-w-md text-[12.5px] text-muted">
                Download the template above, enter daily worked hours (12 or partial hours like 10.4), and upload it here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12.5px]">
                <thead className="border-y border-border bg-surface-muted/70 text-[11px] font-semibold uppercase tracking-[0.04em] text-muted">
                  <tr>
                    <th className="px-4 py-2.5">T-Card</th>
                    <th className="px-4 py-2.5">Employee</th>
                    <th className="px-4 py-2.5">Supplier</th>
                    <th className="px-4 py-2.5 text-right">Total Hrs</th>
                    <th className="px-4 py-2.5 text-right">Present</th>
                    <th className="px-4 py-2.5 text-right">Roster OFF</th>
                    <th className="px-4 py-2.5 text-right">Paid OFF (Editable)</th>
                    <th className="px-4 py-2.5 text-right">Absent / ND</th>
                    <th className="px-4 py-2.5 text-right">Total Days</th>
                    <th className="px-4 py-2.5">Flags</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {data.summaries.map((s) => {
                    const currentOff =
                      offEdits[s.id] !== undefined
                        ? offEdits[s.id]
                        : String(Number(s.confirmedOffDays));
                    const isDirty =
                      offEdits[s.id] !== undefined &&
                      offEdits[s.id] !== String(Number(s.confirmedOffDays));
                    const totalDays =
                      Number(s.presentDays) + (Number(currentOff) || 0);
                    return (
                      <tr key={s.id} className="hover:bg-surface-hover/40">
                        <td className="px-4 py-2.5 font-mono font-semibold text-foreground">
                          {s.tCardNo}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-foreground">
                          {s.fullName}
                        </td>
                        <td className="px-4 py-2.5 text-muted">{s.supplierName}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {s.totalHours}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {Number(s.presentDays).toFixed(2)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-muted">
                          {s.rosterOffDays}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Input
                              type="number"
                              step="0.5"
                              min="0"
                              max="31"
                              disabled={data.isLocked}
                              className="h-7 w-[68px] text-right font-mono text-[12px]"
                              value={currentOff}
                              onChange={(e) =>
                                setOffEdits((prev) => ({
                                  ...prev,
                                  [s.id]: e.target.value,
                                }))
                              }
                            />
                            {isDirty && (
                              <Button
                                size="sm"
                                className="h-7 px-2 text-[11px]"
                                disabled={savingOffId === s.id}
                                onClick={() => saveOffDays(s.id)}
                              >
                                Save
                              </Button>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-muted">
                          {s.rosterAbsentDays} / {s.rosterNoDutyDays}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-foreground">
                          {totalDays.toFixed(2)}
                        </td>
                        <td className="px-4 py-2.5 text-[11px]">
                          {s.mismatchFlags.length > 0 ? (
                            <span
                              className="text-warning font-medium"
                              title={s.mismatchFlags.join("\n")}
                            >
                              {s.mismatchFlags.length} mismatch
                              {s.mismatchFlags.length === 1 ? "" : "es"}
                            </span>
                          ) : s.partialShiftCount > 0 ? (
                            <span className="text-brand">
                              {s.partialShiftCount} partial
                            </span>
                          ) : (
                            <span className="text-success">Clean</span>
                          )}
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
    </div>
  );
}
