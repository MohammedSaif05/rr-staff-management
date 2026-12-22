import Decimal from "decimal.js";
import { prisma } from "@/lib/db/prisma";
import {
  formatCalendarDate,
  getTodayInQatar,
  parseCalendarDate,
} from "@/lib/dates/qatar";
import {
  calculateFixedHourlyOvertime,
  roundMoney,
} from "@/lib/money/decimal";
import { writeAuditLog } from "@/lib/audit/audit-log";
import { ServiceError } from "@/services/employee.service";
import { assertPayrollMonthNotLocked } from "@/services/attendance.service";
import type {
  OvertimeCategory,
  OvertimeStatus,
  Prisma,
} from "@/generated/prisma/client";

export interface OvertimeRuleSnapshot {
  ruleId: string | null;
  category: OvertimeCategory;
  method: "FIXED_HOURLY" | "MANUAL_AMOUNT";
  fixedHourlyRate: string | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  roundingIncrementMinutes: number;
  roundingMode: string;
  rawMinutes: number;
  roundedMinutes: number;
  calculatedAmount: string | null;
  finalAmount: string;
}

export interface OvertimeEntryView {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  department: string | null;
  overtimeDate: string;
  durationMinutes: number;
  overtimeCategory: OvertimeCategory;
  appliedRuleSnapshot: OvertimeRuleSnapshot;
  calculatedAmount: string | null;
  amount: string;
  status: OvertimeStatus;
  notes: string | null;
  createdBy: string;
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
}

export async function findActiveOvertimeRule(
  employeeId: string,
  category: OvertimeCategory,
  isoDate: string
) {
  const target = parseCalendarDate(isoDate);
  return prisma.employeeOvertimeRule.findFirst({
    where: {
      employeeId,
      category,
      effectiveFrom: { lte: target },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: target } }],
    },
    orderBy: { effectiveFrom: "desc" },
  });
}

export async function previewOvertimeCalculation(params: {
  employeeId: string;
  overtimeDate: string;
  durationMinutes: number;
  category: OvertimeCategory;
}) {
  const [settings, rule] = await Promise.all([
    prisma.companySettings.findUnique({ where: { id: "default" } }),
    findActiveOvertimeRule(params.employeeId, params.category, params.overtimeDate),
  ]);

  const roundingIncrement = settings?.overtimeRoundingMinutes ?? 1;
  const roundingMode = settings?.roundingMode ?? "HALF_UP";

  if (!rule) {
    return {
      hasRule: false,
      rule: null,
      roundingIncrementMinutes: roundingIncrement,
      roundingMode,
      estimatedAmount: null,
      roundedMinutes: params.durationMinutes,
    };
  }

  if (rule.method === "FIXED_HOURLY" && rule.fixedHourlyRate) {
    const calc = calculateFixedHourlyOvertime({
      durationMinutes: params.durationMinutes,
      fixedHourlyRate: rule.fixedHourlyRate.toString(),
      roundingIncrementMinutes: roundingIncrement,
      roundingMode,
    });
    return {
      hasRule: true,
      rule: {
        id: rule.id,
        method: rule.method,
        fixedHourlyRate: rule.fixedHourlyRate.toString(),
        effectiveFrom: formatCalendarDate(rule.effectiveFrom),
        effectiveTo: rule.effectiveTo ? formatCalendarDate(rule.effectiveTo) : null,
      },
      roundingIncrementMinutes: roundingIncrement,
      roundingMode,
      roundedMinutes: calc.roundedMinutes,
      estimatedAmount: calc.amount.toFixed(2),
    };
  }

  if (rule.method === "MANUAL_AMOUNT") {
    return {
      hasRule: true,
      rule: {
        id: rule.id,
        method: rule.method,
        fixedHourlyRate: null,
        effectiveFrom: formatCalendarDate(rule.effectiveFrom),
        effectiveTo: rule.effectiveTo ? formatCalendarDate(rule.effectiveTo) : null,
      },
      roundingIncrementMinutes: roundingIncrement,
      roundingMode,
      roundedMinutes: params.durationMinutes,
      estimatedAmount: null,
    };
  }

  return {
    hasRule: true,
    rule: {
      id: rule.id,
      method: rule.method,
      fixedHourlyRate: null,
      effectiveFrom: formatCalendarDate(rule.effectiveFrom),
      effectiveTo: rule.effectiveTo ? formatCalendarDate(rule.effectiveTo) : null,
    },
    roundingIncrementMinutes: roundingIncrement,
    roundingMode,
    roundedMinutes: params.durationMinutes,
    estimatedAmount: null,
    unsupportedMethod: true,
  };
}

export async function listOvertimeEntries(query: {
  year?: number;
  month?: number;
  employeeId?: string;
  status?: "ALL" | OvertimeStatus;
  category?: "ALL" | OvertimeCategory;
}) {
  const todayIso = getTodayInQatar();
  const [yStr, mStr] = todayIso.split("-");
  const year = query.year ?? Number(yStr);
  const month = query.month ?? Number(mStr);

  const monthStart = new Date(Date.UTC(year, month - 1, 1));
  const monthEnd = new Date(Date.UTC(year, month, 0));

  const where: Prisma.OvertimeEntryWhereInput = {
    overtimeDate: { gte: monthStart, lte: monthEnd },
  };
  if (query.employeeId) where.employeeId = query.employeeId;
  if (query.status && query.status !== "ALL") where.status = query.status;
  if (query.category && query.category !== "ALL") {
    where.overtimeCategory = query.category;
  }

  const [entries, period, employees] = await Promise.all([
    prisma.overtimeEntry.findMany({
      where,
      orderBy: [{ overtimeDate: "desc" }, { createdAt: "desc" }],
      include: {
        employee: {
          select: {
            employeeCode: true,
            fullName: true,
            department: true,
          },
        },
        createdBy: { select: { username: true, fullName: true } },
        approvedBy: { select: { username: true, fullName: true } },
      },
    }),
    prisma.payrollPeriod.findUnique({
      where: { year_month: { year, month } },
      select: { status: true },
    }),
    prisma.employee.findMany({
      where: { employmentStatus: "ACTIVE" },
      orderBy: { employeeCode: "asc" },
      select: { id: true, employeeCode: true, fullName: true, department: true },
    }),
  ]);

  let pendingCount = 0;
  let pendingMinutes = 0;
  let pendingAmount = new Decimal(0);
  let approvedCount = 0;
  let approvedMinutes = 0;
  let approvedAmount = new Decimal(0);
  let rejectedCount = 0;

  const views: OvertimeEntryView[] = entries.map((e) => {
    const amt = new Decimal(e.amount.toString());
    if (e.status === "PENDING") {
      pendingCount++;
      pendingMinutes += e.durationMinutes;
      pendingAmount = pendingAmount.add(amt);
    } else if (e.status === "APPROVED") {
      approvedCount++;
      approvedMinutes += e.durationMinutes;
      approvedAmount = approvedAmount.add(amt);
    } else {
      rejectedCount++;
    }

    return {
      id: e.id,
      employeeId: e.employeeId,
      employeeCode: e.employee.employeeCode,
      employeeName: e.employee.fullName,
      department: e.employee.department,
      overtimeDate: formatCalendarDate(e.overtimeDate),
      durationMinutes: e.durationMinutes,
      overtimeCategory: e.overtimeCategory,
      appliedRuleSnapshot: e.appliedRuleSnapshot as unknown as OvertimeRuleSnapshot,
      calculatedAmount: e.calculatedAmount ? e.calculatedAmount.toFixed(2) : null,
      amount: e.amount.toFixed(2),
      status: e.status,
      notes: e.notes,
      createdBy: e.createdBy.fullName || e.createdBy.username,
      approvedBy: e.approvedBy
        ? e.approvedBy.fullName || e.approvedBy.username
        : null,
      approvedAt: e.approvedAt ? e.approvedAt.toISOString() : null,
      createdAt: e.createdAt.toISOString(),
    };
  });

  return {
    year,
    month,
    isPeriodLocked: period?.status === "LOCKED",
    summary: {
      totalEntries: views.length,
      pendingCount,
      pendingMinutes,
      pendingAmount: pendingAmount.toFixed(2),
      approvedCount,
      approvedMinutes,
      approvedAmount: approvedAmount.toFixed(2),
      rejectedCount,
    },
    entries: views,
    employees,
  };
}

export async function createOvertimeEntry(
  input: {
    employeeId: string;
    overtimeDate: string;
    durationMinutes: number;
    overtimeCategory: OvertimeCategory;
    methodOverride?: "USE_RULE" | "MANUAL_AMOUNT";
    manualAmount?: string | null;
    notes?: string | null;
  },
  actorUserId: string
) {
  await assertPayrollMonthNotLocked(input.overtimeDate);

  const [employee, settings, rule] = await Promise.all([
    prisma.employee.findUnique({
      where: { id: input.employeeId },
      select: { id: true, employeeCode: true, fullName: true },
    }),
    prisma.companySettings.findUnique({ where: { id: "default" } }),
    findActiveOvertimeRule(
      input.employeeId,
      input.overtimeCategory,
      input.overtimeDate
    ),
  ]);

  if (!employee) {
    throw new ServiceError("Employee not found", 404);
  }

  const roundingIncrement = settings?.overtimeRoundingMinutes ?? 1;
  const roundingMode = settings?.roundingMode ?? "HALF_UP";

  let appliedRuleId: string | null = null;
  let calculatedAmount: string | null = null;
  let finalAmount: string;
  let snapshot: OvertimeRuleSnapshot;

  const forceManual = input.methodOverride === "MANUAL_AMOUNT";

  if (forceManual) {
    if (!input.manualAmount || input.manualAmount.trim() === "") {
      throw new ServiceError(
        "Enter an overtime amount in QAR when using manual amount mode.",
        400
      );
    }
    finalAmount = roundMoney(
      new Decimal(input.manualAmount),
      roundingMode
    ).toFixed(2);
    snapshot = {
      ruleId: null,
      category: input.overtimeCategory,
      method: "MANUAL_AMOUNT",
      fixedHourlyRate: null,
      effectiveFrom: null,
      effectiveTo: null,
      roundingIncrementMinutes: roundingIncrement,
      roundingMode,
      rawMinutes: input.durationMinutes,
      roundedMinutes: input.durationMinutes,
      calculatedAmount: null,
      finalAmount,
    };
  } else {
    if (!rule) {
      throw new ServiceError(
        `No active overtime rule found for ${employee.employeeCode} (${input.overtimeCategory}) on ${input.overtimeDate}. Configure a rule on the employee profile or select "Manual approved amount".`,
        400
      );
    }

    appliedRuleId = rule.id;

    if (rule.method === "FIXED_HOURLY") {
      if (!rule.fixedHourlyRate) {
        throw new ServiceError(
          "The active FIXED_HOURLY overtime rule is missing an hourly rate.",
          400
        );
      }
      const calc = calculateFixedHourlyOvertime({
        durationMinutes: input.durationMinutes,
        fixedHourlyRate: rule.fixedHourlyRate.toString(),
        roundingIncrementMinutes: roundingIncrement,
        roundingMode,
      });
      calculatedAmount = calc.amount.toFixed(2);
      finalAmount = calculatedAmount;
      snapshot = {
        ruleId: rule.id,
        category: rule.category,
        method: "FIXED_HOURLY",
        fixedHourlyRate: rule.fixedHourlyRate.toString(),
        effectiveFrom: formatCalendarDate(rule.effectiveFrom),
        effectiveTo: rule.effectiveTo ? formatCalendarDate(rule.effectiveTo) : null,
        roundingIncrementMinutes: roundingIncrement,
        roundingMode,
        rawMinutes: calc.rawMinutes,
        roundedMinutes: calc.roundedMinutes,
        calculatedAmount,
        finalAmount,
      };
    } else if (rule.method === "MANUAL_AMOUNT") {
      if (!input.manualAmount || input.manualAmount.trim() === "") {
        throw new ServiceError(
          "This employee's rule uses MANUAL_AMOUNT. Enter the QAR amount for approval.",
          400
        );
      }
      finalAmount = roundMoney(
        new Decimal(input.manualAmount),
        roundingMode
      ).toFixed(2);
      snapshot = {
        ruleId: rule.id,
        category: rule.category,
        method: "MANUAL_AMOUNT",
        fixedHourlyRate: null,
        effectiveFrom: formatCalendarDate(rule.effectiveFrom),
        effectiveTo: rule.effectiveTo ? formatCalendarDate(rule.effectiveTo) : null,
        roundingIncrementMinutes: roundingIncrement,
        roundingMode,
        rawMinutes: input.durationMinutes,
        roundedMinutes: input.durationMinutes,
        calculatedAmount: null,
        finalAmount,
      };
    } else {
      throw new ServiceError(
        `Overtime method "${rule.method}" is not enabled until the company confirms its formula in policy settings.`,
        400
      );
    }
  }

  const created = await prisma.overtimeEntry.create({
    data: {
      employeeId: input.employeeId,
      overtimeDate: parseCalendarDate(input.overtimeDate),
      durationMinutes: input.durationMinutes,
      overtimeCategory: input.overtimeCategory,
      appliedRuleId,
      appliedRuleSnapshot: snapshot as unknown as Prisma.InputJsonValue,
      calculatedAmount,
      amount: finalAmount,
      status: "PENDING",
      notes: input.notes?.trim() || null,
      createdById: actorUserId,
    },
    include: {
      employee: {
        select: { employeeCode: true, fullName: true, department: true },
      },
      createdBy: { select: { username: true, fullName: true } },
    },
  });

  await writeAuditLog({
    actorUserId,
    action: "OVERTIME_CREATED",
    entityType: "OvertimeEntry",
    entityId: created.id,
    afterData: {
      employeeCode: employee.employeeCode,
      overtimeDate: input.overtimeDate,
      durationMinutes: input.durationMinutes,
      category: input.overtimeCategory,
      amount: finalAmount,
      status: "PENDING",
    },
  });

  return {
    id: created.id,
    employeeId: created.employeeId,
    employeeCode: created.employee.employeeCode,
    employeeName: created.employee.fullName,
    department: created.employee.department,
    overtimeDate: formatCalendarDate(created.overtimeDate),
    durationMinutes: created.durationMinutes,
    overtimeCategory: created.overtimeCategory,
    appliedRuleSnapshot: snapshot,
    calculatedAmount: created.calculatedAmount
      ? created.calculatedAmount.toFixed(2)
      : null,
    amount: created.amount.toFixed(2),
    status: created.status,
    notes: created.notes,
    createdBy: created.createdBy.fullName || created.createdBy.username,
    approvedBy: null,
    approvedAt: null,
    createdAt: created.createdAt.toISOString(),
  };
}

export async function updateOvertimeEntry(
  id: string,
  input: {
    durationMinutes?: number;
    overtimeCategory?: OvertimeCategory;
    manualAmount?: string | null;
    notes?: string | null;
  },
  actorUserId: string
) {
  const existing = await prisma.overtimeEntry.findUnique({ where: { id } });
  if (!existing) {
    throw new ServiceError("Overtime entry not found", 404);
  }
  const dateStr = formatCalendarDate(existing.overtimeDate);
  await assertPayrollMonthNotLocked(dateStr);

  if (existing.status !== "PENDING") {
    throw new ServiceError(
      "Only PENDING overtime entries can be edited. Reject/reopen the entry first if a correction is needed.",
      409
    );
  }

  const prevSnapshot = existing.appliedRuleSnapshot as unknown as OvertimeRuleSnapshot;
  const nextMinutes = input.durationMinutes ?? existing.durationMinutes;
  const nextCategory = input.overtimeCategory ?? existing.overtimeCategory;

  let nextAmount = existing.amount.toFixed(2);
  let nextCalc = existing.calculatedAmount ? existing.calculatedAmount.toFixed(2) : null;
  const nextSnapshot: OvertimeRuleSnapshot = {
    ...prevSnapshot,
    rawMinutes: nextMinutes,
    category: nextCategory,
  };

  if (prevSnapshot.method === "FIXED_HOURLY" && prevSnapshot.fixedHourlyRate) {
    const calc = calculateFixedHourlyOvertime({
      durationMinutes: nextMinutes,
      fixedHourlyRate: prevSnapshot.fixedHourlyRate,
      roundingIncrementMinutes: prevSnapshot.roundingIncrementMinutes ?? 1,
      roundingMode:
        (prevSnapshot.roundingMode as "HALF_UP" | "HALF_EVEN" | "DOWN" | "UP") ??
        "HALF_UP",
    });
    nextCalc = calc.amount.toFixed(2);
    nextAmount = nextCalc;
    nextSnapshot.roundedMinutes = calc.roundedMinutes;
    nextSnapshot.calculatedAmount = nextCalc;
    nextSnapshot.finalAmount = nextAmount;
  } else if (input.manualAmount !== undefined && input.manualAmount !== null) {
    nextAmount = roundMoney(new Decimal(input.manualAmount)).toFixed(2);
    nextSnapshot.roundedMinutes = nextMinutes;
    nextSnapshot.finalAmount = nextAmount;
  }

  const updated = await prisma.overtimeEntry.update({
    where: { id },
    data: {
      durationMinutes: nextMinutes,
      overtimeCategory: nextCategory,
      calculatedAmount: nextCalc,
      amount: nextAmount,
      appliedRuleSnapshot: nextSnapshot as unknown as Prisma.InputJsonValue,
      notes:
        input.notes !== undefined ? input.notes?.trim() || null : existing.notes,
    },
  });

  await writeAuditLog({
    actorUserId,
    action: "OVERTIME_UPDATED",
    entityType: "OvertimeEntry",
    entityId: id,
    beforeData: {
      durationMinutes: existing.durationMinutes,
      amount: existing.amount.toFixed(2),
      notes: existing.notes,
    },
    afterData: {
      durationMinutes: updated.durationMinutes,
      amount: updated.amount.toFixed(2),
      notes: updated.notes,
    },
  });

  return updated;
}

export async function decideOvertimeEntry(
  id: string,
  action: "APPROVE" | "REJECT",
  reason: string | undefined,
  actorUserId: string
) {
  const existing = await prisma.overtimeEntry.findUnique({ where: { id } });
  if (!existing) {
    throw new ServiceError("Overtime entry not found", 404);
  }
  await assertPayrollMonthNotLocked(formatCalendarDate(existing.overtimeDate));

  const nextStatus: OvertimeStatus =
    action === "APPROVE" ? "APPROVED" : "REJECTED";

  const updated = await prisma.overtimeEntry.update({
    where: { id },
    data: {
      status: nextStatus,
      approvedById: actorUserId,
      approvedAt: new Date(),
    },
  });

  await writeAuditLog({
    actorUserId,
    action: action === "APPROVE" ? "OVERTIME_APPROVED" : "OVERTIME_REJECTED",
    entityType: "OvertimeEntry",
    entityId: id,
    beforeData: { status: existing.status, amount: existing.amount.toFixed(2) },
    afterData: { status: updated.status, amount: updated.amount.toFixed(2) },
    reason: reason?.trim() || undefined,
  });

  return updated;
}

export async function bulkDecideOvertime(
  ids: string[],
  action: "APPROVE" | "REJECT",
  reason: string | undefined,
  actorUserId: string
) {
  const entries = await prisma.overtimeEntry.findMany({
    where: { id: { in: ids } },
    select: { id: true, overtimeDate: true, status: true },
  });

  if (entries.length === 0) {
    throw new ServiceError("No matching overtime entries found", 404);
  }

  // Verify none of the selected entries sit inside a locked payroll month
  const months = new Set(
    entries.map((e) => formatCalendarDate(e.overtimeDate).slice(0, 7))
  );
  for (const ym of months) {
    await assertPayrollMonthNotLocked(`${ym}-01`);
  }

  const nextStatus: OvertimeStatus =
    action === "APPROVE" ? "APPROVED" : "REJECTED";

  const res = await prisma.overtimeEntry.updateMany({
    where: { id: { in: entries.map((e) => e.id) } },
    data: {
      status: nextStatus,
      approvedById: actorUserId,
      approvedAt: new Date(),
    },
  });

  await writeAuditLog({
    actorUserId,
    action:
      action === "APPROVE"
        ? "OVERTIME_BULK_APPROVED"
        : "OVERTIME_BULK_REJECTED",
    entityType: "OvertimeEntry",
    entityId: "BULK",
    afterData: { count: res.count, ids: entries.map((e) => e.id) },
    reason: reason?.trim() || undefined,
  });

  return { updated: res.count };
}

export async function deleteOvertimeEntry(id: string, actorUserId: string) {
  const existing = await prisma.overtimeEntry.findUnique({ where: { id } });
  if (!existing) {
    throw new ServiceError("Overtime entry not found", 404);
  }
  await assertPayrollMonthNotLocked(formatCalendarDate(existing.overtimeDate));

  if (existing.status === "APPROVED") {
    throw new ServiceError(
      "Approved overtime entries cannot be deleted directly. Reject the entry first.",
      409
    );
  }

  await prisma.overtimeEntry.delete({ where: { id } });

  await writeAuditLog({
    actorUserId,
    action: "OVERTIME_DELETED",
    entityType: "OvertimeEntry",
    entityId: id,
    beforeData: {
      employeeId: existing.employeeId,
      overtimeDate: formatCalendarDate(existing.overtimeDate),
      durationMinutes: existing.durationMinutes,
      amount: existing.amount.toFixed(2),
      status: existing.status,
    },
  });
}

