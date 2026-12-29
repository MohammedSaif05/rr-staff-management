"use client";

import { useState, useMemo } from "react";
import { Building2, Edit2, Plus, X } from "lucide-react";
import Decimal from "decimal.js";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { InfoHint } from "@/components/ui/info-hint";
import type { SupplierView } from "@/services/supplier.service";

interface FormState {
  id: string | null;
  name: string;
  code: string;
  salaryModel: "SPLIT_BASIC_OT" | "ALL_IN_DAILY";
  defaultMonthlyPackage: string;
  defaultBasicPool: string;
  defaultDailyRate: string;
  defaultOtHourlyRate: string;
  shiftHours: string;
  otHoursPerShift: string;
  divisorDays: string;
  isActive: boolean;
  notes: string;
}

const EMPTY_FORM: FormState = {
  id: null,
  name: "",
  code: "",
  salaryModel: "SPLIT_BASIC_OT",
  defaultMonthlyPackage: "1200.00",
  defaultBasicPool: "1000.00",
  defaultDailyRate: "",
  defaultOtHourlyRate: "1.92",
  shiftHours: "12",
  otHoursPerShift: "4",
  divisorDays: "30",
  isActive: true,
  notes: "",
};

export function SuppliersClient({
  initialSuppliers,
}: {
  initialSuppliers: SupplierView[];
}) {
  const [suppliers, setSuppliers] = useState<SupplierView[]>(initialSuppliers);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function openCreate() {
    setForm(EMPTY_FORM);
    setError(null);
    setModalOpen(true);
  }

  function openEdit(s: SupplierView) {
    setForm({
      id: s.id,
      name: s.name,
      code: s.code ?? "",
      salaryModel: s.salaryModel,
      defaultMonthlyPackage: s.defaultMonthlyPackage,
      defaultBasicPool: s.defaultBasicPool ?? "1000.00",
      defaultDailyRate: s.defaultDailyRate
        ? String(Number(s.defaultDailyRate))
        : "",
      defaultOtHourlyRate: s.defaultOtHourlyRate
        ? String(Number(s.defaultOtHourlyRate))
        : "1.92",
      shiftHours: String(Number(s.shiftHours)),
      otHoursPerShift: String(Number(s.otHoursPerShift)),
      divisorDays: String(s.divisorDays),
      isActive: s.isActive,
      notes: s.notes ?? "",
    });
    setError(null);
    setModalOpen(true);
  }

  const livePreview = useMemo(() => {
    try {
      const divisor = Math.max(1, Number(form.divisorDays) || 30);
      const shiftH = new Decimal(form.shiftHours || "12");
      const pkg = new Decimal(form.defaultMonthlyPackage || "0");
      const pool = new Decimal(form.defaultBasicPool || "1000");
      const daily = form.defaultDailyRate
        ? new Decimal(form.defaultDailyRate)
        : form.salaryModel === "SPLIT_BASIC_OT"
          ? pool.div(divisor)
          : pkg.div(divisor);
      const samplePresent = new Decimal(26);
      const sampleOff = new Decimal(4);
      const totalDays = samplePresent.add(sampleOff);
      const basic = totalDays.mul(daily).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      const otRate = new Decimal(form.defaultOtHourlyRate || "0");
      const otHrs =
        form.salaryModel === "SPLIT_BASIC_OT"
          ? samplePresent.mul(new Decimal(form.otHoursPerShift || "4"))
          : new Decimal(0);
      const otPay = otHrs.mul(otRate).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      const total = basic.add(otPay).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
      return {
        dailyRate: daily.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
        basic: basic.toFixed(2),
        otHrs: otHrs.toFixed(0),
        otPay: otPay.toFixed(2),
        total: total.toFixed(2),
        shiftHours: shiftH.toFixed(0),
      };
    } catch {
      return null;
    }
  }, [form]);

  async function refresh() {
    const res = await fetch("/api/suppliers");
    if (res.ok) {
      const data = await res.json();
      setSuppliers(data.suppliers);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: form.name,
        code: form.code || null,
        salaryModel: form.salaryModel,
        defaultMonthlyPackage: form.defaultMonthlyPackage,
        defaultBasicPool:
          form.salaryModel === "SPLIT_BASIC_OT" ? form.defaultBasicPool : null,
        defaultDailyRate: form.defaultDailyRate || null,
        defaultOtHourlyRate:
          form.salaryModel === "SPLIT_BASIC_OT" ? form.defaultOtHourlyRate : null,
        shiftHours: form.shiftHours,
        otHoursPerShift:
          form.salaryModel === "SPLIT_BASIC_OT" ? form.otHoursPerShift : "0",
        divisorDays: Number(form.divisorDays) || 30,
        isActive: form.isActive,
        notes: form.notes || null,
      };
      const res = await fetch(
        form.id ? `/api/suppliers/${form.id}` : "/api/suppliers",
        {
          method: form.id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not save supplier.");
        return;
      }
      await refresh();
      setModalOpen(false);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.02em] text-foreground">
            Suppliers &amp; Pay Models
          </h1>
          <p className="mt-1 text-[13.5px] text-muted">
            Configure each manpower supplier&apos;s salary structure, default daily rate, and overtime terms.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Add Supplier
        </Button>
      </div>

      {/* Model Reference Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-[14px]">Model A · Split Basic + OT</CardTitle>
              <Badge variant="brand">Basic Pool + Overtime</Badge>
            </div>
          </CardHeader>
          <CardContent className="text-[12.5px] text-muted space-y-1">
            <p>Used for RRC &amp; B-Supplier style contracts.</p>
            <p className="font-mono text-[11.5px] text-foreground">
              Basic = (Present + OFF) × (Basic Pool ÷ 30) · OT = Present × 4 × OT Rate
            </p>
            <p className="text-[11.5px]">
              Example: QAR 1,000 basic pool + OT 1.92 / 3.84 / 4.80 per hour.
            </p>
          </CardContent>
        </Card>
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-[14px]">Model B · All-In Daily Rate</CardTitle>
              <Badge variant="default">No Separate OT</Badge>
            </div>
          </CardHeader>
          <CardContent className="text-[12.5px] text-muted space-y-1">
            <p>Used for C &amp; D, E, and F-Supplier style contracts.</p>
            <p className="font-mono text-[11.5px] text-foreground">
              Earnings = (Present + OFF) × (Monthly Package ÷ 30)
            </p>
            <p className="text-[11.5px]">
              Example: QAR 1,200 (40/day), 1,300 (43.33/day), or 1,400 (46.66/day).
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Suppliers Table */}
      <Card>
        <CardContent className="p-0">
          {suppliers.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-surface-muted text-subtle">
                <Building2 className="h-5 w-5" />
              </div>
              <p className="text-[14px] font-semibold text-foreground">
                No suppliers added yet
              </p>
              <p className="mt-1 max-w-sm text-[12.5px] text-muted">
                Create your first supplier (for example RRC or a contract supplier) before onboarding employees.
              </p>
              <Button onClick={openCreate} className="mt-4">
                <Plus className="h-4 w-4" />
                Create First Supplier
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-border bg-surface-muted/70 text-[11px] font-semibold uppercase tracking-[0.05em] text-muted">
                  <tr>
                    <th className="px-4 py-3">Supplier</th>
                    <th className="px-4 py-3">Salary Model</th>
                    <th className="px-4 py-3 text-right">Monthly Package</th>
                    <th className="px-4 py-3 text-right">Basic Pool</th>
                    <th className="px-4 py-3 text-right">Daily Rate</th>
                    <th className="px-4 py-3 text-right">OT Rate / Hr</th>
                    <th className="px-4 py-3 text-right">Active Staff</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {suppliers.map((s) => (
                    <tr key={s.id} className="hover:bg-surface-hover/50">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground">{s.name}</div>
                        {s.code && (
                          <div className="font-mono text-[11px] text-subtle">{s.code}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {s.salaryModel === "SPLIT_BASIC_OT" ? (
                          <Badge variant="brand">Split Basic + OT</Badge>
                        ) : (
                          <Badge variant="default">All-In Daily</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-foreground">
                        QAR {Number(s.defaultMonthlyPackage).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-muted">
                        {s.defaultBasicPool
                          ? `QAR ${Number(s.defaultBasicPool).toLocaleString("en-US", { minimumFractionDigits: 2 })}`
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-foreground">
                        QAR {Number(s.effectiveDailyRatePreview).toFixed(4)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-muted">
                        {s.defaultOtHourlyRate
                          ? `QAR ${Number(s.defaultOtHourlyRate).toFixed(2)}`
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-foreground">
                        {s.employeeCount}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={s.isActive ? "success" : "default"}>
                          {s.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openEdit(s)}
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1116]/60 p-4 backdrop-blur-[2px]">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-[12px] border border-border bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <h2 className="text-[16px] font-bold text-foreground">
                {form.id ? "Edit Supplier" : "Add New Supplier"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md p-1 text-subtle hover:bg-surface-hover hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
              {error && (
                <div className="rounded-[7px] border border-danger/30 bg-danger-soft px-3 py-2 text-[12.5px] text-danger">
                  {error}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2 space-y-1.5">
                  <Label htmlFor="sup-name">Supplier Name</Label>
                  <Input
                    id="sup-name"
                    required
                    placeholder="e.g. RRC, B-Supplier, C & D Supplier"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sup-code">Short Code (Optional)</Label>
                  <Input
                    id="sup-code"
                    placeholder="e.g. RRC"
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <Label htmlFor="sup-model">Salary Calculation Model</Label>
                    <InfoHint text="Choose 'Split Basic + OT' when workers receive a basic pool plus overtime per shift, or 'All-In Daily Rate' when one monthly package is divided by 30 days." />
                  </div>
                  <Select
                    id="sup-model"
                    value={form.salaryModel}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        salaryModel: e.target.value as "SPLIT_BASIC_OT" | "ALL_IN_DAILY",
                      })
                    }
                  >
                    <option value="SPLIT_BASIC_OT">Model A — Split Basic + OT</option>
                    <option value="ALL_IN_DAILY">Model B — All-In Daily Rate</option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sup-pkg">Default Monthly Package (QAR)</Label>
                  <Input
                    id="sup-pkg"
                    required
                    placeholder="1200.00"
                    value={form.defaultMonthlyPackage}
                    onChange={(e) =>
                      setForm({ ...form, defaultMonthlyPackage: e.target.value })
                    }
                  />
                </div>
              </div>

              {form.salaryModel === "SPLIT_BASIC_OT" && (
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="sup-pool">Basic Pool (QAR)</Label>
                    <Input
                      id="sup-pool"
                      required
                      placeholder="1000.00"
                      value={form.defaultBasicPool}
                      onChange={(e) =>
                        setForm({ ...form, defaultBasicPool: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="sup-ot-rate">OT Rate / Hr (QAR)</Label>
                    <Input
                      id="sup-ot-rate"
                      required
                      placeholder="1.92"
                      value={form.defaultOtHourlyRate}
                      onChange={(e) =>
                        setForm({ ...form, defaultOtHourlyRate: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="sup-ot-hrs">OT Hrs / Shift</Label>
                    <Input
                      id="sup-ot-hrs"
                      required
                      placeholder="4"
                      value={form.otHoursPerShift}
                      onChange={(e) =>
                        setForm({ ...form, otHoursPerShift: e.target.value })
                      }
                    />
                  </div>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <Label htmlFor="sup-daily">Fixed Daily Rate (Opt.)</Label>
                    <InfoHint text="Leave blank to divide automatically (for example 1000 ÷ 30 = 33.3333). Enter a fixed number like 33.33 or 43.33 only if you want exact rounding per day." />
                  </div>
                  <Input
                    id="sup-daily"
                    placeholder="Auto-calculated"
                    value={form.defaultDailyRate}
                    onChange={(e) =>
                      setForm({ ...form, defaultDailyRate: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sup-shift">Hours per Shift</Label>
                  <Input
                    id="sup-shift"
                    required
                    value={form.shiftHours}
                    onChange={(e) => setForm({ ...form, shiftHours: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sup-div">Divisor Days</Label>
                  <Input
                    id="sup-div"
                    type="number"
                    min={1}
                    max={31}
                    required
                    value={form.divisorDays}
                    onChange={(e) => setForm({ ...form, divisorDays: e.target.value })}
                  />
                </div>
              </div>

              {/* Live Formula Preview */}
              {livePreview && (
                <div className="rounded-[8px] border border-brand/20 bg-brand-soft/40 p-3.5 text-[12px]">
                  <div className="font-semibold text-brand">
                    Sample Preview (26 Present + 4 Paid OFF = 30 Paid Days)
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[11.5px] text-foreground">
                    <span>Daily Rate: QAR {livePreview.dailyRate}</span>
                    <span>Basic: QAR {livePreview.basic}</span>
                    {form.salaryModel === "SPLIT_BASIC_OT" && (
                      <span>
                        OT ({livePreview.otHrs}h): QAR {livePreview.otPay}
                      </span>
                    )}
                    <span className="font-bold">Est. Total: QAR {livePreview.total}</span>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="sup-notes">Notes (Optional)</Label>
                <Textarea
                  id="sup-notes"
                  rows={2}
                  placeholder="Contract terms or invoice notes..."
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>

              <label className="flex items-center gap-2 text-[13px] text-foreground">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  className="h-4 w-4 rounded border-border-strong"
                />
                Supplier is active
              </label>

              <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving…" : form.id ? "Save Changes" : "Create Supplier"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
