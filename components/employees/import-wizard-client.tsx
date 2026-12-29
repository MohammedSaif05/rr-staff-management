"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { EmployeeImportPreview } from "@/services/employee-excel.service";

export function ImportWizardClient() {
  const [uploading, setUploading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [preview, setPreview] = useState<EmployeeImportPreview | null>(null);
  const [createMissingSuppliers, setCreateMissingSuppliers] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    importedCount: number;
    skippedCount: number;
    createdSuppliers: string[];
  } | null>(null);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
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
      setPreview(json.preview);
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
    } catch {
      setError("Network error while importing employees.");
    } finally {
      setCommitting(false);
    }
  }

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
              Upload your employee master spreadsheet (.xlsx or .csv) including T-Card, Passport, QID, and MOI dates.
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

      {error && (
        <div className="rounded-[8px] border border-danger/30 bg-danger-soft px-4 py-3 text-[13px] text-danger">
          {error}
        </div>
      )}

      {result && (
        <Card className="border-success/40 bg-success-soft/40">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-6 w-6 text-success" />
              <div>
                <div className="text-[14px] font-semibold text-foreground">
                  Imported {result.importedCount} employee{result.importedCount === 1 ? "" : "s"} successfully
                </div>
                <div className="text-[12.5px] text-muted">
                  Skipped {result.skippedCount} duplicate/invalid row{result.skippedCount === 1 ? "" : "s"}.
                  {result.createdSuppliers.length > 0 && (
                    <> New suppliers created: {result.createdSuppliers.join(", ")} (review their pay models in Suppliers).</>
                  )}
                </div>
              </div>
            </div>
            <Link
              href="/employees"
              className="inline-flex h-9 items-center rounded-[7px] bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-hover"
            >
              View Employees
            </Link>
          </CardContent>
        </Card>
      )}

      {/* Upload Dropzone */}
      <Card>
        <CardContent className="p-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand">
            <FileSpreadsheet className="h-6 w-6" />
          </div>
          <h2 className="text-[15px] font-semibold text-foreground">
            Upload your Employee Data spreadsheet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-[12.5px] text-muted">
            Supports the standard template as well as existing sheets using columns like STAFF ID, UNDER, DPRTMNT, DOJ, QID CARD VALIDITY, and MOI EXP-DATE.
          </p>
          <label className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-[7px] bg-brand px-4 py-2 text-[13px] font-semibold text-white hover:bg-brand-hover">
            <Upload className="h-4 w-4" />
            {uploading ? "Reading file…" : "Select .xlsx or .csv file"}
            <input
              type="file"
              accept=".xlsx,.csv"
              className="sr-only"
              disabled={uploading}
              onChange={handleFile}
            />
          </label>
        </CardContent>
      </Card>

      {/* Preview Table */}
      {preview && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[10px] border border-border bg-surface p-4">
            <div className="flex flex-wrap items-center gap-4 text-[13px]">
              <span>
                Total: <strong className="tabular-nums">{preview.totalRows}</strong>
              </span>
              <span className="text-success font-medium">
                Ready: <strong className="tabular-nums">{preview.validCount}</strong>
              </span>
              <span className="text-warning font-medium">
                Duplicates: <strong className="tabular-nums">{preview.duplicateCount}</strong>
              </span>
              <span className="text-danger font-medium">
                Errors: <strong className="tabular-nums">{preview.errorCount}</strong>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              {preview.missingSuppliers.length > 0 && (
                <label className="flex items-center gap-2 text-[12.5px] text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createMissingSuppliers}
                    onChange={(e) => setCreateMissingSuppliers(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  Auto-create {preview.missingSuppliers.length} new supplier
                  {preview.missingSuppliers.length === 1 ? "" : "s"} ({preview.missingSuppliers.join(", ")})
                </label>
              )}
              <Button
                disabled={committing || preview.validCount === 0}
                onClick={handleCommit}
              >
                {committing
                  ? "Importing…"
                  : `Import ${preview.validCount} Employee${preview.validCount === 1 ? "" : "s"}`}
              </Button>
            </div>
          </div>

          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto max-h-[520px]">
                <table className="w-full text-left text-[12.5px]">
                  <thead className="sticky top-0 border-b border-border bg-surface-muted text-[11px] font-semibold uppercase tracking-[0.04em] text-muted">
                    <tr>
                      <th className="px-3 py-2.5">Row</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5">T-Card</th>
                      <th className="px-3 py-2.5">Name</th>
                      <th className="px-3 py-2.5">Supplier</th>
                      <th className="px-3 py-2.5">Dept</th>
                      <th className="px-3 py-2.5">DOJ</th>
                      <th className="px-3 py-2.5">QID Expiry</th>
                      <th className="px-3 py-2.5">Passport Exp</th>
                      <th className="px-3 py-2.5">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {preview.rows.map((r) => (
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
                        <td className="px-3 py-2 font-mono font-medium">{r.tCardNo || "—"}</td>
                        <td className="px-3 py-2 font-medium text-foreground">{r.fullName || "—"}</td>
                        <td className="px-3 py-2">
                          {r.supplierName || "—"}
                          {r.missingSupplier && (
                            <span className="ml-1 text-[10.5px] text-warning">(new)</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-muted">{r.department ?? "—"}</td>
                        <td className="px-3 py-2 font-mono">{r.joiningDate ?? "—"}</td>
                        <td className="px-3 py-2 font-mono text-muted">{r.qidValidity ?? "—"}</td>
                        <td className="px-3 py-2 font-mono text-muted">{r.passportValidity ?? "—"}</td>
                        <td className="px-3 py-2 text-[11.5px] text-danger">
                          {r.issues.join("; ")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
