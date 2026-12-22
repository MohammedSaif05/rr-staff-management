import { describe, expect, it } from "vitest";
import Decimal from "decimal.js";
import {
  calculateEmployeeMonthlySalary,
  enumerateCalendarDates,
  getMonthPeriodBounds,
  type AttendanceDayInput,
  type SalaryPolicyInput,
} from "@/services/payroll-calculation.service";
import { generatePayrollSummaryPdfBuffer } from "@/services/pdf-generator.service";
import type {
  PayrollItemView,
  PayrollPeriodView,
} from "@/services/payroll-period.service";

const POLICY_FIXED_30: SalaryPolicyInput = {
  currency: "QAR",
  salaryDivisorMethod: "FIXED_30",
  customSalaryDivisor: null,
  weeklyOffConfiguration: {
    mode: "FIXED_WEEKDAY",
    offWeekdays: [5],
  },
  enableHalfDay: true,
  halfDayAbsenceWeight: "0.50",
  publicHolidayPolicy: "PAID_NO_DEDUCTION",
  roundingMode: "HALF_UP",
  roundingStage: "LINE_ITEM",
  prorationPolicy: "BY_CALENDAR_DAYS",
};

describe("120-Employee End-to-End Calculation & Performance Scenario (Section 23)", () => {
  it("blocks payroll when any of 120 staff have unmarked attendance, then computes exact verified totals and PDF once resolved", async () => {
    const startMs = performance.now();
    const bounds = getMonthPeriodBounds(2026, 11); // 30 days, 4 Fridays
    const allDates = enumerateCalendarDates(bounds.periodStart, bounds.periodEnd);
    const period = {
      year: 2026,
      month: 11,
      periodStart: bounds.periodStart,
      periodEnd: bounds.periodEnd,
      holidayDates: new Set<string>(),
    };

    const buildEmployee = (idx: number, leaveUnmarked: boolean) => {
      const salary = 2200 + (idx % 20) * 200; // QAR 2,200 .. 6,000
      const otRate = 12 + (idx % 10) * 1.5; // QAR 12 .. 25.5/hr
      const absentCount = idx % 5 === 0 ? 2 : idx % 3 === 0 ? 1 : 0;
      const otMinutes = idx % 2 === 0 ? 180 : 0; // 3 hrs approved OT for half the staff
      const otAmount = new Decimal(otMinutes).div(60).mul(otRate).toDecimalPlaces(2);

      const workingDates = allDates.filter(
        (d) => new Date(`${d}T00:00:00.000Z`).getUTCDay() !== 5
      );
      const absentSet = new Set(workingDates.slice(0, absentCount));

      const attendanceRecords: AttendanceDayInput[] = [];
      for (const d of allDates) {
        if (leaveUnmarked && d === workingDates[workingDates.length - 1]) {
          continue; // Intentionally leave last day unmarked
        }
        const isOff = new Date(`${d}T00:00:00.000Z`).getUTCDay() === 5;
        attendanceRecords.push({
          attendanceDate: d,
          status: isOff ? "WEEKLY_OFF" : absentSet.has(d) ? "ABSENT" : "PRESENT",
        });
      }

      return {
        input: {
          employeeId: `emp-${idx}`,
          employeeCode: `RR${String(idx).padStart(4, "0")}`,
          fullName: `Staff Member ${idx}`,
          joiningDate: "2026-01-01",
          leavingDate: null,
          salaryHistories: [
            {
              id: `sal-${idx}`,
              basicMonthlySalary: salary.toFixed(2),
              effectiveFrom: "2026-01-01",
              effectiveTo: null,
            },
          ],
          attendanceRecords,
          overtimeEntries:
            otMinutes > 0
              ? [
                  {
                    id: `ot-${idx}`,
                    overtimeDate: "2026-11-12",
                    durationMinutes: otMinutes,
                    category: "NORMAL_DAY" as const,
                    status: "APPROVED" as const,
                    amount: otAmount.toFixed(2),
                    method: "FIXED_HOURLY",
                    fixedHourlyRate: otRate.toFixed(2),
                  },
                ]
              : [],
        },
        // Independently computed expected values
        expectedBasic: new Decimal(salary),
        expectedDeduction: new Decimal(salary)
          .div(30)
          .mul(absentCount)
          .toDecimalPlaces(2, Decimal.ROUND_HALF_UP),
        expectedOt: otAmount,
      };
    };

    // 1. Leave 3 employees with 1 unmarked day each -> must block finalization!
    const blockedSet = Array.from({ length: 120 }, (_, i) =>
      buildEmployee(i + 1, i === 5 || i === 42 || i === 119)
    );
    const blockedResults = blockedSet.map((e) =>
      calculateEmployeeMonthlySalary(e.input, period, POLICY_FIXED_30)
    );
    const blockedCount = blockedResults.filter((r) => !r.canFinalize).length;
    expect(blockedCount).toBe(3);

    // 2. Resolve missing attendance -> all 120 pass and match independent math!
    const resolvedSet = Array.from({ length: 120 }, (_, i) =>
      buildEmployee(i + 1, false)
    );
    let expectedTotalNet = new Decimal(0);
    let actualTotalNet = new Decimal(0);

    const pdfItems: PayrollItemView[] = [];
    for (const item of resolvedSet) {
      const res = calculateEmployeeMonthlySalary(item.input, period, POLICY_FIXED_30);
      expect(res.canFinalize).toBe(true);
      expect(res.weeklyOffDays).toBe(4); // Weekly OFF always paid

      const independentNet = item.expectedBasic
        .sub(item.expectedDeduction)
        .add(item.expectedOt)
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

      expect(res.netSalary).toBe(independentNet.toFixed(2));
      expectedTotalNet = expectedTotalNet.add(independentNet);
      actualTotalNet = actualTotalNet.add(res.netSalary);

      pdfItems.push({
        id: res.employeeId,
        employeeId: res.employeeId,
        employeeCode: res.employeeCode,
        fullName: res.fullName,
        department: "Operations",
        designation: "Crew",
        basicSalarySnapshot: res.basicSalarySnapshot,
        divisorSnapshot: res.divisorSnapshot,
        dailyRateSnapshot: res.dailyRateSnapshot,
        scheduledDays: res.scheduledDays,
        presentDays: res.presentDays,
        weeklyOffDays: res.weeklyOffDays,
        paidLeaveDays: res.paidLeaveDays,
        unpaidLeaveDays: res.unpaidLeaveDays,
        publicHolidayDays: res.publicHolidayDays,
        absentDays: res.absentDays,
        halfDayCount: res.halfDayCount,
        halfDayEquivalent: res.halfDayEquivalent,
        prorationFactor: res.prorationFactor,
        absenceDeduction: res.absenceDeduction,
        overtimeMinutes: res.overtimeMinutes,
        overtimeAmount: res.overtimeAmount,
        otherEarnings: "0.00",
        otherDeductions: "0.00",
        netSalary: res.netSalary,
        calculationBreakdown: res.breakdown,
      });
    }

    expect(actualTotalNet.toFixed(2)).toBe(expectedTotalNet.toFixed(2));

    // 3. Verify 120-employee multi-page PDF report generation succeeds cleanly
    const mockPeriod: PayrollPeriodView = {
      id: "p-120",
      year: 2026,
      month: 11,
      periodStart: bounds.periodStart,
      periodEnd: bounds.periodEnd,
      status: "LOCKED",
      policySnapshot: POLICY_FIXED_30,
      validationSummary: null,
      approvedBy: "Babu",
      approvedAt: new Date().toISOString(),
      lockedBy: "Babu",
      lockedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      totals: {
        employeeCount: 120,
        basicSalaryTotal: "0.00",
        absenceDeductionTotal: "0.00",
        overtimeMinutesTotal: 10800,
        overtimeAmountTotal: "0.00",
        otherEarningsTotal: "0.00",
        otherDeductionsTotal: "0.00",
        netSalaryTotal: actualTotalNet.toFixed(2),
      },
      items: pdfItems,
    };

    const pdf = await generatePayrollSummaryPdfBuffer("Refined Radiance", mockPeriod);
    expect(pdf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(pdf.byteLength).toBeGreaterThan(5000);

    const elapsedMs = performance.now() - startMs;
    // Expect full 120-staff calc + multi-page PDF in well under 3 seconds
    expect(elapsedMs).toBeLessThan(3000);
  });
});

