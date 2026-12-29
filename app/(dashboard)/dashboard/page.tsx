import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarDays,
  FileSpreadsheet,
  ReceiptText,
  Users,
} from "lucide-react";
import { prisma } from "@/lib/db/prisma";
import { requireAdminPage } from "@/lib/permissions/require-admin";
import { getTodayInQatar, parseCalendarDate, getMonthLabel } from "@/lib/dates/qatar";
import { getDocumentExpiryAlerts } from "@/services/expiry-notification.service";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  await requireAdminPage();
  const todayIso = getTodayInQatar();
  const todayDate = parseCalendarDate(todayIso);
  const year = todayDate.getUTCFullYear();
  const month = todayDate.getUTCMonth() + 1;

  const [
    activeEmployees,
    suppliers,
    todayRoster,
    expiryAlerts,
    currentPeriod,
    etasCount,
  ] = await Promise.all([
    prisma.employee.count({ where: { employmentStatus: "ACTIVE" } }),
    prisma.supplier.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      include: {
        _count: { select: { employees: { where: { employmentStatus: "ACTIVE" } } } },
      },
    }),
    prisma.rosterEntry.findMany({
      where: { rosterDate: todayDate },
      select: { shiftCode: true },
    }),
    getDocumentExpiryAlerts(),
    prisma.payrollPeriod.findUnique({
      where: { year_month: { year, month } },
      include: {
        items: { select: { finalSalaryRounded: true } },
      },
    }),
    prisma.etasMonthlySummary.count({ where: { year, month } }),
  ]);

  const shiftCounts = { morning: 0, night: 0, off: 0, absent: 0, noDuty: 0 };
  for (const r of todayRoster) {
    if (r.shiftCode === "MORNING_7") shiftCounts.morning++;
    else if (r.shiftCode === "NIGHT_19") shiftCounts.night++;
    else if (r.shiftCode === "OFF") shiftCounts.off++;
    else if (r.shiftCode === "ABSENT") shiftCounts.absent++;
    else if (r.shiftCode === "NO_DUTY") shiftCounts.noDuty++;
  }

  const monthPayrollTotal = (currentPeriod?.items ?? []).reduce(
    (sum, it) => sum + Number(it.finalSalaryRounded.toString()),
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.02em] text-foreground">
            Operations Overview
          </h1>
          <p className="mt-1 text-[13.5px] text-muted">
            Refined Radiance workforce, shift coverage, document renewals, and {getMonthLabel(year, month)} payroll.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/etas"
            className="inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-border-strong bg-surface px-3 text-[12.5px] font-medium text-foreground hover:bg-surface-hover"
          >
            <FileSpreadsheet className="h-4 w-4 text-brand" />
            Upload ETAS
          </Link>
          <Link
            href="/payroll"
            className="inline-flex h-9 items-center gap-1.5 rounded-[7px] bg-brand px-3.5 text-[12.5px] font-semibold text-white hover:bg-brand-hover"
          >
            <ReceiptText className="h-4 w-4" />
            Open Payroll
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-[12px] font-medium text-muted">
              <span>Active Staff</span>
              <Users className="h-4 w-4 text-brand" />
            </div>
            <div className="mt-2 text-[28px] font-bold tabular-nums text-foreground">
              {activeEmployees}
            </div>
            <div className="mt-1 text-[12px] text-subtle">
              Across {suppliers.length} active supplier{suppliers.length === 1 ? "" : "s"}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-[12px] font-medium text-muted">
              <span>Today&apos;s Shifts ({todayIso})</span>
              <CalendarDays className="h-4 w-4 text-brand" />
            </div>
            <div className="mt-2 flex items-baseline gap-3">
              <div>
                <span className="text-[24px] font-bold tabular-nums text-brand">
                  {shiftCounts.morning}
                </span>
                <span className="ml-1 text-[11.5px] text-muted">Day (7)</span>
              </div>
              <div>
                <span className="text-[24px] font-bold tabular-nums text-[#6d28d9]">
                  {shiftCounts.night}
                </span>
                <span className="ml-1 text-[11.5px] text-muted">Night (19)</span>
              </div>
            </div>
            <div className="mt-1 text-[12px] text-subtle tabular-nums">
              {shiftCounts.off} OFF · {shiftCounts.absent} Abs · {shiftCounts.noDuty} No Duty
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-[12px] font-medium text-muted">
              <span>{getMonthLabel(year, month)} Payroll</span>
              <ReceiptText className="h-4 w-4 text-brand" />
            </div>
            <div className="mt-2 text-[26px] font-bold tabular-nums text-foreground">
              QAR {monthPayrollTotal.toLocaleString("en-US", { maximumFractionDigits: 0 })}
            </div>
            <div className="mt-1 flex items-center gap-2 text-[12px] text-subtle">
              <span>{etasCount} workers in ETAS</span>
              {currentPeriod && (
                <Badge variant={currentPeriod.status === "LOCKED" ? "success" : "brand"}>
                  {currentPeriod.status.replace("_", " ")}
                </Badge>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className={expiryAlerts.unreadCount > 0 ? "border-warning/50 bg-warning-soft/20" : ""}>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-[12px] font-medium text-muted">
              <span>Document Alerts</span>
              <AlertTriangle
                className={`h-4 w-4 ${expiryAlerts.unreadCount > 0 ? "text-warning" : "text-subtle"}`}
              />
            </div>
            <div className="mt-2 text-[28px] font-bold tabular-nums text-foreground">
              {expiryAlerts.totalAlerts}
            </div>
            <div className="mt-1 flex items-center justify-between text-[12px]">
              <span className="text-subtle">
                {expiryAlerts.expiredCount} expired · {expiryAlerts.criticalCount} critical
              </span>
              <Link
                href="/notifications"
                className="font-semibold text-brand hover:underline"
              >
                View
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Split */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Suppliers Headcount */}
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-[15px]">Suppliers &amp; Active Workforce</CardTitle>
            <Link
              href="/suppliers"
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand hover:underline"
            >
              Manage <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {suppliers.length === 0 ? (
              <div className="px-6 py-10 text-center text-[13px] text-muted">
                <Building2 className="mx-auto mb-2 h-6 w-6 text-subtle" />
                No suppliers configured yet. Start by adding your suppliers and salary models.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-y border-border bg-surface-muted/60 text-[11px] font-semibold uppercase tracking-[0.05em] text-muted">
                    <tr>
                      <th className="px-5 py-2.5">Supplier</th>
                      <th className="px-5 py-2.5">Pay Model</th>
                      <th className="px-5 py-2.5 text-right">Package</th>
                      <th className="px-5 py-2.5 text-right">Active Staff</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {suppliers.map((s) => (
                      <tr key={s.id} className="hover:bg-surface-hover/40">
                        <td className="px-5 py-3 font-semibold text-foreground">{s.name}</td>
                        <td className="px-5 py-3">
                          <Badge variant={s.salaryModel === "SPLIT_BASIC_OT" ? "brand" : "default"}>
                            {s.salaryModel === "SPLIT_BASIC_OT" ? "Split Basic + OT" : "All-In Daily"}
                          </Badge>
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums text-muted">
                          QAR {Number(s.defaultMonthlyPackage).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-5 py-3 text-right font-mono font-semibold tabular-nums text-foreground">
                          {s._count.employees}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Upcoming Document Expiries */}
        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-[15px]">Upcoming Expiries</CardTitle>
            <Link
              href="/notifications"
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand hover:underline"
            >
              All Alerts <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {expiryAlerts.items.length === 0 ? (
              <div className="px-6 py-10 text-center text-[13px] text-muted">
                All Passports, QIDs, and MOI dates are valid beyond {expiryAlerts.leadDays} days.
              </div>
            ) : (
              <ul className="divide-y divide-border-subtle">
                {expiryAlerts.items.slice(0, 6).map((al) => (
                  <li key={al.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <Link
                        href={`/employees/${al.employeeId}`}
                        className="block truncate text-[13px] font-semibold text-foreground hover:text-brand"
                      >
                        {al.fullName}
                      </Link>
                      <div className="text-[11.5px] text-muted">
                        {al.docType} · Expires {al.expiryDate}
                      </div>
                    </div>
                    <Badge
                      variant={
                        al.severity === "EXPIRED"
                          ? "danger"
                          : al.severity === "CRITICAL"
                            ? "warning"
                            : "brand"
                      }
                    >
                      {al.daysRemaining < 0
                        ? `${Math.abs(al.daysRemaining)}d ago`
                        : `${al.daysRemaining}d`}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Quick Start Workflow Strip */}
      <Card className="bg-surface-muted/40">
        <CardContent className="p-5">
          <div className="text-[12px] font-semibold uppercase tracking-[0.05em] text-muted mb-3">
            Monthly Payroll Workflow
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { step: "1", title: "Suppliers & Rates", href: "/suppliers", desc: "Set Split Basic + OT or All-In Daily" },
              { step: "2", title: "Onboard Staff", href: "/employees", desc: "T-Card, Passport, QID & MOI dates" },
              { step: "3", title: "Roster & ETAS", href: "/etas", desc: "Upload ETAS & match paid OFF days" },
              { step: "4", title: "Payroll & Payslips", href: "/payroll", desc: "Add/Deduct, export Excel & PDFs" },
            ].map((s) => (
              <Link
                key={s.step}
                href={s.href}
                className="group rounded-[8px] border border-border bg-surface p-3.5 transition-colors hover:border-brand/40"
              >
                <div className="flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#101218] text-[10.5px] font-bold text-white">
                    {s.step}
                  </span>
                  <span className="text-[13px] font-semibold text-foreground group-hover:text-brand">
                    {s.title}
                  </span>
                </div>
                <p className="mt-1.5 text-[12px] text-muted">{s.desc}</p>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
