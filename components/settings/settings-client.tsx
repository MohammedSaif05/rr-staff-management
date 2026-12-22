"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { InfoHint } from "@/components/ui/info-hint";
import { WEEKDAY_LABELS, type WeeklyOffConfig } from "@/lib/calendar/weekly-off";
import type { CompanySettingsView } from "@/services/settings.service";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

interface HolidayRow {
  id: string;
  holidayDate: string;
  name: string;
  isPaid: boolean;
  createdBy: string;
}

function SettingSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 gap-6 border-t border-border pt-7 lg:grid-cols-12">
      <div className="lg:col-span-4 space-y-1">
        <h2 className="text-[14px] font-semibold tracking-[-0.015em] text-foreground">
          {title}
        </h2>
        <p className="text-[12.5px] leading-relaxed text-muted">{description}</p>
      </div>
      <div className="lg:col-span-8">
        <div className="rounded-[10px] border border-border bg-surface p-5 shadow-[0_1px_2px_rgba(14,17,22,0.03)]">
          {children}
        </div>
      </div>
    </div>
  );
}

export function SettingsClient({
  initialSettings,
  initialHolidays,
  todayIso,
}: {
  initialSettings: CompanySettingsView;
  initialHolidays: HolidayRow[];
  todayIso: string;
}) {
  const [companyName, setCompanyName] = useState(initialSettings.companyName);
  const [salaryDivisorMethod, setSalaryDivisorMethod] = useState(
    initialSettings.salaryDivisorMethod
  );
  const [customSalaryDivisor, setCustomSalaryDivisor] = useState(
    initialSettings.customSalaryDivisor ?? ""
  );
  const [enableHalfDay, setEnableHalfDay] = useState(initialSettings.enableHalfDay);
  const [halfDayAbsenceWeight, setHalfDayAbsenceWeight] = useState(
    initialSettings.halfDayAbsenceWeight
  );
  const [publicHolidayPolicy, setPublicHolidayPolicy] = useState(
    initialSettings.publicHolidayPolicy
  );
  const [overtimeRoundingMinutes, setOvertimeRoundingMinutes] = useState(
    String(initialSettings.overtimeRoundingMinutes)
  );
  const [roundingMode, setRoundingMode] = useState(initialSettings.roundingMode);
  const [roundingStage, setRoundingStage] = useState(initialSettings.roundingStage);
  const [prorationPolicy, setProrationPolicy] = useState(
    initialSettings.prorationPolicy
  );
  const [policyConfirmed, setPolicyConfirmed] = useState(
    initialSettings.policyConfirmed
  );

  const initOff = initialSettings.weeklyOffConfiguration;
  const [offMode, setOffMode] = useState<WeeklyOffConfig["mode"]>(initOff.mode);
  const [offWeekdays, setOffWeekdays] = useState<number[]>(
    initOff.mode === "FIXED_WEEKDAY" || initOff.mode === "EMPLOYEE_SPECIFIC"
      ? (initOff.offWeekdays ?? [])
      : []
  );
  const [workingDays, setWorkingDays] = useState(
    initOff.mode === "ROLLING_CYCLE" ? String(initOff.workingDays) : "6"
  );
  const [offDays, setOffDays] = useState(
    initOff.mode === "ROLLING_CYCLE" ? String(initOff.offDays) : "1"
  );
  const [anchorDate, setAnchorDate] = useState(
    initOff.mode === "ROLLING_CYCLE" ? initOff.anchorDate : todayIso
  );
  const [effectiveFrom, setEffectiveFrom] = useState(
    initOff.mode !== "UNCONFIGURED" ? (initOff.effectiveFrom ?? "") : ""
  );

  const [savingSettings, setSavingSettings] = useState(false);
  const [showExample, setShowExample] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [holidays, setHolidays] = useState<HolidayRow[]>(initialHolidays);
  const [holDate, setHolDate] = useState(todayIso);
  const [holName, setHolName] = useState("");
  const [holPaid, setHolPaid] = useState(true);
  const [addingHoliday, setAddingHoliday] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [pwNotice, setPwNotice] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  function toggleWeekday(day: number) {
    setOffWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].slice(0, 2)
    );
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSavingSettings(true);

    let weeklyOffConfiguration: WeeklyOffConfig;
    if (offMode === "FIXED_WEEKDAY") {
      weeklyOffConfiguration = {
        mode: "FIXED_WEEKDAY",
        offWeekdays,
        ...(effectiveFrom ? { effectiveFrom } : {}),
      };
    } else if (offMode === "EMPLOYEE_SPECIFIC") {
      weeklyOffConfiguration = {
        mode: "EMPLOYEE_SPECIFIC",
        offWeekdays,
        ...(effectiveFrom ? { effectiveFrom } : {}),
      };
    } else if (offMode === "ROLLING_CYCLE") {
      weeklyOffConfiguration = {
        mode: "ROLLING_CYCLE",
        workingDays: Number(workingDays),
        offDays: Number(offDays),
        anchorDate,
        ...(effectiveFrom ? { effectiveFrom } : {}),
      };
    } else {
      weeklyOffConfiguration = { mode: "UNCONFIGURED", offWeekdays: [] };
    }

    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName,
          salaryDivisorMethod,
          customSalaryDivisor:
            salaryDivisorMethod === "CUSTOM" ? customSalaryDivisor : null,
          weeklyOffConfiguration,
          enableHalfDay,
          halfDayAbsenceWeight,
          publicHolidayPolicy,
          overtimeRoundingMinutes: Number(overtimeRoundingMinutes),
          roundingMode,
          roundingStage,
          prorationPolicy,
          policyConfirmed,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) setError(payload.error ?? "Unable to save settings");
      else setNotice("Workspace settings saved cleanly.");
    } catch {
      setError("Network error while saving settings");
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleAddHoliday(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setAddingHoliday(true);
    try {
      const res = await fetch("/api/settings/holidays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          holidayDate: holDate,
          name: holName,
          isPaid: holPaid,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        holiday?: HolidayRow;
        error?: string;
      };
      if (!res.ok || !payload.holiday) {
        setError(payload.error ?? "Unable to add public holiday");
      } else {
        const added = payload.holiday;
        setHolidays((prev) =>
          [...prev, added].sort((a, b) =>
            a.holidayDate.localeCompare(b.holidayDate)
          )
        );
        setHolName("");
        setNotice(`Added holiday "${added.name}".`);
      }
    } catch {
      setError("Network error while adding public holiday");
    } finally {
      setAddingHoliday(false);
    }
  }

  async function handleDeleteHoliday(id: string) {
    setError(null);
    try {
      const res = await fetch(`/api/settings/holidays/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const payload = (await res.json().catch(() => ({}))) as { error?: string };
        setError(payload.error ?? "Unable to remove holiday");
        return;
      }
      setHolidays((prev) => prev.filter((h) => h.id !== id));
    } catch {
      setError("Network error while deleting holiday");
    }
  }

  async function handlePasswordChange(e: FormEvent) {
    e.preventDefault();
    setPwError(null);
    setPwNotice(null);
    setChangingPassword(true);
    try {
      const res = await fetch("/api/settings/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setPwError(payload.error ?? "Unable to update password");
      } else {
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setPwNotice("Password updated. Other active sessions signed out.");
      }
    } catch {
      setPwError("Network error while updating password");
    } finally {
      setChangingPassword(false);
    }
  }

  return (
    <div className="space-y-7 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-foreground">
              Settings
            </h1>
            <Badge dot variant={policyConfirmed ? "success" : "warning"}>
              {policyConfirmed ? "Policy Confirmed" : "Pending Confirmation"}
            </Badge>
          </div>
          <p className="text-[13px] text-muted">
            Company calendar, paid weekly OFF configuration, payroll calculation policy, holidays, and account security.
          </p>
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

      <form onSubmit={handleSaveSettings} className="space-y-7">
        <SettingSection
          title="Company Profile"
          description="Shown on the sidebar header, PDF payslips, and consolidated payroll exports."
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-1">
              <Label htmlFor="set-company">Company Name *</Label>
              <Input
                id="set-company"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Payroll Currency</Label>
              <Input value="QAR (Qatari Riyal)" disabled />
            </div>
            <div className="space-y-1.5">
              <Label>Time Zone</Label>
              <Input value="Doha, Qatar (UTC+3)" disabled />
            </div>
          </div>
        </SettingSection>

        <SettingSection
          title="Working Calendar & Weekly OFF"
          description="Weekly OFF days are paid and protected from absence deductions. No weekday is assumed by default."
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <Label htmlFor="off-mode">Weekly OFF Mode</Label>
                  <InfoHint
                    title="Weekly OFF Mode"
                    text="Defines each employee's paid rest day so it is highlighted on Daily Attendance and never deducted from salary."
                    example="Fixed weekday: everyone off Friday. Employee-specific: rotating team days. Rolling cycle: 6 working days followed by 1 paid off day."
                  />
                </div>
                <Select
                  id="off-mode"
                  value={offMode}
                  onChange={(e) =>
                    setOffMode(e.target.value as WeeklyOffConfig["mode"])
                  }
                >
                  <option value="UNCONFIGURED">Unconfigured</option>
                  <option value="FIXED_WEEKDAY">Fixed weekday for all staff</option>
                  <option value="EMPLOYEE_SPECIFIC">
                    Employee-specific weekday
                  </option>
                  <option value="ROLLING_CYCLE">
                    Rolling cycle (e.g. 6 work + 1 paid OFF)
                  </option>
                </Select>
              </div>
              {offMode !== "UNCONFIGURED" && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <Label htmlFor="off-effective">Effective From (optional)</Label>
                    <InfoHint
                      title="Effective From Date"
                      text="Dates before this day will not use the weekly OFF schedule above. Leave blank to apply to all dates."
                    />
                  </div>
                  <Input
                    id="off-effective"
                    type="date"
                    value={effectiveFrom}
                    onChange={(e) => setEffectiveFrom(e.target.value)}
                  />
                </div>
              )}
            </div>

            {(offMode === "FIXED_WEEKDAY" || offMode === "EMPLOYEE_SPECIFIC") && (
              <div className="space-y-2">
                <Label>
                  {offMode === "FIXED_WEEKDAY"
                    ? "Weekly OFF weekday(s) (max 2)"
                    : "Optional fallback OFF weekday(s)"}
                </Label>
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAY_LABELS.map((label, idx) => {
                    const selected = offWeekdays.includes(idx);
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => toggleWeekday(idx)}
                        className={`rounded-[6px] border px-3 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer ${
                          selected
                            ? "border-rail bg-rail text-white shadow-xs"
                            : "border-border-strong bg-surface text-secondary hover:bg-surface-hover"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {offMode === "ROLLING_CYCLE" && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="cyc-work">Working Days</Label>
                  <Input
                    id="cyc-work"
                    type="number"
                    min={1}
                    max={30}
                    value={workingDays}
                    onChange={(e) => setWorkingDays(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cyc-off">Paid OFF Days</Label>
                  <Input
                    id="cyc-off"
                    type="number"
                    min={1}
                    max={7}
                    value={offDays}
                    onChange={(e) => setOffDays(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <Label htmlFor="cyc-anchor">Cycle Anchor Date</Label>
                    <InfoHint
                      title="Cycle Anchor Date"
                      text="Day 1 of the repeating cycle. The first working days count from here, followed by the paid OFF day(s)."
                      example="Anchor Jan 1 with 6 work + 1 OFF: Jan 1–6 working, Jan 7 paid OFF, Jan 8–13 working, Jan 14 paid OFF."
                    />
                  </div>
                  <Input
                    id="cyc-anchor"
                    type="date"
                    value={anchorDate}
                    onChange={(e) => setAnchorDate(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>
        </SettingSection>

        <SettingSection
          title="Salary Calculation Policy"
          description="Controls how monthly salaries and deductions are calculated. Previously finalized payrolls remain unchanged."
        >
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <Label htmlFor="pol-divisor">Salary Divisor</Label>
                  <InfoHint
                    title="Salary Divisor"
                    text="The number of days used to divide basic monthly salary into 1 day's pay (daily rate) for absence deductions."
                    example="QAR 3,000 basic ÷ 30 = QAR 100/day (Fixed 30). In December (31 days): ÷ 31 = QAR 96.77/day."
                  />
                </div>
                <Select
                  id="pol-divisor"
                  value={salaryDivisorMethod}
                  onChange={(e) =>
                    setSalaryDivisorMethod(
                      e.target.value as typeof salaryDivisorMethod
                    )
                  }
                >
                  <option value="FIXED_30">Fixed 30 days</option>
                  <option value="ACTUAL_CALENDAR_DAYS">Actual calendar days</option>
                  <option value="SCHEDULED_WORKING_DAYS">
                    Scheduled working days
                  </option>
                  <option value="CUSTOM">Custom divisor</option>
                </Select>
              </div>
              {salaryDivisorMethod === "CUSTOM" && (
                <div className="space-y-1.5">
                  <Label htmlFor="pol-custom">Custom Divisor Days *</Label>
                  <Input
                    id="pol-custom"
                    inputMode="decimal"
                    placeholder="26"
                    className="tabular-nums"
                    value={customSalaryDivisor}
                    onChange={(e) => setCustomSalaryDivisor(e.target.value)}
                  />
                </div>
              )}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <Label htmlFor="pol-holiday">Public Holiday Policy</Label>
                  <InfoHint
                    title="Public Holiday Policy"
                    text="Choose whether registered public holidays (such as National Day) are fully paid with zero deduction."
                    example="Paid: a cleaner receives full pay on National Day with no absence deduction."
                  />
                </div>
                <Select
                  id="pol-holiday"
                  value={publicHolidayPolicy}
                  onChange={(e) =>
                    setPublicHolidayPolicy(
                      e.target.value as typeof publicHolidayPolicy
                    )
                  }
                >
                  <option value="PAID_NO_DEDUCTION">Paid (no deduction)</option>
                  <option value="FOLLOW_SCHEDULE">Follow employee schedule</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <Label htmlFor="pol-prorate">Mid-Month Proration</Label>
                  <InfoHint
                    title="Mid-Month Joining or Leaving"
                    text="Controls how salary is scaled when someone starts or leaves partway through a month."
                    example="Joining Dec 16 (16 of 31 days) at QAR 3,000: Calendar days = QAR 1,548.39; Fixed 30 daily rate = QAR 1,600.00."
                  />
                </div>
                <Select
                  id="pol-prorate"
                  value={prorationPolicy}
                  onChange={(e) =>
                    setProrationPolicy(e.target.value as typeof prorationPolicy)
                  }
                >
                  <option value="BY_DIVISOR_DAYS">By divisor daily rate</option>
                  <option value="BY_CALENDAR_DAYS">By calendar days employed</option>
                  <option value="BY_SCHEDULED_DAYS">
                    By scheduled working days
                  </option>
                  <option value="NONE">No automatic proration</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <Label htmlFor="pol-ot-round">Overtime Rounding</Label>
                  <InfoHint
                    title="Overtime Minute Rounding"
                    text="Rounds extra hours to the nearest selected increment before multiplying by the hourly rate."
                    example="2h 07m at QAR 15/hr: Nearest 1 min = QAR 31.75; Nearest 15 min rounds to 2h 00m = QAR 30.00."
                  />
                </div>
                <Select
                  id="pol-ot-round"
                  value={overtimeRoundingMinutes}
                  onChange={(e) => setOvertimeRoundingMinutes(e.target.value)}
                >
                  <option value="1">Nearest 1 minute (exact)</option>
                  <option value="5">Nearest 5 minutes</option>
                  <option value="10">Nearest 10 minutes</option>
                  <option value="15">Nearest 15 minutes</option>
                  <option value="30">Nearest 30 minutes</option>
                  <option value="60">Nearest 60 minutes</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <Label htmlFor="pol-rmode">Rounding Mode</Label>
                  <InfoHint
                    title="Money Rounding Mode"
                    text="How fractional dirhams round to 2 decimals. Standard (Half Up) is recommended for payroll."
                    example="Half Up: QAR 33.335 becomes QAR 33.34."
                  />
                </div>
                <Select
                  id="pol-rmode"
                  value={roundingMode}
                  onChange={(e) =>
                    setRoundingMode(e.target.value as typeof roundingMode)
                  }
                >
                  <option value="HALF_UP">Standard (Half Up)</option>
                  <option value="HALF_EVEN">Half Even</option>
                  <option value="DOWN">Round Down</option>
                  <option value="UP">Round Up</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <Label htmlFor="pol-rstage">Rounding Stage</Label>
                  <InfoHint
                    title="When to Round Amounts"
                    text="'Each line item' rounds deductions and overtime separately so payslips match a pocket calculator line by line. 'Final total only' rounds only the net salary."
                  />
                </div>
                <Select
                  id="pol-rstage"
                  value={roundingStage}
                  onChange={(e) =>
                    setRoundingStage(e.target.value as typeof roundingStage)
                  }
                >
                  <option value="LINE_ITEM">Each line item</option>
                  <option value="FINAL_TOTAL_ONLY">Final total only</option>
                </Select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 rounded-[8px] border border-border-subtle bg-surface-muted/60 px-4 py-3">
              <label className="flex items-center gap-2 text-[13px] font-medium text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableHalfDay}
                  onChange={(e) => setEnableHalfDay(e.target.checked)}
                  className="h-4 w-4 accent-brand"
                />
                Enable Half-Day status
              </label>
              {enableHalfDay && (
                <div className="flex items-center gap-2">
                  <Label htmlFor="pol-half-weight">Absence weight:</Label>
                  <InfoHint
                    title="Half-Day Absence Weight"
                    text="Share of a full day's pay deducted for one Half Day. 0.50 deducts half a day; 0.00 causes no deduction."
                    example="Daily rate QAR 100 × 0.50 = QAR 50.00 deducted."
                  />
                  <Input
                    id="pol-half-weight"
                    className="h-8 w-20 font-mono tabular-nums"
                    inputMode="decimal"
                    value={halfDayAbsenceWeight}
                    onChange={(e) => setHalfDayAbsenceWeight(e.target.value)}
                  />
                </div>
              )}
            </div>

            <div className="rounded-[8px] border border-border bg-surface-muted/40">
              <button
                type="button"
                onClick={() => setShowExample((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[12.5px] font-semibold text-foreground hover:bg-surface-hover/60 cursor-pointer"
              >
                <span>See a real-world QAR salary calculation example</span>
                {showExample ? (
                  <ChevronUp className="h-4 w-4 text-muted" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-muted" />
                )}
              </button>
              {showExample && (
                <div className="space-y-2 border-t border-border-subtle px-4 py-3 text-[12px] leading-relaxed text-secondary">
                  <p>
                    <strong>Setup:</strong> Basic salary{" "}
                    <span className="font-mono font-semibold text-foreground">QAR 3,000.00</span>{" "}
                    · Divisor{" "}
                    <span className="font-semibold text-foreground">Fixed 30 days</span>{" "}
                    → Daily rate{" "}
                    <span className="font-mono font-semibold text-foreground">QAR 100.00</span>
                  </p>
                  <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2 text-[11.5px]">
                    <li>• 23 Present → QAR 0.00 deducted</li>
                    <li>• 4 Weekly OFF → <strong className="text-brand">Paid (QAR 0 deducted)</strong></li>
                    <li>• 1 Public Holiday → <strong className="text-success">Paid (QAR 0 deducted)</strong></li>
                    <li>• 2 Absent → − QAR 200.00</li>
                    <li>• 1 Half Day (0.50) → − QAR 50.00</li>
                    <li>• 6h Approved OT @ 15/hr → + QAR 90.00</li>
                  </ul>
                  <div className="rounded-[6px] bg-rail px-3 py-2 font-mono text-[12px] text-white">
                    3,000.00 − 200.00 − 50.00 + 90.00 ={" "}
                    <strong className="text-[#e7cf8f]">QAR 2,840.00 Net</strong>
                  </div>
                </div>
              )}
            </div>

            <label className="flex items-start gap-2.5 rounded-[8px] border border-brand-border bg-brand-soft/60 px-4 py-3 text-[12.5px] text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={policyConfirmed}
                onChange={(e) => setPolicyConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-brand"
              />
              <span>
                <strong>Confirm company salary &amp; attendance policy.</strong>{" "}
                I have reviewed these settings for monthly payroll calculations.
              </span>
            </label>

            <div className="flex justify-end border-t border-border-subtle pt-4">
              <Button type="submit" disabled={savingSettings}>
                {savingSettings ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving…
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Save Settings
                  </>
                )}
              </Button>
            </div>
          </div>
        </SettingSection>
      </form>

      <SettingSection
        title="Public Holidays"
        description="Registered holidays appear on the daily attendance calendar and are protected from bulk Present marking."
      >
        <div className="space-y-4">
          <form
            onSubmit={handleAddHoliday}
            className="grid grid-cols-1 gap-3 rounded-[8px] border border-border-subtle bg-surface-muted/60 p-3.5 sm:grid-cols-4"
          >
            <div className="space-y-1">
              <Label htmlFor="hol-date">Date *</Label>
              <Input
                id="hol-date"
                type="date"
                required
                className="h-8"
                value={holDate}
                onChange={(e) => setHolDate(e.target.value)}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="hol-name">Holiday Name *</Label>
              <Input
                id="hol-name"
                required
                className="h-8"
                placeholder="e.g. National Day"
                value={holName}
                onChange={(e) => setHolName(e.target.value)}
              />
            </div>
            <div className="flex items-end justify-between gap-2">
              <label className="flex items-center gap-1.5 pb-1.5 text-[12px] font-medium text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={holPaid}
                  onChange={(e) => setHolPaid(e.target.checked)}
                  className="h-4 w-4 accent-brand"
                />
                Paid
              </label>
              <Button type="submit" size="sm" variant="dark" disabled={addingHoliday}>
                <Plus className="h-3.5 w-3.5" />
                Add
              </Button>
            </div>
          </form>

          <div className="overflow-hidden rounded-[8px] border border-border">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-border bg-surface-muted/80">
                <tr>
                  <th className="px-3.5 py-2 th-label">Date</th>
                  <th className="px-3.5 py-2 th-label">Holiday</th>
                  <th className="px-3.5 py-2 th-label">Treatment</th>
                  <th className="px-3.5 py-2 th-label text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {holidays.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-muted">
                      No public holidays added yet.
                    </td>
                  </tr>
                ) : (
                  holidays.map((h) => (
                    <tr key={h.id} className="hover:bg-surface-hover/50">
                      <td className="px-3.5 py-2.5 font-mono text-[12px] tabular-nums text-secondary">
                        {h.holidayDate}
                      </td>
                      <td className="px-3.5 py-2.5 font-medium text-foreground">
                        {h.name}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <Badge dot variant={h.isPaid ? "success" : "warning"}>
                          {h.isPaid ? "Paid" : "Unpaid"}
                        </Badge>
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteHoliday(h.id)}
                          className="inline-flex items-center gap-1 rounded-[5px] px-2 py-1 text-[11.5px] font-medium text-danger hover:bg-danger-soft cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </SettingSection>

      <SettingSection
        title="Administrator Password"
        description="Use at least 12 characters. Other signed-in devices will be signed out."
      >
        <form onSubmit={handlePasswordChange} className="space-y-4">
          {pwError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-[7px] border border-danger-border bg-danger-soft px-3.5 py-2.5 text-[12.5px] font-medium text-danger"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{pwError}</span>
            </div>
          )}
          {pwNotice && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-[7px] border border-success-border bg-success-soft px-3.5 py-2.5 text-[12.5px] font-medium text-success"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{pwNotice}</span>
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="pw-curr">Current Password *</Label>
              <Input
                id="pw-curr"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pw-new">New Password (12+) *</Label>
              <Input
                id="pw-new"
                type="password"
                required
                minLength={12}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pw-conf">Confirm Password *</Label>
              <Input
                id="pw-conf"
                type="password"
                required
                minLength={12}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="submit" variant="secondary" disabled={changingPassword}>
              {changingPassword ? "Updating…" : "Update Password"}
            </Button>
          </div>
        </form>
      </SettingSection>
    </div>
  );
}
