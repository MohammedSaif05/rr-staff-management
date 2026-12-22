"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import {
  AlertCircle,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Plus,
  Search,
  Upload,
  Users,
  X,
} from "lucide-react";
import { formatQAR } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export interface EmployeeRow {
  id: string;
  employeeCode: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  department: string | null;
  designation: string | null;
  joiningDate: string;
  leavingDate: string | null;
  employmentStatus: "ACTIVE" | "INACTIVE" | "TERMINATED";
  currentSalary: {
    amount: string;
    currency: string;
    effectiveFrom: string;
  } | null;
  currentOvertimeRule: {
    method: string;
    fixedHourlyRate: string | null;
    effectiveFrom: string;
  } | null;
}

interface EmployeesResponse {
  items: EmployeeRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  departments: string[];
}

function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "EM"
  );
}

function statusBadgeVariant(status: EmployeeRow["employmentStatus"]) {
  if (status === "ACTIVE") return "success" as const;
  if (status === "INACTIVE") return "warning" as const;
  return "danger" as const;
}

export function EmployeesClient({
  initialData,
  todayIso,
}: {
  initialData: EmployeesResponse;
  todayIso: string;
}) {
  const [data, setData] = useState<EmployeesResponse>(initialData);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [department, setDepartment] = useState("");
  const [sortBy, setSortBy] = useState<
    "employeeCode" | "fullName" | "department" | "joiningDate" | "employmentStatus"
  >("employeeCode");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchEmployees = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        sortBy,
        sortDir,
        status,
      });
      if (search) params.set("search", search);
      if (department) params.set("department", department);

      const res = await fetch(`/api/employees?${params.toString()}`, {
        cache: "no-store",
      });
      const payload = (await res.json()) as EmployeesResponse & { error?: string };
      if (!res.ok) {
        throw new Error(payload.error ?? "Failed to load employees");
      }
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load employees");
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, sortBy, sortDir, status, search, department]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  function toggleSort(column: typeof sortBy) {
    if (sortBy === column) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(column);
      setSortDir("asc");
    }
    setPage(1);
  }

  function buildExportUrl(format: "csv" | "xlsx") {
    const params = new URLSearchParams({ format, status });
    if (search) params.set("search", search);
    if (department) params.set("department", department);
    return `/api/employees/export?${params.toString()}`;
  }

  const columns = useMemo<ColumnDef<EmployeeRow>[]>(
    () => [
      {
        accessorKey: "fullName",
        header: () => (
          <button
            type="button"
            className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
            onClick={() => toggleSort("fullName")}
          >
            Employee
            <ArrowUpDown className="h-3 w-3 opacity-60" />
          </button>
        ),
        cell: ({ row }) => (
          <Link
            href={`/employees/${row.original.id}`}
            className="group flex items-center gap-3"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-surface-muted text-[11px] font-semibold text-secondary group-hover:border-brand-border group-hover:bg-brand-soft group-hover:text-brand transition-colors">
              {getInitials(row.original.fullName)}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-semibold text-foreground group-hover:text-brand">
                {row.original.fullName}
              </span>
              <span className="block truncate text-[11.5px] text-subtle">
                {row.original.designation || row.original.email || "—"}
              </span>
            </span>
          </Link>
        ),
      },
      {
        accessorKey: "employeeCode",
        header: () => (
          <button
            type="button"
            className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
            onClick={() => toggleSort("employeeCode")}
          >
            ID Code
            <ArrowUpDown className="h-3 w-3 opacity-60" />
          </button>
        ),
        cell: ({ row }) => (
          <span className="inline-flex rounded-[4px] border border-border-subtle bg-surface-muted px-1.5 py-0.5 font-mono text-[11.5px] font-medium text-secondary">
            {row.original.employeeCode}
          </span>
        ),
      },
      {
        accessorKey: "department",
        header: () => (
          <button
            type="button"
            className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
            onClick={() => toggleSort("department")}
          >
            Department
            <ArrowUpDown className="h-3 w-3 opacity-60" />
          </button>
        ),
        cell: ({ row }) => (
          <span className="text-[13px] text-secondary">
            {row.original.department || <span className="text-subtle">—</span>}
          </span>
        ),
      },
      {
        id: "basicSalary",
        header: () => <div className="text-right">Basic Salary</div>,
        cell: ({ row }) => (
          <div className="text-right text-[13px] font-semibold tabular-nums text-foreground">
            {row.original.currentSalary ? (
              formatQAR(row.original.currentSalary.amount)
            ) : (
              <span className="font-normal text-subtle">Not set</span>
            )}
          </div>
        ),
      },
      {
        id: "overtimeRule",
        header: () => <div className="text-right">OT Rate</div>,
        cell: ({ row }) => {
          const rule = row.original.currentOvertimeRule;
          if (!rule) {
            return <div className="text-right text-[12px] text-subtle">—</div>;
          }
          if (rule.method === "FIXED_HOURLY" && rule.fixedHourlyRate) {
            return (
              <div className="text-right text-[12.5px] tabular-nums text-secondary">
                {formatQAR(rule.fixedHourlyRate)}
                <span className="text-subtle">/hr</span>
              </div>
            );
          }
          return (
            <div className="text-right text-[12px] text-muted">Manual</div>
          );
        },
      },
      {
        accessorKey: "joiningDate",
        header: () => (
          <button
            type="button"
            className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
            onClick={() => toggleSort("joiningDate")}
          >
            Joined
            <ArrowUpDown className="h-3 w-3 opacity-60" />
          </button>
        ),
        cell: ({ row }) => (
          <span className="font-mono text-[12px] tabular-nums text-muted">
            {row.original.joiningDate}
          </span>
        ),
      },
      {
        accessorKey: "employmentStatus",
        header: "Status",
        cell: ({ row }) => (
          <Badge dot variant={statusBadgeVariant(row.original.employmentStatus)}>
            {row.original.employmentStatus}
          </Badge>
        ),
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => (
          <div className="text-right">
            <Link
              href={`/employees/${row.original.id}`}
              className="inline-flex h-7 items-center rounded-[5px] border border-border-strong bg-surface px-2.5 text-[11.5px] font-semibold text-secondary transition-colors hover:border-brand-border hover:bg-brand-soft hover:text-brand"
            >
              Manage
            </Link>
          </div>
        ),
      },
    ],
    [sortBy, sortDir]
  );

  const table = useReactTable({
    data: data.items,
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    manualSorting: true,
    pageCount: data.totalPages,
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-foreground">
            Employees
          </h1>
          <p className="text-[13px] text-muted">
            <span className="font-semibold tabular-nums text-foreground">
              {data.total}
            </span>{" "}
            record{data.total === 1 ? "" : "s"} in workforce directory · Salaries &amp; overtime rates
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex overflow-hidden rounded-[7px] border border-border-strong bg-surface shadow-[0_1px_1px_rgba(14,17,22,0.04)]">
            <a
              href={buildExportUrl("csv")}
              className="inline-flex h-9 items-center gap-1.5 border-r border-border px-3 text-[12px] font-semibold text-secondary transition-colors hover:bg-surface-hover hover:text-foreground"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </a>
            <a
              href={buildExportUrl("xlsx")}
              className="inline-flex h-9 items-center gap-1.5 px-3 text-[12px] font-semibold text-secondary transition-colors hover:bg-surface-hover hover:text-foreground"
            >
              <Download className="h-3.5 w-3.5" />
              XLSX
            </a>
          </div>
          <Link
            href="/employees/import"
            className="inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-border-strong bg-surface px-3.5 text-[13px] font-semibold text-foreground shadow-[0_1px_1px_rgba(14,17,22,0.04)] transition-colors hover:bg-surface-hover"
          >
            <Upload className="h-3.5 w-3.5" />
            Import
          </Link>
          <Button onClick={() => setShowAddModal(true)}>
            <Plus className="h-4 w-4" />
            Add Employee
          </Button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-[8px] border border-danger-border bg-danger-soft px-4 py-3 text-[13px] font-medium text-danger"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Unified Directory Card (Toolbar + Table + Pagination) */}
      <div className="overflow-hidden rounded-[10px] border border-border bg-surface shadow-[0_1px_2px_rgba(14,17,22,0.03)]">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2.5 border-b border-border px-4 py-3 bg-surface-muted/50">
          <div className="relative min-w-[240px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, ID code, department, email..."
              className="h-8 pl-8 text-[12.5px]"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <div className="w-36">
              <Select
                aria-label="Filter by status"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
                className="h-8 text-[12.5px]"
              >
                <option value="ALL">All statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
                <option value="TERMINATED">Terminated</option>
              </Select>
            </div>
            <div className="w-44">
              <Select
                aria-label="Filter by department"
                value={department}
                onChange={(e) => {
                  setDepartment(e.target.value);
                  setPage(1);
                }}
                className="h-8 text-[12.5px]"
              >
                <option value="">All departments</option>
                {data.departments.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </Select>
            </div>
            <div className="w-28">
              <Select
                aria-label="Rows per page"
                value={String(pageSize)}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="h-8 text-[12.5px]"
              >
                <option value="25">25 rows</option>
                <option value="50">50 rows</option>
                <option value="100">100 rows</option>
              </Select>
            </div>
          </div>
        </div>

        {/* Dense Financial Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="border-b border-border bg-surface-muted/80">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((header) => (
                    <th key={header.id} className="whitespace-nowrap px-4 py-2.5 th-label">
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {loading && data.items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-14 text-center text-muted">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-brand" />
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-16 text-center">
                    <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-muted text-subtle">
                      <Users className="h-5 w-5" />
                    </div>
                    <p className="mt-3 text-[13.5px] font-semibold text-foreground">
                      No employees match your view
                    </p>
                    <p className="mt-1 text-[12.5px] text-muted">
                      Add an employee manually or upload a CSV/XLSX roster to get started.
                    </p>
                    <div className="mt-4 flex justify-center gap-2">
                      <Link
                        href="/employees/import"
                        className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-border-strong bg-surface px-3 text-xs font-semibold text-foreground hover:bg-surface-hover"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        Bulk Import
                      </Link>
                      <Button size="sm" onClick={() => setShowAddModal(true)}>
                        <Plus className="h-3.5 w-3.5" />
                        Add Employee
                      </Button>
                    </div>
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className="transition-colors hover:bg-surface-hover/70"
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="whitespace-nowrap px-4 py-2.5">
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext()
                        )}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-muted/40 px-4 py-2.5 text-[12px] text-muted">
          <span className="tabular-nums">
            Page <strong className="text-foreground">{data.page}</strong> of{" "}
            <strong className="text-foreground">{data.totalPages}</strong> ·{" "}
            {data.total} total record{data.total === 1 ? "" : "s"}
            {loading && <span className="ml-2 text-brand">Refreshing…</span>}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              disabled={data.page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={data.page >= data.totalPages || loading}
              onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {showAddModal && (
        <AddEmployeeModal
          todayIso={todayIso}
          onClose={() => setShowAddModal(false)}
          onCreated={() => {
            setShowAddModal(false);
            fetchEmployees();
          }}
        />
      )}
    </div>
  );
}

function AddEmployeeModal({
  todayIso,
  onClose,
  onCreated,
}: {
  todayIso: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [employeeCode, setEmployeeCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [joiningDate, setJoiningDate] = useState(todayIso);
  const [basicMonthlySalary, setBasicMonthlySalary] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [department, setDepartment] = useState("");
  const [designation, setDesignation] = useState("");
  const [overtimeMethod, setOvertimeMethod] = useState("");
  const [overtimeRate, setOvertimeRate] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeCode,
          fullName,
          joiningDate,
          basicMonthlySalary,
          employmentStatus: "ACTIVE",
          phone,
          email,
          department,
          designation,
          overtimeMethod,
          overtimeRate,
          notes,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(payload.error ?? "Unable to create employee");
        setSubmitting(false);
        return;
      }
      onCreated();
    } catch {
      setError("Network error while saving employee");
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1116]/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-employee-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[12px] border border-border bg-surface shadow-[0_20px_50px_-12px_rgba(14,17,22,0.28)]">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h2
              id="add-employee-title"
              className="text-[15px] font-semibold tracking-[-0.015em] text-foreground"
            >
              Add Employee
            </h2>
            <p className="text-[12px] text-muted">
              Enter the employee&apos;s basic details and starting salary.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[6px] p-1.5 text-subtle hover:bg-surface-hover hover:text-foreground cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[7px] border border-danger-border bg-danger-soft px-3.5 py-2.5 text-[12.5px] font-medium text-danger"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="emp-code">Employee ID / Code *</Label>
              <Input
                id="emp-code"
                required
                placeholder="EMP001"
                className="font-mono"
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-name">Full Name *</Label>
              <Input
                id="emp-name"
                required
                placeholder="Full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-joining">Joining Date *</Label>
              <Input
                id="emp-joining"
                type="date"
                required
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-salary">Basic Monthly Salary (QAR) *</Label>
              <Input
                id="emp-salary"
                required
                inputMode="decimal"
                placeholder="3000.00"
                className="tabular-nums"
                value={basicMonthlySalary}
                onChange={(e) => setBasicMonthlySalary(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-dept">Department</Label>
              <Input
                id="emp-dept"
                placeholder="Operations"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-desig">Designation</Label>
              <Input
                id="emp-desig"
                placeholder="Supervisor / Technician"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-phone">Phone</Label>
              <Input
                id="emp-phone"
                placeholder="+974 ..."
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-email">Email</Label>
              <Input
                id="emp-email"
                type="email"
                placeholder="name@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emp-ot-method">Normal-Day Overtime Rule</Label>
              <Select
                id="emp-ot-method"
                value={overtimeMethod}
                onChange={(e) => setOvertimeMethod(e.target.value)}
              >
                <option value="">Configure later</option>
                <option value="FIXED_HOURLY">Fixed QAR per hour</option>
                <option value="MANUAL_AMOUNT">Manual approved amount</option>
              </Select>
            </div>
            {overtimeMethod === "FIXED_HOURLY" && (
              <div className="space-y-1.5">
                <Label htmlFor="emp-ot-rate">Hourly OT Rate (QAR/hr) *</Label>
                <Input
                  id="emp-ot-rate"
                  required
                  inputMode="decimal"
                  placeholder="15.00"
                  className="tabular-nums"
                  value={overtimeRate}
                  onChange={(e) => setOvertimeRate(e.target.value)}
                />
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="emp-notes">Notes</Label>
            <Textarea
              id="emp-notes"
              placeholder="Optional internal note"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating…
                </>
              ) : (
                "Create Employee"
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
