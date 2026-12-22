import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CalendarCheck2,
  Clock,
  ReceiptText,
  Upload,
  UserPlus,
} from "lucide-react";
import Decimal from "decimal.js";
import { prisma } from "@/lib/db/prisma";
import {
  getMonthLabel,
  getTodayInQatar,
  parseCalendarDate,
} from "@/lib/dates/qatar";
import { formatQAR } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

function formatMinutesAsHours(totalMinutes: number): string {
  if (totalMinutes <= 0) return "0.00 hrs";
  return `${new Decimal(totalMinutes).div(60).toFixed(2)} hrs`;
}

function pct(count: number, total: number): number {
  if (total <= 0 || count <= 0) return 0;
  return Math.max(0, Math.min(100, (count / total) * 100));
}

export default async function DashboardPage() {
  const todayIso = getTodayInQatar();
  const todayDate = parseCalendarDate(todayIso);
  const [yearStr, monthStr] = todayIso.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const monthStart = new Date(Date.UTC(year, month - 1, 1));
  const monthEnd = new Date(Date.UTC(year, month, 0));

  const [
    settings,
    activeEmployeesCount,
    todayStatusGroups,
    monthOvertimeAgg,
    pendingOtCount,
    currentPeriod,
    payrollNetAgg,
  ] = await Promise.all([
    prisma.companySettings.findUnique({ where: { id: "default" } }),
    prisma.employee.count({ where: { employmentStatus: "ACTIVE" } }),
    prisma.attendanceRecord.groupBy({
      by: ["status"],
      where: {
        attendanceDate: todayDate,
        employee: { employmentStatus: "ACTIVE" },
      },
      _count: { _all: true },
    }),
    prisma.overtimeEntry.aggregate({
      where: {
        overtimeDate: { gte: monthStart, lte: monthEnd },
        status: "APPROVED",
      },
      _sum: { durationMinutes: true, amount: true },
    }),
    prisma.overtimeEntry.count({
      where: {
        overtimeDate: { gte: monthStart, lte: monthEnd },
        status: "PENDING",
      },
    }),
    prisma.payrollPeriod.findUnique({
      where: { year_month: { year, month } },
      select: { id: true, status: true, updatedAt: true },
    }),
    prisma.payrollItem.aggregate({
      where: { payrollPeriod: { year, month } },
      _sum: { netSalary: true },
      _count: { _all: true },
    }),
  ]);

  const countByStatus = new Map<string, number>();
  let markedCount = 0;
  for (const row of todayStatusGroups) {
    countByStatus.set(row.status, row._count._all);
    markedCount += row._count._all;
  }

  const presentToday = countByStatus.get("PRESENT") ?? 0;
  const absentToday = countByStatus.get("ABSENT") ?? 0;
  const weeklyOffToday = countByStatus.get("WEEKLY_OFF") ?? 0;
  const paidLeaveToday = countByStatus.get("PAID_LEAVE") ?? 0;
  const unpaidLeaveToday = countByStatus.get("UNPAID_LEAVE") ?? 0;
  const holidayToday = countByStatus.get("PUBLIC_HOLIDAY") ?? 0;
  const halfDayToday = countByStatus.get("HALF_DAY") ?? 0;
  const unmarkedToday = Math.max(0, activeEmployeesCount - markedCount);

  const approvedOtMinutes = monthOvertimeAgg._sum.durationMinutes ?? 0;
  const approvedOtAmount = monthOvertimeAgg._sum.amount?.toString() ?? "0.00";
  const payrollTotal = payrollNetAgg._sum.netSalary?.toString() ?? "0.00";
  const periodStatus = currentPeriod?.status ?? "NOT_STARTED";

  const segments = [
    { key: "present", label: "Present", count: presentToday, bar: "bg-emerald-600" },
    { key: "off", label: "Weekly OFF", count: weeklyOffToday, bar: "bg-brand" },
    { key: "paid", label: "Paid Leave", count: paidLeaveToday + holidayToday, bar: "bg-indigo-400" },
    { key: "half", label: "Half Day", count: halfDayToday, bar: "bg-amber-400" },
    { key: "absent", label: "Absent / Unpaid", count: absentToday + unpaidLeaveToday, bar: "bg-rose-600" },
    { key: "unmarked", label: "Unmarked", count: unmarkedToday, bar: "bg-[#d6dbe5]" },
  ];

  const completionPct =
    activeEmployeesCount > 0
      ? Math.round((markedCount / activeEmployeesCount) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-foreground">
              Overview
            </h1>
            <Badge
              dot
              variant={
                periodStatus === "LOCKED"
                  ? "success"
                  : periodStatus === "NEEDS_ATTENTION"
                    ? "danger"
                    : periodStatus === "APPROVED" || periodStatus === "READY_FOR_REVIEW"
                      ? "brand"
                      : "default"
              }
            >
              Payroll: {periodStatus.replaceAll("_", " ")}
            </Badge>
          </div>
          <p className="text-[13px] text-muted">
            Workforce and payroll overview for{" "}
            <span className="font-medium text-foreground">
              {getMonthLabel(year, month)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/attendance"
            className="inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-border-strong bg-surface px-3.5 text-[13px] font-semibold text-foreground shadow-[0_1px_1px_rgba(14,17,22,0.04)] transition-colors hover:bg-surface-hover"
          >
            <CalendarCheck2 className="h-4 w-4 text-brand" />
            Mark Attendance
          </Link>
          <Link
            href="/payroll"
            className="inline-flex h-9 items-center gap-1.5 rounded-[7px] bg-rail px-3.5 text-[13px] font-semibold text-white shadow-[0_1px_2px_rgba(14,17,22,0.22)] transition-colors hover:bg-rail-elevated"
          >
            Open Payroll
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Policy Pending Banner */}
      {!settings?.policyConfirmed && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[9px] border border-warning-border bg-warning-soft px-4 py-3 text-[13px] text-warning">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <strong className="font-semibold">Salary policy awaiting confirmation.</strong>{" "}
              Review your weekly off schedule, salary calculation settings, and leave policy before running payroll.
            </span>
          </div>
          <Link
            href="/settings"
            className="inline-flex items-center gap-1 whitespace-nowrap text-[12.5px] font-semibold underline underline-offset-4 hover:opacity-80"
          >
            Configure Settings
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* Unified Divided KPI Strip */}
      <section className="grid grid-cols-2 divide-y divide-border overflow-hidden rounded-[10px] border border-border bg-surface shadow-[0_1px_2px_rgba(14,17,22,0.03)] lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        {[
          {
            label: "Active Workforce",
            value: String(activeEmployeesCount),
            hint: "Employed on roster",
            accent: "text-foreground",
          },
          {
            label: "Present Today",
            value: String(presentToday),
            hint: `${completionPct}% marked for ${todayIso}`,
            accent: "text-success",
          },
          {
            label: "Absent Today",
            value: String(absentToday),
            hint: `${weeklyOffToday} on paid Weekly OFF`,
            accent: absentToday > 0 ? "text-danger" : "text-foreground",
          },
          {
            label: "Unmarked Today",
            value: String(unmarkedToday),
            hint:
              unmarkedToday > 0
                ? "Pending daily entry"
                : "All active staff recorded",
            accent: unmarkedToday > 0 ? "text-warning" : "text-success",
          },
        ].map((kpi) => (
          <div key={kpi.label} className="px-5 py-4.5">
            <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
              {kpi.label}
            </div>
            <div
              className={`mt-2 text-[28px] font-semibold leading-none tracking-[-0.03em] tabular-nums ${kpi.accent}`}
            >
              {kpi.value}
            </div>
            <div className="mt-2 text-[12px] text-subtle">{kpi.hint}</div>
          </div>
        ))}
      </section>

      {/* Main Asymmetric Canvas */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left 8 Cols — Financial Position & Attendance Breakdown */}
        <div className="space-y-5 lg:col-span-8">
          {/* Monthly Compensation Summary */}
          <div className="overflow-hidden rounded-[10px] border border-border bg-surface shadow-[0_1px_2px_rgba(14,17,22,0.03)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-5 py-3.5">
              <div>
                <h2 className="text-[13.5px] font-semibold tracking-[-0.015em] text-foreground">
                  Monthly Compensation Position
                </h2>
                <p className="text-[12px] text-muted">
                  {getMonthLabel(year, month)} · Currency QAR
                </p>
              </div>
              <Link
                href="/payroll"
                className="text-[12px] font-semibold text-brand hover:underline"
              >
                View ledger →
              </Link>
            </div>

            <div className="grid grid-cols-1 divide-y divide-border-subtle sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              <div className="p-5">
                <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                  Estimated Net Payroll
                </div>
                <div className="mt-2.5 text-[28px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-foreground">
                  {formatQAR(payrollTotal)}
                </div>
                <p className="mt-2.5 text-[12px] text-subtle">
                  {payrollNetAgg._count._all > 0
                    ? `Across ${payrollNetAgg._count._all} calculated employee record(s)`
                    : "Generate a payroll preview to calculate net totals."}
                </p>
              </div>

              <div className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                    Approved Overtime
                  </span>
                  {pendingOtCount > 0 && (
                    <Badge variant="warning" dot>
                      {pendingOtCount} pending
                    </Badge>
                  )}
                </div>
                <div className="mt-2.5 text-[28px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-foreground">
                  {formatQAR(approvedOtAmount)}
                </div>
                <p className="mt-2.5 text-[12px] text-subtle tabular-nums">
                  {formatMinutesAsHours(approvedOtMinutes)} ({approvedOtMinutes} min) approved this month
                </p>
              </div>
            </div>
          </div>

          {/* Attendance Distribution Bar */}
          <div className="overflow-hidden rounded-[10px] border border-border bg-surface shadow-[0_1px_2px_rgba(14,17,22,0.03)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-5 py-3.5">
              <div>
                <h2 className="text-[13.5px] font-semibold tracking-[-0.015em] text-foreground">
                  Today&apos;s Attendance Distribution
                </h2>
                <p className="text-[12px] text-muted font-mono">
                  {todayIso} · Doha, Qatar
                </p>
              </div>
              <span className="text-[12px] font-semibold tabular-nums text-secondary">
                {markedCount} / {activeEmployeesCount} recorded
              </span>
            </div>

            <div className="p-5 space-y-5">
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-surface-muted border border-border-subtle">
                {activeEmployeesCount === 0 ? (
                  <div className="h-full w-full bg-[#e6e8ee]" />
                ) : (
                  segments.map((seg) => {
                    const width = pct(seg.count, activeEmployeesCount);
                    if (width === 0) return null;
                    return (
                      <div
                        key={seg.key}
                        className={`${seg.bar} h-full transition-all`}
                        style={{ width: `${width}%` }}
                        title={`${seg.label}: ${seg.count}`}
                      />
                    );
                  })
                )}
              </div>

              <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
                {[
                  { label: "Present", count: presentToday, dot: "bg-emerald-600" },
                  { label: "Weekly OFF (paid)", count: weeklyOffToday, dot: "bg-brand" },
                  { label: "Paid Leave", count: paidLeaveToday, dot: "bg-indigo-400" },
                  { label: "Public Holiday", count: holidayToday, dot: "bg-indigo-300" },
                  { label: "Absent", count: absentToday, dot: "bg-rose-600" },
                  { label: "Unpaid Leave", count: unpaidLeaveToday, dot: "bg-rose-400" },
                  { label: "Half Day", count: halfDayToday, dot: "bg-amber-400" },
                  { label: "Unmarked", count: unmarkedToday, dot: "bg-[#c8ceda]" },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between border-b border-border-subtle pb-2 text-[12.5px]"
                  >
                    <span className="flex items-center gap-2 text-muted">
                      <span className={`h-2 w-2 rounded-full ${item.dot}`} />
                      {item.label}
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {item.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right 4 Cols — Quick Operations Rail */}
        <div className="space-y-5 lg:col-span-4">
          <div className="overflow-hidden rounded-[10px] border border-border bg-surface shadow-[0_1px_2px_rgba(14,17,22,0.03)]">
            <div className="border-b border-border-subtle px-5 py-3.5">
              <h2 className="text-[13.5px] font-semibold tracking-[-0.015em] text-foreground">
                Quick Operations
              </h2>
              <p className="text-[12px] text-muted">
                Common daily &amp; month-end workflows
              </p>
            </div>
            <div className="divide-y divide-border-subtle">
              {[
                {
                  href: "/employees",
                  title: "Add Employee",
                  sub: "Create record & basic QAR salary",
                  icon: UserPlus,
                },
                {
                  href: "/employees/import",
                  title: "Bulk Import Roster",
                  sub: "Upload CSV / XLSX with validation",
                  icon: Upload,
                },
                {
                  href: "/attendance",
                  title: "Daily Attendance Sheet",
                  sub: `Keyboard-ready entry for ${todayIso}`,
                  icon: CalendarCheck2,
                },
                {
                  href: "/overtime",
                  title: "Record & Approve Overtime",
                  sub:
                    pendingOtCount > 0
                      ? `${pendingOtCount} entry(s) awaiting approval`
                      : "Log and approve extra hours",
                  icon: Clock,
                },
                {
                  href: "/payroll",
                  title: "Monthly Payroll Close",
                  sub: `Preview, approve & lock ${getMonthLabel(year, month)}`,
                  icon: ReceiptText,
                },
              ].map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.title}
                    href={action.href}
                    className="group flex items-center gap-3.5 px-5 py-3.5 transition-colors hover:bg-surface-hover"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] border border-border bg-surface-muted text-secondary transition-colors group-hover:border-brand-border group-hover:bg-brand-soft group-hover:text-brand">
                      <Icon className="h-4 w-4" strokeWidth={1.8} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold text-foreground group-hover:text-brand">
                        {action.title}
                      </div>
                      <div className="truncate text-[11.5px] text-subtle">
                        {action.sub}
                      </div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-border-strong transition-transform group-hover:translate-x-0.5 group-hover:text-brand" />
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="rounded-[10px] border border-border bg-rail p-5 text-white shadow-[0_1px_3px_rgba(14,17,22,0.18)]">
            <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#7aa2ff]">
              Payroll Safeguards
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-[#cfd6e6]">
              Unmarked days are never counted as absences automatically. Paid
              weekly off days are never deducted, and finalized payroll stays
              protected from future changes.
            </p>
            <Link
              href="/reports"
              className="mt-4 inline-flex items-center gap-1 text-[12px] font-semibold text-white hover:underline"
            >
              Download reports
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
