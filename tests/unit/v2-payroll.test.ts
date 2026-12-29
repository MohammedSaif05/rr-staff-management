import { describe, expect, it } from "vitest";
import { calculateSupplierWorkerPayroll } from "@/services/payroll-engine.service";

describe("v2 Payroll Calculation Engine", () => {
  it("Model A (SPLIT_BASIC_OT) — 1200 package (1000 basic + 1.92 OT) for 26 present + 4 OFF", () => {
    const res = calculateSupplierWorkerPayroll(
      {
        salaryModel: "SPLIT_BASIC_OT",
        monthlyPackage: "1200.00",
        basicPool: "1000.00",
        explicitDailyRate: null,
        otHourlyRate: "1.92",
        shiftHours: "12",
        otHoursPerShift: "4",
        divisorDays: 30,
      },
      {
        totalHours: "312", // 26 * 12
        offDays: "4",
        absentDays: 0,
        noDutyDays: 0,
        roundFinalToWholeQar: true,
      }
    );
    expect(res.presentDays).toBe("26.0000");
    expect(res.totalDays).toBe("30.0000");
    expect(res.basicSalary).toBe("1000.00");
    expect(res.otHours).toBe("104.00");
    expect(res.otSalary).toBe("199.68");
    expect(res.totalSalary).toBe("1199.68");
    expect(res.exactFinalSalary).toBe("1199.68");
    expect(res.finalSalaryRounded).toBe("1200.00");
  });

  it("Model A (SPLIT_BASIC_OT) — 1400 package (1000 basic + 3.84 OT) with partial hours (287.3 / 12)", () => {
    const res = calculateSupplierWorkerPayroll(
      {
        salaryModel: "SPLIT_BASIC_OT",
        monthlyPackage: "1400.00",
        basicPool: "1000.00",
        explicitDailyRate: null,
        otHourlyRate: "3.84",
        shiftHours: "12",
        otHoursPerShift: "4",
        divisorDays: 30,
      },
      {
        totalHours: "287.3",
        offDays: "4",
        absentDays: 1,
        noDutyDays: 0,
        addition: "50",
        deduction: "100",
        refreshment: "25",
        roundFinalToWholeQar: true,
      }
    );
    expect(Number(res.presentDays)).toBeCloseTo(23.9417, 4);
    expect(Number(res.totalDays)).toBeCloseTo(27.9417, 4);
    expect(Number(res.otHours)).toBeCloseTo(95.77, 2);
    // basic = 27.941666... * 33.333333... = 931.39
    expect(res.basicSalary).toBe("931.39");
    // ot = 95.766666... * 3.84 = 367.74
    expect(res.otSalary).toBe("367.74");
    expect(res.totalSalary).toBe("1349.13");
    expect(res.exactFinalSalary).toBe("1224.13");
    expect(res.finalSalaryRounded).toBe("1224.00");
  });

  it("Model A (SPLIT_BASIC_OT) — 1500 package (1000 basic + 4.80 OT) with explicit daily rate 33.33", () => {
    const res = calculateSupplierWorkerPayroll(
      {
        salaryModel: "SPLIT_BASIC_OT",
        monthlyPackage: "1500.00",
        basicPool: "1000.00",
        explicitDailyRate: "33.33",
        otHourlyRate: "4.80",
        shiftHours: "12",
        otHoursPerShift: "4",
        divisorDays: 30,
      },
      {
        totalHours: "312",
        offDays: "4",
        absentDays: 0,
        noDutyDays: 0,
      }
    );
    expect(res.basicSalary).toBe("999.90");
    expect(res.otHours).toBe("104.00");
    expect(res.otSalary).toBe("499.20");
    expect(res.exactFinalSalary).toBe("1499.10");
    expect(res.finalSalaryRounded).toBe("1499.00");
  });

  it("Model B (ALL_IN_DAILY) — 1200, 1300, 1400 packages produce zero OT", () => {
    const r1200 = calculateSupplierWorkerPayroll(
      {
        salaryModel: "ALL_IN_DAILY",
        monthlyPackage: "1200.00",
        basicPool: null,
        explicitDailyRate: null,
        otHourlyRate: null,
        shiftHours: "12",
        otHoursPerShift: "0",
        divisorDays: 30,
      },
      { totalHours: "300", offDays: "5", absentDays: 0, noDutyDays: 0 }
    );
    expect(r1200.dailyRate).toBe("40.000000");
    expect(r1200.otHours).toBe("0.00");
    expect(r1200.otSalary).toBe("0.00");
    expect(r1200.finalSalaryRounded).toBe("1200.00");

    const r1300 = calculateSupplierWorkerPayroll(
      {
        salaryModel: "ALL_IN_DAILY",
        monthlyPackage: "1300.00",
        basicPool: null,
        explicitDailyRate: null,
        otHourlyRate: null,
        shiftHours: "12",
        otHoursPerShift: "0",
        divisorDays: 30,
      },
      { totalHours: "312", offDays: "4", absentDays: 0, noDutyDays: 0 }
    );
    expect(r1300.basicSalary).toBe("1300.00");
    expect(r1300.finalSalaryRounded).toBe("1300.00");

    const r1400 = calculateSupplierWorkerPayroll(
      {
        salaryModel: "ALL_IN_DAILY",
        monthlyPackage: "1400.00",
        basicPool: null,
        explicitDailyRate: "46.66",
        otHourlyRate: null,
        shiftHours: "12",
        otHoursPerShift: "0",
        divisorDays: 30,
      },
      { totalHours: "312", offDays: "4", absentDays: 0, noDutyDays: 0 }
    );
    expect(r1400.basicSalary).toBe("1399.80");
    expect(r1400.finalSalaryRounded).toBe("1400.00");
  });

  it("31-day months: uncapped pays 31 days; capped caps at 30 days", () => {
    const baseCfg = {
      salaryModel: "ALL_IN_DAILY" as const,
      monthlyPackage: "1200.00",
      basicPool: null,
      explicitDailyRate: null,
      otHourlyRate: null,
      shiftHours: "12",
      otHoursPerShift: "0",
      divisorDays: 30,
    };

    const uncapped = calculateSupplierWorkerPayroll(baseCfg, {
      totalHours: "324", // 27 days
      offDays: "4",
      absentDays: 0,
      noDutyDays: 0,
      capTotalDaysAtDivisor: false,
    });
    expect(uncapped.wasCapped).toBe(false);
    expect(uncapped.totalDays).toBe("31.0000");
    expect(uncapped.basicSalary).toBe("1240.00");

    const capped = calculateSupplierWorkerPayroll(baseCfg, {
      totalHours: "324",
      offDays: "4",
      absentDays: 0,
      noDutyDays: 0,
      capTotalDaysAtDivisor: true,
    });
    expect(capped.wasCapped).toBe(true);
    expect(capped.totalDays).toBe("30.0000");
    expect(capped.basicSalary).toBe("1200.00");
  });
});
