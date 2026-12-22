"use client";

import { useState, type ChangeEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface PreviewRow {
  rowNumber: number;
  employeeCode: string;
  fullName: string;
  joiningDate: string;
  basicMonthlySalary: string;
  phone: string;
  email: string;
  department: string;
  designation: string;
  overtimeMethod: string;
  overtimeRate: string;
  status: "VALID" | "INVALID" | "DUPLICATE_IN_FILE" | "EXISTING_IN_DB";
  errors: string[];
}

interface PreviewResult {
  fileName: string;
  totalRows: number;
  validCount: number;
  invalidCount: number;
  duplicateInFileCount: number;
  existingInDbCount: number;
  rows: PreviewRow[];
}

interface CommitResult {
  totalRows: number;
  created: number;
  skipped: number;
  failed: number;
}

export function ImportWizardClient() {
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [commitResult, setCommitResult] = useState<CommitResult | null>(null);
  const [showIssuesOnly, setShowIssuesOnly] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeStep = commitResult ? 4 : preview ? 3 : 2;

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setCommitResult(null);
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/employees/import/preview", {
        method: "POST",
        body: formData,
      });
      const payload = (await res.json().catch(() => ({}))) as PreviewResult & {
        error?: string;
      };
      if (!res.ok) {
        setError(payload.error ?? "Failed to validate file");
        setPreview(null);
      } else {
        setPreview(payload);
        setShowIssuesOnly(false);
      }
    } catch {
      setError("Network error while uploading file");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleConfirmImport() {
    if (!preview) return;
    setError(null);
    setCommitting(true);

    try {
      const res = await fetch("/api/employees/import/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rows: preview.rows.map((r) => ({
            employeeCode: r.employeeCode,
            fullName: r.fullName,
            joiningDate: r.joiningDate,
            basicMonthlySalary: r.basicMonthlySalary,
            phone: r.phone,
            email: r.email,
            department: r.department,
            designation: r.designation,
            overtimeMethod: r.overtimeMethod,
            overtimeRate: r.overtimeRate,
          })),
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as CommitResult & {
        error?: string;
      };
      if (!res.ok) {
        setError(payload.error ?? "Import failed");
      } else {
        setCommitResult(payload);
        setPreview(null);
      }
    } catch {
      setError("Network error while committing import");
    } finally {
      setCommitting(false);
    }
  }

  const visibleRows = preview
    ? showIssuesOnly
      ? preview.rows.filter((r) => r.status !== "VALID")
      : preview.rows.slice(0, 200)
    : [];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link
          href="/employees"
          className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted hover:text-brand"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Employees
        </Link>
        <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-foreground">
          Bulk Employee Import
        </h1>
        <p className="text-[13px] text-muted">
          Validate and import up to 2,000 employees from CSV or XLSX. Existing employee IDs are skipped automatically and never overwritten.
        </p>
      </div>

      {/* Horizontal Step Indicator */}
      <div className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-[9px] border border-border bg-surface text-[12.5px]">
        {[
          { num: 1, title: "Download Template", sub: "XLSX or CSV format" },
          { num: 2, title: "Upload & Validate", sub: "Automatic format & duplicate checks" },
          { num: 3, title: "Review & Import", sub: "Confirm before saving" },
        ].map((step) => {
          const done = activeStep > step.num;
          const current = activeStep === step.num;
          return (
            <div
              key={step.num}
              className={`flex items-center gap-3 px-4 py-3 ${
                current ? "bg-brand-soft/60" : ""
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                  done
                    ? "bg-success text-white"
                    : current
                      ? "bg-brand text-white"
                      : "bg-surface-muted text-muted border border-border-strong"
                }`}
              >
                {done ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : step.num}
              </span>
              <div className="min-w-0">
                <div className="truncate font-semibold text-foreground">
                  {step.title}
                </div>
                <div className="hidden truncate text-[11px] text-subtle sm:block">
                  {step.sub}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Upload & Template cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Template Files</CardTitle>
            <CardDescription>
              Required columns: <code className="font-mono text-[11px]">employee_code</code>,{" "}
              <code className="font-mono text-[11px]">full_name</code>,{" "}
              <code className="font-mono text-[11px]">joining_date</code>,{" "}
              <code className="font-mono text-[11px]">basic_monthly_salary</code>
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <a
              href="/api/employees/template?format=xlsx"
              className="inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-border-strong bg-surface px-3.5 text-[12.5px] font-semibold text-foreground shadow-[0_1px_1px_rgba(14,17,22,0.04)] hover:bg-surface-hover"
            >
              <Download className="h-3.5 w-3.5" />
              XLSX Template
            </a>
            <a
              href="/api/employees/template?format=csv"
              className="inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-border-strong bg-surface px-3.5 text-[12.5px] font-semibold text-foreground shadow-[0_1px_1px_rgba(14,17,22,0.04)] hover:bg-surface-hover"
            >
              <Download className="h-3.5 w-3.5" />
              CSV Template
            </a>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Upload Completed File</CardTitle>
            <CardDescription>
              Supports <code className="font-mono text-[11px]">.xlsx</code> or{" "}
              <code className="font-mono text-[11px]">.csv</code> up to 5 MB. Nothing is written until you confirm below.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <label className="flex cursor-pointer items-center justify-center gap-2.5 rounded-[8px] border border-dashed border-border-strong bg-surface-muted/60 px-4 py-5 text-[13px] font-semibold text-foreground transition-colors hover:border-brand hover:bg-brand-soft/40">
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-brand" />
                  Checking your file…
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 text-brand" />
                  Select .xlsx or .csv file to validate
                </>
              )}
              <input
                type="file"
                accept=".csv,.xlsx"
                className="sr-only"
                onChange={handleFileChange}
                disabled={uploading || committing}
              />
            </label>
          </CardContent>
        </Card>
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

      {commitResult && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[10px] border border-success-border bg-success-soft px-5 py-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 text-success" />
            <div>
              <h2 className="text-[14px] font-semibold text-foreground">
                Import completed cleanly
              </h2>
              <p className="mt-0.5 text-[13px] text-secondary tabular-nums">
                Created: <strong className="text-success">{commitResult.created}</strong> ·{" "}
                Skipped: <strong>{commitResult.skipped}</strong> ·{" "}
                Failed: <strong className="text-danger">{commitResult.failed}</strong>
              </p>
            </div>
          </div>
          <Link
            href="/employees"
            className="inline-flex h-9 items-center rounded-[7px] bg-rail px-4 text-[13px] font-semibold text-white hover:bg-rail-elevated"
          >
            View Employees →
          </Link>
        </div>
      )}

      {preview && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border bg-surface-muted/60 px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="h-4 w-4 text-brand" />
              <span className="text-[13.5px] font-semibold text-foreground">
                {preview.fileName}
              </span>
              <span className="text-[12px] text-muted tabular-nums">
                ({preview.totalRows} rows)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowIssuesOnly((v) => !v)}
              >
                {showIssuesOnly ? "Show all rows" : "Issues only"}
              </Button>
              <Button
                onClick={handleConfirmImport}
                disabled={preview.validCount === 0 || committing}
              >
                {committing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Importing…
                  </>
                ) : (
                  `Import ${preview.validCount} Valid Row${preview.validCount === 1 ? "" : "s"}`
                )}
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 divide-x divide-border border-b border-border sm:grid-cols-4">
            {[
              { label: "Ready to Import", value: preview.validCount, color: "text-success" },
              { label: "Invalid Rows", value: preview.invalidCount, color: "text-danger" },
              { label: "Duplicate in File", value: preview.duplicateInFileCount, color: "text-warning" },
              { label: "Already Exists", value: preview.existingInDbCount, color: "text-warning" },
            ].map((s) => (
              <div key={s.label} className="px-4 py-3">
                <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                  {s.label}
                </div>
                <div className={`mt-1 text-[20px] font-semibold tabular-nums ${s.color}`}>
                  {s.value}
                </div>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-border bg-surface-muted/80">
                <tr>
                  <th className="px-3 py-2.5 th-label">Row</th>
                  <th className="px-3 py-2.5 th-label">Result</th>
                  <th className="px-3 py-2.5 th-label">Employee ID</th>
                  <th className="px-3 py-2.5 th-label">Full Name</th>
                  <th className="px-3 py-2.5 th-label">Joining</th>
                  <th className="px-3 py-2.5 th-label text-right">Salary</th>
                  <th className="px-3 py-2.5 th-label">OT</th>
                  <th className="px-3 py-2.5 th-label">Validation Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {visibleRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-muted">
                      No rows match the current filter.
                    </td>
                  </tr>
                ) : (
                  visibleRows.map((row) => (
                    <tr
                      key={`${row.rowNumber}-${row.employeeCode}`}
                      className={
                        row.status === "INVALID"
                          ? "bg-danger-soft/45"
                          : row.status !== "VALID"
                            ? "bg-warning-soft/45"
                            : "hover:bg-surface-hover/50"
                      }
                    >
                      <td className="px-3 py-2 font-mono text-[11.5px] tabular-nums text-subtle">
                        {row.rowNumber}
                      </td>
                      <td className="px-3 py-2">
                        <Badge
                          dot
                          variant={
                            row.status === "VALID"
                              ? "success"
                              : row.status === "INVALID"
                                ? "danger"
                                : "warning"
                          }
                        >
                          {row.status.replaceAll("_", " ")}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 font-mono text-[12px] font-medium">
                        {row.employeeCode || "—"}
                      </td>
                      <td className="px-3 py-2 font-medium text-foreground">
                        {row.fullName || "—"}
                      </td>
                      <td className="px-3 py-2 font-mono text-[12px] tabular-nums text-muted">
                        {row.joiningDate || "—"}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {row.basicMonthlySalary || "—"}
                      </td>
                      <td className="px-3 py-2 tabular-nums text-muted">
                        {row.overtimeMethod
                          ? row.overtimeMethod === "FIXED_HOURLY"
                            ? `${row.overtimeRate}/hr`
                            : "Manual"
                          : "—"}
                      </td>
                      <td className="max-w-xs px-3 py-2 text-[12px] text-secondary">
                        {row.errors.length > 0 ? row.errors.join("; ") : "Ready"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {!showIssuesOnly && preview.rows.length > 200 && (
            <div className="border-t border-border bg-surface-muted/40 px-4 py-2.5 text-[12px] text-muted">
              Showing first 200 of {preview.rows.length} rows in preview. All{" "}
              {preview.validCount} valid rows will be imported.
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
