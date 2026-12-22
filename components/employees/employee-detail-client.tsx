"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  DollarSign,
  Loader2,
  Save,
} from "lucide-react";
import { formatQAR } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export interface EmployeeDetail {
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
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  historyCounts: {
    attendanceRecords: number;
    overtimeEntries: number;
    payrollItems: number;
  };
  salaryHistories: Array<{
    id: string;
    basicMonthlySalary: string;
    currency: string;
    effectiveFrom: string;
    effectiveTo: string | null;
    createdBy: string;
    createdAt: string;
  }>;
  overtimeRules: Array<{
    id: string;
    category: "NORMAL_DAY" | "WEEKLY_OFF" | "PUBLIC_HOLIDAY";
    method: string;
    fixedHourlyRate: string | null;
    effectiveFrom: string;
    effectiveTo: string | null;
    createdBy: string;
    createdAt: string;
  }>;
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

export function EmployeeDetailClient({
  initialEmployee,
  todayIso,
}: {
  initialEmployee: EmployeeDetail;
  todayIso: string;
}) {
  const [employee, setEmployee] = useState<EmployeeDetail>(initialEmployee);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [employeeCode, setEmployeeCode] = useState(initialEmployee.employeeCode);
  const [fullName, setFullName] = useState(initialEmployee.fullName);
  const [joiningDate, setJoiningDate] = useState(initialEmployee.joiningDate);
  const [leavingDate, setLeavingDate] = useState(initialEmployee.leavingDate ?? "");
  const [employmentStatus, setEmploymentStatus] = useState(
    initialEmployee.employmentStatus
  );
  const [phone, setPhone] = useState(initialEmployee.phone ?? "");
  const [email, setEmail] = useState(initialEmployee.email ?? "");
  const [department, setDepartment] = useState(initialEmployee.department ?? "");
  const [designation, setDesignation] = useState(initialEmployee.designation ?? "");
  const [notes, setNotes] = useState(initialEmployee.notes ?? "");
  const [savingProfile, setSavingProfile] = useState(false);

  const [newSalary, setNewSalary] = useState("");
  const [salaryFrom, setSalaryFrom] = useState(todayIso);
  const [salaryTo, setSalaryTo] = useState("");
  const [savingSalary, setSavingSalary] = useState(false);

  const [otCategory, setOtCategory] = useState<
    "NORMAL_DAY" | "WEEKLY_OFF" | "PUBLIC_HOLIDAY"
  >("NORMAL_DAY");
  const [otMethod, setOtMethod] = useState<"FIXED_HOURLY" | "MANUAL_AMOUNT">(
    "FIXED_HOURLY"
  );
  const [otRate, setOtRate] = useState("");
  const [otFrom, setOtFrom] = useState(todayIso);
  const [otTo, setOtTo] = useState("");
  const [savingOt, setSavingOt] = useState(false);

  async function handleProfileSave(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSavingProfile(true);
    try {
      const res = await fetch(`/api/employees/${employee.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeCode,
          fullName,
          joiningDate,
          leavingDate: leavingDate || null,
          employmentStatus,
          phone: phone || null,
          email: email || null,
          department: department || null,
          designation: designation || null,
          notes: notes || null,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        employee?: EmployeeDetail;
        error?: string;
      };
      if (!res.ok || !payload.employee) {
        setError(payload.error ?? "Unable to update employee");
      } else {
        setEmployee(payload.employee);
        setNotice("Employee profile updated.");
      }
    } catch {
      setError("Network error while updating employee");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleAddSalary(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSavingSalary(true);
    try {
      const res = await fetch(`/api/employees/${employee.id}/salary-history`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          basicMonthlySalary: newSalary,
          effectiveFrom: salaryFrom,
          effectiveTo: salaryTo || null,
          closePreviousOpenEnded: true,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        employee?: EmployeeDetail;
        error?: string;
      };
      if (!res.ok || !payload.employee) {
        setError(payload.error ?? "Unable to add salary change");
      } else {
        setEmployee(payload.employee);
        setNewSalary("");
        setSalaryTo("");
        setNotice("Effective-dated salary record added.");
      }
    } catch {
      setError("Network error while saving salary");
    } finally {
      setSavingSalary(false);
    }
  }

  async function handleAddOvertimeRule(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSavingOt(true);
    try {
      const res = await fetch(`/api/employees/${employee.id}/overtime-rules`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: otCategory,
          method: otMethod,
          fixedHourlyRate: otMethod === "FIXED_HOURLY" ? otRate : null,
          effectiveFrom: otFrom,
          effectiveTo: otTo || null,
          closePreviousOpenEnded: true,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        employee?: EmployeeDetail;
        error?: string;
      };
      if (!res.ok || !payload.employee) {
        setError(payload.error ?? "Unable to add overtime rule");
      } else {
        setEmployee(payload.employee);
        setOtRate("");
        setOtTo("");
        setNotice("Effective-dated overtime rule added.");
      }
    } catch {
      setError("Network error while saving overtime rule");
    } finally {
      setSavingOt(false);
    }
  }

  const latestSalary = employee.salaryHistories[0] ?? null;

  return (
    <div className="space-y-6">
      <Link
        href="/employees"
        className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted hover:text-brand"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Employees
      </Link>

      {/* Profile Identity Header Band */}
      <div className="flex flex-wrap items-center justify-between gap-5 rounded-[10px] border border-border bg-surface p-5 shadow-[0_1px_2px_rgba(14,17,22,0.03)]">
        <div className="flex items-center gap-4">
          <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-full bg-rail text-[16px] font-semibold tracking-tight text-white">
            {getInitials(employee.fullName)}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-foreground">
                {employee.fullName}
              </h1>
              <span className="rounded-[5px] border border-border bg-surface-muted px-2 py-0.5 font-mono text-[11.5px] font-semibold text-secondary">
                {employee.employeeCode}
              </span>
              <Badge
                dot
                variant={
                  employee.employmentStatus === "ACTIVE"
                    ? "success"
                    : employee.employmentStatus === "INACTIVE"
                      ? "warning"
                      : "danger"
                }
              >
                {employee.employmentStatus}
              </Badge>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted">
              <span>{employee.designation || "No designation"}</span>
              <span className="text-border-strong">·</span>
              <span>{employee.department || "No department"}</span>
              <span className="text-border-strong">·</span>
              <span className="font-mono text-[12px]">
                Joined {employee.joiningDate}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center divide-x divide-border rounded-[8px] border border-border bg-surface-muted/60">
          <div className="px-4 py-2 text-right">
            <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
              Current Basic
            </div>
            <div className="text-[15px] font-semibold tabular-nums text-foreground">
              {latestSalary ? formatQAR(latestSalary.basicMonthlySalary) : "Not set"}
            </div>
          </div>
          <div className="px-4 py-2 text-right">
            <div className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
              Preserved Logs
            </div>
            <div className="text-[12.5px] font-medium tabular-nums text-secondary">
              {employee.historyCounts.attendanceRecords} att ·{" "}
              {employee.historyCounts.overtimeEntries} ot ·{" "}
              {employee.historyCounts.payrollItems} pay
            </div>
          </div>
        </div>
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

      {/* Core Profile */}
      <Card>
        <CardHeader>
          <CardTitle>Employment Details</CardTitle>
          <CardDescription>
            To preserve past payroll records, set status to Inactive or Terminated instead of removing an employee.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleProfileSave} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="det-code">Employee ID *</Label>
                <Input
                  id="det-code"
                  required
                  className="font-mono"
                  value={employeeCode}
                  onChange={(e) => setEmployeeCode(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="det-name">Full Name *</Label>
                <Input
                  id="det-name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="det-status">Employment Status</Label>
                <Select
                  id="det-status"
                  value={employmentStatus}
                  onChange={(e) =>
                    setEmploymentStatus(
                      e.target.value as "ACTIVE" | "INACTIVE" | "TERMINATED"
                    )
                  }
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="TERMINATED">Terminated</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="det-joining">Joining Date *</Label>
                <Input
                  id="det-joining"
                  type="date"
                  required
                  value={joiningDate}
                  onChange={(e) => setJoiningDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="det-leaving">Leaving Date</Label>
                <Input
                  id="det-leaving"
                  type="date"
                  value={leavingDate}
                  onChange={(e) => setLeavingDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="det-dept">Department</Label>
                <Input
                  id="det-dept"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="det-desig">Designation</Label>
                <Input
                  id="det-desig"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="det-phone">Phone</Label>
                <Input
                  id="det-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="det-email">Email</Label>
                <Input
                  id="det-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="det-notes">Internal Notes</Label>
              <Textarea
                id="det-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            <div className="flex justify-end pt-1">
              <Button type="submit" disabled={savingProfile}>
                {savingProfile ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving…
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Save Changes
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Effective-dated compensation ledgers */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* Salary History */}
        <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-2">
              <DollarSign className="h-4 w-4 text-brand" />
              <CardTitle>Salary History</CardTitle>
            </div>
            <CardDescription>
              Track salary revisions over time. Updating a salary will not change any previously finalized payroll.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={handleAddSalary}
              className="grid grid-cols-1 gap-3 rounded-[8px] border border-border bg-surface-muted/60 p-3.5 sm:grid-cols-3"
            >
              <div className="space-y-1">
                <Label htmlFor="sal-amount">Amount (QAR) *</Label>
                <Input
                  id="sal-amount"
                  required
                  inputMode="decimal"
                  placeholder="3500.00"
                  className="tabular-nums h-8"
                  value={newSalary}
                  onChange={(e) => setNewSalary(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sal-from">Effective From *</Label>
                <Input
                  id="sal-from"
                  type="date"
                  required
                  className="h-8"
                  value={salaryFrom}
                  onChange={(e) => setSalaryFrom(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sal-to">Effective To</Label>
                <Input
                  id="sal-to"
                  type="date"
                  className="h-8"
                  value={salaryTo}
                  onChange={(e) => setSalaryTo(e.target.value)}
                />
              </div>
              <div className="flex justify-end sm:col-span-3">
                <Button type="submit" size="sm" variant="dark" disabled={savingSalary}>
                  {savingSalary ? "Adding…" : "Add Salary Revision"}
                </Button>
              </div>
            </form>

            <div className="overflow-hidden rounded-[8px] border border-border">
              <table className="w-full text-left text-[12.5px]">
                <thead className="border-b border-border bg-surface-muted/80">
                  <tr>
                    <th className="px-3 py-2 th-label">Basic Salary</th>
                    <th className="px-3 py-2 th-label">Effective Window</th>
                    <th className="px-3 py-2 th-label text-right">Added By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {employee.salaryHistories.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-3 py-6 text-center text-muted">
                        No salary records yet.
                      </td>
                    </tr>
                  ) : (
                    employee.salaryHistories.map((s) => (
                      <tr key={s.id} className="hover:bg-surface-hover/50">
                        <td className="px-3 py-2.5 font-semibold tabular-nums text-foreground">
                          {formatQAR(s.basicMonthlySalary)}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11.5px] tabular-nums text-muted">
                          {s.effectiveFrom} → {s.effectiveTo ?? "Present"}
                        </td>
                        <td className="px-3 py-2.5 text-right text-subtle">
                          {s.createdBy}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Overtime Rules */}
        <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-brand" />
              <CardTitle>Overtime Rules</CardTitle>
            </div>
            <CardDescription>
              Set hourly rates or manual amounts by day type. Future updates will not change past overtime entries.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={handleAddOvertimeRule}
              className="grid grid-cols-1 gap-3 rounded-[8px] border border-border bg-surface-muted/60 p-3.5 sm:grid-cols-2"
            >
              <div className="space-y-1">
                <Label htmlFor="ot-cat">Category</Label>
                <Select
                  id="ot-cat"
                  className="h-8 text-[12.5px]"
                  value={otCategory}
                  onChange={(e) =>
                    setOtCategory(
                      e.target.value as
                        | "NORMAL_DAY"
                        | "WEEKLY_OFF"
                        | "PUBLIC_HOLIDAY"
                    )
                  }
                >
                  <option value="NORMAL_DAY">Normal Working Day</option>
                  <option value="WEEKLY_OFF">Weekly OFF Day</option>
                  <option value="PUBLIC_HOLIDAY">Public Holiday</option>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="ot-method">Method</Label>
                <Select
                  id="ot-method"
                  className="h-8 text-[12.5px]"
                  value={otMethod}
                  onChange={(e) =>
                    setOtMethod(
                      e.target.value as "FIXED_HOURLY" | "MANUAL_AMOUNT"
                    )
                  }
                >
                  <option value="FIXED_HOURLY">Fixed QAR / hour</option>
                  <option value="MANUAL_AMOUNT">Manual amount</option>
                </Select>
              </div>
              {otMethod === "FIXED_HOURLY" && (
                <div className="space-y-1">
                  <Label htmlFor="ot-rate">Rate (QAR/hr) *</Label>
                  <Input
                    id="ot-rate"
                    required
                    inputMode="decimal"
                    placeholder="15.00"
                    className="h-8 tabular-nums"
                    value={otRate}
                    onChange={(e) => setOtRate(e.target.value)}
                  />
                </div>
              )}
              <div className="space-y-1">
                <Label htmlFor="ot-from">Effective From *</Label>
                <Input
                  id="ot-from"
                  type="date"
                  required
                  className="h-8"
                  value={otFrom}
                  onChange={(e) => setOtFrom(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ot-to">Effective To</Label>
                <Input
                  id="ot-to"
                  type="date"
                  className="h-8"
                  value={otTo}
                  onChange={(e) => setOtTo(e.target.value)}
                />
              </div>
              <div className="flex items-end justify-end sm:col-span-2">
                <Button type="submit" size="sm" variant="dark" disabled={savingOt}>
                  {savingOt ? "Adding…" : "Add Overtime Rule"}
                </Button>
              </div>
            </form>

            <div className="overflow-hidden rounded-[8px] border border-border">
              <table className="w-full text-left text-[12.5px]">
                <thead className="border-b border-border bg-surface-muted/80">
                  <tr>
                    <th className="px-3 py-2 th-label">Category</th>
                    <th className="px-3 py-2 th-label">Rule</th>
                    <th className="px-3 py-2 th-label text-right">Window</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {employee.overtimeRules.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-3 py-6 text-center text-muted">
                        No overtime rules configured.
                      </td>
                    </tr>
                  ) : (
                    employee.overtimeRules.map((r) => (
                      <tr key={r.id} className="hover:bg-surface-hover/50">
                        <td className="px-3 py-2.5 font-medium text-foreground">
                          {r.category.replaceAll("_", " ")}
                        </td>
                        <td className="px-3 py-2.5 tabular-nums font-semibold text-foreground">
                          {r.method === "FIXED_HOURLY" && r.fixedHourlyRate
                            ? `${formatQAR(r.fixedHourlyRate)}/hr`
                            : "Manual"}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-[11.5px] tabular-nums text-muted">
                          {r.effectiveFrom} → {r.effectiveTo ?? "Present"}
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
    </div>
  );
}
