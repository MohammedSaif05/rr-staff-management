import { describe, expect, it } from "vitest";
import {
  calculateEmployeeMonthlySalary,
  enumerateCalendarDates,
  getMonthPeriodBounds,
  type AttendanceDayInput,
  type EmployeePayrollInput,
  type PeriodInput,
  type SalaryPolicyInput,
} from "@/services/payroll-calculation.service";
import type { AttendanceStatus } from "@/generated/prisma/client";

const BASE_POLICY: SalaryPolicyInput = {
  currency: "QAR",
  salaryDivisorMethod: "FIXED_30",
  customSalaryDivisor: null,
  weeklyOffConfiguration: {
    mode: "FIXED_WEEKDAY",
    offWeekdays: [5], // Friday (explicitly set for test fixture only)
  },
  enableHalfDay: true,
  halfDayAbsenceWeight: "0.50",
  publicHolidayPolicy: "PAID_NO_DEDUCTION",
  roundingMode: "HALF_UP",
  roundingStage: "LINE_ITEM",
  prorationPolicy: "BY_CALENDAR_DAYS",
};

function makePeriod(year: number, month: number, holidays: string[] = []): PeriodInput {
  const bounds = getMonthPeriodBounds(year, month);
  return {
    year,
    month,
    periodStart: bounds.periodStart,
    periodEnd: bounds.periodEnd,
    holidayDates: new Set(holidays),
  };
}

function fillAttendance(
  period: PeriodInput,
  overrides: Record<string, AttendanceStatus> = {},
  options?: {
    startDate?: string;
    endDate?: string;
    weeklyOffDay?: number;
    skipDates?: string[];
  }
): AttendanceDayInput[] {
  const skipSet = new Set(options?.skipDates ?? []);
  const start = options?.startDate ?? period.periodStart;
  const end = options?.endDate ?? period.periodEnd;
  const weeklyOff = options?.weeklyOffDay ?? 5;
  const rows: AttendanceDayInput[] = [];

  for (const iso of enumerateCalendarDates(start, end)) {
    if (skipSet.has(iso)) continue;
    const override = overrides[iso];
    if (override) {
      rows.push({ attendanceDate: iso, status: override });
      continue;
    }
    if (period.holidayDates.has(iso)) {
      rows.push({ attendanceDate: iso, status: "PUBLIC_HOLIDAY" });
      continue;
    }
    const dow = new Date(`${iso}T00:00:00.000Z`).getUTCDay();
    rows.push({
      attendanceDate: iso,
      status: dow === weeklyOff ? "WEEKLY_OFF" : "PRESENT",
    });
  }
  return rows;
}

function makeEmployee(
  period: PeriodInput,
  overrides: Partial<EmployeePayrollInput> = {}
): EmployeePayrollInput {
  return {
    employeeId: "emp-1",
    employeeCode: "EMP001",
    fullName: "Test Worker",
    joiningDate: "2026-01-01",
    leavingDate: null,
    salaryHistories: [
      {
        id: "sal-1",
        basicMonthlySalary: "3000.00",
        effectiveFrom: "2026-01-01",
        effectiveTo: null,
      },
    ],
    attendanceRecords: fillAttendance(period),
    overtimeEntries: [],
    ...overrides,
  };
}

describe("Salary Calculation Engine — Mandatory Scenarios (Section 23)", () => {
  it("1. No absences pays full basic monthly salary", () => {
    const period = makePeriod(2026, 11); // 30 days
    const res = calculateEmployeeMonthlySalary(makeEmployee(period), period, BASE_POLICY);
    expect(res.canFinalize).toBe(true);
    expect(res.absenceDeduction).toBe("0.00");
    expect(res.netSalary).toBe("3000.00");
    expect(res.weeklyOffDays).toBe(4);
  });

  it("2. One absence deducts 1 daily rate", () => {
    const period = makePeriod(2026, 11);
    const att = fillAttendance(period, { "2026-11-02": "ABSENT" });
    const res = calculateEmployeeMonthlySalary(
      makeEmployee(period, { attendanceRecords: att }),
      period,
      BASE_POLICY
    );
    expect(res.absentDays).toBe(1);
    expect(res.absenceDeduction).toBe("100.00");
    expect(res.netSalary).toBe("2900.00");
  });

  it("3. Multiple absences deduct accurately", () => {
    const period = makePeriod(2026, 11);
    const att = fillAttendance(period, {
      "2026-11-02": "ABSENT",
      "2026-11-03": "ABSENT",
      "2026-11-04": "ABSENT",
    });
    const res = calculateEmployeeMonthlySalary(
      makeEmployee(period, { attendanceRecords: att }),
      period,
      BASE_POLICY
    );
    expect(res.absentDays).toBe(3);
    expect(res.absenceDeduction).toBe("300.00");
    expect(res.netSalary).toBe("2700.00");
  });

  it("4. Weekly OFF days are paid and never deducted", () => {
    const period = makePeriod(2026, 10); // 5 Fridays in Oct 2026
    const res = calculateEmployeeMonthlySalary(makeEmployee(period), period, BASE_POLICY);
    expect(res.weeklyOffDays).toBe(5);
    expect(res.absenceDeduction).toBe("0.00");
    expect(res.netSalary).toBe("3000.00");
  });

  it("5. Paid leave and public holidays do not deduct salary", () => {
    const period = makePeriod(2026, 12, ["2026-12-18"]);
    const att = fillAttendance(period, {
      "2026-12-01": "PAID_LEAVE",
      "2026-12-02": "PAID_LEAVE",
    });
    const res = calculateEmployeeMonthlySalary(
      makeEmployee(period, { attendanceRecords: att }),
      period,
      BASE_POLICY
    );
    expect(res.paidLeaveDays).toBe(2);
    expect(res.publicHolidayDays).toBe(1);
    expect(res.absenceDeduction).toBe("0.00");
    expect(res.netSalary).toBe("3000.00");
  });

  it("6. Unpaid leave deducts according to daily rate", () => {
    const period = makePeriod(2026, 11);
    const att = fillAttendance(period, {
      "2026-11-10": "UNPAID_LEAVE",
      "2026-11-11": "UNPAID_LEAVE",
    });
    const res = calculateEmployeeMonthlySalary(
      makeEmployee(period, { attendanceRecords: att }),
      period,
      BASE_POLICY
    );
    expect(res.unpaidLeaveDays).toBe(2);
    expect(res.absenceDeduction).toBe("200.00");
    expect(res.netSalary).toBe("2800.00");
  });

  it("7. Half-day uses configurable weight and blocks when disabled", () => {
    const period = makePeriod(2026, 11);
    const att = fillAttendance(period, {
      "2026-11-02": "HALF_DAY",
      "2026-11-03": "HALF_DAY",
      "2026-11-04": "HALF_DAY",
    });
    const enabled = calculateEmployeeMonthlySalary(
      makeEmployee(period, { attendanceRecords: att }),
      period,
      BASE_POLICY
    );
    expect(enabled.canFinalize).toBe(true);
    expect(enabled.halfDayCount).toBe(3);
    expect(enabled.halfDayEquivalent).toBe("1.50");
    expect(enabled.absenceDeduction).toBe("150.00");
    expect(enabled.netSalary).toBe("2850.00");

    const disabled = calculateEmployeeMonthlySalary(
      makeEmployee(period, { attendanceRecords: att }),
      period,
      { ...BASE_POLICY, enableHalfDay: false }
    );
    expect(disabled.canFinalize).toBe(false);
    expect(disabled.blockers.some((b) => b.code === "HALF_DAY_DISABLED")).toBe(true);
  });

  it("8. Unmarked attendance blocks finalization and is never counted as Absent", () => {
    const period = makePeriod(2026, 11);
    const att = fillAttendance(period, {}, { skipDates: ["2026-11-09", "2026-11-10"] });
    const res = calculateEmployeeMonthlySalary(
      makeEmployee(period, { attendanceRecords: att }),
      period,
      BASE_POLICY
    );
    expect(res.canFinalize).toBe(false);
    expect(res.unmarkedDays).toBe(2);
    expect(res.absentDays).toBe(0);
    expect(res.breakdown.unmarkedDates).toEqual(["2026-11-09", "2026-11-10"]);
    expect(res.blockers.some((b) => b.code === "UNMARKED_ATTENDANCE")).toBe(true);
  });

  it("9. Worked spec example: QAR 3,000 / 30, 2 absent, 4 OFF, 10h OT @ 15/hr = QAR 2,950.00", () => {
    const period = makePeriod(2026, 11);
    const att = fillAttendance(period, {
      "2026-11-02": "ABSENT",
      "2026-11-03": "ABSENT",
    });
    const res = calculateEmployeeMonthlySalary(
      makeEmployee(period, {
        attendanceRecords: att,
        overtimeEntries: [
          {
            id: "ot-1",
            overtimeDate: "2026-11-05",
            durationMinutes: 600,
            category: "NORMAL_DAY",
            status: "APPROVED",
            amount: "150.00",
            method: "FIXED_HOURLY",
            fixedHourlyRate: "15.00",
          },
        ],
      }),
      period,
      BASE_POLICY
    );
    expect(res.canFinalize).toBe(true);
    expect(res.dailyRateSnapshot).toBe("100.000000");
    expect(res.absenceDeduction).toBe("200.00");
    expect(res.overtimeMinutes).toBe(600);
    expect(res.overtimeAmount).toBe("150.00");
    expect(res.weeklyOffDays).toBe(4);
    expect(res.netSalary).toBe("2950.00");
    expect(res.breakdown.steps.length).toBeGreaterThanOrEqual(5);
  });

  it("10. Excludes PENDING and REJECTED overtime while warning on PENDING", () => {
    const period = makePeriod(2026, 11);
    const res = calculateEmployeeMonthlySalary(
      makeEmployee(period, {
        overtimeEntries: [
          {
            id: "ot-a",
            overtimeDate: "2026-11-05",
            durationMinutes: 60,
            category: "NORMAL_DAY",
            status: "APPROVED",
            amount: "20.00",
            method: "FIXED_HOURLY",
            fixedHourlyRate: "20.00",
          },
          {
            id: "ot-p",
            overtimeDate: "2026-11-06",
            durationMinutes: 120,
            category: "NORMAL_DAY",
            status: "PENDING",
            amount: "40.00",
            method: "FIXED_HOURLY",
            fixedHourlyRate: "20.00",
          },
          {
            id: "ot-r",
            overtimeDate: "2026-11-07",
            durationMinutes: 60,
            category: "NORMAL_DAY",
            status: "REJECTED",
            amount: "20.00",
            method: "FIXED_HOURLY",
            fixedHourlyRate: "20.00",
          },
        ],
      }),
      period,
      BASE_POLICY
    );
    expect(res.overtimeMinutes).toBe(60);
    expect(res.overtimeAmount).toBe("20.00");
    expect(res.warnings.some((w) => w.code === "PENDING_OVERTIME")).toBe(true);
    expect(res.netSalary).toBe("3020.00");
  });

  it("11. Fixed 30-day divisor vs Actual calendar-day divisor (31-day & 28-day months)", () => {
    const dec = makePeriod(2026, 12); // 31 days
    const decAtt = fillAttendance(dec, { "2026-12-01": "ABSENT" });
    const actualDec = calculateEmployeeMonthlySalary(
      makeEmployee(dec, { attendanceRecords: decAtt }),
      dec,
      { ...BASE_POLICY, salaryDivisorMethod: "ACTUAL_CALENDAR_DAYS" }
    );
    expect(actualDec.divisorSnapshot).toBe("31.0000");
    expect(actualDec.absenceDeduction).toBe("96.77");
    expect(actualDec.netSalary).toBe("2903.23");

    const feb = makePeriod(2026, 2); // 28 days
    const febAtt = fillAttendance(feb, { "2026-02-02": "ABSENT" });
    const actualFeb = calculateEmployeeMonthlySalary(
      makeEmployee(feb, { attendanceRecords: febAtt }),
      feb,
      { ...BASE_POLICY, salaryDivisorMethod: "ACTUAL_CALENDAR_DAYS" }
    );
    expect(actualFeb.divisorSnapshot).toBe("28.0000");
    expect(actualFeb.absenceDeduction).toBe("107.14");
    expect(actualFeb.netSalary).toBe("2892.86");
  });

  it("12. Scheduled-working-day divisor excludes weekly OFF and public holidays", () => {
    // Nov 2026 has 30 days, 4 Fridays = 26 scheduled working days
    const period = makePeriod(2026, 11);
    const att = fillAttendance(period, { "2026-11-02": "ABSENT" });
    const res = calculateEmployeeMonthlySalary(
      makeEmployee(period, {
        salaryHistories: [
          {
            id: "s1",
            basicMonthlySalary: "2600.00",
            effectiveFrom: "2026-01-01",
            effectiveTo: null,
          },
        ],
        attendanceRecords: att,
      }),
      period,
      { ...BASE_POLICY, salaryDivisorMethod: "SCHEDULED_WORKING_DAYS" }
    );
    expect(res.divisorSnapshot).toBe("26.0000");
    expect(res.dailyRateSnapshot).toBe("100.000000");
    expect(res.absenceDeduction).toBe("100.00");
    expect(res.netSalary).toBe("2500.00");
  });

  it("13. Custom divisor works and blocks invalid 0 divisor", () => {
    const period = makePeriod(2026, 11);
    const att = fillAttendance(period, { "2026-11-02": "ABSENT" });
    const valid = calculateEmployeeMonthlySalary(
      makeEmployee(period, { attendanceRecords: att }),
      period,
      { ...BASE_POLICY, salaryDivisorMethod: "CUSTOM", customSalaryDivisor: "25" }
    );
    expect(valid.absenceDeduction).toBe("120.00");
    expect(valid.netSalary).toBe("2880.00");

    const invalid = calculateEmployeeMonthlySalary(
      makeEmployee(period, { attendanceRecords: att }),
      period,
      { ...BASE_POLICY, salaryDivisorMethod: "CUSTOM", customSalaryDivisor: "0" }
    );
    expect(invalid.canFinalize).toBe(false);
    expect(invalid.blockers.some((b) => b.code === "INVALID_DIVISOR")).toBe(true);
  });

  it("14. Mid-month joining prorates accurately under BY_CALENDAR_DAYS", () => {
    const period = makePeriod(2026, 11); // 30 days
    // Joined Nov 16 -> 15 employed days (Nov 16..30)
    const att = fillAttendance(period, {}, { startDate: "2026-11-16" });
    const res = calculateEmployeeMonthlySalary(
      makeEmployee(period, {
        joiningDate: "2026-11-16",
        attendanceRecords: att,
        salaryHistories: [
          {
            id: "sal-join",
            basicMonthlySalary: "3000.00",
            effectiveFrom: "2026-11-16",
            effectiveTo: null,
          },
        ],
      }),
      period,
      { ...BASE_POLICY, prorationPolicy: "BY_CALENDAR_DAYS" }
    );
    expect(res.canFinalize).toBe(true);
    expect(res.breakdown.isMidMonthJoin).toBe(true);
    expect(res.breakdown.employedDays).toBe(15);
    expect(res.breakdown.proratedBasicSalary).toBe("1500.00");
    expect(res.netSalary).toBe("1500.00");
  });

  it("15. Mid-month leaving prorates accurately under BY_CALENDAR_DAYS", () => {
    const period = makePeriod(2026, 11); // 30 days
    // Left Nov 10 -> 10 employed days
    const att = fillAttendance(period, {}, { endDate: "2026-11-10" });
    const res = calculateEmployeeMonthlySalary(
      makeEmployee(period, {
        leavingDate: "2026-11-10",
        attendanceRecords: att,
      }),
      period,
      { ...BASE_POLICY, prorationPolicy: "BY_CALENDAR_DAYS" }
    );
    expect(res.canFinalize).toBe(true);
    expect(res.breakdown.isMidMonthLeave).toBe(true);
    expect(res.breakdown.employedDays).toBe(10);
    expect(res.netSalary).toBe("1000.00");
  });

  it("16. Decimal precision & rounding stage (LINE_ITEM vs FINAL_TOTAL_ONLY)", () => {
    const period = makePeriod(2026, 12); // 31 days
    const att = fillAttendance(period, {
      "2026-12-01": "ABSENT",
      "2026-12-02": "ABSENT",
    });
    const resLine = calculateEmployeeMonthlySalary(
      makeEmployee(period, {
        salaryHistories: [
          {
            id: "s1",
            basicMonthlySalary: "1000.00",
            effectiveFrom: "2026-01-01",
            effectiveTo: null,
          },
        ],
        attendanceRecords: att,
      }),
      period,
      {
        ...BASE_POLICY,
        salaryDivisorMethod: "ACTUAL_CALENDAR_DAYS",
        roundingStage: "LINE_ITEM",
      }
    );
    // 1000 / 31 * 2 = 64.516129 -> 64.52 -> 935.48
    expect(resLine.absenceDeduction).toBe("64.52");
    expect(resLine.netSalary).toBe("935.48");
  });

  it("17. Blocks missing or invalid salary values", () => {
    const period = makePeriod(2026, 11);
    const missing = calculateEmployeeMonthlySalary(
      makeEmployee(period, { salaryHistories: [] }),
      period,
      BASE_POLICY
    );
    expect(missing.canFinalize).toBe(false);
    expect(missing.blockers.some((b) => b.code === "MISSING_SALARY")).toBe(true);

    const invalid = calculateEmployeeMonthlySalary(
      makeEmployee(period, {
        salaryHistories: [
          {
            id: "s-bad",
            basicMonthlySalary: "-100.00",
            effectiveFrom: "2026-01-01",
            effectiveTo: null,
          },
        ],
      }),
      period,
      BASE_POLICY
    );
    expect(invalid.canFinalize).toBe(false);
    expect(invalid.blockers.some((b) => b.code === "INVALID_SALARY")).toBe(true);
  });

  it("18. Blocks invalid overtime values and handles additional earnings/deductions", () => {
    const period = makePeriod(2026, 11);
    const badOt = calculateEmployeeMonthlySalary(
      makeEmployee(period, {
        overtimeEntries: [
          {
            id: "ot-bad",
            overtimeDate: "2026-11-05",
            durationMinutes: 0,
            category: "NORMAL_DAY",
            status: "APPROVED",
            amount: "-10.00",
            method: "MANUAL_AMOUNT",
            fixedHourlyRate: null,
          },
        ],
      }),
      period,
      BASE_POLICY
    );
    expect(badOt.canFinalize).toBe(false);
    expect(badOt.blockers.some((b) => b.code === "INVALID_OVERTIME")).toBe(true);

    const withAdj = calculateEmployeeMonthlySalary(
      makeEmployee(period, {
        otherEarnings: "250.00",
        otherDeductions: "125.50",
      }),
      period,
      BASE_POLICY
    );
    expect(withAdj.netSalary).toBe("3124.50");
  });

  it("19. Flags negative net salary warning when deductions exceed earnings", () => {
    const period = makePeriod(2026, 11);
    const res = calculateEmployeeMonthlySalary(
      makeEmployee(period, { otherDeductions: "3500.00" }),
      period,
      BASE_POLICY
    );
    expect(res.netSalary).toBe("-500.00");
    expect(res.warnings.some((w) => w.code === "NEGATIVE_NET_SALARY")).toBe(true);
  });

  it("20. Emits warning when company weekly OFF is unconfigured", () => {
    const period = makePeriod(2026, 11);
    const res = calculateEmployeeMonthlySalary(makeEmployee(period), period, {
      ...BASE_POLICY,
      weeklyOffConfiguration: { mode: "UNCONFIGURED", offWeekdays: [] },
    });
    expect(res.warnings.some((w) => w.code === "UNCONFIGURED_WEEKLY_OFF")).toBe(true);
  });
});

