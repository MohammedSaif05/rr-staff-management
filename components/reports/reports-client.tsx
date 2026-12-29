"use client";

import { useState } from "react";
import {
  Bell,
  CalendarDays,
  Download,
  FileSpreadsheet,
  FileText,
  Users,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function ReportsClient({
  defaultYear,
  defaultMonth,
  suppliers,
}: {
  defaultYear: number;
  defaultMonth: number;
  suppliers: Array<{ id: string; name: string }>;
}) {
  const [year, setYear] = useState(defaultYear);
  const [month, setMonth] = useState(defaultMonth);
  const [supplierId, setSupplierId] = useState("");

  const qs = new URLSearchParams({ year: String(year), month: String(month) });
  if (supplierId) qs.set("supplierId", supplierId);

  const cards = [
    {
      title: "Multi-Tab Payroll Workbook",
      desc: "Summary sheet plus one dedicated Excel tab per supplier with hours, paid OFF, basic, OT, additions, deductions, refreshments, and rounded final salary.",
      href: `/api/reports/payroll?${qs.toString()}&format=xlsx`,
      format: "Excel (.xlsx)",
      icon: FileSpreadsheet,
    },
    {
      title: "Monthly Payroll Register",
      desc: "Landscape print-ready payroll register PDF with grand totals for review and sign-off.",
      href: `/api/reports/payroll?${qs.toString()}&format=pdf`,
      format: "PDF",
      icon: FileText,
    },
    {
      title: "Monthly Shift Roster",
      desc: "Full 30/31-day color-coded roster sheet (7, 19, OFF, A, N) matching your monthly attendance format.",
      href: `/api/reports/roster?${qs.toString()}`,
      format: "Excel (.xlsx)",
      icon: CalendarDays,
    },
    {
      title: "ETAS Reconciliation Sheet",
      desc: "Compare ETAS hours and present days against roster OFF, Absent, and No Duty days including mismatch notes.",
      href: `/api/reports/payroll?${qs.toString()}&format=etas-xlsx`,
      format: "Excel (.xlsx)",
      icon: FileSpreadsheet,
    },
    {
      title: "Document Expiry Report",
      desc: "All active workers with Passport, QID / Visa, or MOI dates expired or expiring within your alert window.",
      href: "/api/reports/expiry",
      format: "Excel (.xlsx)",
      icon: Bell,
    },
    {
      title: "Employee Master Export",
      desc: "Complete onboarding records including T-Card, RRC ID, supplier, department, dates, documents, and custom overrides.",
      href: `/api/employees/export${supplierId ? `?supplierId=${supplierId}` : ""}`,
      format: "Excel (.xlsx)",
      icon: Users,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.02em] text-foreground">
            Reports &amp; Exports
          </h1>
          <p className="mt-1 text-[13.5px] text-muted">
            Download monthly Excel workbooks, PDF registers, shift rosters, and compliance lists.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            className="w-[140px]"
            value={String(month)}
            onChange={(e) => setMonth(Number(e.target.value))}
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
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {[2024, 2025, 2026, 2027, 2028].map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </Select>
          <Select
            className="w-[180px]"
            value={supplierId}
            onChange={(e) => setSupplierId(e.target.value)}
          >
            <option value="">All Suppliers</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Card key={c.title} className="flex flex-col justify-between">
              <CardHeader className="pb-2">
                <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-[8px] bg-brand-soft text-brand">
                  <Icon className="h-4 w-4" />
                </div>
                <CardTitle className="text-[15px]">{c.title}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col justify-between gap-4">
                <p className="text-[12.5px] leading-relaxed text-muted">{c.desc}</p>
                <a
                  href={c.href}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[7px] border border-border-strong bg-surface px-3 text-[12.5px] font-semibold text-foreground transition-colors hover:bg-surface-hover"
                >
                  <Download className="h-4 w-4 text-brand" />
                  Download {c.format}
                </a>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
