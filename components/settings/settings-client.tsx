"use client";

import { useState } from "react";
import { CheckCircle2, KeyRound, Save } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InfoHint } from "@/components/ui/info-hint";
import type { V2SettingsView } from "@/services/settings-v2.service";

export function SettingsClient({
  initialSettings,
}: {
  initialSettings: V2SettingsView;
}) {
  const [form, setForm] = useState({
    companyName: initialSettings.companyName,
    defaultDivisorDays: String(initialSettings.defaultDivisorDays),
    capTotalDaysAtDivisor: initialSettings.capTotalDaysAtDivisor,
    roundFinalToWholeQar: initialSettings.roundFinalToWholeQar,
    defaultShiftHours: String(Number(initialSettings.defaultShiftHours)),
    defaultOtHoursShift: String(Number(initialSettings.defaultOtHoursShift)),
    expiryAlertDaysBefore: String(initialSettings.expiryAlertDaysBefore),
  });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [pw, setPw] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [pwSaving, setPwSaving] = useState(false);
  const [pwNotice, setPwNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          defaultDivisorDays: Number(form.defaultDivisorDays),
          expiryAlertDaysBefore: Number(form.expiryAlertDaysBefore),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error ?? "Could not save settings." });
        return;
      }
      setNotice({ type: "ok", text: "Company settings saved successfully." });
    } catch {
      setNotice({ type: "err", text: "Network error while saving settings." });
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwSaving(true);
    setPwNotice(null);
    try {
      const res = await fetch("/api/settings/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pw),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwNotice({ type: "err", text: data.error ?? "Could not change password." });
        return;
      }
      setPw({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setPwNotice({ type: "ok", text: "Password updated successfully." });
    } catch {
      setPwNotice({ type: "err", text: "Network error while changing password." });
    } finally {
      setPwSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-[22px] font-bold tracking-[-0.02em] text-foreground">
          Company Settings
        </h1>
        <p className="mt-1 text-[13.5px] text-muted">
          Configure payroll defaults, document expiry alerts, and account preferences.
        </p>
      </div>

      {/* Payroll & Shift Defaults */}
      <form
        onSubmit={saveSettings}
        className="grid gap-6 border-b border-border pb-8 lg:grid-cols-12"
      >
        <div className="lg:col-span-4 space-y-1.5">
          <h2 className="text-[15px] font-semibold text-foreground">
            Payroll &amp; Shift Defaults
          </h2>
          <p className="text-[12.5px] leading-relaxed text-muted">
            These rules apply across all monthly payroll calculations unless a supplier has its own custom divisor or shift length.
          </p>
        </div>
        <div className="lg:col-span-8">
          <Card>
            <CardContent className="space-y-5 p-6">
              {notice && (
                <div
                  className={`flex items-center gap-2 rounded-[7px] border px-3 py-2 text-[12.5px] ${
                    notice.type === "ok"
                      ? "border-success/30 bg-success-soft text-success"
                      : "border-danger/30 bg-danger-soft text-danger"
                  }`}
                >
                  {notice.type === "ok" && <CheckCircle2 className="h-4 w-4" />}
                  {notice.text}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="s-name">Company Name</Label>
                  <Input
                    id="s-name"
                    required
                    value={form.companyName}
                    onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <Label htmlFor="s-divisor">Default Salary Divisor (Days)</Label>
                    <InfoHint text="Used to turn a monthly package into a daily rate. Standard practice is 30 days (for example QAR 1,200 ÷ 30 = QAR 40/day)." />
                  </div>
                  <Input
                    id="s-divisor"
                    type="number"
                    min={1}
                    max={31}
                    required
                    value={form.defaultDivisorDays}
                    onChange={(e) =>
                      setForm({ ...form, defaultDivisorDays: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <Label htmlFor="s-shift">Default Shift Hours</Label>
                    <InfoHint text="Total hours in one full shift (Morning 7 or Night 19). Used in ETAS calculations: Present Days = Total Hours ÷ Shift Hours." />
                  </div>
                  <Input
                    id="s-shift"
                    required
                    value={form.defaultShiftHours}
                    onChange={(e) =>
                      setForm({ ...form, defaultShiftHours: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <Label htmlFor="s-ot">OT Hours per Shift</Label>
                    <InfoHint text="For Split Basic + OT suppliers, each present day earns this many overtime hours (standard is 4 hours per 12-hour shift)." />
                  </div>
                  <Input
                    id="s-ot"
                    required
                    value={form.defaultOtHoursShift}
                    onChange={(e) =>
                      setForm({ ...form, defaultOtHoursShift: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <Label htmlFor="s-alert">Expiry Alert Lead (Days)</Label>
                    <InfoHint text="How many days before a Passport, QID, or MOI expires it appears in your Expiry Alerts notification bell (default 30 days)." />
                  </div>
                  <Input
                    id="s-alert"
                    type="number"
                    min={1}
                    max={180}
                    required
                    value={form.expiryAlertDaysBefore}
                    onChange={(e) =>
                      setForm({ ...form, expiryAlertDaysBefore: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="space-y-3 border-t border-border-subtle pt-4">
                <label className="flex items-start gap-2.5 text-[13px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.capTotalDaysAtDivisor}
                    onChange={(e) =>
                      setForm({ ...form, capTotalDaysAtDivisor: e.target.checked })
                    }
                    className="mt-0.5 h-4 w-4 rounded border-border-strong"
                  />
                  <span>
                    <span className="font-medium text-foreground">
                      Cap total paid days at divisor in 31-day months
                    </span>
                    <span className="block text-[12px] text-muted">
                      Off (recommended): pay every actual worked day plus earned paid OFF days (e.g., 31 days in Dec). On: cap total paid days at 30.
                    </span>
                  </span>
                </label>
                <label className="flex items-start gap-2.5 text-[13px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.roundFinalToWholeQar}
                    onChange={(e) =>
                      setForm({ ...form, roundFinalToWholeQar: e.target.checked })
                    }
                    className="mt-0.5 h-4 w-4 rounded border-border-strong"
                  />
                  <span>
                    <span className="font-medium text-foreground">
                      Round final payable salary to nearest whole QAR
                    </span>
                    <span className="block text-[12px] text-muted">
                      On (recommended): shows both the exact calculated figure and the rounded payout amount (e.g., 1,247.40 → QAR 1,247.00).
                    </span>
                  </span>
                </label>
              </div>

              <div className="flex justify-end pt-2">
                <Button type="submit" disabled={saving}>
                  <Save className="h-4 w-4" />
                  {saving ? "Saving…" : "Save Settings"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </form>

      {/* Password Change */}
      <form onSubmit={changePassword} className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4 space-y-1.5">
          <h2 className="text-[15px] font-semibold text-foreground">
            Administrator Password
          </h2>
          <p className="text-[12.5px] leading-relaxed text-muted">
            Update your sign-in password. Use at least 12 characters combining letters, numbers, and symbols.
          </p>
        </div>
        <div className="lg:col-span-8">
          <Card>
            <CardContent className="space-y-4 p-6">
              {pwNotice && (
                <div
                  className={`rounded-[7px] border px-3 py-2 text-[12.5px] ${
                    pwNotice.type === "ok"
                      ? "border-success/30 bg-success-soft text-success"
                      : "border-danger/30 bg-danger-soft text-danger"
                  }`}
                >
                  {pwNotice.text}
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="pw-cur">Current Password</Label>
                  <Input
                    id="pw-cur"
                    type="password"
                    required
                    value={pw.currentPassword}
                    onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pw-new">New Password</Label>
                  <Input
                    id="pw-new"
                    type="password"
                    required
                    minLength={12}
                    value={pw.newPassword}
                    onChange={(e) => setPw({ ...pw, newPassword: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pw-conf">Confirm Password</Label>
                  <Input
                    id="pw-conf"
                    type="password"
                    required
                    minLength={12}
                    value={pw.confirmPassword}
                    onChange={(e) => setPw({ ...pw, confirmPassword: e.target.value })}
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <Button type="submit" variant="secondary" disabled={pwSaving}>
                  <KeyRound className="h-4 w-4" />
                  {pwSaving ? "Updating…" : "Update Password"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </form>
    </div>
  );
}
