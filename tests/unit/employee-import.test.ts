import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { sanitizeSpreadsheetCell } from "@/lib/exports/spreadsheet";
import { dateRangesOverlap, subtractOneDay } from "@/services/employee.service";
import {
  buildEmployeeTemplateCsv,
  buildEmployeeTemplateXlsx,
  extractRawRowsFromCsv,
  extractRawRowsFromXlsx,
  validateImportRows,
} from "@/services/employee-import-export.service";

describe("Spreadsheet formula injection protection", () => {
  it("neutralizes dangerous leading characters", () => {
    expect(sanitizeSpreadsheetCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(sanitizeSpreadsheetCell("+123")).toBe("'+123");
    expect(sanitizeSpreadsheetCell("-5")).toBe("'-5");
    expect(sanitizeSpreadsheetCell("@cmd|' /C calc'!A0")).toBe("'@cmd|' /C calc'!A0");
    expect(sanitizeSpreadsheetCell("\tcmd")).toBe("'\tcmd");
    expect(sanitizeSpreadsheetCell("\rcmd")).toBe("'\rcmd");
  });

  it("leaves safe values untouched", () => {
    expect(sanitizeSpreadsheetCell("Mohammed Ali")).toBe("Mohammed Ali");
    expect(sanitizeSpreadsheetCell("EMP001")).toBe("EMP001");
    expect(sanitizeSpreadsheetCell("")).toBe("");
    expect(sanitizeSpreadsheetCell(null)).toBe("");
  });
});

describe("Effective-dated overlap logic", () => {
  it("detects overlapping ranges including open-ended periods", () => {
    expect(dateRangesOverlap("2026-01-01", null, "2026-06-01", null)).toBe(true);
    expect(dateRangesOverlap("2026-01-01", "2026-06-30", "2026-06-30", "2026-12-31")).toBe(true);
    expect(dateRangesOverlap("2026-01-01", "2026-05-31", "2026-06-01", null)).toBe(false);
    expect(dateRangesOverlap("2026-07-01", "2026-12-31", "2026-01-01", "2026-06-30")).toBe(false);
  });

  it("subtracts one calendar day cleanly across month and leap-year boundaries", () => {
    expect(subtractOneDay("2026-03-01")).toBe("2026-02-28");
    expect(subtractOneDay("2024-03-01")).toBe("2024-02-29");
    expect(subtractOneDay("2026-01-01")).toBe("2025-12-31");
  });
});

describe("Bulk employee import validation", () => {
  it("parses and validates the downloadable CSV template", () => {
    const csv = buildEmployeeTemplateCsv();
    const extracted = extractRawRowsFromCsv(Buffer.from(csv, "utf8"));
    const result = validateImportRows(extracted.rows);
    expect(result.totalRows).toBe(1);
    expect(result.validCount).toBe(1);
    expect(result.invalidCount).toBe(0);
    expect(result.rows[0]?.basicMonthlySalary).toBe("3000.00");
    expect(result.rows[0]?.overtimeRate).toBe("15.0000");
  });

  it("parses and validates the downloadable XLSX template", async () => {
    const buffer = await buildEmployeeTemplateXlsx();
    const extracted = await extractRawRowsFromXlsx(buffer);
    const result = validateImportRows(extracted.rows);
    expect(result.totalRows).toBe(1);
    expect(result.validCount).toBe(1);
    expect(result.rows[0]?.employeeCode).toBe("EMP001");
  });

  it("flags duplicate codes in file and existing codes in database", () => {
    const result = validateImportRows(
      [
        {
          rowNumber: 2,
          values: {
            employee_code: "EMP100",
            full_name: "Alice One",
            joining_date: "2026-01-01",
            basic_monthly_salary: "3000",
          },
        },
        {
          rowNumber: 3,
          values: {
            employee_code: "emp100",
            full_name: "Alice Duplicate",
            joining_date: "2026-01-01",
            basic_monthly_salary: "3200",
          },
        },
        {
          rowNumber: 4,
          values: {
            employee_code: "EMP200",
            full_name: "Existing Staff",
            joining_date: "2025-05-01",
            basic_monthly_salary: "2800",
          },
        },
      ],
      new Set(["EMP200"])
    );

    expect(result.validCount).toBe(1);
    expect(result.duplicateInFileCount).toBe(1);
    expect(result.existingInDbCount).toBe(1);
    expect(result.rows[1]?.status).toBe("DUPLICATE_IN_FILE");
    expect(result.rows[2]?.status).toBe("EXISTING_IN_DB");
  });

  it("rejects missing fields, invalid dates, negative/malformed salary, and invalid overtime", () => {
    const result = validateImportRows([
      {
        rowNumber: 2,
        values: {
          employee_code: "",
          full_name: "A",
          joining_date: "2026-02-30",
          basic_monthly_salary: "-500",
          overtime_method: "MULTIPLIER_MAGIC",
        },
      },
      {
        rowNumber: 3,
        values: {
          employee_code: "EMP300",
          full_name: "Bob Test",
          joining_date: "2026-01-15",
          basic_monthly_salary: "abc",
          overtime_method: "FIXED_HOURLY",
          overtime_rate: "",
        },
      },
      {
        rowNumber: 4,
        values: {
          employee_code: "EMP301",
          full_name: "Carol Test",
          joining_date: "2026-01-15",
          basic_monthly_salary: "0",
          overtime_method: "",
          overtime_rate: "15",
        },
      },
    ]);

    expect(result.validCount).toBe(0);
    expect(result.invalidCount).toBe(3);
    expect(result.rows[0]?.errors.join(" ")).toContain("employee_code");
    expect(result.rows[0]?.errors.join(" ")).toContain("joining_date");
    expect(result.rows[0]?.errors.join(" ")).toContain("basic_monthly_salary");
    expect(result.rows[0]?.errors.join(" ")).toContain("overtime_method");
    expect(result.rows[1]?.errors.join(" ")).toContain("overtime_rate");
    expect(result.rows[2]?.errors.join(" ")).toContain("overtime_method is required");
  });

  it("handles 500-row XLSX import validation swiftly", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Employees");
    sheet.addRow([
      "employee_code",
      "full_name",
      "joining_date",
      "basic_monthly_salary",
      "department",
      "overtime_method",
      "overtime_rate",
    ]);
    for (let i = 1; i <= 500; i++) {
      sheet.addRow([
        `EMP${String(i).padStart(4, "0")}`,
        `Worker ${i}`,
        "2026-01-01",
        String(2500 + (i % 10) * 150),
        "Operations",
        "FIXED_HOURLY",
        String(12 + (i % 5)),
      ]);
    }
    const buf = Buffer.from(await workbook.xlsx.writeBuffer());
    const extracted = await extractRawRowsFromXlsx(buf);
    const result = validateImportRows(extracted.rows);
    expect(result.totalRows).toBe(500);
    expect(result.validCount).toBe(500);
    expect(result.invalidCount).toBe(0);
  });
});

