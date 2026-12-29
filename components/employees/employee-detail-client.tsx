"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Save } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { computeAgeYears, daysUntilDate, formatTenure } from "@/lib/dates/age-tenure";

interface EmployeeDetailData {
  id: string;
  tCardNo: string;
  rrcIdNo: string | null;
  fullName: string;
  supplierId: string;
  supplierName: string;
  supplierDefaults: {
    salaryModel: "SPLIT_BASIC_OT" | "ALL_IN_DAILY";
    defaultMonthlyPackage: string;
    defaultBasicPool: string | null;
    defaultDailyRate: string | null;
    defaultOtHourlyRate: string | null;
  };
  department: string | null;
  position: string;
  dateOfBirth: string | null;
  ageYears: number | null;
  campEntryDate: string | null;
  joiningDate: string | null;
  tenureLabel: string;
  newJoiningDate: string | null;
  leavingDate: string | null;
  gender: string | null;
  maritalStatus: string | null;
  nationality: string | null;
  passportNo: string | null;
  passportValidity: string | null;
  qidNo: string | null;
  qidValidity: string | null;
  moiExpiryDate: string | null;
  mobileNo: string | null;
  hasInsurance: boolean;
  employmentStatus: "ACTIVE" | "INACTIVE" | "TERMINATED";
  remarks: string | null;
  overrideSalaryModel: "SPLIT_BASIC_OT" | "ALL_IN_DAILY" | null;
  overrideMonthlyPackage: string | null;
  overrideBasicPool: string | null;
  overrideDailyRate: string | null;
  overrideOtHourlyRate: string | null;
}

export function EmployeeDetailClient({
  initialEmployee,
  suppliers,
  todayIso,
}: {
  initialEmployee: EmployeeDetailData;
  suppliers: Array<{ id: string; name: string }>;
  todayIso: string;
}) {
  const [emp, setEmp] = useState(initialEmployee);
  const [form, setForm] = useState({
    tCardNo: initialEmployee.tCardNo,
    rrcIdNo: initialEmployee.rrcIdNo ?? "",
    fullName: initialEmployee.fullName,
    supplierId: initialEmployee.supplierId,
    department: initialEmployee.department ?? "",
    position: initialEmployee.position,
    dateOfBirth: initialEmployee.dateOfBirth ?? "",
    campEntryDate: initialEmployee.campEntryDate ?? "",
    joiningDate: initialEmployee.joiningDate ?? "",
    newJoiningDate: initialEmployee.newJoiningDate ?? "",
    leavingDate: initialEmployee.leavingDate ?? "",
    gender: initialEmployee.gender ?? "",
    maritalStatus: initialEmployee.maritalStatus ?? "",
    nationality: initialEmployee.nationality ?? "",
    passportNo: initialEmployee.passportNo ?? "",
    passportValidity: initialEmployee.passportValidity ?? "",
    qidNo: initialEmployee.qidNo ?? "",
    qidValidity: initialEmployee.qidValidity ?? "",
    moiExpiryDate: initialEmployee.moiExpiryDate ?? "",
    mobileNo: initialEmployee.mobileNo ?? "",
    hasInsurance: initialEmployee.hasInsurance,
    employmentStatus: initialEmployee.employmentStatus,
    remarks: initialEmployee.remarks ?? "",
    overrideSalaryModel: initialEmployee.overrideSalaryModel ?? "",
    overrideMonthlyPackage: initialEmployee.overrideMonthlyPackage ?? "",
    overrideBasicPool: initialEmployee.overrideBasicPool ?? "",
    overrideDailyRate: initialEmployee.overrideDailyRate
      ? String(Number(initialEmployee.overrideDailyRate))
      : "",
    overrideOtHourlyRate: initialEmployee.overrideOtHourlyRate
      ? String(Number(initialEmployee.overrideOtHourlyRate))
      : "",
  });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const liveAgeYears = computeAgeYears(form.dateOfBirth || null, todayIso);
  const liveTenureLabel = form.joiningDate ? formatTenure(form.joiningDate, todayIso) : null;

  function docBadge(iso: string | null) {
    if (!iso) return <Badge variant="default">Not Set</Badge>;
    const days = daysUntilDate(iso, todayIso);
    if (days < 0) return <Badge variant="danger">Expired ({Math.abs(days)}d ago)</Badge>;
    if (days <= 7) return <Badge variant="warning">Critical ({days}d left)</Badge>;
    if (days <= 30) return <Badge variant="brand">Expiring ({days}d left)</Badge>;
    return <Badge variant="success">Valid ({days}d)</Badge>;
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/employees/${emp.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          overrideSalaryModel: form.overrideSalaryModel || null,
          overrideMonthlyPackage: form.overrideMonthlyPackage || null,
          overrideBasicPool: form.overrideBasicPool || null,
          overrideDailyRate: form.overrideDailyRate || null,
          overrideOtHourlyRate: form.overrideOtHourlyRate || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: json.error ?? "Could not save employee." });
        return;
      }
      setEmp(json.employee);
      setNotice({ type: "ok", text: "Employee profile saved successfully." });
    } catch {
      setNotice({ type: "err", text: "Network error while saving profile." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/employees"
            className="flex h-9 w-9 items-center justify-center rounded-[7px] border border-border-strong bg-surface text-foreground hover:bg-surface-hover"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-[20px] font-bold tracking-[-0.02em] text-foreground">
                {emp.fullName}
              </h1>
              <Badge variant={emp.employmentStatus === "ACTIVE" ? "success" : "warning"}>
                {emp.employmentStatus}
              </Badge>
            </div>
            <p className="font-mono text-[12px] text-muted">
              T-Card: {emp.tCardNo} · Supplier: {emp.supplierName}
              {emp.ageYears !== null ? ` · Age: ${emp.ageYears} yrs` : ""}
              {emp.joiningDate ? ` · Tenure: ${emp.tenureLabel}` : ""}
            </p>
          </div>
        </div>
        <Button type="submit" disabled={saving}>
          <Save className="h-4 w-4" />
          {saving ? "Saving…" : "Save Changes"}
        </Button>
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-[8px] border px-4 py-2.5 text-[13px] ${
            notice.type === "ok"
              ? "border-success/30 bg-success-soft text-success"
              : "border-danger/30 bg-danger-soft text-danger"
          }`}
        >
          {notice.type === "ok" && <CheckCircle2 className="h-4 w-4" />}
          {notice.text}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Identity & Employment */}
        <Card>
          <CardHeader>
            <CardTitle className="text-[15px]">Identity &amp; Assignment</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>T-Card / ID Card No *</Label>
              <Input
                required
                value={form.tCardNo}
                onChange={(e) => setForm({ ...form, tCardNo: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>RRC ID No</Label>
              <Input
                value={form.rrcIdNo}
                onChange={(e) => setForm({ ...form, rrcIdNo: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2 space-y-1">
              <Label>Full Name *</Label>
              <Input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Supplier *</Label>
              <Select
                value={form.supplierId}
                onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Employment Status</Label>
              <Select
                value={form.employmentStatus}
                onChange={(e) =>
                  setForm({
                    ...form,
                    employmentStatus: e.target.value as "ACTIVE" | "INACTIVE" | "TERMINATED",
                  })
                }
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
                <option value="TERMINATED">Terminated</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Department</Label>
              <Input
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Position</Label>
              <Input
                value={form.position}
                onChange={(e) => setForm({ ...form, position: e.target.value })}
              />
            </div>
          </CardContent>
        </Card>

        {/* Personal & Dates */}
        <Card>
          <CardHeader>
            <CardTitle className="text-[15px]">Personal &amp; Service Dates</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <Label>Date of Birth</Label>
                {liveAgeYears !== null ? (
                  <Badge variant="brand">{liveAgeYears} yrs</Badge>
                ) : (
                  <Badge variant="default">Not Set</Badge>
                )}
              </div>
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
            <div className="space-y-1">
              <Label>Camp Entry Date</Label>
              <Input
                type="date"
                value={form.campEntryDate}
                onChange={(e) => setForm({ ...form, campEntryDate: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <Label>Joining Date (DOJ)</Label>
                {liveTenureLabel ? (
                  <Badge variant="success">{liveTenureLabel}</Badge>
                ) : (
                  <Badge variant="default">Optional</Badge>
                )}
              </div>
              <Input
                type="date"
                value={form.joiningDate}
                onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>New Joining Date</Label>
              <Input
                type="date"
                value={form.newJoiningDate}
                onChange={(e) => setForm({ ...form, newJoiningDate: e.target.value })}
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
              <Label>Leaving Date</Label>
              <Input
                type="date"
                value={form.leavingDate}
                onChange={(e) => setForm({ ...form, leavingDate: e.target.value })}
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-[13px]">
                <input
                  type="checkbox"
                  checked={form.hasInsurance}
                  onChange={(e) => setForm({ ...form, hasInsurance: e.target.checked })}
                  className="h-4 w-4 rounded"
                />
                Has Medical Insurance
              </label>
            </div>
          </CardContent>
        </Card>

        {/* Compliance Documents */}
        <Card>
          <CardHeader>
            <CardTitle className="text-[15px]">Passport, QID &amp; MOI Validity</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Passport No</Label>
                <Input
                  value={form.passportNo}
                  onChange={(e) => setForm({ ...form, passportNo: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label>Passport Validity</Label>
                  {docBadge(form.passportValidity || null)}
                </div>
                <Input
                  type="date"
                  value={form.passportValidity}
                  onChange={(e) =>
                    setForm({ ...form, passportValidity: e.target.value })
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
                <div className="flex items-center justify-between">
                  <Label>QID Validity</Label>
                  {docBadge(form.qidValidity || null)}
                </div>
                <Input
                  type="date"
                  value={form.qidValidity}
                  onChange={(e) => setForm({ ...form, qidValidity: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <div className="flex items-center justify-between">
                  <Label>MOI Expiry Date</Label>
                  {docBadge(form.moiExpiryDate || null)}
                </div>
                <Input
                  type="date"
                  value={form.moiExpiryDate}
                  onChange={(e) => setForm({ ...form, moiExpiryDate: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Remarks</Label>
              <Textarea
                rows={3}
                value={form.remarks}
                onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              />
            </div>
          </CardContent>
        </Card>

        {/* Optional Pay Override */}
        <Card>
          <CardHeader>
            <CardTitle className="text-[15px]">
              Custom Salary Override (Optional)
            </CardTitle>
            <p className="text-[12px] text-muted">
              Leave blank to use {emp.supplierName}&apos;s default rate (
              {emp.supplierDefaults.salaryModel === "SPLIT_BASIC_OT"
                ? `Split Basic + OT, QAR ${emp.supplierDefaults.defaultMonthlyPackage}`
                : `All-In Daily, QAR ${emp.supplierDefaults.defaultMonthlyPackage}`}
              ).
            </p>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2 space-y-1">
              <Label>Override Salary Model</Label>
              <Select
                value={form.overrideSalaryModel}
                onChange={(e) =>
                  setForm({ ...form, overrideSalaryModel: e.target.value })
                }
              >
                <option value="">Use Supplier Default</option>
                <option value="SPLIT_BASIC_OT">Model A — Split Basic + OT</option>
                <option value="ALL_IN_DAILY">Model B — All-In Daily Rate</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Monthly Package (QAR)</Label>
              <Input
                placeholder={`Default: ${emp.supplierDefaults.defaultMonthlyPackage}`}
                value={form.overrideMonthlyPackage}
                onChange={(e) =>
                  setForm({ ...form, overrideMonthlyPackage: e.target.value })
                }
              />
            </div>
            <div className="space-y-1">
              <Label>Basic Pool (QAR)</Label>
              <Input
                placeholder={
                  emp.supplierDefaults.defaultBasicPool
                    ? `Default: ${emp.supplierDefaults.defaultBasicPool}`
                    : "For Split model"
                }
                value={form.overrideBasicPool}
                onChange={(e) =>
                  setForm({ ...form, overrideBasicPool: e.target.value })
                }
              />
            </div>
            <div className="space-y-1">
              <Label>Fixed Daily Rate (QAR)</Label>
              <Input
                placeholder="Auto-divided if blank"
                value={form.overrideDailyRate}
                onChange={(e) =>
                  setForm({ ...form, overrideDailyRate: e.target.value })
                }
              />
            </div>
            <div className="space-y-1">
              <Label>OT Rate / Hour (QAR)</Label>
              <Input
                placeholder={
                  emp.supplierDefaults.defaultOtHourlyRate
                    ? `Default: ${Number(emp.supplierDefaults.defaultOtHourlyRate).toFixed(2)}`
                    : "e.g. 1.92, 3.84, 4.80"
                }
                value={form.overrideOtHourlyRate}
                onChange={(e) =>
                  setForm({ ...form, overrideOtHourlyRate: e.target.value })
                }
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
