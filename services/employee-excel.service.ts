import ExcelJS from "exceljs";
import { parse as parseCsv } from "csv-parse/sync";
import Decimal from "decimal.js";
import { prisma } from "@/lib/db/prisma";
import { formatCalendarDate, parseCalendarDate } from "@/lib/dates/qatar";
import { sanitizeSpreadsheetCell } from "@/lib/exports/spreadsheet";
import { writeAuditLog } from "@/lib/audit/audit-log";
import type { EmploymentStatus, SalaryModel } from "@/generated/prisma/client";

export const EMPLOYEE_TEMPLATE_HEADERS = [
  "T-Card No",
  "RRC ID No",
  "Employee Name",
  "Supplier",
  "Department",
  "Position",
  "Date of Birth",
  "Camp Entry Date",
  "Joining Date",
  "New Joining Date",
  "Leaving Date",
  "Gender",
  "Marital Status",
  "Nationality",
  "Passport No",
  "Passport Validity",
  "QID / Visa No",
  "QID Validity",
  "MOI Expiry Date",
  "Mobile No",
  "Insurance",
  "Status",
  "Remarks",
  "Override Salary Model",
  "Override Monthly Package",
  "Override Basic Pool",
  "Override Daily Rate",
  "Override OT Hourly Rate",
] as const;

type CanonicalKey =
  | "tCardNo"
  | "rrcIdNo"
  | "fullName"
  | "supplierName"
  | "department"
  | "position"
  | "dateOfBirth"
  | "campEntryDate"
  | "joiningDate"
  | "newJoiningDate"
  | "leavingDate"
  | "gender"
  | "maritalStatus"
  | "nationality"
  | "passportNo"
  | "passportValidity"
  | "qidNo"
  | "qidValidity"
  | "moiExpiryDate"
  | "mobileNo"
  | "hasInsurance"
  | "employmentStatus"
  | "remarks"
  | "overrideSalaryModel"
  | "overrideMonthlyPackage"
  | "overrideBasicPool"
  | "overrideDailyRate"
  | "overrideOtHourlyRate";

const HEADER_ALIASES: Record<string, CanonicalKey> = {
  tcardno: "tCardNo",
  tcard: "tCardNo",
  staffid: "tCardNo",
  idcardno: "tCardNo",
  idcard: "tCardNo",
  rrcidno: "rrcIdNo",
  rrcid: "rrcIdNo",
  employeename: "fullName",
  fullname: "fullName",
  name: "fullName",
  supplier: "supplierName",
  under: "supplierName",
  suppliername: "supplierName",
  department: "department",
  dprtmnt: "department",
  dept: "department",
  position: "position",
  designation: "position",
  dateofbirth: "dateOfBirth",
  dob: "dateOfBirth",
  campentrydate: "campEntryDate",
  joiningdate: "joiningDate",
  doj: "joiningDate",
  newjoiningdate: "newJoiningDate",
  leavingdate: "leavingDate",
  gender: "gender",
  maritalstatus: "maritalStatus",
  nationality: "nationality",
  passportno: "passportNo",
  passportvalidity: "passportValidity",
  passportexpiry: "passportValidity",
  qidnovisano: "qidNo",
  qidno: "qidNo",
  visano: "qidNo",
  qidvisano: "qidNo",
  qidcardvalidity: "qidValidity",
  qidvalidity: "qidValidity",
  qidexpiry: "qidValidity",
  moiexpdate: "moiExpiryDate",
  moiexpirydate: "moiExpiryDate",
  moiexpiry: "moiExpiryDate",
  mobno: "mobileNo",
  mobileno: "mobileNo",
  mobile: "mobileNo",
  phone: "mobileNo",
  insurance: "hasInsurance",
  ins: "hasInsurance",
  hasinsurance: "hasInsurance",
  status: "employmentStatus",
  employmentstatus: "employmentStatus",
  remarks: "remarks",
  overridesalarymodel: "overrideSalaryModel",
  overridemonthlypackage: "overrideMonthlyPackage",
  overridebasicpool: "overrideBasicPool",
  overridedailyrate: "overrideDailyRate",
  overrideothourlyrate: "overrideOtHourlyRate",
};

function normKey(raw: string): string {
  return raw
    .replace(/^\ufeff/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function cellToString(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return "";
    return `${val.getUTCFullYear()}-${String(val.getUTCMonth() + 1).padStart(2, "0")}-${String(val.getUTCDate()).padStart(2, "0")}`;
  }
  if (typeof val === "object") {
    const obj = val as Record<string, unknown>;
    if ("result" in obj && obj.result !== undefined) return cellToString(obj.result);
    if ("text" in obj && obj.text !== undefined) return String(obj.text).trim();
    if (Array.isArray(obj.richText)) {
      return obj.richText.map((p) => String((p as { text?: string }).text ?? "")).join("").trim();
    }
  }
  return String(val).trim();
}

const MONTH_MAP: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

export function parseFlexibleDate(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return null;
    // Excel dates come through as UTC midnight
    const iso = `${raw.getUTCFullYear()}-${String(raw.getUTCMonth() + 1).padStart(2, "0")}-${String(raw.getUTCDate()).padStart(2, "0")}`;
    try {
      parseCalendarDate(iso);
      return iso;
    } catch {
      return null;
    }
  }
  if (typeof raw === "number" && raw > 1000 && raw < 80000) {
    // Excel serial date epoch (1899-12-30)
    const utcMs = Math.round((raw - 25569) * 86400 * 1000);
    const d = new Date(utcMs);
    const iso = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
    return iso;
  }
  const s = cellToString(raw);
  if (!s || s === "-" || s === "—" || s.toUpperCase() === "N/A" || s.toUpperCase() === "NIL") {
    return null;
  }
  // YYYY-MM-DD
  const ymd = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
  if (ymd && ymd[1] && ymd[2] && ymd[3]) {
    const iso = `${ymd[1]}-${ymd[2].padStart(2, "0")}-${ymd[3].padStart(2, "0")}`;
    try { parseCalendarDate(iso); return iso; } catch { return null; }
  }
  // DD-MM-YYYY or DD/MM/YYYY
  const dmy = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
  if (dmy && dmy[1] && dmy[2] && dmy[3]) {
    const iso = `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
    try { parseCalendarDate(iso); return iso; } catch { return null; }
  }
  // DD-MMM-YY or DD-MMM-YYYY
  const dMy = /^(\d{1,2})[\s-/]+([A-Za-z]{3,})[\s-/]+(\d{2,4})$/.exec(s);
  if (dMy && dMy[1] && dMy[2] && dMy[3]) {
    const m = MONTH_MAP[dMy[2].slice(0, 3).toLowerCase()];
    if (m) {
      let y = Number(dMy[3]);
      if (y < 100) y += y >= 50 ? 1900 : 2000;
      const iso = `${y}-${String(m).padStart(2, "0")}-${dMy[1].padStart(2, "0")}`;
      try { parseCalendarDate(iso); return iso; } catch { return null; }
    }
  }
  return null;
}

function parseBool(raw: string): boolean {
  const s = raw.trim().toLowerCase();
  return s === "yes" || s === "y" || s === "true" || s === "1" || s === "insured";
}

function parseStatus(raw: string): EmploymentStatus {
  const s = raw.trim().toUpperCase();
  if (s === "INACTIVE" || s === "VACATION" || s === "ON LEAVE") return "INACTIVE";
  if (s === "TERMINATED" || s === "LEFT" || s === "RESIGNED" || s === "CANCELLED") return "TERMINATED";
  return "ACTIVE";
}

function parseModel(raw: string): SalaryModel | null {
  const s = raw.trim().toUpperCase();
  if (!s) return null;
  if (s.includes("SPLIT") || s === "A" || s === "MODEL A") return "SPLIT_BASIC_OT";
  if (s.includes("ALL") || s === "B" || s === "MODEL B") return "ALL_IN_DAILY";
  return null;
}

function parseOptDec(raw: string, scale: number): string | null {
  const s = raw.trim().replace(/,/g, "");
  if (!s) return null;
  try {
    const d = new Decimal(s);
    if (!d.isFinite() || d.lte(0)) return null;
    return d.toFixed(scale);
  } catch {
    return null;
  }
}

export interface ParsedEmployeeImportRow {
  rowNumber: number;
  tCardNo: string;
  rrcIdNo: string | null;
  fullName: string;
  supplierName: string;
  department: string | null;
  position: string;
  dateOfBirth: string | null;
  campEntryDate: string | null;
  joiningDate: string | null;
  newJoiningDate: string | null;
  leavingDate: string | null;
  gender: string | null;
  maritalStatus: string | null;
  nationality: string | null;
  passportNo: string | null;
  passportValidity: string | null;
  qidNo: string | null;
  qidValidity: string | null;
  moiExpiryDate: string | null;
  mobileNo: string | null;
  hasInsurance: boolean;
  employmentStatus: EmploymentStatus;
  remarks: string | null;
  overrideSalaryModel: SalaryModel | null;
  overrideMonthlyPackage: string | null;
  overrideBasicPool: string | null;
  overrideDailyRate: string | null;
  overrideOtHourlyRate: string | null;
  status: "VALID" | "DUPLICATE" | "ERROR";
  issues: string[];
  missingSupplier: boolean;
}

export interface EmployeeImportPreview {
  totalRows: number;
  validCount: number;
  duplicateCount: number;
  errorCount: number;
  missingSuppliers: string[];
  rows: ParsedEmployeeImportRow[];
}

export async function buildEmployeeTemplateXlsx(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Refined Radiance";
  const ws = wb.addWorksheet("Employees");

  ws.columns = EMPLOYEE_TEMPLATE_HEADERS.map((h) => ({
    header: h,
    key: h,
    width: Math.max(16, h.length + 4),
  }));

  const headerRow = ws.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF101218" },
  };
  headerRow.alignment = { vertical: "middle", horizontal: "center" };
  headerRow.height = 24;

  // One sample guidance row
  const suppliers = await prisma.supplier.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    take: 1,
    select: { name: true },
  });
  ws.addRow([
    "C24300",
    "R1001",
    "EXAMPLE WORKER",
    suppliers[0]?.name ?? "RRC",
    "HOT KITCHEN",
    "CLEANER",
    "1995-05-15",
    "2024-01-10",
    "2024-01-15",
    "",
    "",
    "MALE",
    "SINGLE",
    "INDIA",
    "P1234567",
    "2028-05-14",
    "29535600001",
    "2027-01-14",
    "2027-01-14",
    "55000000",
    "YES",
    "ACTIVE",
    "Remove this sample row before uploading",
    "",
    "",
    "",
    "",
    "",
  ]);
  ws.getRow(2).font = { italic: true, color: { argb: "FF64748B" }, size: 9 };

  // Suppliers reference sheet
  const ref = wb.addWorksheet("Active Suppliers");
  ref.columns = [
    { header: "Supplier Name", width: 28 },
    { header: "Salary Model", width: 20 },
    { header: "Default Package (QAR)", width: 22 },
  ];
  const allSup = await prisma.supplier.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
  });
  ref.getRow(1).font = { bold: true };
  for (const s of allSup) {
    ref.addRow([
      s.name,
      s.salaryModel === "SPLIT_BASIC_OT" ? "Split Basic + OT" : "All-In Daily",
      Number(s.defaultMonthlyPackage.toFixed(2)),
    ]);
  }

  ws.views = [{ state: "frozen", ySplit: 1 }];
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

async function extractRawRows(
  fileName: string,
  buffer: Buffer
): Promise<Array<{ rowNumber: number; data: Partial<Record<CanonicalKey, unknown>> }>> {
  const lower = fileName.toLowerCase();
  const out: Array<{ rowNumber: number; data: Partial<Record<CanonicalKey, unknown>> }> = [];

  if (lower.endsWith(".csv")) {
    const records = parseCsv(buffer, {
      bom: true,
      skip_empty_lines: true,
      relax_column_count: true,
    }) as string[][];
    if (records.length < 2) return out;
    // Detect header row in first 5 rows
    let headerIdx = 0;
    for (let i = 0; i < Math.min(5, records.length); i++) {
      const rec = records[i];
      if (!rec) continue;
      const hits = rec.filter((c) => HEADER_ALIASES[normKey(String(c ?? ""))]).length;
      if (hits >= 3) {
        headerIdx = i;
        break;
      }
    }
    const headerRow = records[headerIdx] ?? [];
    const headers = headerRow.map((h) => HEADER_ALIASES[normKey(String(h ?? ""))] ?? null);
    for (let r = headerIdx + 1; r < records.length; r++) {
      const rec = records[r];
      if (!rec) continue;
      const obj: Partial<Record<CanonicalKey, unknown>> = {};
      let hasAny = false;
      for (let c = 0; c < headers.length; c++) {
        const key = headers[c];
        if (!key) continue;
        const val = rec[c];
        if (val !== undefined && String(val).trim() !== "") hasAny = true;
        obj[key] = val;
      }
      if (hasAny) out.push({ rowNumber: r + 1, data: obj });
    }
    return out;
  }

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as Parameters<typeof wb.xlsx.load>[0]);
  const ws = wb.worksheets[0];
  if (!ws) return out;

  // Auto-detect header row in rows 1..5 (handles EMPLOYEE DATA.xlsx where headers are on row 2)
  let headerRowNum = 1;
  let bestScore = -1;
  for (let r = 1; r <= Math.min(5, ws.rowCount); r++) {
    const row = ws.getRow(r);
    let score = 0;
    row.eachCell((cell) => {
      if (HEADER_ALIASES[normKey(cellToString(cell.value))]) score++;
    });
    if (score > bestScore) {
      bestScore = score;
      headerRowNum = r;
    }
  }

  const colMap = new Map<number, CanonicalKey>();
  ws.getRow(headerRowNum).eachCell((cell, colNumber) => {
    const key = HEADER_ALIASES[normKey(cellToString(cell.value))];
    if (key) colMap.set(colNumber, key);
  });

  for (let r = headerRowNum + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const obj: Partial<Record<CanonicalKey, unknown>> = {};
    let hasAny = false;
    for (const [col, key] of colMap.entries()) {
      const v = row.getCell(col).value;
      if (v !== null && v !== undefined && cellToString(v) !== "") hasAny = true;
      obj[key] = v;
    }
    if (hasAny) out.push({ rowNumber: r, data: obj });
  }
  return out;
}

export async function previewEmployeeImport(
  fileName: string,
  buffer: Buffer
): Promise<EmployeeImportPreview> {
  const [rawRows, existingEmployees, suppliers] = await Promise.all([
    extractRawRows(fileName, buffer),
    prisma.employee.findMany({ select: { tCardNo: true, rrcIdNo: true } }),
    prisma.supplier.findMany({ select: { id: true, name: true } }),
  ]);

  const existingTCards = new Set(existingEmployees.map((e) => e.tCardNo.toUpperCase()));
  const existingRrcs = new Set(
    existingEmployees.map((e) => e.rrcIdNo?.toUpperCase()).filter((v): v is string => Boolean(v))
  );
  const supplierNamesLower = new Set(suppliers.map((s) => s.name.toLowerCase()));
  const seenTCards = new Set<string>();
  const missingSupSet = new Set<string>();

  const rows: ParsedEmployeeImportRow[] = rawRows.map(({ rowNumber, data }) => {
    const issues: string[] = [];
    const tCardNo = cellToString(data.tCardNo).toUpperCase();
    const rrcIdNo = cellToString(data.rrcIdNo).toUpperCase() || null;
    const fullName = cellToString(data.fullName);
    const supplierName = cellToString(data.supplierName);
    const joiningDate = parseFlexibleDate(data.joiningDate);
    const rawRemarks = cellToString(data.remarks) || null;

    let isDuplicate = false;
    if (!tCardNo) {
      issues.push("Missing T-Card / Staff ID");
    } else if (existingTCards.has(tCardNo)) {
      isDuplicate = true;
      issues.push(`T-Card "${tCardNo}" already exists`);
    } else if (seenTCards.has(tCardNo)) {
      isDuplicate = true;
      issues.push(`Duplicate T-Card "${tCardNo}" in file`);
    } else {
      seenTCards.add(tCardNo);
    }

    if (rrcIdNo && existingRrcs.has(rrcIdNo)) {
      isDuplicate = true;
      issues.push(`RRC ID "${rrcIdNo}" already exists`);
    }
    if (!fullName) issues.push("Missing Employee Name");
    if (!supplierName) issues.push("Missing Supplier name");

    const missingSupplier =
      Boolean(supplierName) && !supplierNamesLower.has(supplierName.toLowerCase());
    if (missingSupplier) missingSupSet.add(supplierName);

    // Check joiningDate only as optional; flag if a non-empty cell couldn't be parsed
    const rawJoining = cellToString(data.joiningDate);
    if (rawJoining && rawJoining !== "-" && rawJoining !== "—" && !["N/A", "NIL"].includes(rawJoining.toUpperCase()) && !joiningDate) {
      issues.push(`Unrecognized Joining Date "${rawJoining}" (leave blank or use YYYY-MM-DD / DD-MM-YYYY)`);
    }

    let status: "VALID" | "DUPLICATE" | "ERROR" = "VALID";
    if (isDuplicate) status = "DUPLICATE";
    else if (issues.length > 0) status = "ERROR";

    return {
      rowNumber,
      tCardNo,
      rrcIdNo,
      fullName,
      supplierName,
      department: cellToString(data.department) || null,
      position: cellToString(data.position) || "CLEANER",
      dateOfBirth: parseFlexibleDate(data.dateOfBirth),
      campEntryDate: parseFlexibleDate(data.campEntryDate),
      joiningDate,
      newJoiningDate: parseFlexibleDate(data.newJoiningDate),
      leavingDate: parseFlexibleDate(data.leavingDate),
      gender: cellToString(data.gender) || null,
      maritalStatus: cellToString(data.maritalStatus) || null,
      nationality: cellToString(data.nationality) || null,
      passportNo: cellToString(data.passportNo) || null,
      passportValidity: parseFlexibleDate(data.passportValidity),
      qidNo: cellToString(data.qidNo) || null,
      qidValidity: parseFlexibleDate(data.qidValidity),
      moiExpiryDate: parseFlexibleDate(data.moiExpiryDate),
      mobileNo: cellToString(data.mobileNo) || null,
      hasInsurance: parseBool(cellToString(data.hasInsurance)),
      employmentStatus: parseStatus(cellToString(data.employmentStatus)),
      remarks: rawRemarks,
      overrideSalaryModel: parseModel(cellToString(data.overrideSalaryModel)),
      overrideMonthlyPackage: parseOptDec(cellToString(data.overrideMonthlyPackage), 2),
      overrideBasicPool: parseOptDec(cellToString(data.overrideBasicPool), 2),
      overrideDailyRate: parseOptDec(cellToString(data.overrideDailyRate), 6),
      overrideOtHourlyRate: parseOptDec(cellToString(data.overrideOtHourlyRate), 4),
      status,
      issues,
      missingSupplier,
    };
  });

  return {
    totalRows: rows.length,
    validCount: rows.filter((r) => r.status === "VALID").length,
    duplicateCount: rows.filter((r) => r.status === "DUPLICATE").length,
    errorCount: rows.filter((r) => r.status === "ERROR").length,
    missingSuppliers: Array.from(missingSupSet).sort(),
    rows,
  };
}

export async function commitEmployeeImport(
  rows: ParsedEmployeeImportRow[],
  options: { createMissingSuppliers: boolean },
  actorUserId: string
): Promise<{ importedCount: number; skippedCount: number; createdSuppliers: string[] }> {
  const validRows = rows.filter(
    (r) => r.status === "VALID" && r.tCardNo && r.fullName && r.supplierName
  );
  const createdSuppliers: string[] = [];

  const result = await prisma.$transaction(
    async (tx) => {
      const [suppliers, existingEmployees] = await Promise.all([
        tx.supplier.findMany({ select: { id: true, name: true } }),
        tx.employee.findMany({ select: { tCardNo: true, rrcIdNo: true } }),
      ]);

      const supplierMap = new Map(suppliers.map((s) => [s.name.toLowerCase(), s.id]));
      const existingTCards = new Set(existingEmployees.map((e) => e.tCardNo.toUpperCase()));
      const existingRrcs = new Set(
        existingEmployees
          .map((e) => e.rrcIdNo?.toUpperCase())
          .filter((v): v is string => Boolean(v))
      );

      // Create any missing suppliers first in one concise pass
      if (options.createMissingSuppliers) {
        const missingNames = new Map<string, string>();
        for (const r of validRows) {
          const clean = r.supplierName.trim();
          const key = clean.toLowerCase();
          if (clean && !supplierMap.has(key) && !missingNames.has(key)) {
            missingNames.set(key, clean);
          }
        }
        for (const [key, name] of missingNames.entries()) {
          const created = await tx.supplier.create({
            data: {
              name,
              salaryModel: "ALL_IN_DAILY",
              defaultMonthlyPackage: "1200.00",
              shiftHours: "12.00",
              otHoursPerShift: "0.00",
              divisorDays: 30,
              isActive: true,
              notes: "Created during employee import — review salary model in Suppliers.",
            },
          });
          supplierMap.set(key, created.id);
          createdSuppliers.push(created.name);
        }
      }

      const seenTCards = new Set<string>();
      const seenRrcs = new Set<string>();
      const toCreate: Array<{
        tCardNo: string;
        rrcIdNo: string | null;
        fullName: string;
        supplierId: string;
        department: string | null;
        position: string;
        dateOfBirth: Date | null;
        campEntryDate: Date | null;
        joiningDate: Date | null;
        newJoiningDate: Date | null;
        leavingDate: Date | null;
        gender: string | null;
        maritalStatus: string | null;
        nationality: string | null;
        passportNo: string | null;
        passportValidity: Date | null;
        qidNo: string | null;
        qidValidity: Date | null;
        moiExpiryDate: Date | null;
        mobileNo: string | null;
        hasInsurance: boolean;
        employmentStatus: EmploymentStatus;
        remarks: string | null;
        overrideSalaryModel: SalaryModel | null;
        overrideMonthlyPackage: string | null;
        overrideBasicPool: string | null;
        overrideDailyRate: string | null;
        overrideOtHourlyRate: string | null;
      }> = [];

      let skippedCount = rows.length - validRows.length;

      for (const r of validRows) {
        const supplierId = supplierMap.get(r.supplierName.trim().toLowerCase());
        const tCard = r.tCardNo.trim().toUpperCase();
        const rrcId = r.rrcIdNo?.trim().toUpperCase() || null;

        if (!supplierId || existingTCards.has(tCard) || seenTCards.has(tCard)) {
          skippedCount++;
          continue;
        }
        if (rrcId && (existingRrcs.has(rrcId) || seenRrcs.has(rrcId))) {
          skippedCount++;
          continue;
        }

        seenTCards.add(tCard);
        if (rrcId) seenRrcs.add(rrcId);

        toCreate.push({
          tCardNo: tCard,
          rrcIdNo: rrcId,
          fullName: r.fullName.trim(),
          supplierId,
          department: r.department,
          position: r.position || "CLEANER",
          dateOfBirth: r.dateOfBirth ? parseCalendarDate(r.dateOfBirth) : null,
          campEntryDate: r.campEntryDate ? parseCalendarDate(r.campEntryDate) : null,
          joiningDate: r.joiningDate ? parseCalendarDate(r.joiningDate) : null,
          newJoiningDate: r.newJoiningDate ? parseCalendarDate(r.newJoiningDate) : null,
          leavingDate: r.leavingDate ? parseCalendarDate(r.leavingDate) : null,
          gender: r.gender,
          maritalStatus: r.maritalStatus,
          nationality: r.nationality,
          passportNo: r.passportNo,
          passportValidity: r.passportValidity ? parseCalendarDate(r.passportValidity) : null,
          qidNo: r.qidNo,
          qidValidity: r.qidValidity ? parseCalendarDate(r.qidValidity) : null,
          moiExpiryDate: r.moiExpiryDate ? parseCalendarDate(r.moiExpiryDate) : null,
          mobileNo: r.mobileNo,
          hasInsurance: r.hasInsurance,
          employmentStatus: r.employmentStatus,
          remarks: r.remarks,
          overrideSalaryModel: r.overrideSalaryModel,
          overrideMonthlyPackage: r.overrideMonthlyPackage,
          overrideBasicPool: r.overrideBasicPool,
          overrideDailyRate: r.overrideDailyRate,
          overrideOtHourlyRate: r.overrideOtHourlyRate,
        });
      }

      let importedCount = 0;
      if (toCreate.length > 0) {
        const created = await tx.employee.createMany({
          data: toCreate,
          skipDuplicates: true,
        });
        importedCount = created.count;
        skippedCount += toCreate.length - created.count;
      }

      return { importedCount, skippedCount };
    },
    { maxWait: 10000, timeout: 60000 }
  );

  await writeAuditLog({
    actorUserId,
    action: "EMPLOYEE_BULK_IMPORT",
    entityType: "Employee",
    entityId: "bulk",
    afterData: { ...result, createdSuppliers },
  });

  return { ...result, createdSuppliers };
}

export async function exportEmployeesXlsx(filters?: {
  supplierId?: string;
  status?: "ALL" | EmploymentStatus;
}): Promise<Buffer> {
  const rows = await prisma.employee.findMany({
    where: {
      ...(filters?.supplierId ? { supplierId: filters.supplierId } : {}),
      ...(filters?.status && filters.status !== "ALL"
        ? { employmentStatus: filters.status }
        : {}),
    },
    include: { supplier: { select: { name: true } } },
    orderBy: [{ supplier: { name: "asc" } }, { tCardNo: "asc" }],
  });

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Employees");
  ws.columns = EMPLOYEE_TEMPLATE_HEADERS.map((h) => ({
    header: h,
    width: Math.max(15, h.length + 3),
  }));
  const hdr = ws.getRow(1);
  hdr.font = { bold: true, color: { argb: "FFFFFFFF" } };
  hdr.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF101218" } };

  for (const e of rows) {
    ws.addRow([
      sanitizeSpreadsheetCell(e.tCardNo),
      sanitizeSpreadsheetCell(e.rrcIdNo),
      sanitizeSpreadsheetCell(e.fullName),
      sanitizeSpreadsheetCell(e.supplier.name),
      sanitizeSpreadsheetCell(e.department),
      sanitizeSpreadsheetCell(e.position),
      e.dateOfBirth ? formatCalendarDate(e.dateOfBirth) : "",
      e.campEntryDate ? formatCalendarDate(e.campEntryDate) : "",
      e.joiningDate ? formatCalendarDate(e.joiningDate) : "",
      e.newJoiningDate ? formatCalendarDate(e.newJoiningDate) : "",
      e.leavingDate ? formatCalendarDate(e.leavingDate) : "",
      sanitizeSpreadsheetCell(e.gender),
      sanitizeSpreadsheetCell(e.maritalStatus),
      sanitizeSpreadsheetCell(e.nationality),
      sanitizeSpreadsheetCell(e.passportNo),
      e.passportValidity ? formatCalendarDate(e.passportValidity) : "",
      sanitizeSpreadsheetCell(e.qidNo),
      e.qidValidity ? formatCalendarDate(e.qidValidity) : "",
      e.moiExpiryDate ? formatCalendarDate(e.moiExpiryDate) : "",
      sanitizeSpreadsheetCell(e.mobileNo),
      e.hasInsurance ? "YES" : "NO",
      e.employmentStatus,
      sanitizeSpreadsheetCell(e.remarks),
      e.overrideSalaryModel ?? "",
      e.overrideMonthlyPackage ? e.overrideMonthlyPackage.toFixed(2) : "",
      e.overrideBasicPool ? e.overrideBasicPool.toFixed(2) : "",
      e.overrideDailyRate ? e.overrideDailyRate.toFixed(6) : "",
      e.overrideOtHourlyRate ? e.overrideOtHourlyRate.toFixed(4) : "",
    ]);
  }

  ws.views = [{ state: "frozen", ySplit: 1 }];
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}
