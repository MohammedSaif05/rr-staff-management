"use client";

import { useState, useCallback } from "react";
import Link from "next/link";
import {
  Download,
  ExternalLink,
  Plus,
  Search,
  Upload,
  Users,
  X,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { daysUntilDate } from "@/lib/dates/age-tenure";
import type { EmployeeListItem } from "@/services/employee-v2.service";

interface SupplierOption {
  id: string;
  name: string;
  salaryModel: "SPLIT_BASIC_OT" | "ALL_IN_DAILY";
  defaultMonthlyPackage: string;
}

interface EmployeesClientProps {
  initialData: {
    items: EmployeeListItem[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    departments: string[];
    suppliers: SupplierOption[];
  };
  todayIso: string;
}

const EMPTY_CREATE = {
  tCardNo: "",
  rrcIdNo: "",
  fullName: "",
  supplierId: "",
  department: "",
  position: "CLEANER",
  dateOfBirth: "",
  campEntryDate: "",
  joiningDate: "",
  newJoiningDate: "",
  gender: "",
  maritalStatus: "",
  nationality: "",
  passportNo: "",
  passportValidity: "",
  qidNo: "",
  qidValidity: "",
  moiExpiryDate: "",
  mobileNo: "",
  hasInsurance: false,
  employmentStatus: "ACTIVE",
  remarks: "",
};

export function EmployeesClient({ initialData, todayIso }: EmployeesClientProps) {
  const [data, setData] = useState(initialData);
  const [search, setSearch] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [department, setDepartment] = useState("");
  const [status, setStatus] = useState("ALL");
  const [loading, setLoading] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    ...EMPTY_CREATE,
    supplierId: initialData.suppliers[0]?.id ?? "",
    joiningDate: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchList = useCallback(
    async (opts?: {
      page?: number;
      search?: string;
      supplierId?: string;
      department?: string;
      status?: string;
    }) => {
      setLoading(true);
      try {
        const sp = new URLSearchParams();
        sp.set("page", String(opts?.page ?? 1));
        sp.set("pageSize", "25");
        const s = opts?.search ?? search;
        const sup = opts?.supplierId ?? supplierId;
        const dep = opts?.department ?? department;
        const st = opts?.status ?? status;
        if (s.trim()) sp.set("search", s.trim());
        if (sup) sp.set("supplierId", sup);
        if (dep) sp.set("department", dep);
        if (st && st !== "ALL") sp.set("status", st);
        const res = await fetch(`/api/employees?${sp.toString()}`);
        if (res.ok) {
          setData(await res.json());
        }
      } finally {
        setLoading(false);
      }
    },
    [search, supplierId, department, status]
  );

  function expiryDot(emp: EmployeeListItem): { color: string; title: string } | null {
    const dates = [
      { label: "Passport", d: emp.passportValidity },
      { label: "QID", d: emp.qidValidity },
      { label: "MOI", d: emp.moiExpiryDate },
    ];
    let worst: { days: number; label: string } | null = null;
    for (const item of dates) {
      if (!item.d) continue;
      const days = daysUntilDate(item.d, todayIso);
      if (days <= 30 && (!worst || days < worst.days)) {
        worst = { days, label: item.label };
      }
    }
    if (!worst) return null;
    if (worst.days < 0)
      return { color: "bg-danger", title: `${worst.label} expired` };
    if (worst.days <= 7)
      return { color: "bg-warning", title: `${worst.label} expires in ${worst.days}d` };
    return { color: "bg-brand", title: `${worst.label} expires in ${worst.days}d` };
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Could not add employee.");
        return;
      }
      setCreateOpen(false);
      setForm({
        ...EMPTY_CREATE,
        supplierId: data.suppliers[0]?.id ?? "",
        joiningDate: "",
      });
      await fetchList({ page: 1 });
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const exportQs = new URLSearchParams();
  if (supplierId) exportQs.set("supplierId", supplierId);
  if (status !== "ALL") exportQs.set("status", status);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.02em] text-foreground">
            Employees
          </h1>
          <p className="mt-1 text-[13.5px] text-muted">
            {data.total} worker record{data.total === 1 ? "" : "s"} with T-Card IDs, supplier assignments, and Passport / QID / MOI tracking.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/employees/export?${exportQs.toString()}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-border-strong bg-surface px-3 text-[12.5px] font-medium text-foreground hover:bg-surface-hover"
          >
            <Download className="h-4 w-4 text-brand" />
            Export Excel
          </a>
          <Link
            href="/employees/import"
            className="inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-border-strong bg-surface px-3 text-[12.5px] font-medium text-foreground hover:bg-surface-hover"
          >
            <Upload className="h-4 w-4 text-brand" />
            Bulk Import
          </Link>
          <Button
            onClick={() => {
              setError(null);
              setCreateOpen(true);
            }}
            disabled={data.suppliers.length === 0}
          >
            <Plus className="h-4 w-4" />
            Add Employee
          </Button>
        </div>
      </div>

      {data.suppliers.length === 0 && (
        <div className="rounded-[8px] border border-warning/40 bg-warning-soft/40 px-4 py-3 text-[13px] text-foreground">
          Add at least one supplier in{" "}
          <Link href="/suppliers" className="font-semibold text-brand underline">
            Suppliers
          </Link>{" "}
          before onboarding individual employees, or use{" "}
          <Link href="/employees/import" className="font-semibold text-brand underline">
            Bulk Import
          </Link>{" "}
          to import your Excel sheet and create suppliers automatically.
        </div>
      )}

      {/* Filters */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
            <Input
              placeholder="Search T-Card, Name, RRC ID, QID, Passport, Mobile…"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") fetchList({ page: 1, search: e.currentTarget.value });
              }}
            />
          </div>
          <Select
            className="w-[180px]"
            value={supplierId}
            onChange={(e) => {
              setSupplierId(e.target.value);
              fetchList({ page: 1, supplierId: e.target.value });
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
            className="w-[170px]"
            value={department}
            onChange={(e) => {
              setDepartment(e.target.value);
              fetchList({ page: 1, department: e.target.value });
            }}
          >
            <option value="">All Departments</option>
            {data.departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </Select>
          <Select
            className="w-[140px]"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              fetchList({ page: 1, status: e.target.value });
            }}
          >
            <option value="ALL">All Status</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="TERMINATED">Terminated</option>
          </Select>
          <Button variant="secondary" onClick={() => fetchList({ page: 1 })}>
            Apply
          </Button>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {data.items.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-surface-muted text-subtle">
                <Users className="h-5 w-5" />
              </div>
              <p className="text-[14px] font-semibold text-foreground">
                No employees found
              </p>
              <p className="mt-1 max-w-sm text-[12.5px] text-muted">
                Onboard workers individually or upload your Excel sheet using Bulk Import.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-border bg-surface-muted/70 text-[11px] font-semibold uppercase tracking-[0.05em] text-muted">
                  <tr>
                    <th className="px-4 py-3">T-Card</th>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Supplier</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Age</th>
                    <th className="px-4 py-3">Tenure</th>
                    <th className="px-4 py-3 text-right">Package</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Profile</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {data.items.map((emp) => {
                    const dot = expiryDot(emp);
                    return (
                      <tr
                        key={emp.id}
                        className={`hover:bg-surface-hover/50 ${loading ? "opacity-60" : ""}`}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[12px] font-semibold text-foreground">
                              {emp.tCardNo}
                            </span>
                            {dot && (
                              <span
                                className={`h-2 w-2 rounded-full ${dot.color}`}
                                title={dot.title}
                              />
                            )}
                          </div>
                          {emp.rrcIdNo && (
                            <div className="font-mono text-[10.5px] text-subtle">
                              {emp.rrcIdNo}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-foreground">{emp.fullName}</div>
                          <div className="text-[11.5px] text-muted">
                            {emp.nationality ?? "—"}
                            {emp.mobileNo ? ` · ${emp.mobileNo}` : ""}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-foreground">{emp.supplierName}</td>
                        <td className="px-4 py-3 text-muted">
                          <div>{emp.department ?? "—"}</div>
                          <div className="text-[11px] text-subtle">{emp.position}</div>
                        </td>
                        <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                          {emp.ageYears !== null ? (
                            <span className="font-semibold text-foreground">
                              {emp.ageYears} <span className="font-normal text-muted">yrs</span>
                            </span>
                          ) : (
                            <span className="text-subtle">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                          {emp.joiningDate ? (
                            <div>
                              <div className="font-medium text-foreground">{emp.tenureLabel}</div>
                              <div className="font-mono text-[10.5px] text-subtle">
                                {emp.joiningDate}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[11.5px] text-subtle">No DOJ</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-foreground">
                          <div>QAR {Number(emp.effectiveMonthlyPackage).toLocaleString("en-US", { minimumFractionDigits: 2 })}</div>
                          {emp.effectiveOtHourlyRate && (
                            <div className="text-[11px] text-subtle">
                              OT {Number(emp.effectiveOtHourlyRate).toFixed(2)}/h
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant={
                              emp.employmentStatus === "ACTIVE"
                                ? "success"
                                : emp.employmentStatus === "INACTIVE"
                                  ? "warning"
                                  : "danger"
                            }
                          >
                            {emp.employmentStatus}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            href={`/employees/${emp.id}`}
                            className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-border-strong bg-surface px-2.5 text-[11.5px] font-medium text-foreground hover:bg-surface-hover"
                          >
                            Open
                            <ExternalLink className="h-3 w-3" />
                          </Link>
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

      {/* Pagination */}
      {data.totalPages > 1 && (
        <div className="flex items-center justify-between text-[12.5px] text-muted">
          <span>
            Page {data.page} of {data.totalPages} ({data.total} total)
          </span>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={data.page <= 1}
              onClick={() => fetchList({ page: data.page - 1 })}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={data.page >= data.totalPages}
              onClick={() => fetchList({ page: data.page + 1 })}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {/* Create Employee Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1116]/60 p-4 backdrop-blur-[2px]">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-[12px] border border-border bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <h2 className="text-[16px] font-bold text-foreground">
                Onboard New Employee
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-md p-1 text-subtle hover:bg-surface-hover"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-5 px-6 py-5">
              {error && (
                <div className="rounded-[7px] border border-danger/30 bg-danger-soft px-3 py-2 text-[12.5px] text-danger">
                  {error}
                </div>
              )}

              <div>
                <h3 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.05em] text-muted">
                  Identity &amp; Supplier
                </h3>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label>T-Card / ID Card No *</Label>
                    <Input
                      required
                      placeholder="e.g. C24300"
                      value={form.tCardNo}
                      onChange={(e) => setForm({ ...form, tCardNo: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>RRC ID No (Optional)</Label>
                    <Input
                      placeholder="e.g. R1111"
                      value={form.rrcIdNo}
                      onChange={(e) => setForm({ ...form, rrcIdNo: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Supplier *</Label>
                    <Select
                      required
                      value={form.supplierId}
                      onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                    >
                      {data.suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <Label>Full Name *</Label>
                    <Input
                      required
                      placeholder="Worker full name"
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Position</Label>
                    <Input
                      value={form.position}
                      onChange={(e) => setForm({ ...form, position: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Department</Label>
                    <Input
                      placeholder="e.g. HOT KITCHEN"
                      value={form.department}
                      onChange={(e) => setForm({ ...form, department: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Joining Date (DOJ)</Label>
                    <Input
                      type="date"
                      value={form.joiningDate}
                      onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Camp Entry Date</Label>
                    <Input
                      type="date"
                      value={form.campEntryDate}
                      onChange={(e) => setForm({ ...form, campEntryDate: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div className="border-t border-border-subtle pt-4">
                <h3 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.05em] text-muted">
                  Personal Details
                </h3>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label>Date of Birth</Label>
                    <Input
                      type="date"
                      value={form.dateOfBirth}
                      onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Nationality</Label>
                    <Input
                      value={form.nationality}
                      onChange={(e) => setForm({ ...form, nationality: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Mobile No</Label>
                    <Input
                      value={form.mobileNo}
                      onChange={(e) => setForm({ ...form, mobileNo: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Gender</Label>
                    <Select
                      value={form.gender}
                      onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    >
                      <option value="">Select</option>
                      <option value="MALE">Male</option>
                      <option value="FEMALE">Female</option>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Marital Status</Label>
                    <Select
                      value={form.maritalStatus}
                      onChange={(e) => setForm({ ...form, maritalStatus: e.target.value })}
                    >
                      <option value="">Select</option>
                      <option value="SINGLE">Single</option>
                      <option value="MARRIED">Married</option>
                    </Select>
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="flex items-center gap-2 text-[13px] text-foreground">
                      <input
                        type="checkbox"
                        checked={form.hasInsurance}
                        onChange={(e) =>
                          setForm({ ...form, hasInsurance: e.target.checked })
                        }
                        className="h-4 w-4 rounded"
                      />
                      Has Medical Insurance
                    </label>
                  </div>
                </div>
              </div>

              <div className="border-t border-border-subtle pt-4">
                <h3 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.05em] text-muted">
                  Documents &amp; Expiry Dates (30-Day Alerts)
                </h3>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label>Passport No</Label>
                    <Input
                      value={form.passportNo}
                      onChange={(e) => setForm({ ...form, passportNo: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Passport Validity</Label>
                    <Input
                      type="date"
                      value={form.passportValidity}
                      onChange={(e) =>
                        setForm({ ...form, passportValidity: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>MOI Expiry Date</Label>
                    <Input
                      type="date"
                      value={form.moiExpiryDate}
                      onChange={(e) =>
                        setForm({ ...form, moiExpiryDate: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>QID / Visa No</Label>
                    <Input
                      value={form.qidNo}
                      onChange={(e) => setForm({ ...form, qidNo: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>QID Validity</Label>
                    <Input
                      type="date"
                      value={form.qidValidity}
                      onChange={(e) => setForm({ ...form, qidValidity: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>New Joining Date</Label>
                    <Input
                      type="date"
                      value={form.newJoiningDate}
                      onChange={(e) =>
                        setForm({ ...form, newJoiningDate: e.target.value })
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <Label>Remarks</Label>
                <Textarea
                  rows={2}
                  value={form.remarks}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-border pt-4">
                <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving…" : "Create Employee"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
