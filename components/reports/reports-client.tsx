"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { EmployeeCombobox } from "@/components/ui/employee-combobox";

export function ReportsClient({
  defaultYear,
  defaultMonth,
  todayIso,
  employees,
}: {
  defaultYear: number;
  defaultMonth: number;
  todayIso: string;
  employees: Array<{
    id: string;
    employeeCode: string;
    fullName: string;
    department?: string | null;
  }>;
}) {
  const [year, setYear] = useState(String(defaultYear));
  const [month, setMonth] = useState(String(defaultMonth));
  const [dailyDate, setDailyDate] = useState(todayIso);
  const [employeeId, setEmployeeId] = useState(employees[0]?.id ?? "");

  const chip =
    "inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-border-strong bg-surface px-3 text-[12px] font-semibold text-secondary shadow-[0_1px_1px_rgba(14,17,22,0.03)] transition-colors hover:border-brand-border hover:bg-brand-soft hover:text-brand";

  const sections = [
    {
      heading: "Compensation & Payroll",
      rows: [
        {
          title: "Monthly Payroll Report",
          description:
            "Consolidated basic salary, divisor, attendance counts, deductions, overtime, and net QAR salary.",
          links: [
            { label: "PDF", href: `/api/reports/payroll?year=${year}&month=${month}&format=pdf` },
            { label: "XLSX", href: `/api/reports/payroll?year=${year}&month=${month}&format=xlsx` },
            { label: "CSV", href: `/api/reports/payroll?year=${year}&month=${month}&format=csv` },
          ],
        },
        {
          title: "Overtime Ledger",
          description:
            "Complete overtime summary with hours worked, status, and QAR totals.",
          links: [
            { label: "XLSX", href: `/api/reports/overtime?year=${year}&month=${month}&format=xlsx` },
            { label: "CSV", href: `/api/reports/overtime?year=${year}&month=${month}&format=csv` },
          ],
        },
      ],
    },
    {
      heading: "Attendance & Exceptions",
      rows: [
        {
          title: "Monthly Attendance Summary",
          description:
            "Per-employee totals for present, absent, paid weekly OFF, leave, holiday, half-day, and unmarked days.",
          links: [
            { label: "XLSX", href: `/api/reports/attendance?type=summary&year=${year}&month=${month}&format=xlsx` },
            { label: "CSV", href: `/api/reports/attendance?type=summary&year=${year}&month=${month}&format=csv` },
          ],
        },
        {
          title: `Daily Attendance Sheet (${dailyDate})`,
          description:
            "Every employee's recorded status, check-in/out times, overtime minutes, and notes for the selected date.",
          links: [
            { label: "XLSX", href: `/api/reports/attendance?type=daily&date=${dailyDate}&format=xlsx` },
            { label: "CSV", href: `/api/reports/attendance?type=daily&date=${dailyDate}&format=csv` },
          ],
        },
        {
          title: "Individual Attendance History",
          description:
            "Day-by-day calendar status log for the selected employee and month.",
          links: employeeId
            ? [
                {
                  label: "XLSX",
                  href: `/api/reports/attendance?type=individual&employeeId=${employeeId}&year=${year}&month=${month}&format=xlsx`,
                },
                {
                  label: "CSV",
                  href: `/api/reports/attendance?type=individual&employeeId=${employeeId}&year=${year}&month=${month}&format=csv`,
                },
              ]
            : [],
        },
        {
          title: "Absence & Unpaid Leave Report",
          description:
            "Lists employees with Absent, Unpaid Leave, or Half-Day records and exact dates.",
          links: [
            { label: "XLSX", href: `/api/reports/attendance?type=absence&year=${year}&month=${month}&format=xlsx` },
            { label: "CSV", href: `/api/reports/attendance?type=absence&year=${year}&month=${month}&format=csv` },
          ],
        },
        {
          title: "Unmarked Attendance Audit",
          description:
            "Lists missing attendance dates per employee that need to be marked before payroll.",
          links: [
            { label: "XLSX", href: `/api/reports/attendance?type=unmarked&year=${year}&month=${month}&format=xlsx` },
            { label: "CSV", href: `/api/reports/attendance?type=unmarked&year=${year}&month=${month}&format=csv` },
          ],
        },
      ],
    },
    {
      heading: "Workforce Directory",
      rows: [
        {
          title: "Complete Employee Directory",
          description:
            "Full staff roster with active basic monthly salary and normal-day overtime rule.",
          links: [
            { label: "XLSX", href: "/api/employees/export?format=xlsx" },
            { label: "CSV", href: "/api/employees/export?format=csv" },
          ],
        },
      ],
    },
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-foreground">
          Reports &amp; Exports
        </h1>
        <p className="text-[13px] text-muted">
          Download payroll, attendance, and overtime reports in PDF, Excel (XLSX), or CSV format.
        </p>
      </div>

      {/* Unified Parameter Bar */}
      <div className="grid grid-cols-1 gap-4 rounded-[10px] border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(14,17,22,0.03)] sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="rep-year">Payroll / Report Year</Label>
          <Input
            id="rep-year"
            type="number"
            min={2000}
            max={2100}
            className="h-9 font-mono tabular-nums"
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="rep-month">Month</Label>
          <Select
            id="rep-month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          >
            {[
              "January", "February", "March", "April", "May", "June",
              "July", "August", "September", "October", "November", "December",
            ].map((m, i) => (
              <option key={m} value={String(i + 1)}>
                {m}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="rep-date">Daily Sheet Date</Label>
          <Input
            id="rep-date"
            type="date"
            value={dailyDate}
            onChange={(e) => setDailyDate(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="rep-emp">Employee (Individual Export)</Label>
          <EmployeeCombobox
            id="rep-emp"
            employees={employees}
            value={employeeId}
            onChange={setEmployeeId}
            placeholder="Search employee…"
          />
        </div>
      </div>

      {/* Categorized Export Ledger */}
      <div className="space-y-5">
        {sections.map((section) => (
          <div
            key={section.heading}
            className="overflow-hidden rounded-[10px] border border-border bg-surface shadow-[0_1px_2px_rgba(14,17,22,0.03)]"
          >
            <div className="border-b border-border bg-surface-muted/70 px-5 py-2.5 th-label">
              {section.heading}
            </div>
            <div className="divide-y divide-border-subtle">
              {section.rows.map((row) => (
                <div
                  key={row.title}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-surface-hover/50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-semibold text-foreground">
                      {row.title}
                    </div>
                    <div className="mt-0.5 text-[12.5px] text-muted">
                      {row.description}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {row.links.length === 0 ? (
                      <span className="text-[12px] text-subtle">
                        Add an employee first
                      </span>
                    ) : (
                      row.links.map((link) => (
                        <a key={link.label} href={link.href} className={chip}>
                          <Download className="h-3.5 w-3.5" />
                          {link.label}
                        </a>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
