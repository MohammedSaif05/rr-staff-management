import Decimal from "decimal.js";
import { prisma } from "@/lib/db/prisma";
import { getMonthLabel, parseCalendarDate } from "@/lib/dates/qatar";
import { writeAuditLog } from "@/lib/audit/audit-log";
import { ServiceError } from "@/services/supplier.service";
import { getV2Settings } from "@/services/settings-v2.service";
import {
  calculateSupplierWorkerPayroll,
  type PayCalculationStep,
  type SupplierPayConfig,
} from "@/services/payroll-engine.service";
import type { PayrollStatus, Prisma, SalaryModel } from "@/generated/prisma/client";

function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export async function generatePayrollPreviewV2(
  year: number,
  month: number,
  actorUserId: string
) {
  const settings = await getV2Settings();
  const existingPeriod = await prisma.payrollPeriod.findUnique({
    where: { year_month: { year, month } },
    include: { items: true },
  });

  if (existingPeriod?.status === "LOCKED") {
    throw new ServiceError(
      "This payroll period is locked. Reopen it before recalculating.",
      409
    );
  }

  const summaries = await prisma.etasMonthlySummary.findMany({
    where: { year, month },
    include: {
      employee: {
        include: { supplier: true },
      },
    },
    orderBy: [
      { employee: { supplier: { name: "asc" } } },
      { employee: { tCardNo: "asc" } },
    ],
  });

  if (summaries.length === 0) {
    throw new ServiceError(
      `No ETAS data uploaded for ${getMonthLabel(year, month)} yet. Upload ETAS first on the ETAS Import page.`,
      400
    );
  }

  // Preserve manual Addition / Deduction / Refreshment adjustments across recalculation
  const existingAdjMap = new Map(
    (existingPeriod?.items ?? []).map((it) => [
      it.employeeId,
      {
        addition: it.addition.toFixed(2),
        deduction: it.deduction.toFixed(2),
        refreshment: it.refreshment.toFixed(2),
      },
    ])
  );

  const daysInMonth = getDaysInMonth(year, month);
  const periodStart = parseCalendarDate(`${year}-${String(month).padStart(2, "0")}-01`);
  const periodEnd = parseCalendarDate(
    `${year}-${String(month).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`
  );

  const periodId = await prisma.$transaction(async (tx) => {
    const period = await tx.payrollPeriod.upsert({
      where: { year_month: { year, month } },
      create: {
        year,
        month,
        periodStart,
        periodEnd,
        status: "DRAFT",
        createdById: actorUserId,
        settingsSnapshot: settings as unknown as Prisma.InputJsonValue,
      },
      update: {
        status: "DRAFT",
        approvedById: null,
        approvedAt: null,
        settingsSnapshot: settings as unknown as Prisma.InputJsonValue,
      },
    });

    // Clear old items for removed/re-uploaded workers before recreating cleanly
    const currentEmpIds = summaries.map((s) => s.employeeId);
    await tx.payrollItem.deleteMany({
      where: {
        payrollPeriodId: period.id,
        employeeId: { notIn: currentEmpIds },
      },
    });

    let totalRounded = new Decimal(0);
    let flaggedCount = 0;

    for (const s of summaries) {
      const emp = s.employee;
      const sup = emp.supplier;

      const salaryModel = emp.overrideSalaryModel ?? sup.salaryModel;
      const payConfig: SupplierPayConfig = {
        salaryModel,
        monthlyPackage: (emp.overrideMonthlyPackage ?? sup.defaultMonthlyPackage).toFixed(2),
        basicPool: (emp.overrideBasicPool ?? sup.defaultBasicPool)?.toFixed(2) ?? null,
        explicitDailyRate: (emp.overrideDailyRate ?? sup.defaultDailyRate)?.toFixed(6) ?? null,
        otHourlyRate: (emp.overrideOtHourlyRate ?? sup.defaultOtHourlyRate)?.toFixed(4) ?? null,
        shiftHours: sup.shiftHours.toFixed(2),
        otHoursPerShift: sup.otHoursPerShift.toFixed(2),
        divisorDays: sup.divisorDays || settings.defaultDivisorDays || 30,
      };

      const prevAdj = existingAdjMap.get(emp.id) ?? {
        addition: "0.00",
        deduction: "0.00",
        refreshment: "0.00",
      };

      const calc = calculateSupplierWorkerPayroll(payConfig, {
        totalHours: s.totalHours.toFixed(2),
        offDays: s.confirmedOffDays.toFixed(2),
        absentDays: s.rosterAbsentDays,
        noDutyDays: s.rosterNoDutyDays,
        addition: prevAdj.addition,
        deduction: prevAdj.deduction,
        refreshment: prevAdj.refreshment,
        capTotalDaysAtDivisor: settings.capTotalDaysAtDivisor,
        roundFinalToWholeQar: settings.roundFinalToWholeQar,
      });

      totalRounded = totalRounded.add(calc.finalSalaryRounded);
      if (Array.isArray(s.mismatchFlags) && s.mismatchFlags.length > 0) {
        flaggedCount++;
      }

      await tx.payrollItem.upsert({
        where: {
          payrollPeriodId_employeeId: {
            payrollPeriodId: period.id,
            employeeId: emp.id,
          },
        },
        update: {
          supplierId: sup.id,
          supplierNameSnapshot: sup.name,
          salaryModelSnapshot: salaryModel,
          tCardSnapshot: emp.tCardNo,
          employeeNameSnapshot: emp.fullName,
          totalHours: calc.totalHours,
          presentDays: calc.presentDays,
          offDays: calc.offDays,
          absentDays: s.rosterAbsentDays,
          noDutyDays: s.rosterNoDutyDays,
          totalDays: calc.totalDays,
          divisorDaysSnapshot: calc.divisorDays,
          monthlyPackageSnapshot: calc.monthlyPackage,
          basicPoolSnapshot: calc.basicPool,
          dailyRateSnapshot: calc.dailyRate,
          basicSalary: calc.basicSalary,
          otHoursSnapshot: calc.otHours,
          otHourlyRateSnapshot: calc.otHourlyRate,
          otSalary: calc.otSalary,
          addition: calc.addition,
          deduction: calc.deduction,
          refreshment: calc.refreshment,
          totalSalary: calc.totalSalary,
          exactFinalSalary: calc.exactFinalSalary,
          finalSalaryRounded: calc.finalSalaryRounded,
          calculationBreakdown: calc.steps as unknown as Prisma.InputJsonValue,
        },
        create: {
          payrollPeriodId: period.id,
          employeeId: emp.id,
          supplierId: sup.id,
          supplierNameSnapshot: sup.name,
          salaryModelSnapshot: salaryModel,
          tCardSnapshot: emp.tCardNo,
          employeeNameSnapshot: emp.fullName,
          totalHours: calc.totalHours,
          presentDays: calc.presentDays,
          offDays: calc.offDays,
          absentDays: s.rosterAbsentDays,
          noDutyDays: s.rosterNoDutyDays,
          totalDays: calc.totalDays,
          divisorDaysSnapshot: calc.divisorDays,
          monthlyPackageSnapshot: calc.monthlyPackage,
          basicPoolSnapshot: calc.basicPool,
          dailyRateSnapshot: calc.dailyRate,
          basicSalary: calc.basicSalary,
          otHoursSnapshot: calc.otHours,
          otHourlyRateSnapshot: calc.otHourlyRate,
          otSalary: calc.otSalary,
          addition: calc.addition,
          deduction: calc.deduction,
          refreshment: calc.refreshment,
          totalSalary: calc.totalSalary,
          exactFinalSalary: calc.exactFinalSalary,
          finalSalaryRounded: calc.finalSalaryRounded,
          calculationBreakdown: calc.steps as unknown as Prisma.InputJsonValue,
        },
      });
    }

    await tx.payrollPeriod.update({
      where: { id: period.id },
      data: {
        status: flaggedCount > 0 ? "NEEDS_REVIEW" : "DRAFT",
        validationSummary: {
          workerCount: summaries.length,
          flaggedCount,
          totalNetQar: totalRounded.toFixed(2),
        },
      },
    });

    return period.id;
  }, { maxWait: 10000, timeout: 60000 });

  await writeAuditLog({
    actorUserId,
    action: "PAYROLL_CALCULATED",
    entityType: "PayrollPeriod",
    entityId: periodId,
    afterData: { year, month, workerCount: summaries.length },
  });

  return getPayrollViewV2(year, month);
}

export async function getPayrollViewV2(
  year: number,
  month: number,
  supplierId?: string
) {
  const [period, periodsList, suppliers] = await Promise.all([
    prisma.payrollPeriod.findUnique({
      where: { year_month: { year, month } },
      include: {
        items: {
          orderBy: [
            { supplierNameSnapshot: "asc" },
            { tCardSnapshot: "asc" },
          ],
        },
        approvedBy: { select: { username: true } },
        lockedBy: { select: { username: true } },
      },
    }),
    prisma.payrollPeriod.findMany({
      orderBy: [{ year: "desc" }, { month: "desc" }],
      take: 18,
      select: { id: true, year: true, month: true, status: true },
    }),
    prisma.supplier.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, salaryModel: true },
    }),
  ]);

  const allItems = period?.items ?? [];

  // Aggregate by supplier
  const groupMap = new Map<
    string,
    {
      supplierId: string;
      supplierName: string;
      salaryModel: SalaryModel;
      workerCount: number;
      totalHours: Decimal;
      basicSalary: Decimal;
      otSalary: Decimal;
      addition: Decimal;
      deduction: Decimal;
      refreshment: Decimal;
      totalSalary: Decimal;
      exactFinalSalary: Decimal;
      finalSalaryRounded: Decimal;
    }
  >();

  for (const it of allItems) {
    const g = groupMap.get(it.supplierId) ?? {
      supplierId: it.supplierId,
      supplierName: it.supplierNameSnapshot,
      salaryModel: it.salaryModelSnapshot,
      workerCount: 0,
      totalHours: new Decimal(0),
      basicSalary: new Decimal(0),
      otSalary: new Decimal(0),
      addition: new Decimal(0),
      deduction: new Decimal(0),
      refreshment: new Decimal(0),
      totalSalary: new Decimal(0),
      exactFinalSalary: new Decimal(0),
      finalSalaryRounded: new Decimal(0),
    };
    g.workerCount++;
    g.totalHours = g.totalHours.add(it.totalHours.toString());
    g.basicSalary = g.basicSalary.add(it.basicSalary.toString());
    g.otSalary = g.otSalary.add(it.otSalary.toString());
    g.addition = g.addition.add(it.addition.toString());
    g.deduction = g.deduction.add(it.deduction.toString());
    g.refreshment = g.refreshment.add(it.refreshment.toString());
    g.totalSalary = g.totalSalary.add(it.totalSalary.toString());
    g.exactFinalSalary = g.exactFinalSalary.add(it.exactFinalSalary.toString());
    g.finalSalaryRounded = g.finalSalaryRounded.add(it.finalSalaryRounded.toString());
    groupMap.set(it.supplierId, g);
  }

  const supplierSummaries = Array.from(groupMap.values()).map((g) => ({
    supplierId: g.supplierId,
    supplierName: g.supplierName,
    salaryModel: g.salaryModel,
    workerCount: g.workerCount,
    totalHours: g.totalHours.toFixed(2),
    basicSalary: g.basicSalary.toFixed(2),
    otSalary: g.otSalary.toFixed(2),
    addition: g.addition.toFixed(2),
    deduction: g.deduction.toFixed(2),
    refreshment: g.refreshment.toFixed(2),
    totalSalary: g.totalSalary.toFixed(2),
    exactFinalSalary: g.exactFinalSalary.toFixed(2),
    finalSalaryRounded: g.finalSalaryRounded.toFixed(2),
  }));

  const filteredItems = supplierId
    ? allItems.filter((it) => it.supplierId === supplierId)
    : allItems;

  const totals = filteredItems.reduce(
    (acc, it) => ({
      workerCount: acc.workerCount + 1,
      totalHours: acc.totalHours.add(it.totalHours.toString()),
      basicSalary: acc.basicSalary.add(it.basicSalary.toString()),
      otSalary: acc.otSalary.add(it.otSalary.toString()),
      addition: acc.addition.add(it.addition.toString()),
      deduction: acc.deduction.add(it.deduction.toString()),
      refreshment: acc.refreshment.add(it.refreshment.toString()),
      totalSalary: acc.totalSalary.add(it.totalSalary.toString()),
      exactFinalSalary: acc.exactFinalSalary.add(it.exactFinalSalary.toString()),
      finalSalaryRounded: acc.finalSalaryRounded.add(it.finalSalaryRounded.toString()),
    }),
    {
      workerCount: 0,
      totalHours: new Decimal(0),
      basicSalary: new Decimal(0),
      otSalary: new Decimal(0),
      addition: new Decimal(0),
      deduction: new Decimal(0),
      refreshment: new Decimal(0),
      totalSalary: new Decimal(0),
      exactFinalSalary: new Decimal(0),
      finalSalaryRounded: new Decimal(0),
    }
  );

  return {
    year,
    month,
    monthLabel: getMonthLabel(year, month),
    period: period
      ? {
          id: period.id,
          status: period.status as PayrollStatus,
          approvedBy: period.approvedBy?.username ?? null,
          approvedAt: period.approvedAt?.toISOString() ?? null,
          lockedBy: period.lockedBy?.username ?? null,
          lockedAt: period.lockedAt?.toISOString() ?? null,
          updatedAt: period.updatedAt.toISOString(),
        }
      : null,
    periodsList: periodsList.map((p) => ({
      ...p,
      label: getMonthLabel(p.year, p.month),
    })),
    suppliers,
    supplierSummaries,
    totals: {
      workerCount: totals.workerCount,
      totalHours: totals.totalHours.toFixed(2),
      basicSalary: totals.basicSalary.toFixed(2),
      otSalary: totals.otSalary.toFixed(2),
      addition: totals.addition.toFixed(2),
      deduction: totals.deduction.toFixed(2),
      refreshment: totals.refreshment.toFixed(2),
      totalSalary: totals.totalSalary.toFixed(2),
      exactFinalSalary: totals.exactFinalSalary.toFixed(2),
      finalSalaryRounded: totals.finalSalaryRounded.toFixed(2),
    },
    items: filteredItems.map((it) => ({
      id: it.id,
      employeeId: it.employeeId,
      supplierId: it.supplierId,
      supplierName: it.supplierNameSnapshot,
      salaryModel: it.salaryModelSnapshot,
      tCardNo: it.tCardSnapshot,
      fullName: it.employeeNameSnapshot,
      totalHours: it.totalHours.toFixed(2),
      presentDays: it.presentDays.toFixed(4),
      offDays: it.offDays.toFixed(2),
      absentDays: it.absentDays,
      noDutyDays: it.noDutyDays,
      totalDays: it.totalDays.toFixed(4),
      divisorDays: it.divisorDaysSnapshot,
      monthlyPackage: it.monthlyPackageSnapshot.toFixed(2),
      basicPool: it.basicPoolSnapshot ? it.basicPoolSnapshot.toFixed(2) : null,
      dailyRate: it.dailyRateSnapshot.toFixed(4),
      basicSalary: it.basicSalary.toFixed(2),
      otHours: it.otHoursSnapshot.toFixed(2),
      otHourlyRate: it.otHourlyRateSnapshot ? it.otHourlyRateSnapshot.toFixed(4) : null,
      otSalary: it.otSalary.toFixed(2),
      addition: it.addition.toFixed(2),
      deduction: it.deduction.toFixed(2),
      refreshment: it.refreshment.toFixed(2),
      totalSalary: it.totalSalary.toFixed(2),
      exactFinalSalary: it.exactFinalSalary.toFixed(2),
      finalSalaryRounded: it.finalSalaryRounded.toFixed(2),
      steps: (Array.isArray(it.calculationBreakdown)
        ? it.calculationBreakdown
        : []) as unknown as PayCalculationStep[],
    })),
  };
}

export async function updatePayrollItemAdjustment(
  itemId: string,
  input: { addition: string; deduction: string; refreshment: string },
  actorUserId: string
) {
  const settings = await getV2Settings();
  const item = await prisma.payrollItem.findUnique({
    where: { id: itemId },
    include: { payrollPeriod: { select: { status: true } } },
  });
  if (!item) throw new ServiceError("Payroll record not found", 404);
  if (item.payrollPeriod.status === "LOCKED") {
    throw new ServiceError("Cannot edit adjustments on a locked payroll month.", 409);
  }

  const addition = new Decimal(input.addition).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const deduction = new Decimal(input.deduction).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const refreshment = new Decimal(input.refreshment).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  const basic = new Decimal(item.basicSalary.toString());
  const ot = new Decimal(item.otSalary.toString());
  const totalSalary = basic.add(ot).add(addition).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const exactFinal = totalSalary
    .sub(deduction)
    .sub(refreshment)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const finalRounded = settings.roundFinalToWholeQar
    ? exactFinal.toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    : exactFinal;

  // Rebuild updated steps cleanly
  const prevSteps = (Array.isArray(item.calculationBreakdown)
    ? item.calculationBreakdown
    : []) as unknown as PayCalculationStep[];
  const baseSteps = prevSteps.filter(
    (st) =>
      !["Addition", "Total Salary (Before Deductions)", "Deduction", "Refreshment", "Final Salary", "Final Salary (Rounded)"].includes(
        st.label
      )
  );
  if (addition.gt(0)) {
    baseSteps.push({
      label: "Addition",
      formula: "Manual bonus / addition",
      result: `+ QAR ${addition.toFixed(2)}`,
    });
  }
  baseSteps.push({
    label: "Total Salary (Before Deductions)",
    formula:
      item.salaryModelSnapshot === "SPLIT_BASIC_OT"
        ? `QAR ${basic.toFixed(2)} + QAR ${ot.toFixed(2)}${addition.gt(0) ? ` + QAR ${addition.toFixed(2)}` : ""}`
        : `QAR ${basic.toFixed(2)}${addition.gt(0) ? ` + QAR ${addition.toFixed(2)}` : ""}`,
    result: `QAR ${totalSalary.toFixed(2)}`,
  });
  if (deduction.gt(0)) {
    baseSteps.push({
      label: "Deduction",
      formula: "Advance / fine / cash deduction",
      result: `− QAR ${deduction.toFixed(2)}`,
    });
  }
  if (refreshment.gt(0)) {
    baseSteps.push({
      label: "Refreshment",
      formula: "Canteen / refreshment deduction",
      result: `− QAR ${refreshment.toFixed(2)}`,
    });
  }
  baseSteps.push({
    label: settings.roundFinalToWholeQar ? "Final Salary (Rounded)" : "Final Salary",
    formula: `${totalSalary.toFixed(2)} − ${deduction.toFixed(2)} − ${refreshment.toFixed(2)}`,
    result: settings.roundFinalToWholeQar
      ? `QAR ${finalRounded.toFixed(0)}.00 (exact ${exactFinal.toFixed(2)})`
      : `QAR ${exactFinal.toFixed(2)}`,
  });

  const updated = await prisma.payrollItem.update({
    where: { id: itemId },
    data: {
      addition: addition.toFixed(2),
      deduction: deduction.toFixed(2),
      refreshment: refreshment.toFixed(2),
      totalSalary: totalSalary.toFixed(2),
      exactFinalSalary: exactFinal.toFixed(2),
      finalSalaryRounded: finalRounded.toFixed(2),
      calculationBreakdown: baseSteps as unknown as Prisma.InputJsonValue,
    },
  });

  await writeAuditLog({
    actorUserId,
    action: "PAYROLL_ITEM_ADJUSTED",
    entityType: "PayrollItem",
    entityId: itemId,
    beforeData: {
      addition: item.addition.toFixed(2),
      deduction: item.deduction.toFixed(2),
      refreshment: item.refreshment.toFixed(2),
      finalSalaryRounded: item.finalSalaryRounded.toFixed(2),
    },
    afterData: {
      addition: updated.addition.toFixed(2),
      deduction: updated.deduction.toFixed(2),
      refreshment: updated.refreshment.toFixed(2),
      finalSalaryRounded: updated.finalSalaryRounded.toFixed(2),
    },
  });

  return {
    id: updated.id,
    addition: updated.addition.toFixed(2),
    deduction: updated.deduction.toFixed(2),
    refreshment: updated.refreshment.toFixed(2),
    totalSalary: updated.totalSalary.toFixed(2),
    exactFinalSalary: updated.exactFinalSalary.toFixed(2),
    finalSalaryRounded: updated.finalSalaryRounded.toFixed(2),
    steps: baseSteps,
  };
}

export async function approvePayrollPeriodV2(id: string, actorUserId: string) {
  const period = await prisma.payrollPeriod.findUnique({ where: { id } });
  if (!period) throw new ServiceError("Payroll period not found", 404);
  if (period.status === "LOCKED") throw new ServiceError("Payroll is already locked.", 409);

  await prisma.payrollPeriod.update({
    where: { id },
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
    entityId: id,
    afterData: { year: period.year, month: period.month },
  });
}

export async function lockPayrollPeriodV2(id: string, actorUserId: string) {
  const period = await prisma.payrollPeriod.findUnique({ where: { id } });
  if (!period) throw new ServiceError("Payroll period not found", 404);
  if (period.status !== "APPROVED") {
    throw new ServiceError("Approve payroll before locking it.", 400);
  }

  await prisma.payrollPeriod.update({
    where: { id },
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
    entityId: id,
    afterData: { year: period.year, month: period.month },
  });
}

export async function reopenPayrollPeriodV2(
  id: string,
  reason: string,
  actorUserId: string
) {
  const period = await prisma.payrollPeriod.findUnique({ where: { id } });
  if (!period) throw new ServiceError("Payroll period not found", 404);
  if (period.status !== "LOCKED") {
    throw new ServiceError("Only locked payroll periods can be reopened.", 400);
  }

  await prisma.payrollPeriod.update({
    where: { id },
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
    entityId: id,
    reason: reason.trim() || "Reopened by administrator",
    afterData: { year: period.year, month: period.month },
  });
}
