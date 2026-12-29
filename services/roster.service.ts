import ExcelJS from "exceljs";
import { prisma } from "@/lib/db/prisma";
import {
  formatCalendarDate,
  getMonthLabel,
  parseCalendarDate,
} from "@/lib/dates/qatar";
import { sanitizeSpreadsheetCell } from "@/lib/exports/spreadsheet";
import { writeAuditLog } from "@/lib/audit/audit-log";
import { ServiceError } from "@/services/supplier.service";
import type { PayrollStatus, RosterShiftCode } from "@/generated/prisma/client";

export function rosterCodeLabel(code: RosterShiftCode): string {
  switch (code) {
    case "MORNING_7":
      return "7";
    case "NIGHT_19":
      return "19";
    case "OFF":
      return "OFF";
    case "ABSENT":
      return "A";
    case "NO_DUTY":
      return "N";
  }
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export async function getMonthlyRoster(params: {
  year: number;
  month: number;
  supplierId?: string;
  department?: string;
  search?: string;
}) {
  const { year, month, supplierId, department, search } = params;
  const daysInMonth = getDaysInMonth(year, month);
  const startIso = `${year}-${String(month).padStart(2, "0")}-01`;
  const endIso = `${year}-${String(month).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`;
  const startDate = parseCalendarDate(startIso);
  const endDate = parseCalendarDate(endIso);

  const days = Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1;
    const dateIso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const d = parseCalendarDate(dateIso);
    const weekday = new Intl.DateTimeFormat("en-US", {
      timeZone: "UTC",
      weekday: "short",
    }).format(d);
    return {
      day,
      dateIso,
      weekday,
      isFriday: d.getUTCDay() === 5,
    };
  });

  const q = search?.trim() ?? "";

  const [employees, period, suppliers, deptRows] = await Promise.all([
    prisma.employee.findMany({
      where: {
        employmentStatus: "ACTIVE",
        ...(supplierId ? { supplierId } : {}),
        ...(department ? { department } : {}),
        ...(q
          ? {
              OR: [
                { tCardNo: { contains: q, mode: "insensitive" } },
                { fullName: { contains: q, mode: "insensitive" } },
                { rrcIdNo: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        supplier: {
          select: {
            id: true,
            name: true,
            defaultMonthlyPackage: true,
          },
        },
        rosterEntries: {
          where: {
            rosterDate: { gte: startDate, lte: endDate },
          },
          select: {
            rosterDate: true,
            shiftCode: true,
          },
        },
      },
      orderBy: [{ supplier: { name: "asc" } }, { tCardNo: "asc" }],
    }),
    prisma.payrollPeriod.findUnique({
      where: { year_month: { year, month } },
      select: { id: true, status: true },
    }),
    prisma.supplier.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.employee.findMany({
      where: { employmentStatus: "ACTIVE", department: { not: null } },
      distinct: ["department"],
      select: { department: true },
      orderBy: { department: "asc" },
    }),
  ]);

  const dailyTotals = days.map((d) => ({
    dateIso: d.dateIso,
    morning: 0,
    night: 0,
    off: 0,
    absent: 0,
    noDuty: 0,
  }));

  const rows = employees.map((emp) => {
    const entries: Record<string, RosterShiftCode> = {};
    let morningCount = 0;
    let nightCount = 0;
    let offDays = 0;
    let absentDays = 0;
    let noDutyDays = 0;

    for (const r of emp.rosterEntries) {
      const iso = formatCalendarDate(r.rosterDate);
      entries[iso] = r.shiftCode;
      const dayIdx = r.rosterDate.getUTCDate() - 1;
      if (r.shiftCode === "MORNING_7") {
        morningCount++;
        if (dailyTotals[dayIdx]) dailyTotals[dayIdx].morning++;
      } else if (r.shiftCode === "NIGHT_19") {
        nightCount++;
        if (dailyTotals[dayIdx]) dailyTotals[dayIdx].night++;
      } else if (r.shiftCode === "OFF") {
        offDays++;
        if (dailyTotals[dayIdx]) dailyTotals[dayIdx].off++;
      } else if (r.shiftCode === "ABSENT") {
        absentDays++;
        if (dailyTotals[dayIdx]) dailyTotals[dayIdx].absent++;
      } else if (r.shiftCode === "NO_DUTY") {
        noDutyDays++;
        if (dailyTotals[dayIdx]) dailyTotals[dayIdx].noDuty++;
      }
    }

    const workingDays = morningCount + nightCount;
    const marked = workingDays + offDays + absentDays + noDutyDays;

    return {
      employeeId: emp.id,
      tCardNo: emp.tCardNo,
      rrcIdNo: emp.rrcIdNo,
      fullName: emp.fullName,
      supplierId: emp.supplierId,
      supplierName: emp.supplier.name,
      department: emp.department,
      hasInsurance: emp.hasInsurance,
      monthlyPackage: (
        emp.overrideMonthlyPackage ?? emp.supplier.defaultMonthlyPackage
      ).toFixed(2),
      entries,
      totals: {
        morningCount,
        nightCount,
        workingDays,
        offDays,
        absentDays,
        noDutyDays,
        unmarkedDays: Math.max(0, daysInMonth - marked),
      },
    };
  });

  return {
    year,
    month,
    monthLabel: getMonthLabel(year, month),
    daysInMonth,
    days,
    payrollStatus: (period?.status ?? null) as PayrollStatus | null,
    isLocked: period?.status === "LOCKED",
    suppliers,
    departments: deptRows
      .map((d) => d.department)
      .filter((d): d is string => Boolean(d)),
    dailyTotals,
    rows,
  };
}

export async function saveRosterChanges(
  input: {
    year: number;
    month: number;
    reason?: string;
    changes: Array<{
      employeeId: string;
      rosterDate: string;
      shiftCode: RosterShiftCode | null;
    }>;
  },
  actorUserId: string
): Promise<{ savedCount: number; clearedCount: number }> {
  const period = await prisma.payrollPeriod.findUnique({
    where: { year_month: { year: input.year, month: input.month } },
    select: { status: true },
  });
  if (period?.status === "LOCKED") {
    throw new ServiceError(
      "This month's payroll is locked. Reopen payroll before editing the shift roster.",
      409
    );
  }

  let savedCount = 0;
  let clearedCount = 0;
  const prefix = `${input.year}-${String(input.month).padStart(2, "0")}-`;

  await prisma.$transaction(async (tx) => {
    for (const ch of input.changes) {
      if (!ch.rosterDate.startsWith(prefix)) continue;
      const dateObj = parseCalendarDate(ch.rosterDate);
      const existing = await tx.rosterEntry.findUnique({
        where: {
          employeeId_rosterDate: {
            employeeId: ch.employeeId,
            rosterDate: dateObj,
          },
        },
        select: { id: true, shiftCode: true },
      });

      if (ch.shiftCode === null) {
        if (existing) {
          await tx.rosterEntry.delete({ where: { id: existing.id } });
          clearedCount++;
        }
        continue;
      }

      if (existing && existing.shiftCode === ch.shiftCode) {
        continue;
      }

      const saved = existing
        ? await tx.rosterEntry.update({
            where: { id: existing.id },
            data: {
              shiftCode: ch.shiftCode,
              updatedById: actorUserId,
              version: { increment: 1 },
            },
            select: { id: true },
          })
        : await tx.rosterEntry.create({
            data: {
              employeeId: ch.employeeId,
              rosterDate: dateObj,
              shiftCode: ch.shiftCode,
              createdById: actorUserId,
              updatedById: actorUserId,
            },
            select: { id: true },
          });

      await tx.rosterAuditLog.create({
        data: {
          rosterEntryId: saved.id,
          employeeId: ch.employeeId,
          rosterDate: dateObj,
          oldShiftCode: existing?.shiftCode ?? null,
          newShiftCode: ch.shiftCode,
          reason: input.reason?.trim() || null,
          changedById: actorUserId,
        },
      });
      savedCount++;
    }
  }, { maxWait: 10000, timeout: 60000 });

  await writeAuditLog({
    actorUserId,
    action: "ROSTER_UPDATED",
    entityType: "RosterEntry",
    entityId: `${input.year}-${String(input.month).padStart(2, "0")}`,
    afterData: { savedCount, clearedCount, reason: input.reason || null },
  });

  return { savedCount, clearedCount };
}

export async function exportRosterXlsx(params: {
  year: number;
  month: number;
  supplierId?: string;
}): Promise<Buffer> {
  const roster = await getMonthlyRoster(params);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Shift Roster");

  const title = `REFINED RADIANCE — SHIFT ROSTER (${roster.monthLabel.toUpperCase()})`;
  const totalCols = 7 + roster.daysInMonth + 4;
  ws.mergeCells(1, 1, 1, totalCols);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = title;
  titleCell.font = { bold: true, size: 12, color: { argb: "FFFFFFFF" } };
  titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF101218" } };
  titleCell.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(1).height = 24;

  const headers = [
    "RRC ID NO",
    "SL NO",
    "SLRY",
    "INS",
    "UNDER",
    "T CARD",
    "NAME",
    ...roster.days.map((d) => String(d.day)),
    "WRKNG DAYS",
    "OFF DAYS",
    "ABS",
    "NO DUTY",
  ];
  const hdrRow = ws.getRow(2);
  hdrRow.values = headers;
  hdrRow.font = { bold: true, size: 9, color: { argb: "FFFFFFFF" } };
  hdrRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF244EDB" } };
  hdrRow.alignment = { horizontal: "center", vertical: "middle" };

  ws.getColumn(1).width = 12;
  ws.getColumn(2).width = 6;
  ws.getColumn(3).width = 9;
  ws.getColumn(4).width = 6;
  ws.getColumn(5).width = 15;
  ws.getColumn(6).width = 11;
  ws.getColumn(7).width = 26;
  for (let i = 0; i < roster.daysInMonth; i++) {
    ws.getColumn(8 + i).width = 5;
  }
  for (let i = 0; i < 4; i++) {
    ws.getColumn(8 + roster.daysInMonth + i).width = 11;
  }

  roster.rows.forEach((r, idx) => {
    const vals = [
      sanitizeSpreadsheetCell(r.rrcIdNo ?? ""),
      idx + 1,
      Number(r.monthlyPackage),
      r.hasInsurance ? "YES" : "NO",
      sanitizeSpreadsheetCell(r.supplierName),
      sanitizeSpreadsheetCell(r.tCardNo),
      sanitizeSpreadsheetCell(r.fullName),
      ...roster.days.map((d) => {
        const c = r.entries[d.dateIso];
        return c ? rosterCodeLabel(c) : "";
      }),
      r.totals.workingDays,
      r.totals.offDays,
      r.totals.absentDays,
      r.totals.noDutyDays,
    ];
    const row = ws.addRow(vals);
    row.font = { size: 9 };
    row.eachCell((cell, col) => {
      if (col !== 5 && col !== 7) {
        cell.alignment = { horizontal: "center", vertical: "middle" };
      }
      if (col >= 8 && col < 8 + roster.daysInMonth) {
        const v = String(cell.value ?? "");
        if (v === "OFF") {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCFCE7" } };
        } else if (v === "A") {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEE2E2" } };
        } else if (v === "19") {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEDE9FE" } };
        } else if (v === "7") {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDBEAFE" } };
        } else if (v === "N") {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF3C7" } };
        }
      }
    });
  });

  ws.views = [{ state: "frozen", xSplit: 7, ySplit: 2 }];
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

/**
 * Generates an editable Excel template for the selected month/filters,
 * pre-filled with active workers, any already-marked shifts, Excel dropdown
 * validation ("7,19,OFF,A,N"), and live summary formulas.
 */
export async function buildRosterTemplateXlsx(params: {
  year: number;
  month: number;
  supplierId?: string;
  department?: string;
}): Promise<Buffer> {
  const roster = await getMonthlyRoster(params);
  const wb = new ExcelJS.Workbook();
  wb.creator = "Refined Radiance";
  const ws = wb.addWorksheet("Shift Roster");

  const title = `REFINED RADIANCE — SHIFT ROSTER TEMPLATE (${roster.monthLabel.toUpperCase()})  ·  ENTER: 7 | 19 | OFF | A | N`;
  const totalCols = 7 + roster.daysInMonth + 4;
  ws.mergeCells(1, 1, 1, totalCols);
  const titleCell = ws.getCell(1, 1);
  titleCell.value = title;
  titleCell.font = { bold: true, size: 11, color: { argb: "FFFFFFFF" } };
  titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF101218" } };
  titleCell.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(1).height = 26;

  const headers = [
    "RRC ID NO",
    "SL NO",
    "SLRY",
    "INS",
    "UNDER",
    "T CARD",
    "NAME",
    ...roster.days.map((d) => String(d.day)),
    "WRKNG DAYS",
    "OFF DAYS",
    "ABS",
    "NO DUTY",
  ];
  const hdrRow = ws.getRow(2);
  hdrRow.values = headers;
  hdrRow.font = { bold: true, size: 9, color: { argb: "FFFFFFFF" } };
  hdrRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF244EDB" } };
  hdrRow.alignment = { horizontal: "center", vertical: "middle" };
  hdrRow.height = 22;

  ws.getColumn(1).width = 12;
  ws.getColumn(2).width = 6;
  ws.getColumn(3).width = 9;
  ws.getColumn(4).width = 6;
  ws.getColumn(5).width = 16;
  ws.getColumn(6).width = 12;
  ws.getColumn(7).width = 28;
  for (let i = 0; i < roster.daysInMonth; i++) {
    ws.getColumn(8 + i).width = 5.5;
  }
  for (let i = 0; i < 4; i++) {
    ws.getColumn(8 + roster.daysInMonth + i).width = 11.5;
  }

  const firstDayLetter = ws.getColumn(8).letter;
  const lastDayLetter = ws.getColumn(7 + roster.daysInMonth).letter;

  roster.rows.forEach((r, idx) => {
    const rowNum = 3 + idx;
    const row = ws.getRow(rowNum);
    row.getCell(1).value = sanitizeSpreadsheetCell(r.rrcIdNo ?? "");
    row.getCell(2).value = idx + 1;
    row.getCell(3).value = Number(r.monthlyPackage);
    row.getCell(4).value = r.hasInsurance ? "YES" : "NO";
    row.getCell(5).value = sanitizeSpreadsheetCell(r.supplierName);
    row.getCell(6).value = sanitizeSpreadsheetCell(r.tCardNo);
    row.getCell(7).value = sanitizeSpreadsheetCell(r.fullName);

    roster.days.forEach((d, di) => {
      const col = 8 + di;
      const cell = row.getCell(col);
      const code = r.entries[d.dateIso];
      const lbl = code ? rosterCodeLabel(code) : "";
      if (lbl) cell.value = lbl;
      cell.alignment = { horizontal: "center", vertical: "middle" };
      cell.dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: ['"7,19,OFF,A,N"'],
        showErrorMessage: true,
        errorTitle: "Invalid shift code",
        error: "Use one of: 7 (Morning), 19 (Night), OFF (Paid Off), A (Absent), N (No Duty).",
      };
      if (lbl === "OFF") {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCFCE7" } };
      } else if (lbl === "A") {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEE2E2" } };
      } else if (lbl === "19") {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEDE9FE" } };
      } else if (lbl === "7") {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDBEAFE" } };
      } else if (lbl === "N") {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF3C7" } };
      } else if (d.isFriday) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFBEB" } };
      }
      cell.border = {
        top: { style: "thin", color: { argb: "FFE2E8F0" } },
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } },
      };
    });

    const rng = `${firstDayLetter}${rowNum}:${lastDayLetter}${rowNum}`;
    const wrkCol = 8 + roster.daysInMonth;
    row.getCell(wrkCol).value = {
      formula: `COUNTIF(${rng},7)+COUNTIF(${rng},"7")+COUNTIF(${rng},19)+COUNTIF(${rng},"19")`,
    };
    row.getCell(wrkCol + 1).value = { formula: `COUNTIF(${rng},"OFF")` };
    row.getCell(wrkCol + 2).value = { formula: `COUNTIF(${rng},"A")` };
    row.getCell(wrkCol + 3).value = { formula: `COUNTIF(${rng},"N")` };

    row.font = { size: 9 };
    for (let c = 1; c <= 4; c++) {
      row.getCell(c).alignment = { horizontal: "center", vertical: "middle" };
    }
    row.getCell(6).alignment = { horizontal: "center", vertical: "middle" };
    for (let c = wrkCol; c < wrkCol + 4; c++) {
      row.getCell(c).alignment = { horizontal: "center", vertical: "middle" };
      row.getCell(c).font = { bold: true, size: 9 };
    }
  });

  // Reference legend sheet
  const legend = wb.addWorksheet("Instructions");
  legend.columns = [
    { header: "Code", width: 12 },
    { header: "Meaning", width: 32 },
    { header: "Payroll Effect", width: 36 },
  ];
  legend.getRow(1).font = { bold: true };
  legend.addRows([
    ["7", "Morning 12-hour shift (07:00)", "Working shift"],
    ["19", "Night 12-hour shift (19:00)", "Working shift"],
    ["OFF", "Paid weekly off day", "Paid OFF (counted in salary)"],
    ["A", "Absent", "Unpaid"],
    ["N", "No Duty / Standby", "Unpaid"],
    ["(blank)", "Leave unchanged", "Keeps existing shift when uploaded"],
  ]);

  ws.views = [{ state: "frozen", xSplit: 7, ySplit: 2 }];
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

function cellRawRoster(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "object") {
    const obj = val as Record<string, unknown>;
    if ("result" in obj && obj.result !== undefined) return cellRawRoster(obj.result);
    if ("text" in obj && obj.text !== undefined) return String(obj.text).trim();
  }
  return String(val).trim();
}

function parseRosterShiftCell(
  raw: string
): { code: RosterShiftCode | null; invalid: boolean } {
  const s = raw.trim().toUpperCase();
  if (!s) return { code: null, invalid: false };
  if (s === "7" || s === "07" || s === "M" || s === "MORNING") {
    return { code: "MORNING_7", invalid: false };
  }
  if (s === "19" || s === "N19" || s === "NIGHT") {
    return { code: "NIGHT_19", invalid: false };
  }
  if (s === "OFF" || s === "O" || s === "WO" || s === "W/O") {
    return { code: "OFF", invalid: false };
  }
  if (s === "A" || s === "ABS" || s === "ABSENT") {
    return { code: "ABSENT", invalid: false };
  }
  if (s === "N" || s === "ND" || s === "NO DUTY" || s === "NODUTY") {
    return { code: "NO_DUTY", invalid: false };
  }
  return { code: null, invalid: true };
}

export interface RosterImportPreviewRow {
  rowNumber: number;
  tCardNo: string;
  fileName: string;
  matched: boolean;
  employeeId: string | null;
  employeeName: string | null;
  supplierName: string | null;
  workingDays: number;
  offDays: number;
  absentDays: number;
  noDutyDays: number;
  cellsToMark: number;
  changedCells: number;
  invalidCells: string[];
  entries: Array<{ dateIso: string; shiftCode: RosterShiftCode }>;
}

export interface RosterImportPreview {
  year: number;
  month: number;
  fileName: string;
  warnings: string[];
  totalRows: number;
  matchedCount: number;
  unmatchedCount: number;
  totalCellsToMark: number;
  totalChangedCells: number;
  invalidCellCount: number;
  rows: RosterImportPreviewRow[];
}

export async function previewRosterImport(params: {
  year: number;
  month: number;
  fileName: string;
  buffer: Buffer;
  supplierId?: string;
}): Promise<RosterImportPreview> {
  const { year, month, fileName, buffer, supplierId } = params;
  const daysInMonth = getDaysInMonth(year, month);
  const startDate = parseCalendarDate(`${year}-${String(month).padStart(2, "0")}-01`);
  const endDate = parseCalendarDate(
    `${year}-${String(month).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`
  );

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as Parameters<typeof wb.xlsx.load>[0]);
  const ws = wb.worksheets[0];
  if (!ws) throw new ServiceError("The uploaded Excel file has no readable sheet.", 400);

  const warnings: string[] = [];

  // Auto-detect header row (supports template + Attendance format.xlsx + ATTENDANCE.xlsx)
  let headerRowNum = 2;
  let tCardCol = 6;
  let nameCol = 7;
  for (let r = 1; r <= Math.min(8, ws.rowCount); r++) {
    const row = ws.getRow(r);
    let foundCard = 0;
    let foundName = 0;
    row.eachCell((cell, col) => {
      const txt = cellRawRoster(cell.value).toLowerCase().replace(/[^a-z0-9]/g, "");
      if (txt === "tcard" || txt === "tcardno" || txt === "idcardno" || txt === "staffid") {
        foundCard = col;
      } else if (txt === "name" || txt === "employeename") {
        foundName = col;
      }
    });
    if (foundCard && foundName) {
      headerRowNum = r;
      tCardCol = foundCard;
      nameCol = foundName;
      break;
    }
  }

  // Detect sequential day columns immediately after Name (handles duplicate headers gracefully)
  const dayCols: Array<{ col: number; day: number }> = [];
  const headerRow = ws.getRow(headerRowNum);
  for (let col = nameCol + 1; col <= ws.columnCount; col++) {
    const lbl = cellRawRoster(headerRow.getCell(col).value).trim();
    const norm = lbl.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (
      norm.startsWith("wrkn") ||
      norm.startsWith("work") ||
      norm.startsWith("off") ||
      norm.startsWith("abs") ||
      norm.startsWith("noduty") ||
      norm.startsWith("total")
    ) {
      break;
    }
    if (dayCols.length >= daysInMonth) break;
    const expectedDay = dayCols.length + 1;
    const num = Number(lbl);
    if (Number.isInteger(num) && num >= 1 && num <= 31) {
      if (num !== expectedDay) {
        warnings.push(
          `Column ${expectedDay} was labeled "${lbl}" in the file; mapped sequentially to Day ${expectedDay}.`
        );
      }
      dayCols.push({ col, day: expectedDay });
    } else {
      break;
    }
  }

  if (dayCols.length === 0) {
    throw new ServiceError(
      "Could not detect day columns (1–30/31) in the uploaded file. Please use the Shift Roster template.",
      400
    );
  }

  const [employees, existingEntries] = await Promise.all([
    prisma.employee.findMany({
      where: supplierId ? { supplierId } : {},
      include: { supplier: { select: { name: true } } },
    }),
    prisma.rosterEntry.findMany({
      where: { rosterDate: { gte: startDate, lte: endDate } },
      select: { employeeId: true, rosterDate: true, shiftCode: true },
    }),
  ]);

  const empByTCard = new Map(employees.map((e) => [e.tCardNo.toUpperCase(), e]));
  const existingMap = new Map<string, RosterShiftCode>();
  for (const ee of existingEntries) {
    existingMap.set(
      `${ee.employeeId}:${formatCalendarDate(ee.rosterDate)}`,
      ee.shiftCode
    );
  }

  const rows: RosterImportPreviewRow[] = [];
  let totalCellsToMark = 0;
  let totalChangedCells = 0;
  let invalidCellCount = 0;

  for (let r = headerRowNum + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const tCardRaw = cellRawRoster(row.getCell(tCardCol).value).toUpperCase();
    const nameRaw = cellRawRoster(row.getCell(nameCol).value);
    if (!tCardRaw && !nameRaw) continue;
    if (tCardRaw === "TOTAL" || nameRaw.toUpperCase().startsWith("TOTAL")) continue;

    const emp = empByTCard.get(tCardRaw);
    const entries: RosterImportPreviewRow["entries"] = [];
    const invalidCells: string[] = [];
    let workingDays = 0;
    let offDays = 0;
    let absentDays = 0;
    let noDutyDays = 0;
    let changedCells = 0;

    for (const dc of dayCols) {
      const raw = cellRawRoster(row.getCell(dc.col).value);
      const parsed = parseRosterShiftCell(raw);
      if (parsed.invalid) {
        invalidCells.push(`Day ${dc.day}: "${raw}"`);
        invalidCellCount++;
        continue;
      }
      if (!parsed.code) continue; // blank cell = leave unchanged

      const dateIso = `${year}-${String(month).padStart(2, "0")}-${String(dc.day).padStart(2, "0")}`;
      entries.push({ dateIso, shiftCode: parsed.code });

      if (parsed.code === "MORNING_7" || parsed.code === "NIGHT_19") workingDays++;
      else if (parsed.code === "OFF") offDays++;
      else if (parsed.code === "ABSENT") absentDays++;
      else if (parsed.code === "NO_DUTY") noDutyDays++;

      if (emp) {
        const existing = existingMap.get(`${emp.id}:${dateIso}`);
        if (existing !== parsed.code) changedCells++;
      }
    }

    if (emp) {
      totalCellsToMark += entries.length;
      totalChangedCells += changedCells;
    }

    rows.push({
      rowNumber: r,
      tCardNo: tCardRaw,
      fileName: nameRaw,
      matched: Boolean(emp),
      employeeId: emp?.id ?? null,
      employeeName: emp?.fullName ?? null,
      supplierName: emp?.supplier.name ?? null,
      workingDays,
      offDays,
      absentDays,
      noDutyDays,
      cellsToMark: entries.length,
      changedCells,
      invalidCells,
      entries,
    });
  }

  return {
    year,
    month,
    fileName,
    warnings,
    totalRows: rows.length,
    matchedCount: rows.filter((r) => r.matched).length,
    unmatchedCount: rows.filter((r) => !r.matched).length,
    totalCellsToMark,
    totalChangedCells,
    invalidCellCount,
    rows,
  };
}

export async function commitRosterImport(
  preview: RosterImportPreview,
  actorUserId: string
): Promise<{ workersUpdated: number; cellsApplied: number }> {
  const period = await prisma.payrollPeriod.findUnique({
    where: { year_month: { year: preview.year, month: preview.month } },
    select: { status: true },
  });
  if (period?.status === "LOCKED") {
    throw new ServiceError(
      "This month's payroll is locked. Reopen payroll before importing roster shifts.",
      409
    );
  }

  const matchedRows = preview.rows.filter(
    (r) => r.matched && r.employeeId && r.entries.length > 0
  );
  if (matchedRows.length === 0) {
    throw new ServiceError("No matched shift entries found to import.", 400);
  }

  const prefix = `${preview.year}-${String(preview.month).padStart(2, "0")}-`;
  const empIds = matchedRows.map((r) => r.employeeId!);

  // Gather all dates per employee in this upload so we only replace provided (non-blank) cells
  const toInsert: Array<{
    employeeId: string;
    rosterDate: Date;
    shiftCode: RosterShiftCode;
    createdById: string;
    updatedById: string;
  }> = [];
  const deleteDatesByEmp = new Map<string, Date[]>();

  for (const row of matchedRows) {
    const empId = row.employeeId!;
    const dates: Date[] = [];
    for (const entry of row.entries) {
      if (!entry.dateIso.startsWith(prefix)) continue;
      const d = parseCalendarDate(entry.dateIso);
      dates.push(d);
      toInsert.push({
        employeeId: empId,
        rosterDate: d,
        shiftCode: entry.shiftCode,
        createdById: actorUserId,
        updatedById: actorUserId,
      });
    }
    if (dates.length > 0) deleteDatesByEmp.set(empId, dates);
  }

  await prisma.$transaction(
    async (tx) => {
      // Remove only the exact (employeeId, rosterDate) cells present in this file
      // so blank cells in partial uploads preserve existing shifts.
      const existing = await tx.rosterEntry.findMany({
        where: {
          employeeId: { in: empIds },
          rosterDate: {
            gte: parseCalendarDate(`${prefix}01`),
            lte: parseCalendarDate(`${prefix}${String(getDaysInMonth(preview.year, preview.month)).padStart(2, "0")}`),
          },
        },
        select: { id: true, employeeId: true, rosterDate: true, shiftCode: true },
      });

      const oldMap = new Map<string, RosterShiftCode>();
      for (const e of existing) {
        oldMap.set(`${e.employeeId}:${formatCalendarDate(e.rosterDate)}`, e.shiftCode);
      }

      const deleteConditions = Array.from(deleteDatesByEmp.entries()).map(
        ([employeeId, dates]) => ({
          employeeId,
          rosterDate: { in: dates },
        })
      );
      if (deleteConditions.length > 0) {
        await tx.rosterEntry.deleteMany({ where: { OR: deleteConditions } });
      }
      if (toInsert.length > 0) {
        await tx.rosterEntry.createMany({ data: toInsert });
      }

      // Write audit logs only for actual changes (bulk createMany)
      const auditRows: Array<{
        employeeId: string;
        rosterDate: Date;
        oldShiftCode: RosterShiftCode | null;
        newShiftCode: RosterShiftCode;
        reason: string;
        changedById: string;
      }> = [];
      for (const ins of toInsert) {
        const key = `${ins.employeeId}:${formatCalendarDate(ins.rosterDate)}`;
        const oldCode = oldMap.get(key) ?? null;
        if (oldCode !== ins.shiftCode) {
          auditRows.push({
            employeeId: ins.employeeId,
            rosterDate: ins.rosterDate,
            oldShiftCode: oldCode,
            newShiftCode: ins.shiftCode,
            reason: `Imported from ${preview.fileName}`,
            changedById: actorUserId,
          });
        }
      }
      if (auditRows.length > 0) {
        await tx.rosterAuditLog.createMany({ data: auditRows });
      }
    },
    { maxWait: 10000, timeout: 120000 }
  );

  await writeAuditLog({
    actorUserId,
    action: "ROSTER_EXCEL_IMPORTED",
    entityType: "RosterEntry",
    entityId: `${preview.year}-${String(preview.month).padStart(2, "0")}`,
    afterData: {
      fileName: preview.fileName,
      workersUpdated: matchedRows.length,
      cellsApplied: toInsert.length,
    },
  });

  return { workersUpdated: matchedRows.length, cellsApplied: toInsert.length };
}
