import Decimal from "decimal.js";
import {
  formatCalendarDate,
  parseCalendarDate,
} from "@/lib/dates/qatar";
import {
  resolveDaySchedule,
  type WeeklyOffConfig,
} from "@/lib/calendar/weekly-off";
import { roundMoney, toDecimalRoundingMode } from "@/lib/money/decimal";
import type {
  AttendanceStatus,
  OvertimeCategory,
  OvertimeStatus,
  ProrationPolicy,
  PublicHolidayPolicy,
  RoundingMode,
  RoundingStage,
  SalaryDivisorMethod,
} from "@/generated/prisma/client";

export interface SalaryPolicyInput {
  currency: string;
  salaryDivisorMethod: SalaryDivisorMethod;
  customSalaryDivisor: string | null;
  weeklyOffConfiguration: WeeklyOffConfig;
  enableHalfDay: boolean;
  halfDayAbsenceWeight: string;
  publicHolidayPolicy: PublicHolidayPolicy;
  roundingMode: RoundingMode;
  roundingStage: RoundingStage;
  prorationPolicy: ProrationPolicy;
}

export interface SalaryHistorySlice {
  id: string;
  basicMonthlySalary: string;
  effectiveFrom: string; // YYYY-MM-DD
  effectiveTo: string | null; // YYYY-MM-DD | null
}

export interface AttendanceDayInput {
  attendanceDate: string; // YYYY-MM-DD
  status: AttendanceStatus;
}

export interface OvertimeEntryInput {
  id: string;
  overtimeDate: string; // YYYY-MM-DD
  durationMinutes: number;
  category: OvertimeCategory;
  status: OvertimeStatus;
  amount: string;
  method: string;
  fixedHourlyRate: string | null;
}

export interface EmployeePayrollInput {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  joiningDate: string;
  leavingDate: string | null;
  weeklyOffOverride?: unknown;
  salaryHistories: SalaryHistorySlice[];
  attendanceRecords: AttendanceDayInput[];
  overtimeEntries: OvertimeEntryInput[];
  otherEarnings?: string;
  otherDeductions?: string;
}

export interface PeriodInput {
  year: number;
  month: number; // 1..12
  periodStart: string; // YYYY-MM-DD
  periodEnd: string; // YYYY-MM-DD
  holidayDates: Set<string>;
}

export interface ValidationIssue {
  code:
    | "UNMARKED_ATTENDANCE"
    | "MISSING_SALARY"
    | "INVALID_SALARY"
    | "INVALID_DIVISOR"
    | "PENDING_OVERTIME"
    | "INVALID_OVERTIME"
    | "HALF_DAY_DISABLED"
    | "MULTIPLE_SALARY_RATES"
    | "NEGATIVE_NET_SALARY"
    | "UNCONFIGURED_WEEKLY_OFF";
  severity: "BLOCKER" | "WARNING";
  message: string;
  dates?: string[];
}

export interface CalculationStep {
  label: string;
  formula: string;
  result: string;
}

export interface CalculationBreakdown {
  currency: string;
  periodStart: string;
  periodEnd: string;
  calendarDaysInMonth: number;
  employedDays: number;
  isMidMonthJoin: boolean;
  isMidMonthLeave: boolean;
  salaryHistoryId: string | null;
  salaryEffectiveFrom: string | null;
  salaryEffectiveTo: string | null;
  basicMonthlySalary: string;
  divisorMethod: SalaryDivisorMethod;
  divisorValue: string;
  dailyRate: string;
  prorationPolicy: ProrationPolicy;
  prorationFactor: string;
  proratedBasicSalary: string;
  scheduledWorkingDays: number;
  presentDays: number;
  weeklyOffDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  publicHolidayDays: number;
  absentDays: number;
  halfDayCount: number;
  halfDayWeight: string;
  halfDayEquivalent: string;
  unpaidAbsenceEquivalentDays: string;
  unmarkedDays: number;
  unmarkedDates: string[];
  absenceDeduction: string;
  basicSalaryPayable: string;
  overtimeMinutes: number;
  overtimeAmount: string;
  approvedOvertimeItems: Array<{
    id: string;
    date: string;
    category: OvertimeCategory;
    durationMinutes: number;
    method: string;
    fixedHourlyRate: string | null;
    amount: string;
  }>;
  pendingOvertimeCount: number;
  otherEarnings: string;
  otherDeductions: string;
  roundingMode: RoundingMode;
  roundingStage: RoundingStage;
  netSalary: string;
  steps: CalculationStep[];
  issues: ValidationIssue[];
}

export interface EmployeePayrollCalculationResult {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  salaryHistoryId: string | null;
  canFinalize: boolean;
  basicSalarySnapshot: string;
  divisorSnapshot: string;
  dailyRateSnapshot: string;
  scheduledDays: number;
  presentDays: number;
  weeklyOffDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  publicHolidayDays: number;
  absentDays: number;
  halfDayCount: number;
  halfDayEquivalent: string;
  prorationFactor: string;
  absenceDeduction: string;
  overtimeMinutes: number;
  overtimeAmount: string;
  otherEarnings: string;
  otherDeductions: string;
  netSalary: string;
  unmarkedDays: number;
  blockers: ValidationIssue[];
  warnings: ValidationIssue[];
  breakdown: CalculationBreakdown;
}

export function enumerateCalendarDates(startIso: string, endIso: string): string[] {
  const dates: string[] = [];
  const cursor = parseCalendarDate(startIso);
  const end = parseCalendarDate(endIso);
  while (cursor.getTime() <= end.getTime()) {
    dates.push(formatCalendarDate(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

export function getMonthPeriodBounds(year: number, month: number): {
  periodStart: string;
  periodEnd: string;
  calendarDaysInMonth: number;
} {
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0));
  return {
    periodStart: formatCalendarDate(start),
    periodEnd: formatCalendarDate(end),
    calendarDaysInMonth: end.getUTCDate(),
  };
}

function parseSafeDecimal(raw: string | undefined | null, fallback = "0"): Decimal | null {
  const value = raw === undefined || raw === null || raw.trim() === "" ? fallback : raw.trim();
  try {
    const dec = new Decimal(value);
    if (!dec.isFinite()) return null;
    return dec;
  } catch {
    return null;
  }
}

/**
 * Pure, side-effect-free salary calculation engine.
 * All authoritative arithmetic uses Decimal.js (never JS floating-point).
 */
export function calculateEmployeeMonthlySalary(
  employee: EmployeePayrollInput,
  period: PeriodInput,
  policy: SalaryPolicyInput
): EmployeePayrollCalculationResult {
  const issues: ValidationIssue[] = [];
  const steps: CalculationStep[] = [];
  const roundingConst = toDecimalRoundingMode(policy.roundingMode);
  const roundAtLine = policy.roundingStage === "LINE_ITEM";

  const formatMoney = (d: Decimal) => roundMoney(d, policy.roundingMode).toFixed(2);
  const maybeRoundLine = (d: Decimal) =>
    roundAtLine ? roundMoney(d, policy.roundingMode) : d;

  const allPeriodDates = enumerateCalendarDates(period.periodStart, period.periodEnd);
  const calendarDaysInMonth = allPeriodDates.length;

  const attendanceByDate = new Map(
    employee.attendanceRecords.map((r) => [r.attendanceDate, r.status])
  );

  // Full-month baseline schedule count (used for SCHEDULED_WORKING_DAYS divisor/proration)
  let fullMonthScheduledDays = 0;
  let employedDays = 0;
  let employedScheduledDays = 0;
  let presentDays = 0;
  let absentDays = 0;
  let weeklyOffDays = 0;
  let paidLeaveDays = 0;
  let unpaidLeaveDays = 0;
  let publicHolidayDays = 0;
  let halfDayCount = 0;
  const unmarkedDates: string[] = [];

  for (const isoDate of allPeriodDates) {
    // Full-month schedule ignores joining/leaving date
    const fullSchedule = resolveDaySchedule({
      isoDate,
      joiningDate: period.periodStart,
      leavingDate: period.periodEnd,
      companyConfig: policy.weeklyOffConfiguration,
      employeeOverride: employee.weeklyOffOverride,
      holidayDates: period.holidayDates,
    });
    if (fullSchedule === "WORKING_DAY") {
      fullMonthScheduledDays++;
    }

    // Actual employee schedule checks employment bounds
    const schedule = resolveDaySchedule({
      isoDate,
      joiningDate: employee.joiningDate,
      leavingDate: employee.leavingDate,
      companyConfig: policy.weeklyOffConfiguration,
      employeeOverride: employee.weeklyOffOverride,
      holidayDates: period.holidayDates,
    });

    if (schedule === "NOT_EMPLOYED") {
      continue;
    }

    employedDays++;
    if (schedule === "WORKING_DAY") {
      employedScheduledDays++;
    }

    const markedStatus = attendanceByDate.get(isoDate);
    if (!markedStatus) {
      unmarkedDates.push(isoDate);
      continue;
    }

    switch (markedStatus) {
      case "PRESENT":
        presentDays++;
        break;
      case "ABSENT":
        absentDays++;
        break;
      case "WEEKLY_OFF":
        // Weekly OFF is paid — NEVER deducted
        weeklyOffDays++;
        break;
      case "PAID_LEAVE":
        paidLeaveDays++;
        break;
      case "UNPAID_LEAVE":
        unpaidLeaveDays++;
        break;
      case "PUBLIC_HOLIDAY":
        publicHolidayDays++;
        break;
      case "HALF_DAY":
        if (!policy.enableHalfDay) {
          issues.push({
            code: "HALF_DAY_DISABLED",
            severity: "BLOCKER",
            message: `Half-day attendance recorded on ${isoDate}, but Half Day is disabled in Company Settings.`,
            dates: [isoDate],
          });
        }
        halfDayCount++;
        break;
    }
  }

  if (policy.weeklyOffConfiguration.mode === "UNCONFIGURED") {
    issues.push({
      code: "UNCONFIGURED_WEEKLY_OFF",
      severity: "WARNING",
      message:
        "Company weekly OFF schedule is not yet configured in Settings. Verify scheduled OFF days manually.",
    });
  }

  if (unmarkedDates.length > 0) {
    issues.push({
      code: "UNMARKED_ATTENDANCE",
      severity: "BLOCKER",
      message: `${unmarkedDates.length} required attendance day(s) are unmarked. Unmarked days are never auto-converted to Absent and block payroll finalization.`,
      dates: unmarkedDates,
    });
  }

  // Employment bounds flags
  const isMidMonthJoin = employee.joiningDate > period.periodStart;
  const isMidMonthLeave =
    employee.leavingDate !== null && employee.leavingDate < period.periodEnd;

  // Locate salary histories overlapping employed window
  const effStart = isMidMonthJoin ? employee.joiningDate : period.periodStart;
  const effEnd =
    isMidMonthLeave && employee.leavingDate ? employee.leavingDate : period.periodEnd;

  const overlappingSalaries = employee.salaryHistories
    .filter((s) => {
      const sEnd = s.effectiveTo ?? "9999-12-31";
      return s.effectiveFrom <= effEnd && sEnd >= effStart;
    })
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));

  let activeSalarySlice: SalaryHistorySlice | null = null;
  let basicSalary = new Decimal(0);

  if (employedDays > 0 && overlappingSalaries.length === 0) {
    issues.push({
      code: "MISSING_SALARY",
      severity: "BLOCKER",
      message: `No effective basic monthly salary found covering ${effStart} to ${effEnd}.`,
    });
  } else if (overlappingSalaries.length > 0) {
    if (overlappingSalaries.length > 1) {
      issues.push({
        code: "MULTIPLE_SALARY_RATES",
        severity: "WARNING",
        message: `${overlappingSalaries.length} salary records overlap ${effStart} to ${effEnd}. Using the latest effective record for this period; verify manually.`,
      });
    }
    activeSalarySlice = overlappingSalaries[overlappingSalaries.length - 1] ?? null;
    const parsedSalary = parseSafeDecimal(activeSalarySlice?.basicMonthlySalary);
    if (!parsedSalary || parsedSalary.lte(0)) {
      issues.push({
        code: "INVALID_SALARY",
        severity: "BLOCKER",
        message: `Basic monthly salary "${activeSalarySlice?.basicMonthlySalary ?? ""}" must be a positive number.`,
      });
    } else {
      basicSalary = parsedSalary;
    }
  }

  // Resolve salary divisor
  let divisorDecimal = new Decimal(0);
  if (policy.salaryDivisorMethod === "FIXED_30") {
    divisorDecimal = new Decimal(30);
  } else if (policy.salaryDivisorMethod === "ACTUAL_CALENDAR_DAYS") {
    divisorDecimal = new Decimal(calendarDaysInMonth);
  } else if (policy.salaryDivisorMethod === "SCHEDULED_WORKING_DAYS") {
    divisorDecimal = new Decimal(fullMonthScheduledDays);
  } else if (policy.salaryDivisorMethod === "CUSTOM") {
    const parsedCustom = parseSafeDecimal(policy.customSalaryDivisor);
    if (parsedCustom && parsedCustom.gt(0)) {
      divisorDecimal = parsedCustom;
    }
  }

  if (divisorDecimal.lte(0)) {
    issues.push({
      code: "INVALID_DIVISOR",
      severity: "BLOCKER",
      message: `Salary divisor (${policy.salaryDivisorMethod}) resolved to ${divisorDecimal.toString()}, which must be greater than 0.`,
    });
  }

  // Daily rate (full precision carried during calculation; snapshot rounded to 6 decimals)
  const dailyRate =
    divisorDecimal.gt(0) && basicSalary.gt(0)
      ? basicSalary.div(divisorDecimal)
      : new Decimal(0);

  steps.push({
    label: "Daily Rate",
    formula: `${basicSalary.toFixed(2)} / ${divisorDecimal.toString()} (${policy.salaryDivisorMethod})`,
    result: `${policy.currency} ${dailyRate.toDecimalPlaces(6, roundingConst).toString()}`,
  });

  // Mid-month joining/leaving proration
  let prorationFactor = new Decimal(1);
  let proratedBasic = basicSalary;

  if (employedDays === 0) {
    prorationFactor = new Decimal(0);
    proratedBasic = new Decimal(0);
    steps.push({
      label: "Employment Proration",
      formula: "0 employed days in period",
      result: `${policy.currency} 0.00`,
    });
  } else if (
    (isMidMonthJoin || isMidMonthLeave) &&
    policy.prorationPolicy !== "NONE"
  ) {
    if (policy.prorationPolicy === "BY_CALENDAR_DAYS") {
      prorationFactor = new Decimal(employedDays).div(calendarDaysInMonth);
      proratedBasic = maybeRoundLine(basicSalary.mul(prorationFactor));
      steps.push({
        label: "Mid-Month Proration (Calendar Days)",
        formula: `${basicSalary.toFixed(2)} × (${employedDays} / ${calendarDaysInMonth})`,
        result: `${policy.currency} ${formatMoney(proratedBasic)}`,
      });
    } else if (policy.prorationPolicy === "BY_SCHEDULED_DAYS") {
      prorationFactor =
        fullMonthScheduledDays > 0
          ? new Decimal(employedScheduledDays).div(fullMonthScheduledDays)
          : new Decimal(1);
      proratedBasic = maybeRoundLine(basicSalary.mul(prorationFactor));
      steps.push({
        label: "Mid-Month Proration (Scheduled Working Days)",
        formula: `${basicSalary.toFixed(2)} × (${employedScheduledDays} / ${fullMonthScheduledDays})`,
        result: `${policy.currency} ${formatMoney(proratedBasic)}`,
      });
    } else if (policy.prorationPolicy === "BY_DIVISOR_DAYS") {
      const proratedByDaily = Decimal.min(
        basicSalary,
        dailyRate.mul(employedDays)
      );
      prorationFactor = basicSalary.gt(0)
        ? proratedByDaily.div(basicSalary)
        : new Decimal(0);
      proratedBasic = maybeRoundLine(proratedByDaily);
      steps.push({
        label: "Mid-Month Proration (Divisor Daily Rate)",
        formula: `min(${basicSalary.toFixed(2)}, ${dailyRate.toDecimalPlaces(4, roundingConst).toString()} × ${employedDays} employed days)`,
        result: `${policy.currency} ${formatMoney(proratedBasic)}`,
      });
    }
  } else {
    steps.push({
      label: "Basic Salary for Period",
      formula: "Full month active employment",
      result: `${policy.currency} ${formatMoney(proratedBasic)}`,
    });
  }

  // Half-day absence equivalent weight
  const halfDayWeightParsed = parseSafeDecimal(policy.halfDayAbsenceWeight, "0.50");
  const halfDayWeight =
    halfDayWeightParsed && halfDayWeightParsed.gte(0) && halfDayWeightParsed.lte(1)
      ? halfDayWeightParsed
      : new Decimal("0.50");
  const halfDayEquivalent = halfDayWeight.mul(halfDayCount);

  // Public holidays & weekly OFF days are NEVER deducted under paid policies.
  // Absent days + Unpaid Leave + Half-day equivalent compose unpaidAbsenceEquivalentDays.
  const unpaidAbsenceEquivalentDays = new Decimal(absentDays)
    .add(unpaidLeaveDays)
    .add(halfDayEquivalent);

  const rawAbsenceDeduction = dailyRate.mul(unpaidAbsenceEquivalentDays);
  const absenceDeduction = maybeRoundLine(rawAbsenceDeduction);

  steps.push({
    label: "Absence Deduction",
    formula: `${dailyRate.toDecimalPlaces(4, roundingConst).toString()} × (${absentDays} absent + ${unpaidLeaveDays} unpaid leave + ${halfDayEquivalent.toFixed(2)} half-day eq.)`,
    result: `${policy.currency} ${formatMoney(absenceDeduction)}`,
  });

  if (weeklyOffDays > 0) {
    steps.push({
      label: "Paid Weekly OFF Days",
      formula: `${weeklyOffDays} day(s) — protected (no deduction)`,
      result: `${policy.currency} 0.00 deducted`,
    });
  }

  const basicSalaryPayable = maybeRoundLine(proratedBasic.sub(absenceDeduction));
  steps.push({
    label: "Basic Salary Payable",
    formula: `${formatMoney(proratedBasic)} − ${formatMoney(absenceDeduction)}`,
    result: `${policy.currency} ${formatMoney(basicSalaryPayable)}`,
  });

  // Overtime aggregation: ONLY APPROVED entries enter payroll
  let overtimeMinutes = 0;
  let overtimeAmount = new Decimal(0);
  let pendingOvertimeCount = 0;
  const approvedOvertimeItems: CalculationBreakdown["approvedOvertimeItems"] = [];

  for (const ot of employee.overtimeEntries) {
    if (ot.overtimeDate < period.periodStart || ot.overtimeDate > period.periodEnd) {
      continue;
    }
    if (ot.status === "PENDING") {
      pendingOvertimeCount++;
      continue;
    }
    if (ot.status !== "APPROVED") {
      continue;
    }

    const amt = parseSafeDecimal(ot.amount);
    if (!amt || amt.isNegative() || !Number.isInteger(ot.durationMinutes) || ot.durationMinutes <= 0) {
      issues.push({
        code: "INVALID_OVERTIME",
        severity: "BLOCKER",
        message: `Overtime entry on ${ot.overtimeDate} has invalid amount ("${ot.amount}") or minutes (${ot.durationMinutes}).`,
        dates: [ot.overtimeDate],
      });
      continue;
    }

    overtimeMinutes += ot.durationMinutes;
    overtimeAmount = overtimeAmount.add(amt);
    approvedOvertimeItems.push({
      id: ot.id,
      date: ot.overtimeDate,
      category: ot.category,
      durationMinutes: ot.durationMinutes,
      method: ot.method,
      fixedHourlyRate: ot.fixedHourlyRate,
      amount: roundMoney(amt, policy.roundingMode).toFixed(2),
    });
  }

  if (pendingOvertimeCount > 0) {
    issues.push({
      code: "PENDING_OVERTIME",
      severity: "WARNING",
      message: `${pendingOvertimeCount} overtime entry(s) are still PENDING approval and excluded from this payroll calculation.`,
    });
  }

  overtimeAmount = maybeRoundLine(overtimeAmount);
  steps.push({
    label: "Approved Overtime",
    formula: `${approvedOvertimeItems.length} approved entry(s), ${overtimeMinutes} total minute(s)`,
    result: `${policy.currency} ${formatMoney(overtimeAmount)}`,
  });

  // Optional additional earnings / other deductions
  const otherEarningsRaw = parseSafeDecimal(employee.otherEarnings, "0");
  const otherDeductionsRaw = parseSafeDecimal(employee.otherDeductions, "0");
  const otherEarnings =
    otherEarningsRaw && otherEarningsRaw.gte(0)
      ? maybeRoundLine(otherEarningsRaw)
      : new Decimal(0);
  const otherDeductions =
    otherDeductionsRaw && otherDeductionsRaw.gte(0)
      ? maybeRoundLine(otherDeductionsRaw)
      : new Decimal(0);

  if (otherEarnings.gt(0)) {
    steps.push({
      label: "Additional Earnings",
      formula: "Approved additional earnings",
      result: `${policy.currency} ${formatMoney(otherEarnings)}`,
    });
  }
  if (otherDeductions.gt(0)) {
    steps.push({
      label: "Other Deductions",
      formula: "Approved other deductions",
      result: `${policy.currency} ${formatMoney(otherDeductions)}`,
    });
  }

  // Final Net Salary
  const netRaw = basicSalaryPayable
    .add(overtimeAmount)
    .add(otherEarnings)
    .sub(otherDeductions);
  const finalNet = roundMoney(netRaw, policy.roundingMode);

  steps.push({
    label: "Final Net Salary",
    formula: `${formatMoney(basicSalaryPayable)} + ${formatMoney(overtimeAmount)}${otherEarnings.gt(0) ? ` + ${formatMoney(otherEarnings)}` : ""}${otherDeductions.gt(0) ? ` − ${formatMoney(otherDeductions)}` : ""}`,
    result: `${policy.currency} ${finalNet.toFixed(2)}`,
  });

  if (finalNet.isNegative()) {
    issues.push({
      code: "NEGATIVE_NET_SALARY",
      severity: "WARNING",
      message: `Computed net salary is negative (${policy.currency} ${finalNet.toFixed(2)}). Review absences and deductions before approving.`,
    });
  }

  const blockers = issues.filter((i) => i.severity === "BLOCKER");
  const warnings = issues.filter((i) => i.severity === "WARNING");

  const finalAbsenceDeductionStr = roundMoney(
    absenceDeduction,
    policy.roundingMode
  ).toFixed(2);
  const finalOtStr = roundMoney(overtimeAmount, policy.roundingMode).toFixed(2);
  const finalOtherEarningsStr = roundMoney(
    otherEarnings,
    policy.roundingMode
  ).toFixed(2);
  const finalOtherDeductionsStr = roundMoney(
    otherDeductions,
    policy.roundingMode
  ).toFixed(2);
  const finalProratedBasicStr = roundMoney(
    proratedBasic,
    policy.roundingMode
  ).toFixed(2);
  const finalBasicPayableStr = roundMoney(
    basicSalaryPayable,
    policy.roundingMode
  ).toFixed(2);

  const breakdown: CalculationBreakdown = {
    currency: policy.currency,
    periodStart: period.periodStart,
    periodEnd: period.periodEnd,
    calendarDaysInMonth,
    employedDays,
    isMidMonthJoin,
    isMidMonthLeave,
    salaryHistoryId: activeSalarySlice?.id ?? null,
    salaryEffectiveFrom: activeSalarySlice?.effectiveFrom ?? null,
    salaryEffectiveTo: activeSalarySlice?.effectiveTo ?? null,
    basicMonthlySalary: roundMoney(basicSalary, policy.roundingMode).toFixed(2),
    divisorMethod: policy.salaryDivisorMethod,
    divisorValue: divisorDecimal.toFixed(4),
    dailyRate: dailyRate.toDecimalPlaces(6, roundingConst).toFixed(6),
    prorationPolicy: policy.prorationPolicy,
    prorationFactor: prorationFactor.toDecimalPlaces(6, roundingConst).toFixed(6),
    proratedBasicSalary: finalProratedBasicStr,
    scheduledWorkingDays: employedScheduledDays,
    presentDays,
    weeklyOffDays,
    paidLeaveDays,
    unpaidLeaveDays,
    publicHolidayDays,
    absentDays,
    halfDayCount,
    halfDayWeight: halfDayWeight.toFixed(2),
    halfDayEquivalent: halfDayEquivalent.toFixed(2),
    unpaidAbsenceEquivalentDays: unpaidAbsenceEquivalentDays.toFixed(2),
    unmarkedDays: unmarkedDates.length,
    unmarkedDates,
    absenceDeduction: finalAbsenceDeductionStr,
    basicSalaryPayable: finalBasicPayableStr,
    overtimeMinutes,
    overtimeAmount: finalOtStr,
    approvedOvertimeItems,
    pendingOvertimeCount,
    otherEarnings: finalOtherEarningsStr,
    otherDeductions: finalOtherDeductionsStr,
    roundingMode: policy.roundingMode,
    roundingStage: policy.roundingStage,
    netSalary: finalNet.toFixed(2),
    steps,
    issues,
  };

  return {
    employeeId: employee.employeeId,
    employeeCode: employee.employeeCode,
    fullName: employee.fullName,
    salaryHistoryId: activeSalarySlice?.id ?? null,
    canFinalize: blockers.length === 0,
    basicSalarySnapshot: breakdown.basicMonthlySalary,
    divisorSnapshot: breakdown.divisorValue,
    dailyRateSnapshot: breakdown.dailyRate,
    scheduledDays: employedScheduledDays,
    presentDays,
    weeklyOffDays,
    paidLeaveDays,
    unpaidLeaveDays,
    publicHolidayDays,
    absentDays,
    halfDayCount,
    halfDayEquivalent: breakdown.halfDayEquivalent,
    prorationFactor: breakdown.prorationFactor,
    absenceDeduction: finalAbsenceDeductionStr,
    overtimeMinutes,
    overtimeAmount: finalOtStr,
    otherEarnings: finalOtherEarningsStr,
    otherDeductions: finalOtherDeductionsStr,
    netSalary: finalNet.toFixed(2),
    unmarkedDays: unmarkedDates.length,
    blockers,
    warnings,
    breakdown,
  };
}

