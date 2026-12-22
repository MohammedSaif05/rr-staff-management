"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarCheck2,
  CalendarOff,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  History,
  Loader2,
  Lock,
  Save,
  Search,
  Users,
  X,
} from "lucide-react";
import type {
  DailyAttendanceRow,
  DailyAttendanceSheet,
} from "@/services/attendance.service";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

type AttendanceStatusValue = DailyAttendanceRow["status"];

interface DraftEdit {
  status: Exclude<AttendanceStatusValue, "UNMARKED">;
  checkIn: string;
  checkOut: string;
  notes: string;
}

interface AuditLogRow {
  id: string;
  employeeCode: string;
  employeeName: string;
  attendanceDate: string;
  oldValues: Record<string, unknown> | null;
  newValues: Record<string, unknown>;
  reason: string | null;
  changedBy: string;
  changedAt: string;
}

function addDays(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + delta));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

function statusPillClass(status: AttendanceStatusValue): string {
  switch (status) {
    case "PRESENT":
      return "border-success-border bg-success-soft text-success";
    case "ABSENT":
      return "border-danger-border bg-danger-soft text-danger";
    case "WEEKLY_OFF":
      return "border-brand-border bg-brand-soft text-brand";
    case "PAID_LEAVE":
      return "border-[#c7d2fe] bg-[#eef2ff] text-[#3730a3]";
    case "UNPAID_LEAVE":
      return "border-[#fecaca] bg-[#fff1f2] text-[#9f1239]";
    case "PUBLIC_HOLIDAY":
      return "border-[#cbd5e1] bg-[#f1f5f9] text-[#334155]";
    case "HALF_DAY":
      return "border-warning-border bg-warning-soft text-warning";
    default:
      return "border-warning-border bg-warning-soft text-warning";
  }
}

export function AttendanceClient({
  initialSheet,
}: {
  initialSheet: DailyAttendanceSheet;
}) {
  const [sheet, setSheet] = useState<DailyAttendanceSheet>(initialSheet);
  const [date, setDate] = useState(initialSheet.date);
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [drafts, setDrafts] = useState<Record<string, DraftEdit>>({});
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    null | "MARK_PRESENT" | "APPLY_SCHEDULE"
  >(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyTitle, setHistoryTitle] = useState("");
  const [historyLogs, setHistoryLogs] = useState<AuditLogRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadDate = useCallback(async (targetDate: string) => {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/attendance?date=${encodeURIComponent(targetDate)}`,
        { cache: "no-store" }
      );
      const payload = (await res.json().catch(() => ({}))) as DailyAttendanceSheet & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(payload.error ?? "Failed to load attendance sheet");
      }
      setSheet(payload);
      setDate(payload.date);
      setDrafts({});
      setReason("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load attendance sheet"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const draftCount = Object.keys(drafts).length;
  useEffect(() => {
    if (draftCount === 0) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [draftCount]);

  function getRowDisplay(row: DailyAttendanceRow) {
    const draft = drafts[row.employeeId];
    if (draft) {
      return {
        status: draft.status as AttendanceStatusValue,
        checkIn: draft.checkIn,
        checkOut: draft.checkOut,
        notes: draft.notes,
        isDirty: true,
      };
    }
    return {
      status: row.status,
      checkIn: row.checkIn ?? "",
      checkOut: row.checkOut ?? "",
      notes: row.notes ?? "",
      isDirty: false,
    };
  }

  function updateRow(row: DailyAttendanceRow, patch: Partial<DraftEdit>) {
    if (sheet.isPeriodLocked) return;
    const baseStatus = row.status === "UNMARKED" ? "PRESENT" : row.status;
    setDrafts((prev) => {
      const current = prev[row.employeeId] ?? {
        status: baseStatus,
        checkIn: row.checkIn ?? "",
        checkOut: row.checkOut ?? "",
        notes: row.notes ?? "",
      };
      const next: DraftEdit = { ...current, ...patch };
      const unchangedFromServer =
        row.status !== "UNMARKED" &&
        next.status === row.status &&
        next.checkIn === (row.checkIn ?? "") &&
        next.checkOut === (row.checkOut ?? "") &&
        next.notes === (row.notes ?? "");

      if (unchangedFromServer) {
        const copy = { ...prev };
        delete copy[row.employeeId];
        return copy;
      }
      return { ...prev, [row.employeeId]: next };
    });
  }

  function handleStatusKeyDown(
    e: React.KeyboardEvent<HTMLSelectElement>,
    row: DailyAttendanceRow,
    rowIndex: number
  ) {
    if (sheet.isPeriodLocked) return;
    const keyMap: Record<string, Exclude<AttendanceStatusValue, "UNMARKED">> = {
      p: "PRESENT",
      a: "ABSENT",
      w: "WEEKLY_OFF",
      l: "PAID_LEAVE",
      u: "UNPAID_LEAVE",
      o: "PUBLIC_HOLIDAY",
      ...(sheet.enableHalfDay ? { h: "HALF_DAY" } : {}),
    };
    const mapped = keyMap[e.key.toLowerCase()];
    if (mapped) {
      e.preventDefault();
      updateRow(row, { status: mapped });
      const nextSelect = document.querySelector<HTMLSelectElement>(
        `select[data-att-row="${rowIndex + 1}"]`
      );
      nextSelect?.focus();
    }
  }

  const isEditingExistingPastRecord = useMemo(() => {
    if (!sheet.isPastDate) return false;
    return Object.keys(drafts).some((empId) => {
      const row = sheet.rows.find((r) => r.employeeId === empId);
      return row && row.recordId !== null;
    });
  }, [drafts, sheet]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sheet.rows.filter((row) => {
      if (department && row.department !== department) return false;
      const effectiveStatus = drafts[row.employeeId]?.status ?? row.status;
      if (statusFilter !== "ALL" && effectiveStatus !== statusFilter) return false;
      if (q) {
        const hit =
          row.employeeCode.toLowerCase().includes(q) ||
          row.fullName.toLowerCase().includes(q) ||
          (row.department?.toLowerCase().includes(q) ?? false);
        if (!hit) return false;
      }
      return true;
    });
  }, [sheet.rows, drafts, search, department, statusFilter]);

  async function handleSaveChanges() {
    if (draftCount === 0) return;
    setError(null);
    setNotice(null);

    if (isEditingExistingPastRecord && !reason.trim()) {
      setError(
        "Provide a correction reason before saving changes to previously recorded historical attendance."
      );
      return;
    }

    setSaving(true);
    try {
      const entries = Object.entries(drafts).map(([employeeId, draft]) => {
        const row = sheet.rows.find((r) => r.employeeId === employeeId);
        return {
          employeeId,
          status: draft.status,
          checkIn: draft.checkIn || null,
          checkOut: draft.checkOut || null,
          notes: draft.notes || null,
          expectedVersion: row?.version ?? 0,
        };
      });

      const res = await fetch("/api/attendance/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attendanceDate: sheet.date,
          reason: reason.trim() || undefined,
          entries,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        created?: number;
        updated?: number;
        error?: string;
      };
      if (!res.ok) {
        setError(payload.error ?? "Unable to save attendance");
        return;
      }
      await loadDate(sheet.date);
      setNotice(
        `Saved cleanly (${payload.created ?? 0} created, ${payload.updated ?? 0} updated).`
      );
    } catch {
      setError("Network error while saving attendance");
    } finally {
      setSaving(false);
    }
  }

  async function executeBulkAction(action: "MARK_PRESENT" | "APPLY_SCHEDULE") {
    setConfirmAction(null);
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const res = await fetch("/api/attendance/mark-eligible", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attendanceDate: sheet.date,
          status: "PRESENT",
          applyToScheduleOnly: action === "APPLY_SCHEDULE",
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        created?: number;
        error?: string;
      };
      if (!res.ok) {
        setError(payload.error ?? "Bulk action failed");
        return;
      }
      await loadDate(sheet.date);
      setNotice(
        action === "APPLY_SCHEDULE"
          ? `Applied scheduled Weekly OFF / Holiday to ${payload.created ?? 0} unmarked employee(s).`
          : `Marked ${payload.created ?? 0} unmarked eligible employee(s) as Present.`
      );
    } catch {
      setError("Network error during bulk action");
    } finally {
      setSaving(false);
    }
  }

  async function openHistory(params: { employeeId?: string; label: string }) {
    setHistoryTitle(params.label);
    setHistoryOpen(true);
    setHistoryLoading(true);
    try {
      const qs = new URLSearchParams({ limit: "100" });
      if (params.employeeId) qs.set("employeeId", params.employeeId);
      else qs.set("date", sheet.date);
      const res = await fetch(`/api/attendance/history?${qs.toString()}`, {
        cache: "no-store",
      });
      const payload = (await res.json().catch(() => ({}))) as {
        logs?: AuditLogRow[];
      };
      setHistoryLogs(payload.logs ?? []);
    } finally {
      setHistoryLoading(false);
    }
  }

  return (
    <div className={`space-y-5 ${draftCount > 0 ? "pb-20" : ""}`}>
      {/* Header & Date Stepper */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-foreground">
              Daily Attendance
            </h1>
            {sheet.holidayName && (
              <Badge variant="brand" dot>
                Holiday: {sheet.holidayName}
              </Badge>
            )}
          </div>
          <p className="text-[13px] text-muted">{sheet.weeklyOffSummary}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center overflow-hidden rounded-[7px] border border-border-strong bg-surface shadow-[0_1px_1px_rgba(14,17,22,0.04)]">
            <button
              type="button"
              onClick={() => loadDate(addDays(date, -1))}
              className="border-r border-border px-2.5 py-2 text-muted transition-colors hover:bg-surface-hover hover:text-foreground cursor-pointer"
              aria-label="Previous day"
              disabled={loading || saving}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              type="date"
              value={date}
              onChange={(e) => {
                if (e.target.value) loadDate(e.target.value);
              }}
              className="bg-transparent px-3 py-1.5 font-mono text-[12.5px] font-semibold tabular-nums text-foreground focus:outline-none"
              aria-label="Attendance date"
            />
            <button
              type="button"
              onClick={() => loadDate(addDays(date, 1))}
              className="border-l border-border px-2.5 py-2 text-muted transition-colors hover:bg-surface-hover hover:text-foreground cursor-pointer"
              aria-label="Next day"
              disabled={loading || saving}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <Button
            variant="secondary"
            size="sm"
            className="h-9"
            onClick={() => loadDate(sheet.todayIso)}
            disabled={loading || saving || date === sheet.todayIso}
          >
            Today
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="h-9"
            onClick={() =>
              openHistory({ label: `Audit History · ${sheet.date}` })
            }
          >
            <History className="h-3.5 w-3.5" />
            Change History
          </Button>
        </div>
      </div>

      {sheet.isPeriodLocked && (
        <div className="flex items-center gap-2 rounded-[8px] border border-danger-border bg-danger-soft px-4 py-3 text-[13px] font-medium text-danger">
          <Lock className="h-4 w-4 shrink-0" />
          <span>
            Payroll for this month is finalized. Reopen payroll with a reason to make changes.
          </span>
        </div>
      )}

      {/* Unified Divided Summary Strip */}
      <div className="grid grid-cols-4 divide-x divide-y divide-border overflow-hidden rounded-[10px] border border-border bg-surface shadow-[0_1px_2px_rgba(14,17,22,0.03)] lg:grid-cols-8 lg:divide-y-0">
        {[
          { label: "Total", value: sheet.summary.total, color: "text-foreground" },
          { label: "Present", value: sheet.summary.present, color: "text-success" },
          { label: "Absent", value: sheet.summary.absent, color: "text-danger" },
          { label: "Weekly OFF", value: sheet.summary.weeklyOff, color: "text-brand" },
          { label: "Paid Leave", value: sheet.summary.paidLeave, color: "text-[#3730a3]" },
          { label: "Unpaid", value: sheet.summary.unpaidLeave, color: "text-[#9f1239]" },
          { label: "Half Day", value: sheet.summary.halfDay, color: "text-warning" },
          {
            label: "Unmarked",
            value: sheet.summary.unmarked,
            color: sheet.summary.unmarked > 0 ? "text-warning" : "text-success",
            highlight: sheet.summary.unmarked > 0,
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className={`px-3.5 py-3 ${stat.highlight ? "bg-warning-soft/75" : ""}`}
          >
            <div className="text-[10px] font-semibold uppercase tracking-[0.06em] text-muted">
              {stat.label}
            </div>
            <div className={`mt-1 text-[20px] font-semibold leading-none tabular-nums ${stat.color}`}>
              {stat.value}
            </div>
          </div>
        ))}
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

      {/* Unified Workbench Card */}
      <div className="overflow-hidden rounded-[10px] border border-border bg-surface shadow-[0_1px_2px_rgba(14,17,22,0.03)]">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-muted/50 px-4 py-3">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[210px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ID, name, department..."
                className="h-8 pl-8 text-[12.5px]"
              />
            </div>
            <div className="w-40">
              <Select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="h-8 text-[12.5px]"
                aria-label="Filter by department"
              >
                <option value="">All departments</option>
                {sheet.departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
            </div>
            <div className="w-36">
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 text-[12.5px]"
                aria-label="Filter by status"
              >
                <option value="ALL">All statuses</option>
                <option value="UNMARKED">Unmarked</option>
                <option value="PRESENT">Present</option>
                <option value="ABSENT">Absent</option>
                <option value="WEEKLY_OFF">Weekly OFF</option>
                <option value="PAID_LEAVE">Paid Leave</option>
                <option value="UNPAID_LEAVE">Unpaid Leave</option>
                <option value="PUBLIC_HOLIDAY">Public Holiday</option>
                {sheet.enableHalfDay && <option value="HALF_DAY">Half Day</option>}
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={sheet.isPeriodLocked || saving || sheet.summary.unmarked === 0}
              onClick={() => setConfirmAction("APPLY_SCHEDULE")}
            >
              <CalendarOff className="h-3.5 w-3.5" />
              Apply OFF / Holidays
            </Button>
            <Button
              variant="dark"
              size="sm"
              disabled={sheet.isPeriodLocked || saving || sheet.summary.unmarked === 0}
              onClick={() => setConfirmAction("MARK_PRESENT")}
            >
              <CalendarCheck2 className="h-3.5 w-3.5" />
              Mark Eligible Present
            </Button>
          </div>
        </div>

        {/* Keyboard Shortcut Keycap Bar */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-border-subtle bg-surface px-4 py-2 text-[11px] text-muted">
          <span className="font-semibold uppercase tracking-[0.06em] text-subtle">
            Shortcuts:
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="kbd-cap">P</kbd> Present
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="kbd-cap">A</kbd> Absent
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="kbd-cap">W</kbd> Weekly OFF
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="kbd-cap">L</kbd> Paid Leave
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="kbd-cap">U</kbd> Unpaid
          </span>
          {sheet.enableHalfDay && (
            <span className="inline-flex items-center gap-1">
              <kbd className="kbd-cap">H</kbd> Half Day
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <kbd className="kbd-cap">O</kbd> Holiday
          </span>
        </div>

        {/* Dense Operational Grid */}
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="border-b border-border bg-surface-muted/80">
              <tr>
                <th className="whitespace-nowrap px-4 py-2.5 th-label">ID</th>
                <th className="whitespace-nowrap px-4 py-2.5 th-label">Employee</th>
                <th className="whitespace-nowrap px-4 py-2.5 th-label">Status</th>
                <th className="whitespace-nowrap px-3 py-2.5 th-label">Check-in</th>
                <th className="whitespace-nowrap px-3 py-2.5 th-label">Check-out</th>
                <th className="whitespace-nowrap px-3 py-2.5 th-label text-right">OT</th>
                <th className="whitespace-nowrap px-3 py-2.5 th-label">Notes</th>
                <th className="whitespace-nowrap px-3 py-2.5 th-label text-right">Log</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-14 text-center">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-brand" />
                  </td>
                </tr>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-16 text-center">
                    <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-muted text-subtle">
                      <Users className="h-5 w-5" />
                    </div>
                    <p className="mt-3 text-[13.5px] font-semibold text-foreground">
                      No eligible employees for {sheet.date}
                    </p>
                    <p className="mt-1 text-[12.5px] text-muted">
                      Add active employees joined on or before this date, or adjust filters.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, idx) => {
                  const display = getRowDisplay(row);
                  return (
                    <tr
                      key={row.employeeId}
                      className={
                        display.isDirty
                          ? "bg-brand-soft/45"
                          : row.scheduledKind === "WEEKLY_OFF" ||
                              row.scheduledKind === "PUBLIC_HOLIDAY"
                            ? "bg-surface-muted/55 hover:bg-surface-hover/70"
                            : "hover:bg-surface-hover/60"
                      }
                    >
                      <td className="whitespace-nowrap px-4 py-2 font-mono text-[11.5px] font-semibold text-secondary">
                        {row.employeeCode}
                      </td>
                      <td className="px-4 py-2">
                        <div className="text-[13px] font-semibold text-foreground">
                          {row.fullName}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-subtle">
                          <span>{row.department || "General"}</span>
                          {row.scheduledKind === "WEEKLY_OFF" && (
                            <span className="font-semibold text-brand">
                              · Scheduled OFF
                            </span>
                          )}
                          {row.scheduledKind === "PUBLIC_HOLIDAY" && (
                            <span className="font-semibold text-[#334155]">
                              · Holiday
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2">
                        <select
                          data-att-row={idx}
                          value={display.status}
                          disabled={sheet.isPeriodLocked || saving}
                          onKeyDown={(e) => handleStatusKeyDown(e, row, idx)}
                          onChange={(e) => {
                            const val = e.target.value as AttendanceStatusValue;
                            if (val === "UNMARKED") return;
                            updateRow(row, { status: val });
                          }}
                          className={`h-8 rounded-[6px] border px-2.5 text-[12px] font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand/25 ${statusPillClass(display.status)}`}
                        >
                          {row.status === "UNMARKED" && !drafts[row.employeeId] && (
                            <option value="UNMARKED">Unmarked</option>
                          )}
                          <option value="PRESENT">Present</option>
                          <option value="ABSENT">Absent</option>
                          <option value="WEEKLY_OFF">Weekly OFF (paid)</option>
                          <option value="PAID_LEAVE">Paid Leave</option>
                          <option value="UNPAID_LEAVE">Unpaid Leave</option>
                          <option value="PUBLIC_HOLIDAY">Public Holiday</option>
                          {sheet.enableHalfDay && (
                            <option value="HALF_DAY">Half Day</option>
                          )}
                        </select>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        <Input
                          type="time"
                          disabled={sheet.isPeriodLocked || saving}
                          value={display.checkIn}
                          onChange={(e) =>
                            updateRow(row, { checkIn: e.target.value })
                          }
                          className="h-8 w-[112px] font-mono text-[12px] tabular-nums"
                        />
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        <Input
                          type="time"
                          disabled={sheet.isPeriodLocked || saving}
                          value={display.checkOut}
                          onChange={(e) =>
                            updateRow(row, { checkOut: e.target.value })
                          }
                          className="h-8 w-[112px] font-mono text-[12px] tabular-nums"
                        />
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-[12px] tabular-nums text-muted">
                        {row.overtimeMinutes > 0 ? (
                          <span className="font-semibold text-foreground">
                            {row.overtimeMinutes}m
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="min-w-[165px] px-3 py-2">
                        <Input
                          disabled={sheet.isPeriodLocked || saving}
                          value={display.notes}
                          placeholder="Add note"
                          onChange={(e) =>
                            updateRow(row, { notes: e.target.value })
                          }
                          className="h-8 text-[12px]"
                        />
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            openHistory({
                              employeeId: row.employeeId,
                              label: `${row.employeeCode} · ${row.fullName}`,
                            })
                          }
                          className="rounded-[5px] p-1.5 text-subtle transition-colors hover:bg-surface-hover hover:text-foreground cursor-pointer"
                          aria-label={`Audit history for ${row.fullName}`}
                        >
                          <History className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Floating Obsidian Unsaved Changes Dock */}
      {draftCount > 0 && (
        <div className="fixed bottom-5 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 flex-wrap items-center justify-between gap-3 rounded-[10px] border border-rail-border bg-rail px-4 py-3 text-white shadow-[0_18px_40px_-8px_rgba(14,17,22,0.45)]">
          <div className="flex flex-1 flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 text-[13px] font-semibold">
              <span className="h-2 w-2 rounded-full bg-[#608bff]" />
              {draftCount} unsaved change{draftCount === 1 ? "" : "s"}
            </span>
            {isEditingExistingPastRecord && (
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason required for past-date edit..."
                className="h-8 min-w-[210px] flex-1 rounded-[6px] border border-rail-border bg-rail-elevated px-2.5 text-[12px] text-white placeholder:text-rail-muted focus:border-[#608bff] focus:outline-none"
              />
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setDrafts({});
                setReason("");
              }}
              disabled={saving}
              className="h-8 rounded-[6px] border border-rail-border px-3 text-[12px] font-medium text-rail-muted hover:bg-rail-elevated hover:text-white cursor-pointer"
            >
              Discard
            </button>
            <Button size="sm" onClick={handleSaveChanges} disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Saving…
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  Save Changes
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      {/* Bulk Confirmation Modal */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1116]/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md space-y-4 rounded-[12px] border border-border bg-surface p-6 shadow-[0_20px_50px_-12px_rgba(14,17,22,0.28)]">
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-foreground">
              {confirmAction === "MARK_PRESENT"
                ? "Mark eligible unmarked staff Present?"
                : "Apply scheduled Weekly OFF & Holidays?"}
            </h2>
            <p className="text-[13px] leading-relaxed text-muted">
              {confirmAction === "MARK_PRESENT"
                ? `For ${sheet.date}, only currently UNMARKED employees scheduled for a working day will be marked Present. Existing records, Weekly OFF days, and Public Holidays remain untouched.`
                : `For ${sheet.date}, only currently UNMARKED employees whose calendar shows Weekly OFF or Public Holiday will be marked accordingly. Existing records remain untouched.`}
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setConfirmAction(null)}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() => executeBulkAction(confirmAction)}
              >
                Confirm Action
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Audit History Drawer Modal */}
      {historyOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1116]/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-[12px] border border-border bg-surface shadow-[0_20px_50px_-12px_rgba(14,17,22,0.28)]">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div>
                <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-foreground">
                  Attendance Change History
                </h2>
                <p className="text-[12px] text-muted">{historyTitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="rounded-[6px] p-1.5 text-subtle hover:bg-surface-hover hover:text-foreground cursor-pointer"
                aria-label="Close history"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-y-auto p-5">
              {historyLoading ? (
                <div className="py-12 text-center">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin text-brand" />
                </div>
              ) : historyLogs.length === 0 ? (
                <p className="py-12 text-center text-[13px] text-muted">
                  No attendance changes recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-border rounded-[8px] border border-border">
                  {historyLogs.map((log) => (
                    <div key={log.id} className="p-3.5 text-[12px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">
                          <span className="font-mono text-secondary">
                            {log.employeeCode}
                          </span>{" "}
                          · {log.employeeName}{" "}
                          <span className="font-mono text-subtle">
                            ({log.attendanceDate})
                          </span>
                        </span>
                        <span className="text-[11px] tabular-nums text-subtle">
                          {log.changedBy} · {new Date(log.changedAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Badge variant="default">
                          {log.oldValues ? String(log.oldValues.status ?? "—") : "UNMARKED"}
                        </Badge>
                        <span className="text-subtle">→</span>
                        <Badge dot variant="brand">
                          {String(log.newValues.status ?? "—")}
                        </Badge>
                        {log.reason && (
                          <span className="text-muted">· {log.reason}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
