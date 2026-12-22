import ExcelJS from "exceljs";
import Decimal from "decimal.js";
import { parse as parseCsv } from "csv-parse/sync";
import { stringify as stringifyCsv } from "csv-stringify/sync";
import { prisma } from "@/lib/db/prisma";
import {
  formatCalendarDate,
  getTodayInQatar,
  parseCalendarDate,
} from "@/lib/dates/qatar";
import {
  EMPLOYEE_IMPORT_HEADERS,
  normalizeHeader,
  REQUIRED_IMPORT_HEADERS,
  sanitizeSpreadsheetCell,
} from "@/lib/exports/spreadsheet";
import { isValidDecimalString } from "@/lib/validation/employee";
import { ServiceError } from "@/services/employee.service";
import type { EmploymentStatus } from "@/generated/prisma/client";

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMPORT_ROWS = 2000;

export type ImportRowStatus =
  | "VALID"
  | "INVALID"
  | "DUPLICATE_IN_FILE"
  | "EXISTING_IN_DB";

export interface ParsedImportRow {
  rowNumber: number;
  employeeCode: string;
  fullName: string;
  joiningDate: string;
  basicMonthlySalary: string;
  phone: string;
  email: string;
  department: string;
  designation: string;
  overtimeMethod: string;
  overtimeRate: string;
  status: ImportRowStatus;
  errors: string[];
}

export interface ImportPreviewResult {
  fileName: string;
  totalRows: number;
  validCount: number;
  invalidCount: number;
  duplicateInFileCount: number;
  existingInDbCount: number;
  rows: ParsedImportRow[];
}

function cellToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    return formatCalendarDate(value);
  }
  if (typeof value === "object") {
    if ("text" in value && typeof value.text === "string") {
      return value.text.trim();
    }
    if ("result" in value && value.result !== undefined && value.result !== null) {
      return value.result instanceof Date
        ? formatCalendarDate(value.result)
        : String(value.result).trim();
    }
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText
        .map((part) => part.text)
        .join("")
        .trim();
    }
    return "";
  }
  return String(value).trim();
}

function normalizeDateInput(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    return cleaned;
  }
  // Support ISO datetime strings emitted by some spreadsheet tools
  const isoMatch = /^(\d{4}-\d{2}-\d{2})T/.exec(cleaned);
  if (isoMatch?.[1]) {
    return isoMatch[1];
  }
  return cleaned;
}

export function extractRawRowsFromCsv(buffer: Buffer): {
  headers: string[];
  rows: Array<{ rowNumber: number; values: Record<string, string> }>;
} {
  let records: string[][];
  try {
    records = parseCsv(buffer.toString("utf8"), {
      bom: true,
      skip_empty_lines: true,
      relax_column_count: true,
      trim: true,
    }) as string[][];
  } catch {
    throw new ServiceError("Could not parse CSV file. Verify the file format.", 400);
  }

  if (records.length === 0) {
    throw new ServiceError("Uploaded file is empty.", 400);
  }

  const rawHeaders = records[0] ?? [];
  const headers = rawHeaders.map(normalizeHeader);

  const missingHeaders = REQUIRED_IMPORT_HEADERS.filter(
    (req) => !headers.includes(req)
  );
  if (missingHeaders.length > 0) {
    throw new ServiceError(
      `Missing required column(s): ${missingHeaders.join(", ")}`,
      400
    );
  }

  const rows: Array<{ rowNumber: number; values: Record<string, string> }> = [];
  for (let i = 1; i < records.length; i++) {
    const line = records[i] ?? [];
    const values: Record<string, string> = {};
    let hasContent = false;
    headers.forEach((header, idx) => {
      if (!header) return;
      const cell = (line[idx] ?? "").trim();
      if (cell) hasContent = true;
      values[header] = cell;
    });
    if (hasContent) {
      rows.push({ rowNumber: i + 1, values });
    }
  }

  return { headers, rows };
}

export async function extractRawRowsFromXlsx(buffer: Buffer): Promise<{
  headers: string[];
  rows: Array<{ rowNumber: number; values: Record<string, string> }>;
}> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  } catch {
    throw new ServiceError(
      "Could not read XLSX workbook. Download the template and save as .xlsx.",
      400
    );
  }

  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount === 0) {
    throw new ServiceError("Uploaded workbook contains no worksheets or rows.", 400);
  }

  const headerRow = sheet.getRow(1);
  const headers: string[] = [];
  const maxCols = Math.max(headerRow.cellCount, EMPLOYEE_IMPORT_HEADERS.length);
  for (let c = 1; c <= maxCols; c++) {
    const val = cellToString(headerRow.getCell(c).value);
    headers.push(normalizeHeader(val));
  }

  const missingHeaders = REQUIRED_IMPORT_HEADERS.filter(
    (req) => !headers.includes(req)
  );
  if (missingHeaders.length > 0) {
    throw new ServiceError(
      `Missing required column(s): ${missingHeaders.join(", ")}`,
      400
    );
  }

  const rows: Array<{ rowNumber: number; values: Record<string, string> }> = [];
  for (let r = 2; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const values: Record<string, string> = {};
    let hasContent = false;
    headers.forEach((header, idx) => {
      if (!header) return;
      const cell = cellToString(row.getCell(idx + 1).value);
      if (cell) hasContent = true;
      values[header] = cell;
    });
    if (hasContent) {
      rows.push({ rowNumber: r, values });
    }
  }

  return { headers, rows };
}

/**
 * Pure row validator (no DB queries) so it can be thoroughly unit tested.
 */
export function validateImportRows(
  rawRows: Array<{ rowNumber: number; values: Record<string, string> }>,
  existingCodes: Set<string> = new Set()
): ImportPreviewResult & { fileName: string } {
  if (rawRows.length > MAX_IMPORT_ROWS) {
    throw new ServiceError(
      `Import exceeds the maximum of ${MAX_IMPORT_ROWS} rows per upload.`,
      400
    );
  }

  const seenCodes = new Set<string>();
  const rows: ParsedImportRow[] = [];

  for (const { rowNumber, values } of rawRows) {
    const errors: string[] = [];
    const rawCode = (values.employee_code ?? "").trim().toUpperCase();
    const fullName = (values.full_name ?? "").trim();
    const joiningDate = normalizeDateInput(values.joining_date ?? "");
    const salaryRaw = (values.basic_monthly_salary ?? "").replace(/,/g, "").trim();
    const phone = (values.phone ?? "").trim();
    const email = (values.email ?? "").trim().toLowerCase();
    const department = (values.department ?? "").trim();
    const designation = (values.designation ?? "").trim();
    const overtimeMethodRaw = (values.overtime_method ?? "")
      .trim()
      .toUpperCase()
      .replace(/[\s-]+/g, "_");
    const overtimeRateRaw = (values.overtime_rate ?? "").replace(/,/g, "").trim();

    if (!rawCode) {
      errors.push("employee_code is required");
    } else if (rawCode.length > 40 || !/^[A-Z0-9._-]+$/.test(rawCode)) {
      errors.push("employee_code must use letters, numbers, '.', '_', or '-' (max 40 chars)");
    }

    if (fullName.length < 2) {
      errors.push("full_name is required (min 2 chars)");
    } else if (fullName.length > 120) {
      errors.push("full_name must be 120 characters or less");
    }

    if (!joiningDate) {
      errors.push("joining_date is required (YYYY-MM-DD)");
    } else {
      try {
        parseCalendarDate(joiningDate);
      } catch {
        errors.push(`Invalid joining_date "${joiningDate}" (expected YYYY-MM-DD)`);
      }
    }

    if (!salaryRaw) {
      errors.push("basic_monthly_salary is required");
    } else if (!isValidDecimalString(salaryRaw, { allowZero: false, maxDecimals: 2 })) {
      errors.push(
        `Invalid basic_monthly_salary "${values.basic_monthly_salary}" (must be a positive number with up to 2 decimals)`
      );
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.push(`Invalid email "${email}"`);
    }

    if (phone.length > 40) {
      errors.push("phone must be 40 characters or less");
    }

    let overtimeMethod = "";
    let overtimeRate = "";
    if (overtimeMethodRaw) {
      if (overtimeMethodRaw === "FIXED_HOURLY") {
        overtimeMethod = "FIXED_HOURLY";
        if (
          !overtimeRateRaw ||
          !isValidDecimalString(overtimeRateRaw, {
            allowZero: false,
            maxDecimals: 4,
            max: "100000",
          })
        ) {
          errors.push(
            "overtime_rate must be a positive number (up to 4 decimals) when overtime_method is FIXED_HOURLY"
          );
        } else {
          overtimeRate = new Decimal(overtimeRateRaw).toFixed(4);
        }
      } else if (overtimeMethodRaw === "MANUAL_AMOUNT") {
        overtimeMethod = "MANUAL_AMOUNT";
      } else {
        errors.push(
          `Unsupported overtime_method "${overtimeMethodRaw}" (use FIXED_HOURLY or MANUAL_AMOUNT)`
        );
      }
    } else if (overtimeRateRaw) {
      // Friendly error instead of silently ignoring a supplied rate
      errors.push(
        "overtime_method is required when overtime_rate is provided (use FIXED_HOURLY)"
      );
    }

    let status: ImportRowStatus = "VALID";
    if (errors.length > 0) {
      status = "INVALID";
    } else if (seenCodes.has(rawCode)) {
      status = "DUPLICATE_IN_FILE";
      errors.push(`Duplicate employee_code "${rawCode}" within uploaded file`);
    } else if (existingCodes.has(rawCode)) {
      status = "EXISTING_IN_DB";
      errors.push(`Employee code "${rawCode}" already exists in database (will be skipped)`);
    }

    if (rawCode && status !== "DUPLICATE_IN_FILE") {
      seenCodes.add(rawCode);
    }

    rows.push({
      rowNumber,
      employeeCode: rawCode,
      fullName,
      joiningDate,
      basicMonthlySalary:
        isValidDecimalString(salaryRaw, { allowZero: false, maxDecimals: 2 })
          ? new Decimal(salaryRaw).toFixed(2)
          : salaryRaw,
      phone,
      email,
      department,
      designation,
      overtimeMethod,
      overtimeRate,
      status,
      errors,
    });
  }

  return {
    fileName: "",
    totalRows: rows.length,
    validCount: rows.filter((r) => r.status === "VALID").length,
    invalidCount: rows.filter((r) => r.status === "INVALID").length,
    duplicateInFileCount: rows.filter((r) => r.status === "DUPLICATE_IN_FILE").length,
    existingInDbCount: rows.filter((r) => r.status === "EXISTING_IN_DB").length,
    rows,
  };
}

export async function previewEmployeeImportFile(
  fileName: string,
  buffer: Buffer
): Promise<ImportPreviewResult> {
  if (buffer.byteLength === 0) {
    throw new ServiceError("Uploaded file is empty.", 400);
  }
  if (buffer.byteLength > MAX_IMPORT_BYTES) {
    throw new ServiceError("Uploaded file exceeds the 5 MB limit.", 400);
  }

  const lower = fileName.toLowerCase();
  const extracted = lower.endsWith(".csv")
    ? extractRawRowsFromCsv(buffer)
    : lower.endsWith(".xlsx")
      ? await extractRawRowsFromXlsx(buffer)
      : (() => {
          throw new ServiceError(
            "Unsupported file type. Upload a .csv or .xlsx file.",
            400
          );
        })();

  if (extracted.rows.length === 0) {
    throw new ServiceError("No employee data rows found below the header row.", 400);
  }

  const candidateCodes = Array.from(
    new Set(
      extracted.rows
        .map((r) => (r.values.employee_code ?? "").trim().toUpperCase())
        .filter(Boolean)
    )
  );

  // Single batched query to check all existing codes (avoids N+1 queries)
  const existing = await prisma.employee.findMany({
    where: { employeeCode: { in: candidateCodes } },
    select: { employeeCode: true },
  });
  const existingSet = new Set(existing.map((e) => e.employeeCode.toUpperCase()));

  const result = validateImportRows(extracted.rows, existingSet);
  return { ...result, fileName };
}

/**
 * Re-validates rows server-side and commits ONLY valid non-existing rows
 * in safe batched transactions. Never silently overwrites existing employees.
 */
export async function commitEmployeeImport(
  rawRows: Array<{
    employeeCode: string;
    fullName: string;
    joiningDate: string;
    basicMonthlySalary: string;
    phone?: string;
    email?: string;
    department?: string;
    designation?: string;
    overtimeMethod?: string;
    overtimeRate?: string;
  }>,
  actorUserId: string
) {
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    throw new ServiceError("No rows provided to import.", 400);
  }
  if (rawRows.length > MAX_IMPORT_ROWS) {
    throw new ServiceError(
      `Import exceeds maximum of ${MAX_IMPORT_ROWS} rows.`,
      400
    );
  }

  const normalized = rawRows.map((row, index) => ({
    rowNumber: index + 2,
    values: {
      employee_code: row.employeeCode ?? "",
      full_name: row.fullName ?? "",
      joining_date: row.joiningDate ?? "",
      basic_monthly_salary: row.basicMonthlySalary ?? "",
      phone: row.phone ?? "",
      email: row.email ?? "",
      department: row.department ?? "",
      designation: row.designation ?? "",
      overtime_method: row.overtimeMethod ?? "",
      overtime_rate: row.overtimeRate ?? "",
    },
  }));

  const candidateCodes = Array.from(
    new Set(
      normalized
        .map((r) => r.values.employee_code.trim().toUpperCase())
        .filter(Boolean)
    )
  );

  const existing = await prisma.employee.findMany({
    where: { employeeCode: { in: candidateCodes } },
    select: { employeeCode: true },
  });
  const existingSet = new Set(existing.map((e) => e.employeeCode.toUpperCase()));

  const validated = validateImportRows(normalized, existingSet);
  const toCreate = validated.rows.filter((r) => r.status === "VALID");
  const skipped =
    validated.existingInDbCount + validated.duplicateInFileCount;
  const failed = validated.invalidCount;

  let created = 0;
  const CHUNK_SIZE = 50;

  for (let i = 0; i < toCreate.length; i += CHUNK_SIZE) {
    const chunk = toCreate.slice(i, i + CHUNK_SIZE);

    await prisma.$transaction(async (tx) => {
      await tx.employee.createMany({
        data: chunk.map((r) => ({
          employeeCode: r.employeeCode,
          fullName: r.fullName,
          joiningDate: parseCalendarDate(r.joiningDate),
          employmentStatus: "ACTIVE" as EmploymentStatus,
          phone: r.phone || null,
          email: r.email || null,
          department: r.department || null,
          designation: r.designation || null,
        })),
        skipDuplicates: true,
      });

      const inserted = await tx.employee.findMany({
        where: {
          employeeCode: { in: chunk.map((r) => r.employeeCode) },
        },
        select: { id: true, employeeCode: true },
      });
      const idByCode = new Map(
        inserted.map((emp) => [emp.employeeCode.toUpperCase(), emp.id])
      );

      // Only add salary/OT records for newly created employees (avoid duplicating existing)
      const salaryRowsToInsert: Array<{
        employeeId: string;
        basicMonthlySalary: string;
        currency: string;
        effectiveFrom: Date;
        createdById: string;
      }> = [];

      const otRowsToInsert: Array<{
        employeeId: string;
        category: "NORMAL_DAY";
        method: "FIXED_HOURLY" | "MANUAL_AMOUNT";
        fixedHourlyRate: string | null;
        effectiveFrom: Date;
        createdById: string;
      }> = [];

      for (const row of chunk) {
        const empId = idByCode.get(row.employeeCode);
        if (!empId || existingSet.has(row.employeeCode)) continue;

        salaryRowsToInsert.push({
          employeeId: empId,
          basicMonthlySalary: row.basicMonthlySalary,
          currency: "QAR",
          effectiveFrom: parseCalendarDate(row.joiningDate),
          createdById: actorUserId,
        });

        if (row.overtimeMethod === "FIXED_HOURLY" || row.overtimeMethod === "MANUAL_AMOUNT") {
          otRowsToInsert.push({
            employeeId: empId,
            category: "NORMAL_DAY",
            method: row.overtimeMethod,
            fixedHourlyRate:
              row.overtimeMethod === "FIXED_HOURLY" && row.overtimeRate
                ? row.overtimeRate
                : null,
            effectiveFrom: parseCalendarDate(row.joiningDate),
            createdById: actorUserId,
          });
        }
        created++;
      }

      if (salaryRowsToInsert.length > 0) {
        await tx.employeeSalaryHistory.createMany({ data: salaryRowsToInsert });
      }
      if (otRowsToInsert.length > 0) {
        await tx.employeeOvertimeRule.createMany({ data: otRowsToInsert });
      }
    });
  }

  await prisma.auditLog.create({
    data: {
      actorUserId,
      action: "EMPLOYEES_BULK_IMPORTED",
      entityType: "Employee",
      entityId: "BULK_IMPORT",
      afterData: {
        totalSubmitted: validated.totalRows,
        created,
        skipped,
        failed,
      },
    },
  });

  return {
    totalRows: validated.totalRows,
    created,
    skipped,
    failed,
    invalidRows: validated.rows
      .filter((r) => r.status !== "VALID")
      .map((r) => ({
        rowNumber: r.rowNumber,
        employeeCode: r.employeeCode,
        status: r.status,
        errors: r.errors,
      })),
  };
}

export function buildEmployeeTemplateCsv(): string {
  const sampleRow = [
    "EMP001",
    "Sample Employee (Delete Before Import)",
    "2026-01-01",
    "3000.00",
    "+97450000000",
    "sample@company.example",
    "Operations",
    "Technician",
    "FIXED_HOURLY",
    "15.00",
  ];
  return stringifyCsv([[...EMPLOYEE_IMPORT_HEADERS], sampleRow]);
}

export async function buildEmployeeTemplateXlsx(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Employees");

  sheet.columns = EMPLOYEE_IMPORT_HEADERS.map((header) => ({
    header,
    key: header,
    width: header === "full_name" ? 32 : 20,
  }));

  sheet.getRow(1).font = { bold: true };
  sheet.addRow({
    employee_code: "EMP001",
    full_name: "Sample Employee (Delete Before Import)",
    joining_date: "2026-01-01",
    basic_monthly_salary: "3000.00",
    phone: "+97450000000",
    email: "sample@company.example",
    department: "Operations",
    designation: "Technician",
    overtime_method: "FIXED_HOURLY",
    overtime_rate: "15.00",
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

async function getExportRows(filters: {
  status?: "ALL" | EmploymentStatus;
  department?: string;
  search?: string;
}) {
  const where: NonNullable<Parameters<typeof prisma.employee.findMany>[0]>["where"] = {};

  if (filters.status && filters.status !== "ALL") {
    where.employmentStatus = filters.status;
  }
  if (filters.department?.trim()) {
    where.department = filters.department.trim();
  }
  if (filters.search?.trim()) {
    const s = filters.search.trim();
    where.OR = [
      { employeeCode: { contains: s, mode: "insensitive" } },
      { fullName: { contains: s, mode: "insensitive" } },
      { department: { contains: s, mode: "insensitive" } },
    ];
  }

  const today = parseCalendarDate(getTodayInQatar());
  const employees = await prisma.employee.findMany({
    where,
    orderBy: { employeeCode: "asc" },
    include: {
      salaryHistories: { orderBy: { effectiveFrom: "desc" }, take: 5 },
      overtimeRules: {
        where: { category: "NORMAL_DAY" },
        orderBy: { effectiveFrom: "desc" },
        take: 5,
      },
    },
  });

  return employees.map((emp) => {
    const salary =
      emp.salaryHistories.find(
        (s) =>
          s.effectiveFrom <= today &&
          (s.effectiveTo === null || s.effectiveTo >= today)
      ) ?? emp.salaryHistories[0];
    const ot =
      emp.overtimeRules.find(
        (r) =>
          r.effectiveFrom <= today &&
          (r.effectiveTo === null || r.effectiveTo >= today)
      ) ?? emp.overtimeRules[0];

    return {
      employee_code: sanitizeSpreadsheetCell(emp.employeeCode),
      full_name: sanitizeSpreadsheetCell(emp.fullName),
      joining_date: formatCalendarDate(emp.joiningDate),
      leaving_date: emp.leavingDate ? formatCalendarDate(emp.leavingDate) : "",
      employment_status: emp.employmentStatus,
      basic_monthly_salary: salary ? salary.basicMonthlySalary.toFixed(2) : "",
      currency: salary?.currency ?? "QAR",
      phone: sanitizeSpreadsheetCell(emp.phone ?? ""),
      email: sanitizeSpreadsheetCell(emp.email ?? ""),
      department: sanitizeSpreadsheetCell(emp.department ?? ""),
      designation: sanitizeSpreadsheetCell(emp.designation ?? ""),
      overtime_method: ot?.method ?? "",
      overtime_rate: ot?.fixedHourlyRate ? ot.fixedHourlyRate.toString() : "",
    };
  });
}

export async function exportEmployeesCsv(filters: {
  status?: "ALL" | EmploymentStatus;
  department?: string;
  search?: string;
}): Promise<string> {
  const rows = await getExportRows(filters);
  return stringifyCsv(rows, { header: true });
}

export async function exportEmployeesXlsx(filters: {
  status?: "ALL" | EmploymentStatus;
  department?: string;
  search?: string;
}): Promise<Buffer> {
  const rows = await getExportRows(filters);
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Employees");

  const columns = [
    "employee_code",
    "full_name",
    "joining_date",
    "leaving_date",
    "employment_status",
    "basic_monthly_salary",
    "currency",
    "phone",
    "email",
    "department",
    "designation",
    "overtime_method",
    "overtime_rate",
  ] as const;

  sheet.columns = columns.map((key) => ({
    header: key,
    key,
    width: key === "full_name" || key === "email" ? 28 : 18,
  }));
  sheet.getRow(1).font = { bold: true };

  for (const row of rows) {
    sheet.addRow(row);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
