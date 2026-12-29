"use client";

import { useState, useCallback } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Lock,
  RotateCcw,
  Save,
  Upload,
} from "lucide-react";
import type { RosterImportPreview } from "@/services/roster.service";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

type ShiftCode = "MORNING_7" | "NIGHT_19" | "OFF" | "ABSENT" | "NO_DUTY";

interface RosterDay {
  day: number;
  dateIso: string;
  weekday: string;
  isFriday: boolean;
}

interface RosterRow {
  employeeId: string;
  tCardNo: string;
  rrcIdNo: string | null;
  fullName: string;
  supplierId: string;
  supplierName: string;
  department: string | null;
  hasInsurance: boolean;
  monthlyPackage: string;
  entries: Record<string, ShiftCode>;
  totals: {
    morningCount: number;
    nightCount: number;
    workingDays: number;
    offDays: number;
    absentDays: number;
    noDutyDays: number;
    unmarkedDays: number;
  };
}

interface RosterData {
  year: number;
  month: number;
  monthLabel: string;
  daysInMonth: number;
  days: RosterDay[];
  payrollStatus: string | null;
  isLocked: boolean;
  suppliers: Array<{ id: string; name: string }>;
  departments: string[];
  dailyTotals: Array<{
    dateIso: string;
    morning: number;
    night: number;
    off: number;
    absent: number;
    noDuty: number;
  }>;
  rows: RosterRow[];
}

const CODE_OPTIONS: Array<{
  code: ShiftCode | null;
  label: string;
  short: string;
  cellClass: string;
}> = [
  { code: "MORNING_7", label: "Morning (7)", short: "7", cellClass: "bg-blue-100 text-blue-900 border-blue-200" },
  { code: "NIGHT_19", label: "Night (19)", short: "19", cellClass: "bg-violet-100 text-violet-900 border-violet-200" },
  { code: "OFF", label: "Paid OFF", short: "OFF", cellClass: "bg-emerald-100 text-emerald-900 border-emerald-200" },
  { code: "ABSENT", label: "Absent (A)", short: "A", cellClass: "bg-red-100 text-red-900 border-red-200" },
  { code: "NO_DUTY", label: "No Duty (N)", short: "N", cellClass: "bg-amber-100 text-amber-900 border-amber-200" },
  { code: null, label: "Clear", short: "—", cellClass: "bg-surface text-subtle border-border-subtle" },
];

const SHORT_MAP: Record<ShiftCode, { text: string; cls: string }> = {
  MORNING_7: { text: "7", cls: "bg-blue-100 text-blue-900 font-bold" },
  NIGHT_19: { text: "19", cls: "bg-violet-100 text-violet-900 font-bold" },
  OFF: { text: "OFF", cls: "bg-emerald-100 text-emerald-900 font-semibold text-[10px]" },
  ABSENT: { text: "A", cls: "bg-red-100 text-red-900 font-bold" },
  NO_DUTY: { text: "N", cls: "bg-amber-100 text-amber-900 font-bold" },
};

const CYCLE_ORDER: Array<ShiftCode | null> = [
  "MORNING_7",
  "NIGHT_19",
  "OFF",
  "ABSENT",
  "NO_DUTY",
  null,
];

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function AttendanceClient({ initialData }: { initialData: RosterData }) {
  const [data, setData] = useState<RosterData>(initialData);
  const [year, setYear] = useState(initialData.year);
  const [month, setMonth] = useState(initialData.month);
  const [supplierId, setSupplierId] = useState("");
  const [department, setDepartment] = useState("");
  const [search, setSearch] = useState("");
  const [activeBrush, setActiveBrush] = useState<ShiftCode | "CYCLE">("MORNING_7");
  const [dirty, setDirty] = useState<Record<string, ShiftCode | null>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [committingImport, setCommittingImport] = useState(false);
  const [importPreview, setImportPreview] = useState<RosterImportPreview | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadRoster = useCallback(
    async (opts?: { year?: number; month?: number; supplierId?: string; department?: string; search?: string }) => {
      setLoading(true);
      setNotice(null);
      try {
        const y = opts?.year ?? year;
        const m = opts?.month ?? month;
        const sup = opts?.supplierId ?? supplierId;
        const dep = opts?.department ?? department;
        const q = opts?.search ?? search;
        const sp = new URLSearchParams({ year: String(y), month: String(m) });
        if (sup) sp.set("supplierId", sup);
        if (dep) sp.set("department", dep);
        if (q.trim()) sp.set("search", q.trim());
        const res = await fetch(`/api/roster?${sp.toString()}`);
        if (res.ok) {
          const json = await res.json();
          setData(json);
          setDirty({});
        }
      } finally {
        setLoading(false);
      }
    },
    [year, month, supplierId, department, search]
  );

  function effectiveCode(row: RosterRow, dateIso: string): ShiftCode | null {
    const key = `${row.employeeId}|${dateIso}`;
    if (key in dirty) return dirty[key] ?? null;
    return row.entries[dateIso] ?? null;
  }

  function handleCellClick(row: RosterRow, dateIso: string) {
    if (data.isLocked) return;
    const key = `${row.employeeId}|${dateIso}`;
    const current = effectiveCode(row, dateIso);
    let next: ShiftCode | null = null;
    if (activeBrush === "CYCLE") {
      const idx = CYCLE_ORDER.indexOf(current);
      next = CYCLE_ORDER[(idx + 1) % CYCLE_ORDER.length] ?? null;
    } else {
      next = current === activeBrush ? null : activeBrush;
    }
    setDirty((prev) => {
      const original = row.entries[dateIso] ?? null;
      const copy = { ...prev };
      if (next === original) delete copy[key];
      else copy[key] = next;
      return copy;
    });
  }

  const dirtyCount = Object.keys(dirty).length;

  async function handleSave() {
    if (dirtyCount === 0) return;
    setSaving(true);
    setNotice(null);
    try {
      const changes = Object.entries(dirty).map(([key, shiftCode]) => {
        const [employeeId, rosterDate] = key.split("|");
        return { employeeId, rosterDate, shiftCode };
      });
      const res = await fetch("/api/roster/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year: data.year, month: data.month, changes }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: json.error ?? "Could not save shift roster." });
        return;
      }
      setNotice({
        type: "ok",
        text: `Saved ${json.result.savedCount} change${json.result.savedCount === 1 ? "" : "s"}${json.result.clearedCount ? ` and cleared ${json.result.clearedCount}` : ""}.`,
      });
      await loadRoster();
    } catch {
      setNotice({ type: "err", text: "Network error while saving roster." });
    } finally {
      setSaving(false);
    }
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setNotice(null);
    setImportPreview(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("year", String(data.year));
      fd.append("month", String(data.month));
      if (supplierId) fd.append("supplierId", supplierId);
      const res = await fetch("/api/roster/import/preview", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: json.error ?? "Could not read roster file." });
        return;
      }
      setImportPreview(json.preview);
    } catch {
      setNotice({ type: "err", text: "Network error while reading roster Excel file." });
    } finally {
      setImporting(false);
      e.target.value = "";
    }
  }

  async function handleCommitImport() {
    if (!importPreview) return;
    setCommittingImport(true);
    setNotice(null);
    try {
      const res = await fetch("/api/roster/import/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preview: importPreview }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: json.error ?? "Could not save imported roster." });
        return;
      }
      setNotice({
        type: "ok",
        text: `Imported ${json.result.cellsApplied} shift mark${json.result.cellsApplied === 1 ? "" : "s"} for ${json.result.workersUpdated} worker${json.result.workersUpdated === 1 ? "" : "s"}.`,
      });
      setImportPreview(null);
      await loadRoster();
    } catch {
      setNotice({ type: "err", text: "Network error while saving imported roster." });
    } finally {
      setCommittingImport(false);
    }
  }

  const exportQs = new URLSearchParams({ year: String(data.year), month: String(data.month) });
  if (supplierId) exportQs.set("supplierId", supplierId);
  const templateQs = new URLSearchParams({ year: String(data.year), month: String(data.month) });
  if (supplierId) templateQs.set("supplierId", supplierId);
  if (department) templateQs.set("department", department);

  return (
    <div className="space-y-5 pb-20">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[22px] font-bold tracking-[-0.02em] text-foreground">
              Monthly Shift Roster
            </h1>
            {data.isLocked && (
              <Badge variant="success">
                <Lock className="mr-1 h-3 w-3 inline" />
                Payroll Locked
              </Badge>
            )}
          </div>
          <p className="mt-1 text-[13px] text-muted">
            Mark daily shifts: <strong>7</strong> Morning (12h) · <strong>19</strong> Night (12h) · <strong>OFF</strong> Paid Weekly Off · <strong>A</strong> Absent · <strong>N</strong> No Duty.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/roster/template?${templateQs.toString()}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-border-strong bg-surface px-3 text-[12.5px] font-medium text-foreground hover:bg-surface-hover"
          >
            <FileSpreadsheet className="h-4 w-4 text-brand" />
            Download Template
          </a>
          <label
            className={`inline-flex h-9 items-center gap-1.5 rounded-[7px] bg-[#101218] px-3.5 text-[12.5px] font-semibold text-white hover:bg-[#1e2330] transition-colors ${
              data.isLocked || importing ? "pointer-events-none opacity-50" : "cursor-pointer"
            }`}
          >
            {importing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {importing ? "Reading…" : "Import Excel"}
            <input
              type="file"
              accept=".xlsx"
              className="sr-only"
              disabled={data.isLocked || importing}
              onChange={handleImportFile}
            />
          </label>
          <a
            href={`/api/roster/export?${exportQs.toString()}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-border-strong bg-surface px-3 text-[12.5px] font-medium text-foreground hover:bg-surface-hover"
          >
            <Download className="h-4 w-4 text-brand" />
            Export
          </a>
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-[8px] border px-4 py-2.5 text-[13px] ${
            notice.type === "ok"
              ? "border-success/30 bg-success-soft text-success"
              : "border-danger/30 bg-danger-soft text-danger"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Import Preview Panel */}
      {importPreview && (
        <Card className="border-brand/40">
          <CardContent className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
              <div>
                <h2 className="text-[15px] font-bold text-foreground">
                  Roster Import Preview — {importPreview.fileName}
                </h2>
                <p className="mt-0.5 text-[12px] text-muted">
                  Matched <strong>{importPreview.matchedCount}</strong> · Unmatched{" "}
                  <strong>{importPreview.unmatchedCount}</strong> · Cells to mark{" "}
                  <strong>{importPreview.totalCellsToMark}</strong> ({importPreview.totalChangedCells} new/changed)
                  {importPreview.invalidCellCount > 0 && (
                    <span className="ml-2 font-semibold text-warning">
                      · {importPreview.invalidCellCount} invalid code{importPreview.invalidCellCount === 1 ? "" : "s"}
                    </span>
                  )}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setImportPreview(null)}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  disabled={committingImport || importPreview.totalCellsToMark === 0}
                  onClick={handleCommitImport}
                >
                  {committingImport ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Marking roster…
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Confirm &amp; Mark {importPreview.matchedCount} Workers
                    </>
                  )}
                </Button>
              </div>
            </div>

            {importPreview.warnings.length > 0 && (
              <div className="rounded-[7px] border border-warning/40 bg-warning-soft/50 p-3 text-[12px] text-foreground space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-warning">
                  <AlertTriangle className="h-4 w-4" />
                  Column header notice
                </div>
                {importPreview.warnings.map((w, i) => (
                  <p key={i}>{w}</p>
                ))}
              </div>
            )}

            <div className="overflow-x-auto max-h-[360px]">
              <table className="w-full text-left text-[12px]">
                <thead className="sticky top-0 border-b border-border bg-surface-muted text-[10.5px] font-semibold uppercase text-muted">
                  <tr>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">T-Card</th>
                    <th className="px-3 py-2">Employee</th>
                    <th className="px-3 py-2">Supplier</th>
                    <th className="px-3 py-2 text-right">Work</th>
                    <th className="px-3 py-2 text-right">OFF</th>
                    <th className="px-3 py-2 text-right">Abs</th>
                    <th className="px-3 py-2 text-right">ND</th>
                    <th className="px-3 py-2 text-right">Changes</th>
                    <th className="px-3 py-2">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {importPreview.rows.map((r) => (
                    <tr key={`${r.rowNumber}-${r.tCardNo}`}>
                      <td className="px-3 py-2">
                        <Badge variant={r.matched ? "success" : "danger"}>
                          {r.matched ? "Matched" : "Unmatched"}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 font-mono font-semibold">{r.tCardNo}</td>
                      <td className="px-3 py-2 font-medium text-foreground">
                        {r.employeeName ?? r.fileName}
                      </td>
                      <td className="px-3 py-2 text-muted">{r.supplierName ?? "—"}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{r.workingDays}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-700 font-semibold">{r.offDays}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-danger">{r.absentDays}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-warning">{r.noDutyDays}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-brand">{r.changedCells}</td>
                      <td className="px-3 py-2 text-[11px] text-warning">
                        {!r.matched
                          ? "T-Card not found in employees"
                          : r.invalidCells.slice(0, 3).join(", ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Controls & Quick Brush */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <Select
              className="w-[140px]"
              value={String(month)}
              onChange={(e) => {
                const m = Number(e.target.value);
                setMonth(m);
                loadRoster({ month: m });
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
                loadRoster({ year: y });
              }}
            >
              {[2024, 2025, 2026, 2027, 2028].map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </Select>
            <Select
              className="w-[170px]"
              value={supplierId}
              onChange={(e) => {
                setSupplierId(e.target.value);
                loadRoster({ supplierId: e.target.value });
              }}
            >
              <option value="">All Suppliers</option>
              {data.suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
            <Select
              className="w-[160px]"
              value={department}
              onChange={(e) => {
                setDepartment(e.target.value);
                loadRoster({ department: e.target.value });
              }}
            >
              <option value="">All Departments</option>
              {data.departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </Select>
            <Input
              className="w-[200px]"
              placeholder="Search T-Card or name…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") loadRoster({ search: e.currentTarget.value });
              }}
            />
            <Button variant="secondary" size="sm" onClick={() => loadRoster()}>
              Filter
            </Button>
          </div>

          {/* Paint Brush Bar */}
          <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3">
            <span className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-muted mr-1">
              Click-to-mark tool:
            </span>
            {CODE_OPTIONS.filter((o) => o.code !== null).map((o) => (
              <button
                key={o.short}
                type="button"
                disabled={data.isLocked}
                onClick={() => setActiveBrush(o.code!)}
                className={`rounded-[6px] border px-2.5 py-1 text-[11.5px] font-semibold transition-all cursor-pointer disabled:opacity-50 ${
                  activeBrush === o.code
                    ? `${o.cellClass} ring-2 ring-brand ring-offset-1`
                    : "border-border-strong bg-surface text-secondary hover:bg-surface-hover"
                }`}
              >
                {o.label}
              </button>
            ))}
            <button
              type="button"
              disabled={data.isLocked}
              onClick={() => setActiveBrush("CYCLE")}
              className={`rounded-[6px] border px-2.5 py-1 text-[11.5px] font-semibold cursor-pointer ${
                activeBrush === "CYCLE"
                  ? "border-[#101218] bg-[#101218] text-white"
                  : "border-border-strong bg-surface text-secondary hover:bg-surface-hover"
              }`}
            >
              Cycle Mode
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Matrix Grid */}
      <Card>
        <CardContent className="p-0">
          {data.rows.length === 0 ? (
            <div className="px-6 py-14 text-center text-[13px] text-muted">
              No active employees match your filters. Onboard staff first on the Employees page.
            </div>
          ) : (
            <div className={`overflow-x-auto ${loading ? "opacity-60" : ""}`}>
              <table className="w-full border-collapse text-[11.5px]">
                <thead className="bg-surface-muted text-[10.5px] font-semibold uppercase text-muted">
                  <tr>
                    <th className="sticky left-0 z-20 min-w-[92px] border-b border-r border-border bg-surface-muted px-2.5 py-2 text-left">
                      T-Card
                    </th>
                    <th className="sticky left-[92px] z-20 min-w-[175px] border-b border-r border-border bg-surface-muted px-2.5 py-2 text-left">
                      Employee
                    </th>
                    {data.days.map((d) => (
                      <th
                        key={d.dateIso}
                        className={`min-w-[34px] border-b border-r border-border-subtle px-1 py-1.5 text-center ${
                          d.isFriday ? "bg-amber-50 text-amber-800" : ""
                        }`}
                      >
                        <div className="font-mono font-bold text-foreground">{d.day}</div>
                        <div className="text-[9px] font-normal">{d.weekday.slice(0, 2)}</div>
                      </th>
                    ))}
                    <th className="min-w-[44px] border-b border-l border-border bg-surface-muted px-1.5 py-2 text-center">
                      Work
                    </th>
                    <th className="min-w-[40px] border-b border-border bg-emerald-50/70 px-1.5 py-2 text-center text-emerald-800">
                      OFF
                    </th>
                    <th className="min-w-[38px] border-b border-border bg-red-50/70 px-1.5 py-2 text-center text-red-800">
                      Abs
                    </th>
                    <th className="min-w-[38px] border-b border-border bg-amber-50/70 px-1.5 py-2 text-center text-amber-800">
                      ND
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {data.rows.map((row) => {
                    let work = 0;
                    let off = 0;
                    let abs = 0;
                    let nd = 0;
                    for (const d of data.days) {
                      const c = effectiveCode(row, d.dateIso);
                      if (c === "MORNING_7" || c === "NIGHT_19") work++;
                      else if (c === "OFF") off++;
                      else if (c === "ABSENT") abs++;
                      else if (c === "NO_DUTY") nd++;
                    }
                    return (
                      <tr key={row.employeeId} className="hover:bg-surface-hover/40">
                        <td className="sticky left-0 z-10 border-r border-border bg-surface px-2.5 py-1.5 font-mono text-[11px] font-semibold text-foreground">
                          {row.tCardNo}
                        </td>
                        <td className="sticky left-[92px] z-10 border-r border-border bg-surface px-2.5 py-1.5">
                          <div className="truncate max-w-[165px] font-medium text-foreground">
                            {row.fullName}
                          </div>
                          <div className="truncate text-[10px] text-subtle">
                            {row.supplierName}
                          </div>
                        </td>
                        {data.days.map((d) => {
                          const code = effectiveCode(row, d.dateIso);
                          const isDirty = `${row.employeeId}|${d.dateIso}` in dirty;
                          const style = code ? SHORT_MAP[code] : null;
                          return (
                            <td
                              key={d.dateIso}
                              onClick={() => handleCellClick(row, d.dateIso)}
                              className={`h-8 border-r border-border-subtle p-0 text-center select-none transition-colors ${
                                data.isLocked ? "cursor-not-allowed" : "cursor-pointer hover:brightness-95"
                              } ${d.isFriday && !style ? "bg-amber-50/40" : ""} ${style?.cls ?? "text-subtle"} ${
                                isDirty ? "ring-1 ring-inset ring-brand" : ""
                              }`}
                              title={`${row.fullName} · ${d.dateIso} (${d.weekday})`}
                            >
                              {style?.text ?? "·"}
                            </td>
                          );
                        })}
                        <td className="border-l border-border px-1.5 text-center font-mono font-bold tabular-nums text-foreground">
                          {work}
                        </td>
                        <td className="bg-emerald-50/40 px-1.5 text-center font-mono font-semibold tabular-nums text-emerald-800">
                          {off}
                        </td>
                        <td className="bg-red-50/40 px-1.5 text-center font-mono font-semibold tabular-nums text-red-800">
                          {abs}
                        </td>
                        <td className="bg-amber-50/40 px-1.5 text-center font-mono font-semibold tabular-nums text-amber-800">
                          {nd}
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

      {/* Floating Save Bar */}
      {dirtyCount > 0 && (
        <div className="fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-4 rounded-full border border-white/10 bg-[#101218] px-5 py-2.5 text-[13px] text-white shadow-2xl">
          <span>
            <strong className="tabular-nums">{dirtyCount}</strong> unsaved cell
            {dirtyCount === 1 ? "" : "s"}
          </span>
          <button
            type="button"
            onClick={() => setDirty({})}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] text-rail-muted hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Discard
          </button>
          <Button size="sm" onClick={handleSave} disabled={saving}>
            <Save className="h-3.5 w-3.5" />
            {saving ? "Saving…" : "Save Roster"}
          </Button>
        </div>
      )}
    </div>
  );
}
