import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import {
  generateBulkPayslipsZipBuffer,
  generatePayrollSummaryPdfBuffer,
  generatePayslipPdfBuffer,
} from "@/services/pdf-generator.service";
import type {
  PayrollItemView,
  PayrollPeriodView,
} from "@/services/payroll-period.service";

const SAMPLE_ITEM: PayrollItemView = {
  id: "item-1",
  employeeId: "emp-1",
  employeeCode: "EMP001",
  fullName: "Sample Worker",
  department: "Operations",
  designation: "Technician",
  basicSalarySnapshot: "3000.00",
  divisorSnapshot: "30.0000",
  dailyRateSnapshot: "100.000000",
  scheduledDays: 26,
  presentDays: 24,
  weeklyOffDays: 4,
  paidLeaveDays: 0,
  unpaidLeaveDays: 0,
  publicHolidayDays: 0,
  absentDays: 2,
  halfDayCount: 0,
  halfDayEquivalent: "0.00",
  prorationFactor: "1.000000",
  absenceDeduction: "200.00",
  overtimeMinutes: 600,
  overtimeAmount: "150.00",
  otherEarnings: "0.00",
  otherDeductions: "0.00",
  netSalary: "2950.00",
  calculationBreakdown: {
    currency: "QAR",
    periodStart: "2026-11-01",
    periodEnd: "2026-11-30",
    calendarDaysInMonth: 30,
    employedDays: 30,
    isMidMonthJoin: false,
    isMidMonthLeave: false,
    salaryHistoryId: "sal-1",
    salaryEffectiveFrom: "2026-01-01",
    salaryEffectiveTo: null,
    basicMonthlySalary: "3000.00",
    divisorMethod: "FIXED_30",
    divisorValue: "30.0000",
    dailyRate: "100.000000",
    prorationPolicy: "BY_CALENDAR_DAYS",
    prorationFactor: "1.000000",
    proratedBasicSalary: "3000.00",
    scheduledWorkingDays: 26,
    presentDays: 24,
    weeklyOffDays: 4,
    paidLeaveDays: 0,
    unpaidLeaveDays: 0,
    publicHolidayDays: 0,
    absentDays: 2,
    halfDayCount: 0,
    halfDayWeight: "0.50",
    halfDayEquivalent: "0.00",
    unpaidAbsenceEquivalentDays: "2.00",
    unmarkedDays: 0,
    unmarkedDates: [],
    absenceDeduction: "200.00",
    basicSalaryPayable: "2800.00",
    overtimeMinutes: 600,
    overtimeAmount: "150.00",
    approvedOvertimeItems: [],
    pendingOvertimeCount: 0,
    otherEarnings: "0.00",
    otherDeductions: "0.00",
    roundingMode: "HALF_UP",
    roundingStage: "LINE_ITEM",
    netSalary: "2950.00",
    steps: [
      { label: "Daily Rate", formula: "3000.00 / 30", result: "QAR 100.000000" },
      { label: "Absence Deduction", formula: "100.00 × 2", result: "QAR 200.00" },
      { label: "Final Net Salary", formula: "2800.00 + 150.00", result: "QAR 2950.00" },
    ],
    issues: [],
  },
};

const SAMPLE_PERIOD: PayrollPeriodView = {
  id: "period-1",
  year: 2026,
  month: 11,
  periodStart: "2026-11-01",
  periodEnd: "2026-11-30",
  status: "LOCKED",
  policySnapshot: null,
  validationSummary: null,
  approvedBy: "Babu",
  approvedAt: "2026-12-01T10:00:00.000Z",
  lockedBy: "Babu",
  lockedAt: "2026-12-01T10:05:00.000Z",
  updatedAt: "2026-12-01T10:05:00.000Z",
  totals: {
    employeeCount: 1,
    basicSalaryTotal: "3000.00",
    absenceDeductionTotal: "200.00",
    overtimeMinutesTotal: 600,
    overtimeAmountTotal: "150.00",
    otherEarningsTotal: "0.00",
    otherDeductionsTotal: "0.00",
    netSalaryTotal: "2950.00",
  },
  items: [SAMPLE_ITEM],
};

describe("PDF payslips, payroll report, and bulk ZIP exports", () => {
  it("generates a valid individual PDF payslip", async () => {
    const pdf = await generatePayslipPdfBuffer(
      "RR Cleaning Qatar",
      2026,
      11,
      SAMPLE_ITEM,
      "LOCKED"
    );
    expect(pdf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(pdf.byteLength).toBeGreaterThan(1000);
  });

  it("generates a valid consolidated landscape payroll PDF report", async () => {
    const pdf = await generatePayrollSummaryPdfBuffer(
      "RR Cleaning Qatar",
      SAMPLE_PERIOD
    );
    expect(pdf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(pdf.byteLength).toBeGreaterThan(1000);
  });

  it("generates a valid ZIP archive containing employee PDF payslips", async () => {
    const zipBuf = await generateBulkPayslipsZipBuffer(
      "RR Cleaning Qatar",
      SAMPLE_PERIOD
    );
    expect(zipBuf.subarray(0, 2).toString("ascii")).toBe("PK");
    const loaded = await JSZip.loadAsync(zipBuf);
    const fileNames = Object.keys(loaded.files);
    expect(fileNames.some((name) => name.endsWith("EMP001-payslip.pdf"))).toBe(true);
  });
});

