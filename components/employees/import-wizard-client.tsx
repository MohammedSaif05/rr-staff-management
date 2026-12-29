"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  Loader2,
  Upload,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { EmployeeImportPreview } from "@/services/employee-excel.service";

type WizardStep = "upload" | "preview" | "done";
type StatusFilter = "ALL" | "VALID" | "DUPLICATE" | "ERROR";

export function ImportWizardClient() {
  const [step, setStep] = useState<WizardStep>("upload");
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [preview, setPreview] = useState<EmployeeImportPreview | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [createMissingSuppliers, setCreateMissingSuppliers] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    importedCount: number;
    skippedCount: number;
    createdSuppliers: string[];
  } | null>(null);

  const filteredRows = useMemo(() => {
    if (!preview) return [];
    if (statusFilter === "ALL") return preview.rows;
    return preview.rows.filter((r) => r.status === statusFilter);
  }, [preview, statusFilter]);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFileName(file.name);
    setUploading(true);
    setError(null);
    setResult(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/employees/import/preview", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Could not read file.");
        return;
      }
      const parsed: EmployeeImportPreview = json.preview;
      if (!parsed || parsed.totalRows === 0) {
        setError(
          "No employee rows were found in this file. Check that it contains column headers like T-Card No (or Staff ID), Employee Name, Supplier (or Under), and Joining Date (or DOJ)."
        );
        return;
      }
      setPreview(parsed);
      setStatusFilter("ALL");
      setStep("preview");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError("Network error while reading file.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleCommit() {
    if (!preview) return;
    setCommitting(true);
    setError(null);
    try {
      const res = await fetch("/api/employees/import/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rows: preview.rows,
          createMissingSuppliers,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Import failed.");
        return;
      }
      setResult(json.result);
      setPreview(null);
      setStep("done");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError("Network error while importing employees.");
    } finally {
      setCommitting(false);
    }
  }

  function resetWizard() {
    setStep("upload");
    setPreview(null);
    setResult(null);
    setError(null);
    setSelectedFileName(null);
    setStatusFilter("ALL");
  }

  const tabs: Array<{
    id: WizardStep;
    number: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    enabled: boolean;
  }> = [
    { id: "upload", number: "1", label: "Upload File", icon: Upload, enabled: true },
    { id: "preview", number: "2", label: "Preview & Confirm", icon: Eye, enabled: Boolean(preview) },
    { id: "done", number: "3", label: "Complete", icon: CheckCircle2, enabled: Boolean(result) },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/employees"
            className="flex h-9 w-9 items-center justify-center rounded-[7px] border border-border-strong bg-surface text-foreground hover:bg-surface-hover"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-[22px] font-bold tracking-[-0.02em] text-foreground">
              Bulk Employee Onboarding Import
            </h1>
            <p className="text-[13px] text-muted">
              Upload your spreadsheet, review every row in the Preview tab, then confirm to add employees.
            </p>
          </div>
        </div>
        <a
          href="/api/employees/template"
          className="inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-border-strong bg-surface px-3.5 text-[13px] font-medium text-foreground hover:bg-surface-hover"
        >
          <Download className="h-4 w-4 text-brand" />
          Download Excel Template
        </a>
      </div>

      {/* Step Tabs */}
      <div
        className="grid grid-cols-3 gap-2 rounded-[10px] border border-border bg-surface p-1.5"
        role="tablist"
        aria-label="Import steps"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = step === tab.id;
          const isCompleted =
            (tab.id === "upload" && (step === "preview" || step === "done")) ||
            (tab.id === "preview" && step === "done");
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              disabled={!tab.enabled}
              onClick={() => tab.enabled && setStep(tab.id)}
              className={`flex items-center justify-center gap-2 rounded-[7px] px-3 py-2.5 text-[13px] font-semibold transition-all ${
                isActive
                  ? "bg-[#101218] text-white shadow-sm"
                  : isCompleted
                    ? "bg-success-soft/60 text-success hover:bg-success-soft cursor-pointer"
                    : tab.enabled
                      ? "text-foreground hover:bg-surface-hover cursor-pointer"
                      : "text-subtle opacity-60 cursor-not-allowed"
              }`}
            >
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                  isActive
                    ? "bg-brand text-white"
                    : isCompleted
                      ? "bg-success text-white"
                      : "bg-surface-muted text-muted"
                }`}
              >
                {isCompleted ? "✓" : tab.number}
              </span>
              <Icon className="h-4 w-4 hidden sm:inline" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-[8px] border border-danger/30 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {error}
        </div>
      )}

      {/* TAB 1: UPLOAD */}
      {step === "upload" && (
        <Card>
          <CardContent className="p-10 text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-brand-soft text-brand">
              {uploading ? (
                <Loader2 className="h-7 w-7 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-7 w-7" />
              )}
            </div>
            <h2 className="text-[16px] font-semibold text-foreground">
              {uploading
                ? `Reading ${selectedFileName ?? "spreadsheet"}…`
                : "Upload your Employee Data spreadsheet"}
            </h2>
            <p className="mx-auto mt-1.5 max-w-lg text-[13px] text-muted">
              {uploading
                ? "Checking headers, dates, duplicates, and suppliers. You will be taken straight to the Preview tab."
                : "Supports the standard template and existing spreadsheets using columns like STAFF ID, UNDER, DPRTMNT, DOJ, QID CARD VALIDITY, and MOI EXP-DATE."}
            </p>
            <label
              className={`mt-6 inline-flex items-center gap-2 rounded-[7px] bg-brand px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-brand-hover transition-colors ${
                uploading ? "pointer-events-none opacity-60" : "cursor-pointer"
              }`}
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Preparing preview…
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" />
                  Select .xlsx or .csv file
                </>
              )}
              <input
                type="file"
                accept=".xlsx,.csv"
                className="sr-only"
                disabled={uploading}
                onChange={handleFile}
              />
            </label>
            {preview && !uploading && (
              <div className="mt-4">
                <Button variant="secondary" size="sm" onClick={() => setStep("preview")}>
                  Return to Preview ({preview.totalRows} rows)
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 2: PREVIEW & CONFIRM */}
      {step === "preview" && preview && (
        <div className="space-y-4">
          {/* Summary KPI Cards */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <div className="text-[11px] font-semibold uppercase tracking-[0.04em] text-muted">
                  Total Rows Found
                </div>
                <div className="mt-1 text-[24px] font-bold tabular-nums text-foreground">
                  {preview.totalRows}
                </div>
                {selectedFileName && (
                  <div className="truncate text-[11px] text-subtle">{selectedFileName}</div>
                )}
              </CardContent>
            </Card>
            <Card className="border-success/30">
              <CardContent className="p-4">
                <div className="text-[11px] font-semibold uppercase tracking-[0.04em] text-success">
                  Ready to Add
                </div>
                <div className="mt-1 text-[24px] font-bold tabular-nums text-success">
                  {preview.validCount}
                </div>
                <div className="text-[11px] text-muted">Will be imported</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-[11px] font-semibold uppercase tracking-[0.04em] text-warning">
                  Duplicates Skipped
                </div>
                <div className="mt-1 text-[24px] font-bold tabular-nums text-warning">
                  {preview.duplicateCount}
                </div>
                <div className="text-[11px] text-muted">Already exists / repeated</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-[11px] font-semibold uppercase tracking-[0.04em] text-danger">
                  Rows with Issues
                </div>
                <div className="mt-1 text-[24px] font-bold tabular-nums text-danger">
                  {preview.errorCount}
                </div>
                <div className="text-[11px] text-muted">Missing required fields</div>
              </CardContent>
            </Card>
          </div>

          {/* Action Bar & Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-border bg-surface p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "ALL", label: `All (${preview.totalRows})` },
                  { id: "VALID", label: `Ready (${preview.validCount})` },
                  { id: "DUPLICATE", label: `Duplicates (${preview.duplicateCount})` },
                  { id: "ERROR", label: `Issues (${preview.errorCount})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`rounded-[6px] border px-3 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer ${
                    statusFilter === f.id
                      ? "border-[#101218] bg-[#101218] text-white"
                      : "border-border-strong bg-surface text-secondary hover:bg-surface-hover"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {preview.missingSuppliers.length > 0 && (
                <label className="flex items-center gap-2 text-[12.5px] text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createMissingSuppliers}
                    onChange={(e) => setCreateMissingSuppliers(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  Auto-create {preview.missingSuppliers.length} new supplier
                  {preview.missingSuppliers.length === 1 ? "" : "s"} (
                  <span className="font-medium">{preview.missingSuppliers.join(", ")}</span>)
                </label>
              )}
              <Button variant="secondary" size="sm" onClick={() => setStep("upload")}>
                <ArrowLeft className="h-3.5 w-3.5" />
                Change File
              </Button>
              <Button
                disabled={committing || preview.validCount === 0}
                onClick={handleCommit}
              >
                {committing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Adding employees…
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Confirm &amp; Add {preview.validCount} Employee
                    {preview.validCount === 1 ? "" : "s"}
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Full Preview Table */}
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto max-h-[560px]">
                <table className="w-full text-left text-[12.5px]">
                  <thead className="sticky top-0 z-10 border-b border-border bg-surface-muted text-[11px] font-semibold uppercase tracking-[0.04em] text-muted">
                    <tr>
                      <th className="px-3 py-2.5">Row</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5">T-Card</th>
                      <th className="px-3 py-2.5">RRC ID</th>
                      <th className="px-3 py-2.5">Employee Name</th>
                      <th className="px-3 py-2.5">Supplier</th>
                      <th className="px-3 py-2.5">Department</th>
                      <th className="px-3 py-2.5">Joining Date</th>
                      <th className="px-3 py-2.5">Nationality</th>
                      <th className="px-3 py-2.5">Passport Exp</th>
                      <th className="px-3 py-2.5">QID Expiry</th>
                      <th className="px-3 py-2.5">MOI Expiry</th>
                      <th className="px-3 py-2.5">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {filteredRows.length === 0 ? (
                      <tr>
                        <td colSpan={13} className="px-4 py-10 text-center text-muted">
                          No rows match this status filter.
                        </td>
                      </tr>
                    ) : (
                      filteredRows.map((r) => (
                        <tr key={r.rowNumber} className="hover:bg-surface-hover/40">
                          <td className="px-3 py-2 font-mono text-subtle">{r.rowNumber}</td>
                          <td className="px-3 py-2">
                            <Badge
                              variant={
                                r.status === "VALID"
                                  ? "success"
                                  : r.status === "DUPLICATE"
                                    ? "warning"
                                    : "danger"
                              }
                            >
                              {r.status}
                            </Badge>
                          </td>
                          <td className="px-3 py-2 font-mono font-semibold text-foreground">
                            {r.tCardNo || "—"}
                          </td>
                          <td className="px-3 py-2 font-mono text-muted">
                            {r.rrcIdNo ?? "—"}
                          </td>
                          <td className="px-3 py-2 font-medium text-foreground whitespace-nowrap">
                            {r.fullName || "—"}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {r.supplierName || "—"}
                            {r.missingSupplier && (
                              <span className="ml-1 text-[10.5px] font-medium text-warning">
                                (new)
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-muted whitespace-nowrap">
                            {r.department ?? "—"}
                          </td>
                          <td className="px-3 py-2 font-mono whitespace-nowrap">
                            {r.joiningDate ?? "—"}
                          </td>
                          <td className="px-3 py-2 text-muted">{r.nationality ?? "—"}</td>
                          <td className="px-3 py-2 font-mono text-muted whitespace-nowrap">
                            {r.passportValidity ?? "—"}
                          </td>
                          <td className="px-3 py-2 font-mono text-muted whitespace-nowrap">
                            {r.qidValidity ?? "—"}
                          </td>
                          <td className="px-3 py-2 font-mono text-muted whitespace-nowrap">
                            {r.moiExpiryDate ?? "—"}
                          </td>
                          <td className="px-3 py-2 text-[11.5px] text-danger min-w-[180px]">
                            {r.issues.join("; ")}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: COMPLETE */}
      {step === "done" && result && (
        <Card className="border-success/40 bg-success-soft/30">
          <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-success-soft text-success">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="text-[18px] font-bold text-foreground">
              Added {result.importedCount} employee{result.importedCount === 1 ? "" : "s"} successfully
            </h2>
            <p className="mt-1.5 max-w-md text-[13px] text-muted">
              Skipped {result.skippedCount} duplicate or invalid row
              {result.skippedCount === 1 ? "" : "s"}.
              {result.createdSuppliers.length > 0 && (
                <>
                  {" "}New suppliers created:{" "}
                  <strong className="text-foreground">
                    {result.createdSuppliers.join(", ")}
                  </strong>{" "}
                  — remember to review their salary calculation models in Suppliers.
                </>
              )}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button variant="secondary" onClick={resetWizard}>
                <Upload className="h-4 w-4" />
                Import Another File
              </Button>
              <Link
                href="/employees"
                className="inline-flex h-9 items-center gap-1.5 rounded-[7px] bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-hover"
              >
                View Employees
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
