import Decimal from "decimal.js";
import { prisma } from "@/lib/db/prisma";
import {
  formatCalendarDate,
  parseCalendarDate,
} from "@/lib/dates/qatar";
import { parseWeeklyOffConfig } from "@/lib/calendar/weekly-off";
import { writeAuditLog } from "@/lib/audit/audit-log";
import { ServiceError } from "@/services/employee.service";
import {
  calculateEmployeeMonthlySalary,
  getMonthPeriodBounds,
  type CalculationBreakdown,
  type SalaryPolicyInput,
} from "@/services/payroll-calculation.service";
import type { OvertimeRuleSnapshot } from "@/services/overtime.service";
import type { PayrollStatus, Prisma } from "@/generated/prisma/client";

export interface PayrollValidationSummary {
  employeeCount: number;
  blockerCount: number;
  warningCount: number;
  unmarkedTotalDays: number;
  pendingOvertimeTotal: number;
  employeesWithBlockers: Array<{
    employeeId: string;
    employeeCode: string;
    fullName: string;
    messages: string[];
  }>;
  employeesWithWarnings: Array<{
    employeeId: string;
    employeeCode: string;
    fullName: string;
    messages: string[];
  }>;
}

export interface PayrollItemView {
  id: string;
  employeeId: string;
  employeeCode: string;
  fullName: string;
  department: string | null;
  designation: string | null;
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
  calculationBreakdown: CalculationBreakdown;
}

export interface PayrollPeriodView {
  id: string | null;
  year: number;
  month: number;
  periodStart: string;
  periodEnd: string;
  status: PayrollStatus | "NOT_GENERATED";
  policySnapshot: SalaryPolicyInput | null;
  validationSummary: PayrollValidationSummary | null;
  approvedBy: string | null;
  approvedAt: string | null;
  lockedBy: string | null;
  lockedAt: string | null;
  updatedAt: string | null;
  totals: {
    employeeCount: number;
    basicSalaryTotal: string;
    absenceDeductionTotal: string;
    overtimeMinutesTotal: number;
    overtimeAmountTotal: string;
    otherEarningsTotal: string;
    otherDeductionsTotal: string;
    netSalaryTotal: string;
  };
  items: PayrollItemView[];
}

export async function getPayrollPeriodView(
  year: number,
  month: number
): Promise<PayrollPeriodView> {
  const bounds = getMonthPeriodBounds(year, month);
  const period = await prisma.payrollPeriod.findUnique({
    where: { year_month: { year, month } },
    include: {
      approvedBy: { select: { username: true, fullName: true } },
      lockedBy: { select: { username: true, fullName: true } },
      items: {
        include: {
          employee: {
            select: {
              employeeCode: true,
              fullName: true,
              department: true,
              designation: true,
            },
          },
        },
        orderBy: { employee: { employeeCode: "asc" } },
      },
    },
  });

  if (!period) {
    return {
      id: null,
      year,
      month,
      periodStart: bounds.periodStart,
      periodEnd: bounds.periodEnd,
      status: "NOT_GENERATED",
      policySnapshot: null,
      validationSummary: null,
      approvedBy: null,
      approvedAt: null,
      lockedBy: null,
      lockedAt: null,
      updatedAt: null,
      totals: {
        employeeCount: 0,
        basicSalaryTotal: "0.00",
        absenceDeductionTotal: "0.00",
        overtimeMinutesTotal: 0,
        overtimeAmountTotal: "0.00",
        otherEarningsTotal: "0.00",
        otherDeductionsTotal: "0.00",
        netSalaryTotal: "0.00",
      },
      items: [],
    };
  }

  let basicTotal = new Decimal(0);
  let deductionTotal = new Decimal(0);
  let otMinTotal = 0;
  let otAmtTotal = new Decimal(0);
  let otherEarnTotal = new Decimal(0);
  let otherDedTotal = new Decimal(0);
  let netTotal = new Decimal(0);

  const items: PayrollItemView[] = period.items.map((item) => {
    basicTotal = basicTotal.add(item.basicSalarySnapshot.toString());
    deductionTotal = deductionTotal.add(item.absenceDeduction.toString());
    otMinTotal += item.overtimeMinutes;
    otAmtTotal = otAmtTotal.add(item.overtimeAmount.toString());
    otherEarnTotal = otherEarnTotal.add(item.otherEarnings.toString());
    otherDedTotal = otherDedTotal.add(item.otherDeductions.toString());
    netTotal = netTotal.add(item.netSalary.toString());

    return {
      id: item.id,
      employeeId: item.employeeId,
      employeeCode: item.employee.employeeCode,
      fullName: item.employee.fullName,
      department: item.employee.department,
      designation: item.employee.designation,
      basicSalarySnapshot: item.basicSalarySnapshot.toFixed(2),
      divisorSnapshot: item.divisorSnapshot.toFixed(4),
      dailyRateSnapshot: item.dailyRateSnapshot.toFixed(6),
      scheduledDays: item.scheduledDays,
      presentDays: item.presentDays,
      weeklyOffDays: item.weeklyOffDays,
      paidLeaveDays: item.paidLeaveDays,
      unpaidLeaveDays: item.unpaidLeaveDays,
      publicHolidayDays: item.publicHolidayDays,
      absentDays: item.absentDays,
      halfDayCount: item.halfDayCount,
      halfDayEquivalent: item.halfDayEquivalent.toFixed(2),
      prorationFactor: item.prorationFactor.toFixed(6),
      absenceDeduction: item.absenceDeduction.toFixed(2),
      overtimeMinutes: item.overtimeMinutes,
      overtimeAmount: item.overtimeAmount.toFixed(2),
      otherEarnings: item.otherEarnings.toFixed(2),
      otherDeductions: item.otherDeductions.toFixed(2),
      netSalary: item.netSalary.toFixed(2),
      calculationBreakdown:
        item.calculationBreakdown as unknown as CalculationBreakdown,
    };
  });

  return {
    id: period.id,
    year: period.year,
    month: period.month,
    periodStart: formatCalendarDate(period.periodStart),
    periodEnd: formatCalendarDate(period.periodEnd),
    status: period.status,
    policySnapshot: period.policySnapshot as unknown as SalaryPolicyInput | null,
    validationSummary:
      period.validationSummary as unknown as PayrollValidationSummary | null,
    approvedBy: period.approvedBy
      ? period.approvedBy.fullName || period.approvedBy.username
      : null,
    approvedAt: period.approvedAt ? period.approvedAt.toISOString() : null,
    lockedBy: period.lockedBy
      ? period.lockedBy.fullName || period.lockedBy.username
      : null,
    lockedAt: period.lockedAt ? period.lockedAt.toISOString() : null,
    updatedAt: period.updatedAt.toISOString(),
    totals: {
      employeeCount: items.length,
      basicSalaryTotal: basicTotal.toFixed(2),
      absenceDeductionTotal: deductionTotal.toFixed(2),
      overtimeMinutesTotal: otMinTotal,
      overtimeAmountTotal: otAmtTotal.toFixed(2),
      otherEarningsTotal: otherEarnTotal.toFixed(2),
      otherDeductionsTotal: otherDedTotal.toFixed(2),
      netSalaryTotal: netTotal.toFixed(2),
    },
    items,
  };
}

export async function generateOrRefreshPayrollPreview(
  year: number,
  month: number,
  actorUserId: string
): Promise<PayrollPeriodView> {
  const bounds = getMonthPeriodBounds(year, month);
  const startDate = parseCalendarDate(bounds.periodStart);
  const endDate = parseCalendarDate(bounds.periodEnd);

  const existingPeriod = await prisma.payrollPeriod.findUnique({
    where: { year_month: { year, month } },
    select: { id: true, status: true },
  });

  if (existingPeriod?.status === "LOCKED") {
    throw new ServiceError(
      `Payroll for ${year}-${String(month).padStart(2, "0")} is LOCKED and cannot be regenerated. Reopen it with a reason first.`,
      409
    );
  }

  // Batched reads (light on Prisma Postgres opsBudget)
  const [settings, holidays, employees, attendanceRecords, overtimeEntries] =
    await Promise.all([
      prisma.companySettings.findUnique({ where: { id: "default" } }),
      prisma.publicHoliday.findMany({
        where: { holidayDate: { gte: startDate, lte: endDate } },
        select: { holidayDate: true },
      }),
      prisma.employee.findMany({
        where: {
          joiningDate: { lte: endDate },
          OR: [{ leavingDate: null }, { leavingDate: { gte: startDate } }],
        },
        include: {
          salaryHistories: { orderBy: { effectiveFrom: "asc" } },
        },
        orderBy: { employeeCode: "asc" },
      }),
      prisma.attendanceRecord.findMany({
        where: { attendanceDate: { gte: startDate, lte: endDate } },
        select: { employeeId: true, attendanceDate: true, status: true },
      }),
      prisma.overtimeEntry.findMany({
        where: { overtimeDate: { gte: startDate, lte: endDate } },
        select: {
          id: true,
          employeeId: true,
          overtimeDate: true,
          durationMinutes: true,
          overtimeCategory: true,
          status: true,
          amount: true,
          appliedRuleSnapshot: true,
        },
      }),
    ]);

  const policy: SalaryPolicyInput = {
    currency: settings?.currency ?? "QAR",
    salaryDivisorMethod: settings?.salaryDivisorMethod ?? "FIXED_30",
    customSalaryDivisor: settings?.customSalaryDivisor
      ? settings.customSalaryDivisor.toFixed(2)
      : null,
    weeklyOffConfiguration: parseWeeklyOffConfig(
      settings?.weeklyOffConfiguration
    ),
    enableHalfDay: settings?.enableHalfDay ?? true,
    halfDayAbsenceWeight: settings?.halfDayAbsenceWeight
      ? settings.halfDayAbsenceWeight.toFixed(2)
      : "0.50",
    publicHolidayPolicy: settings?.publicHolidayPolicy ?? "PAID_NO_DEDUCTION",
    roundingMode: settings?.roundingMode ?? "HALF_UP",
    roundingStage: settings?.roundingStage ?? "LINE_ITEM",
    prorationPolicy: settings?.prorationPolicy ?? "BY_DIVISOR_DAYS",
  };

  const holidayDates = new Set(
    holidays.map((h) => formatCalendarDate(h.holidayDate))
  );

  // Group attendance and overtime by employee in memory (zero N+1 queries)
  const attByEmp = new Map<
    string,
    Array<{ attendanceDate: string; status: (typeof attendanceRecords)[number]["status"] }>
  >();
  for (const r of attendanceRecords) {
    const list = attByEmp.get(r.employeeId) ?? [];
    list.push({
      attendanceDate: formatCalendarDate(r.attendanceDate),
      status: r.status,
    });
    attByEmp.set(r.employeeId, list);
  }

  const otByEmp = new Map<
    string,
    Array<{
      id: string;
      overtimeDate: string;
      durationMinutes: number;
      category: (typeof overtimeEntries)[number]["overtimeCategory"];
      status: (typeof overtimeEntries)[number]["status"];
      amount: string;
      method: string;
      fixedHourlyRate: string | null;
    }>
  >();
  for (const o of overtimeEntries) {
    const snap = o.appliedRuleSnapshot as unknown as OvertimeRuleSnapshot;
    const list = otByEmp.get(o.employeeId) ?? [];
    list.push({
      id: o.id,
      overtimeDate: formatCalendarDate(o.overtimeDate),
      durationMinutes: o.durationMinutes,
      category: o.overtimeCategory,
      status: o.status,
      amount: o.amount.toFixed(2),
      method: snap?.method ?? "MANUAL_AMOUNT",
      fixedHourlyRate: snap?.fixedHourlyRate ?? null,
    });
    otByEmp.set(o.employeeId, list);
  }

  // Only include ACTIVE employees OR inactive/terminated ones who have attendance/OT this month
  const eligibleEmployees = employees.filter(
    (emp) =>
      emp.employmentStatus === "ACTIVE" ||
      attByEmp.has(emp.id) ||
      otByEmp.has(emp.id)
  );

  const periodInput = {
    year,
    month,
    periodStart: bounds.periodStart,
    periodEnd: bounds.periodEnd,
    holidayDates,
  };

  const results = eligibleEmployees.map((emp) =>
    calculateEmployeeMonthlySalary(
      {
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        fullName: emp.fullName,
        joiningDate: formatCalendarDate(emp.joiningDate),
        leavingDate: emp.leavingDate ? formatCalendarDate(emp.leavingDate) : null,
        weeklyOffOverride: emp.weeklyOffOverride,
        salaryHistories: emp.salaryHistories.map((s) => ({
          id: s.id,
          basicMonthlySalary: s.basicMonthlySalary.toFixed(2),
          effectiveFrom: formatCalendarDate(s.effectiveFrom),
          effectiveTo: s.effectiveTo ? formatCalendarDate(s.effectiveTo) : null,
        })),
        attendanceRecords: attByEmp.get(emp.id) ?? [],
        overtimeEntries: otByEmp.get(emp.id) ?? [],
      },
      periodInput,
      policy
    )
  );

  const validationSummary: PayrollValidationSummary = {
    employeeCount: results.length,
    blockerCount: results.reduce((sum, r) => sum + r.blockers.length, 0),
    warningCount: results.reduce((sum, r) => sum + r.warnings.length, 0),
    unmarkedTotalDays: results.reduce((sum, r) => sum + r.unmarkedDays, 0),
    pendingOvertimeTotal: results.reduce(
      (sum, r) => sum + r.breakdown.pendingOvertimeCount,
      0
    ),
    employeesWithBlockers: results
      .filter((r) => r.blockers.length > 0)
      .map((r) => ({
        employeeId: r.employeeId,
        employeeCode: r.employeeCode,
        fullName: r.fullName,
        messages: r.blockers.map((b) => b.message),
      })),
    employeesWithWarnings: results
      .filter((r) => r.warnings.length > 0)
      .map((r) => ({
        employeeId: r.employeeId,
        employeeCode: r.employeeCode,
        fullName: r.fullName,
        messages: r.warnings.map((w) => w.message),
      })),
  };

  const nextStatus: PayrollStatus =
    results.length === 0 || validationSummary.blockerCount > 0
      ? "NEEDS_ATTENTION"
      : "READY_FOR_REVIEW";

  const periodRecord = await prisma.$transaction(async (tx) => {
    const period = await tx.payrollPeriod.upsert({
      where: { year_month: { year, month } },
      create: {
        year,
        month,
        periodStart: startDate,
        periodEnd: endDate,
        status: nextStatus,
        policySnapshot: policy as unknown as Prisma.InputJsonValue,
        validationSummary: validationSummary as unknown as Prisma.InputJsonValue,
        createdById: actorUserId,
      },
      update: {
        status: nextStatus,
        policySnapshot: policy as unknown as Prisma.InputJsonValue,
        validationSummary: validationSummary as unknown as Prisma.InputJsonValue,
        approvedById: null,
        approvedAt: null,
      },
    });

    await tx.payrollItem.deleteMany({ where: { payrollPeriodId: period.id } });

    if (results.length > 0) {
      await tx.payrollItem.createMany({
        data: results.map((r) => ({
          payrollPeriodId: period.id,
          employeeId: r.employeeId,
          salaryHistoryId: r.salaryHistoryId,
          basicSalarySnapshot: r.basicSalarySnapshot,
          divisorSnapshot: r.divisorSnapshot,
          dailyRateSnapshot: r.dailyRateSnapshot,
          scheduledDays: r.scheduledDays,
          presentDays: r.presentDays,
          weeklyOffDays: r.weeklyOffDays,
          paidLeaveDays: r.paidLeaveDays,
          unpaidLeaveDays: r.unpaidLeaveDays,
          publicHolidayDays: r.publicHolidayDays,
          absentDays: r.absentDays,
          halfDayCount: r.halfDayCount,
          halfDayEquivalent: r.halfDayEquivalent,
          prorationFactor: r.prorationFactor,
          absenceDeduction: r.absenceDeduction,
          overtimeMinutes: r.overtimeMinutes,
          overtimeAmount: r.overtimeAmount,
          otherEarnings: r.otherEarnings,
          otherDeductions: r.otherDeductions,
          netSalary: r.netSalary,
          calculationBreakdown:
            r.breakdown as unknown as Prisma.InputJsonValue,
        })),
      });
    }

    return period;
  });

  await writeAuditLog({
    actorUserId,
    action: "PAYROLL_PREVIEW_GENERATED",
    entityType: "PayrollPeriod",
    entityId: periodRecord.id,
    afterData: {
      year,
      month,
      status: nextStatus,
      employeeCount: results.length,
      blockerCount: validationSummary.blockerCount,
      warningCount: validationSummary.warningCount,
    },
  });

  return getPayrollPeriodView(year, month);
}

export async function approvePayrollPeriod(
  periodId: string,
  actorUserId: string
) {
  const period = await prisma.payrollPeriod.findUnique({
    where: { id: periodId },
    include: { _count: { select: { items: true } } },
  });
  if (!period) throw new ServiceError("Payroll period not found", 404);
  if (period.status === "LOCKED") {
    throw new ServiceError("Payroll period is already locked.", 409);
  }
  if (period.status === "APPROVED") {
    throw new ServiceError("Payroll period is already approved.", 409);
  }
  if (period._count.items === 0) {
    throw new ServiceError("Cannot approve an empty payroll period.", 400);
  }

  const summary =
    period.validationSummary as unknown as PayrollValidationSummary | null;
  if (!summary || summary.blockerCount > 0) {
    throw new ServiceError(
      `Payroll cannot be approved while ${summary?.blockerCount ?? "unresolved"} validation blocker(s) remain (e.g., unmarked attendance or missing salary).`,
      409
    );
  }

  const updated = await prisma.payrollPeriod.update({
    where: { id: periodId },
    data: {
      status: "APPROVED",
      approvedById: actorUserId,
      approvedAt: new Date(),
    },
  });

  await writeAuditLog({
    actorUserId,
    action: "PAYROLL_APPROVED",
    entityType: "PayrollPeriod",
    entityId: periodId,
    beforeData: { status: period.status },
    afterData: { status: updated.status, year: period.year, month: period.month },
  });

  return getPayrollPeriodView(period.year, period.month);
}

export async function lockPayrollPeriod(
  periodId: string,
  actorUserId: string
) {
  const period = await prisma.payrollPeriod.findUnique({ where: { id: periodId } });
  if (!period) throw new ServiceError("Payroll period not found", 404);
  if (period.status === "LOCKED") {
    throw new ServiceError("Payroll period is already locked.", 409);
  }
  if (period.status !== "APPROVED") {
    throw new ServiceError(
      "Payroll must be approved before locking.",
      409
    );
  }

  const updated = await prisma.payrollPeriod.update({
    where: { id: periodId },
    data: {
      status: "LOCKED",
      lockedById: actorUserId,
      lockedAt: new Date(),
    },
  });

  await writeAuditLog({
    actorUserId,
    action: "PAYROLL_LOCKED",
    entityType: "PayrollPeriod",
    entityId: periodId,
    beforeData: { status: period.status },
    afterData: { status: updated.status, year: period.year, month: period.month },
  });

  return getPayrollPeriodView(period.year, period.month);
}

export async function reopenPayrollPeriod(
  periodId: string,
  reason: string,
  actorUserId: string
) {
  const cleanReason = reason.trim();
  if (cleanReason.length < 5) {
    throw new ServiceError(
      "A clear reason (at least 5 characters) is required to reopen payroll.",
      400
    );
  }

  const period = await prisma.payrollPeriod.findUnique({ where: { id: periodId } });
  if (!period) throw new ServiceError("Payroll period not found", 404);
  if (period.status !== "LOCKED" && period.status !== "APPROVED") {
    throw new ServiceError("Only approved or locked payroll periods can be reopened.", 409);
  }

  const updated = await prisma.payrollPeriod.update({
    where: { id: periodId },
    data: {
      status: "DRAFT",
      lockedById: null,
      lockedAt: null,
      approvedById: null,
      approvedAt: null,
    },
  });

  await writeAuditLog({
    actorUserId,
    action: "PAYROLL_REOPENED",
    entityType: "PayrollPeriod",
    entityId: periodId,
    beforeData: { status: period.status },
    afterData: { status: updated.status, year: period.year, month: period.month },
    reason: cleanReason,
  });

  return getPayrollPeriodView(period.year, period.month);
}

