import Decimal from "decimal.js";
import type { SalaryModel } from "@/generated/prisma/client";

export interface SupplierPayConfig {
  salaryModel: SalaryModel;
  monthlyPackage: string;
  basicPool: string | null;
  explicitDailyRate: string | null;
  otHourlyRate: string | null;
  shiftHours: string; // default "12"
  otHoursPerShift: string; // default "4"
  divisorDays: number; // default 30
}

export interface MonthlyWorkInput {
  totalHours: string; // from ETAS SUM(day 1..30/31)
  offDays: string; // confirmed paid weekly OFF days
  absentDays: number;
  noDutyDays: number;
  addition?: string;
  deduction?: string;
  refreshment?: string;
  capTotalDaysAtDivisor?: boolean;
  roundFinalToWholeQar?: boolean;
}

export interface PayCalculationStep {
  label: string;
  formula: string;
  result: string;
}

export interface SupplierPayrollCalculation {
  salaryModel: SalaryModel;
  divisorDays: number;
  totalHours: string;
  presentDays: string;
  offDays: string;
  rawTotalDays: string;
  totalDays: string;
  wasCapped: boolean;
  monthlyPackage: string;
  basicPool: string | null;
  dailyRate: string;
  basicSalary: string;
  otHours: string;
  otHourlyRate: string | null;
  otSalary: string;
  addition: string;
  deduction: string;
  refreshment: string;
  totalSalary: string;
  exactFinalSalary: string;
  finalSalaryRounded: string;
  steps: PayCalculationStep[];
}

/**
 * Pure Decimal.js payroll calculation engine for Refined Radiance's two exact models:
 *
 * Model A (`SPLIT_BASIC_OT` — RRC, B-Supplier):
 *   presentDays = totalHours / shiftHours (12)
 *   totalDays   = presentDays + offDays (optionally capped at divisorDays)
 *   basicSalary = totalDays * (explicitDailyRate ?? basicPool / divisorDays)
 *   otHours     = presentDays * otHoursPerShift (4)
 *   otSalary    = otHours * otHourlyRate (e.g. 1.92, 3.84, 4.80)
 *   totalSalary = basicSalary + otSalary + addition
 *   finalSalary = totalSalary - deduction - refreshment
 *
 * Model B (`ALL_IN_DAILY` — C&D, E, F Suppliers):
 *   presentDays = totalHours / shiftHours (12)
 *   totalDays   = presentDays + offDays (optionally capped at divisorDays)
 *   basicSalary = totalDays * (explicitDailyRate ?? monthlyPackage / divisorDays)
 *   otHours     = 0, otSalary = 0
 *   totalSalary = basicSalary + addition
 *   finalSalary = totalSalary - deduction - refreshment
 */
export function calculateSupplierWorkerPayroll(
  config: SupplierPayConfig,
  work: MonthlyWorkInput
): SupplierPayrollCalculation {
  const shiftHours = new Decimal(config.shiftHours || "12");
  const otHoursPerShift = new Decimal(config.otHoursPerShift || "4");
  const divisor = new Decimal(config.divisorDays || 30);
  const totalHours = new Decimal(work.totalHours || "0");
  const offDays = new Decimal(work.offDays || "0");
  const addition = new Decimal(work.addition || "0");
  const deduction = new Decimal(work.deduction || "0");
  const refreshment = new Decimal(work.refreshment || "0");
  const monthlyPackage = new Decimal(config.monthlyPackage || "0");

  const round2 = (d: Decimal) => d.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const roundWhole = (d: Decimal) => d.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);

  const presentDays = shiftHours.gt(0) ? totalHours.div(shiftHours) : new Decimal(0);
  const rawTotalDays = presentDays.add(offDays);
  const wasCapped = Boolean(work.capTotalDaysAtDivisor && rawTotalDays.gt(divisor));
  const totalDays = wasCapped ? divisor : rawTotalDays;

  const steps: PayCalculationStep[] = [
    {
      label: "Present Days (from ETAS Hours)",
      formula: `${totalHours.toFixed(2)} hrs ÷ ${shiftHours.toFixed(0)} hrs/shift`,
      result: `${presentDays.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toString()} days`,
    },
    {
      label: "Total Paid Days (Present + Paid OFF)",
      formula: `${presentDays.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toString()} + ${offDays.toFixed(2)}${wasCapped ? ` (capped at ${divisor.toString()})` : ""}`,
      result: `${totalDays.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toString()} days`,
    },
  ];

  let dailyRate: Decimal;
  let basicPoolOut: string | null = null;
  let otHours = new Decimal(0);
  let otHourlyRateOut: string | null = null;
  let otSalary = new Decimal(0);
  let basicSalary: Decimal;

  if (config.salaryModel === "SPLIT_BASIC_OT") {
    const basicPool = new Decimal(config.basicPool || "1000");
    basicPoolOut = round2(basicPool).toFixed(2);
    dailyRate = config.explicitDailyRate
      ? new Decimal(config.explicitDailyRate)
      : basicPool.div(divisor);

    basicSalary = round2(totalDays.mul(dailyRate));

    const otRate = new Decimal(config.otHourlyRate || "0");
    otHourlyRateOut = otRate.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
    otHours = presentDays.mul(otHoursPerShift);
    otSalary = round2(otHours.mul(otRate));

    steps.push(
      {
        label: "Basic Daily Rate",
        formula: config.explicitDailyRate
          ? "Configured fixed daily rate"
          : `QAR ${basicPoolOut} ÷ ${divisor.toString()} days`,
        result: `QAR ${dailyRate.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toString()}/day`,
      },
      {
        label: "Basic Salary",
        formula: `${totalDays.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toString()} days × ${dailyRate.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toString()}`,
        result: `QAR ${basicSalary.toFixed(2)}`,
      },
      {
        label: "Overtime Hours",
        formula: `${presentDays.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toString()} present × ${otHoursPerShift.toFixed(2)} hrs/shift`,
        result: `${otHours.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)} hrs`,
      },
      {
        label: "Overtime Salary",
        formula: `${otHours.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)} hrs × QAR ${otRate.toFixed(2)}/hr`,
        result: `QAR ${otSalary.toFixed(2)}`,
      }
    );
  } else {
    dailyRate = config.explicitDailyRate
      ? new Decimal(config.explicitDailyRate)
      : monthlyPackage.div(divisor);
    basicSalary = round2(totalDays.mul(dailyRate));

    steps.push(
      {
        label: "Daily Rate (All-In)",
        formula: config.explicitDailyRate
          ? "Configured fixed daily rate"
          : `QAR ${round2(monthlyPackage).toFixed(2)} ÷ ${divisor.toString()} days`,
        result: `QAR ${dailyRate.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toString()}/day`,
      },
      {
        label: "Base Earnings",
        formula: `${totalDays.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toString()} days × ${dailyRate.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toString()}`,
        result: `QAR ${basicSalary.toFixed(2)}`,
      }
    );
  }

  const totalSalary = round2(basicSalary.add(otSalary).add(addition));
  if (addition.gt(0)) {
    steps.push({
      label: "Addition",
      formula: "Manual bonus / addition",
      result: `+ QAR ${round2(addition).toFixed(2)}`,
    });
  }

  steps.push({
    label: "Total Salary (Before Deductions)",
    formula:
      config.salaryModel === "SPLIT_BASIC_OT"
        ? `QAR ${basicSalary.toFixed(2)} + QAR ${otSalary.toFixed(2)}${addition.gt(0) ? ` + QAR ${round2(addition).toFixed(2)}` : ""}`
        : `QAR ${basicSalary.toFixed(2)}${addition.gt(0) ? ` + QAR ${round2(addition).toFixed(2)}` : ""}`,
    result: `QAR ${totalSalary.toFixed(2)}`,
  });

  if (deduction.gt(0)) {
    steps.push({
      label: "Deduction",
      formula: "Advance / fine / cash deduction",
      result: `− QAR ${round2(deduction).toFixed(2)}`,
    });
  }
  if (refreshment.gt(0)) {
    steps.push({
      label: "Refreshment",
      formula: "Canteen / refreshment deduction",
      result: `− QAR ${round2(refreshment).toFixed(2)}`,
    });
  }

  const exactFinalSalary = round2(totalSalary.sub(deduction).sub(refreshment));
  const finalSalaryRounded =
    work.roundFinalToWholeQar !== false
      ? roundWhole(exactFinalSalary)
      : exactFinalSalary;

  steps.push({
    label: work.roundFinalToWholeQar !== false ? "Final Salary (Rounded)" : "Final Salary",
    formula: `${totalSalary.toFixed(2)} − ${round2(deduction).toFixed(2)} − ${round2(refreshment).toFixed(2)}`,
    result:
      work.roundFinalToWholeQar !== false
        ? `QAR ${finalSalaryRounded.toFixed(0)}.00 (exact ${exactFinalSalary.toFixed(2)})`
        : `QAR ${exactFinalSalary.toFixed(2)}`,
  });

  return {
    salaryModel: config.salaryModel,
    divisorDays: config.divisorDays || 30,
    totalHours: round2(totalHours).toFixed(2),
    presentDays: presentDays.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
    offDays: round2(offDays).toFixed(2),
    rawTotalDays: rawTotalDays.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
    totalDays: totalDays.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
    wasCapped,
    monthlyPackage: round2(monthlyPackage).toFixed(2),
    basicPool: basicPoolOut,
    dailyRate: dailyRate.toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toFixed(6),
    basicSalary: basicSalary.toFixed(2),
    otHours: round2(otHours).toFixed(2),
    otHourlyRate: otHourlyRateOut,
    otSalary: otSalary.toFixed(2),
    addition: round2(addition).toFixed(2),
    deduction: round2(deduction).toFixed(2),
    refreshment: round2(refreshment).toFixed(2),
    totalSalary: totalSalary.toFixed(2),
    exactFinalSalary: exactFinalSalary.toFixed(2),
    finalSalaryRounded: finalSalaryRounded.toFixed(2),
    steps,
  };
}
