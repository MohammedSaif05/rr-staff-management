import ExcelJS from "exceljs";
import Decimal from "decimal.js";
import { prisma } from "@/lib/db/prisma";
import {
  formatCalendarDate,
  getMonthLabel,
  parseCalendarDate,
} from "@/lib/dates/qatar";
import { writeAuditLog } from "@/lib/audit/audit-log";
import { ServiceError } from "@/services/supplier.service";
import type { RosterShiftCode } from "@/generated/prisma/client";

function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function cellRaw(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "object") {
    const obj = val as Record<string, unknown>;
    if ("result" in obj && obj.result !== undefined) return cellRaw(obj.result);
    if ("text" in obj && obj.text !== undefined) return String(obj.text).trim();
  }
  return String(val).trim();
}

function parseHoursValue(raw: string): { hours: number | null; isAbsent: boolean } {
  const s = raw.trim().toUpperCase();
  if (!s) return { hours: null, isAbsent: false };
  if (s === "A" || s === "ABS" || s === "ABSENT") return { hours: null, isAbsent: true };
  if (s === "OFF" || s === "N" || s === "ND" || s === "NO DUTY" || s === "-") {
    return { hours: null, isAbsent: false };
  }
  const num = Number(s);
  if (Number.isFinite(num) && num >= 0 && num <= 24) {
    return { hours: num, isAbsent: false };
  }
  return { hours: null, isAbsent: false };
}

export async function buildEtasTemplateXlsx(params: {
  year: number;
  month: number;
  supplierId?: string;
}): Promise<Buffer> {
  const { year, month, supplierId } = params;
  const daysInMonth = getDaysInMonth(year, month);
  const employees = await prisma.employee.findMany({
    where: {
      employmentStatus: "ACTIVE",
      ...(supplierId ? { supplierId } : {}),
    },
    include: { supplier: { select: { name: true, shiftHours: true } } },
    orderBy: [{ supplier: { name: "asc" } }, { tCardNo: "asc" }],
  });

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("ETAS");

  const monthLabel = getMonthLabel(year, month);
  const headers = [
    "Sr.",
    "ID Card No.",
    "Name",
    ...Array.from({ length: daysInMonth }, (_, i) => String(i + 1)),
    "Total Hrs.",
    "PRESENT",
    "OFF",
    "ABS / NO DUTY",
    "TOTAL DAYS",
  ];

  ws.mergeCells(1, 1, 1, headers.length);
  const titleCell = ws.getCell(1, 1);
  const supLabel =
    supplierId && employees[0]?.supplier.name
      ? ` — ${employees[0].supplier.name.toUpperCase()}`
      : " — ALL SUPPLIERS";
  titleCell.value = `REFINED RADIANCE ETAS TEMPLATE${supLabel} (${monthLabel.toUpperCase()})`;
  titleCell.font = { bold: true, size: 11, color: { argb: "FFFFFFFF" } };
  titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF101218" } };
  titleCell.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(1).height = 24;

  const hdr = ws.getRow(2);
  hdr.values = headers;
  hdr.font = { bold: true, size: 9, color: { argb: "FFFFFFFF" } };
  hdr.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF244EDB" } };
  hdr.alignment = { horizontal: "center", vertical: "middle" };

  ws.getColumn(1).width = 6;
  ws.getColumn(2).width = 14;
  ws.getColumn(3).width = 28;
  for (let d = 1; d <= daysInMonth; d++) {
    ws.getColumn(3 + d).width = 6;
  }
  const totalHrsCol = 4 + daysInMonth;
  const presentCol = totalHrsCol + 1;
  const offCol = totalHrsCol + 2;
  const absCol = totalHrsCol + 3;
  const totalDaysCol = totalHrsCol + 4;
  ws.getColumn(totalHrsCol).width = 11;
  ws.getColumn(presentCol).width = 11;
  ws.getColumn(offCol).width = 8;
  ws.getColumn(absCol).width = 13;
  ws.getColumn(totalDaysCol).width = 12;

  const firstDayColLetter = ws.getColumn(4).letter;
  const lastDayColLetter = ws.getColumn(3 + daysInMonth).letter;
  const totalHrsLetter = ws.getColumn(totalHrsCol).letter;
  const presentLetter = ws.getColumn(presentCol).letter;
  const offLetter = ws.getColumn(offCol).letter;

  employees.forEach((emp, idx) => {
    const rowNum = 3 + idx;
    const row = ws.getRow(rowNum);
    row.getCell(1).value = idx + 1;
    row.getCell(2).value = emp.tCardNo;
    row.getCell(3).value = emp.fullName;
    row.getCell(totalHrsCol).value = {
      formula: `SUM(${firstDayColLetter}${rowNum}:${lastDayColLetter}${rowNum})`,
    };
    row.getCell(presentCol).value = {
      formula: `${totalHrsLetter}${rowNum}/${Number(emp.supplier.shiftHours)}`,
    };
    row.getCell(presentCol).numFmt = "0.00";
    row.getCell(offCol).value = 0;
    row.getCell(absCol).value = {
      formula: `COUNTIF(${firstDayColLetter}${rowNum}:${lastDayColLetter}${rowNum},"A")`,
    };
    row.getCell(totalDaysCol).value = {
      formula: `${presentLetter}${rowNum}+${offLetter}${rowNum}`,
    };
    row.getCell(totalDaysCol).numFmt = "0.00";
    row.font = { size: 9 };
  });

  ws.views = [{ state: "frozen", xSplit: 3, ySplit: 2 }];
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

export interface EtasPreviewRow {
  rowNumber: number;
  tCardNo: string;
  fileName: string;
  matched: boolean;
  employeeId: string | null;
  employeeName: string | null;
  supplierId: string | null;
  supplierName: string | null;
  shiftHours: number;
  totalHours: string;
  presentDays: string;
  rosterOffDays: number;
  rosterAbsentDays: number;
  rosterNoDutyDays: number;
  etasAbsentCount: number;
  partialShiftCount: number;
  mismatchFlags: string[];
  dailyEntries: Array<{ day: number; dateIso: string; rawValue: string; hours: string | null }>;
}

export interface EtasPreviewResult {
  year: number;
  month: number;
  fileName: string;
  warnings: string[];
  totalRows: number;
  matchedCount: number;
  unmatchedCount: number;
  partialWorkerCount: number;
  mismatchWorkerCount: number;
  rows: EtasPreviewRow[];
  missingEmployees: Array<{ tCardNo: string; fullName: string; supplierName: string }>;
}

export async function previewEtasFile(params: {
  year: number;
  month: number;
  fileName: string;
  buffer: Buffer;
  supplierId?: string;
}): Promise<EtasPreviewResult> {
  const { year, month, fileName, buffer, supplierId } = params;
  const daysInMonth = getDaysInMonth(year, month);
  const startDate = parseCalendarDate(`${year}-${String(month).padStart(2, "0")}-01`);
  const endDate = parseCalendarDate(`${year}-${String(month).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as Parameters<typeof wb.xlsx.load>[0]);
  const ws = wb.worksheets[0];
  if (!ws) throw new ServiceError("The uploaded file contains no readable worksheet.", 400);

  const warnings: string[] = [];

  // Detect header row (row containing ID Card No. / Name)
  let headerRowNum = 1;
  let idCol = 2;
  let nameCol = 3;
  for (let r = 1; r <= Math.min(8, ws.rowCount); r++) {
    const row = ws.getRow(r);
    let foundId = 0;
    let foundName = 0;
    row.eachCell((cell, col) => {
      const txt = cellRaw(cell.value).toLowerCase().replace(/[^a-z0-9]/g, "");
      if (txt === "idcardno" || txt === "tcard" || txt === "tcardno" || txt === "idcard") {
        foundId = col;
      } else if (txt === "name" || txt === "employeename") {
        foundName = col;
      }
    });
    if (foundId && foundName) {
      headerRowNum = r;
      idCol = foundId;
      nameCol = foundName;
      break;
    }
  }

  // Detect sequential day columns immediately after Name (handles duplicate headers like "12, 12")
  const dayCols: Array<{ col: number; day: number }> = [];
  const headerRow = ws.getRow(headerRowNum);
  for (let col = nameCol + 1; col <= ws.columnCount; col++) {
    const lbl = cellRaw(headerRow.getCell(col).value).trim();
    const norm = lbl.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (norm.startsWith("total") || norm === "present" || norm === "off" || norm.startsWith("abs")) {
      break;
    }
    if (dayCols.length >= daysInMonth) break;
    const expectedDay = dayCols.length + 1;
    const num = Number(lbl);
    if (Number.isInteger(num) && num >= 1 && num <= 31) {
      if (num !== expectedDay) {
        warnings.push(
          `Column ${expectedDay} was labeled "${lbl}" in the spreadsheet; mapped sequentially to Day ${expectedDay}.`
        );
      }
      dayCols.push({ col, day: expectedDay });
    } else if (lbl === "") {
      // Stop on blank separator before summary columns
      break;
    } else {
      break;
    }
  }

  if (dayCols.length === 0) {
    throw new ServiceError(
      "Could not detect day columns (1–30/31) in the uploaded file. Please use the ETAS template format.",
      400
    );
  }

  const [employees, rosterEntries] = await Promise.all([
    prisma.employee.findMany({
      where: supplierId ? { supplierId } : {},
      include: { supplier: { select: { id: true, name: true, shiftHours: true } } },
    }),
    prisma.rosterEntry.findMany({
      where: { rosterDate: { gte: startDate, lte: endDate } },
      select: { employeeId: true, rosterDate: true, shiftCode: true },
    }),
  ]);

  const empByTCard = new Map(employees.map((e) => [e.tCardNo.toUpperCase(), e]));
  const rosterByEmpDate = new Map<string, RosterShiftCode>();
  const rosterStatsByEmp = new Map<
    string,
    { off: number; absent: number; noDuty: number }
  >();

  for (const re of rosterEntries) {
    const iso = formatCalendarDate(re.rosterDate);
    rosterByEmpDate.set(`${re.employeeId}:${iso}`, re.shiftCode);
    const s = rosterStatsByEmp.get(re.employeeId) ?? { off: 0, absent: 0, noDuty: 0 };
    if (re.shiftCode === "OFF") s.off++;
    else if (re.shiftCode === "ABSENT") s.absent++;
    else if (re.shiftCode === "NO_DUTY") s.noDuty++;
    rosterStatsByEmp.set(re.employeeId, s);
  }

  const rows: EtasPreviewRow[] = [];
  const matchedIds = new Set<string>();

  for (let r = headerRowNum + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const tCardRaw = cellRaw(row.getCell(idCol).value).toUpperCase();
    const nameRaw = cellRaw(row.getCell(nameCol).value);
    if (!tCardRaw && !nameRaw) continue;
    if (
      tCardRaw === "TOTAL" ||
      nameRaw.toUpperCase() === "TOTAL" ||
      nameRaw.toUpperCase().startsWith("GRAND TOTAL")
    ) {
      continue;
    }

    const emp = empByTCard.get(tCardRaw);
    const shiftHours = emp ? Number(emp.supplier.shiftHours) : 12;

    let totalHours = new Decimal(0);
    let partialShiftCount = 0;
    let etasAbsentCount = 0;
    const mismatchFlags: string[] = [];
    const dailyEntries: EtasPreviewRow["dailyEntries"] = [];

    for (const dc of dayCols) {
      const dateIso = `${year}-${String(month).padStart(2, "0")}-${String(dc.day).padStart(2, "0")}`;
      const rawValue = cellRaw(row.getCell(dc.col).value);
      const parsed = parseHoursValue(rawValue);

      if (parsed.isAbsent) etasAbsentCount++;
      if (parsed.hours !== null) {
        totalHours = totalHours.add(parsed.hours);
        if (parsed.hours > 0 && parsed.hours < shiftHours) {
          partialShiftCount++;
        }
      }

      if (rawValue) {
        dailyEntries.push({
          day: dc.day,
          dateIso,
          rawValue: rawValue.slice(0, 16),
          hours: parsed.hours !== null ? new Decimal(parsed.hours).toFixed(2) : null,
        });
      }

      if (emp) {
        const rCode = rosterByEmpDate.get(`${emp.id}:${dateIso}`);
        if (parsed.hours !== null && parsed.hours > 0 && (rCode === "OFF" || rCode === "ABSENT")) {
          mismatchFlags.push(
            `Day ${dc.day}: ETAS shows ${parsed.hours}h worked, roster marked ${rCode === "OFF" ? "OFF" : "Absent"}`
          );
        } else if (parsed.isAbsent && (rCode === "MORNING_7" || rCode === "NIGHT_19")) {
          mismatchFlags.push(
            `Day ${dc.day}: ETAS shows Absent, roster scheduled ${rCode === "MORNING_7" ? "Morning (7)" : "Night (19)"}`
          );
        }
      }
    }

    const rStats = emp ? rosterStatsByEmp.get(emp.id) ?? { off: 0, absent: 0, noDuty: 0 } : { off: 0, absent: 0, noDuty: 0 };
    const presentDays = shiftHours > 0 ? totalHours.div(shiftHours) : new Decimal(0);

    if (emp) matchedIds.add(emp.id);
    if (!emp) mismatchFlags.unshift("Unmatched T-Card — worker not found in onboarding records");

    rows.push({
      rowNumber: r,
      tCardNo: tCardRaw,
      fileName: nameRaw,
      matched: Boolean(emp),
      employeeId: emp?.id ?? null,
      employeeName: emp?.fullName ?? null,
      supplierId: emp?.supplier.id ?? null,
      supplierName: emp?.supplier.name ?? null,
      shiftHours,
      totalHours: totalHours.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
      presentDays: presentDays.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
      rosterOffDays: rStats.off,
      rosterAbsentDays: rStats.absent,
      rosterNoDutyDays: rStats.noDuty,
      etasAbsentCount,
      partialShiftCount,
      mismatchFlags,
      dailyEntries,
    });
  }

  const missingEmployees = employees
    .filter((e) => e.employmentStatus === "ACTIVE" && !matchedIds.has(e.id))
    .map((e) => ({
      tCardNo: e.tCardNo,
      fullName: e.fullName,
      supplierName: e.supplier.name,
    }));

  return {
    year,
    month,
    fileName,
    warnings,
    totalRows: rows.length,
    matchedCount: rows.filter((r) => r.matched).length,
    unmatchedCount: rows.filter((r) => !r.matched).length,
    partialWorkerCount: rows.filter((r) => r.partialShiftCount > 0).length,
    mismatchWorkerCount: rows.filter((r) => r.matched && r.mismatchFlags.length > 0).length,
    rows,
    missingEmployees,
  };
}

export async function commitEtasImport(
  preview: EtasPreviewResult,
  options: { supplierId?: string },
  actorUserId: string
): Promise<{ batchId: string; importedWorkers: number }> {
  const period = await prisma.payrollPeriod.findUnique({
    where: { year_month: { year: preview.year, month: preview.month } },
    select: { status: true },
  });
  if (period?.status === "LOCKED") {
    throw new ServiceError(
      "This month's payroll is locked. Reopen payroll before uploading new ETAS data.",
      409
    );
  }

  const matchedRows = preview.rows.filter((r) => r.matched && r.employeeId);
  if (matchedRows.length === 0) {
    throw new ServiceError("No matched workers found in this ETAS file.", 400);
  }

  const batch = await prisma.$transaction(
    async (tx) => {
      const createdBatch = await tx.etasImportBatch.create({
        data: {
          year: preview.year,
          month: preview.month,
          supplierId: options.supplierId || null,
          fileName: preview.fileName,
          uploadedById: actorUserId,
          rowCount: preview.totalRows,
          matchedCount: preview.matchedCount,
          unmatchedCount: preview.unmatchedCount,
          status: "CONFIRMED",
          warningsJson: preview.warnings,
        },
      });

      const empIds = matchedRows.map((r) => r.employeeId!);
      const daysInMonth = getDaysInMonth(preview.year, preview.month);
      const startDate = parseCalendarDate(
        `${preview.year}-${String(preview.month).padStart(2, "0")}-01`
      );
      const endDate = parseCalendarDate(
        `${preview.year}-${String(preview.month).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`
      );

      // Replace daily entries for the imported workers in this month in bulk (2 fast queries)
      await tx.etasDailyEntry.deleteMany({
        where: {
          employeeId: { in: empIds },
          workDate: { gte: startDate, lte: endDate },
        },
      });

      const dailyBatch: Array<{
        batchId: string;
        employeeId: string;
        workDate: Date;
        rawValue: string;
        hoursWorked: string | null;
      }> = [];
      for (const row of matchedRows) {
        const empId = row.employeeId!;
        for (const de of row.dailyEntries) {
          dailyBatch.push({
            batchId: createdBatch.id,
            employeeId: empId,
            workDate: parseCalendarDate(de.dateIso),
            rawValue: de.rawValue,
            hoursWorked: de.hours,
          });
        }
      }
      if (dailyBatch.length > 0) {
        await tx.etasDailyEntry.createMany({ data: dailyBatch });
      }

      for (const row of matchedRows) {
        const empId = row.employeeId!;
        await tx.etasMonthlySummary.upsert({
          where: {
            year_month_employeeId: {
              year: preview.year,
              month: preview.month,
              employeeId: empId,
            },
          },
          update: {
            totalHours: row.totalHours,
            presentDays: row.presentDays,
            rosterOffDays: row.rosterOffDays,
            confirmedOffDays: new Decimal(row.rosterOffDays).toFixed(2),
            rosterAbsentDays: row.rosterAbsentDays,
            rosterNoDutyDays: row.rosterNoDutyDays,
            partialShiftCount: row.partialShiftCount,
            etasAbsentCount: row.etasAbsentCount,
            mismatchFlags: row.mismatchFlags,
          },
          create: {
            year: preview.year,
            month: preview.month,
            employeeId: empId,
            totalHours: row.totalHours,
            presentDays: row.presentDays,
            rosterOffDays: row.rosterOffDays,
            confirmedOffDays: new Decimal(row.rosterOffDays).toFixed(2),
            rosterAbsentDays: row.rosterAbsentDays,
            rosterNoDutyDays: row.rosterNoDutyDays,
            partialShiftCount: row.partialShiftCount,
            etasAbsentCount: row.etasAbsentCount,
            mismatchFlags: row.mismatchFlags,
          },
        });
      }

      return createdBatch;
    },
    { maxWait: 10000, timeout: 120000 }
  );

  await writeAuditLog({
    actorUserId,
    action: "ETAS_IMPORTED",
    entityType: "EtasImportBatch",
    entityId: batch.id,
    afterData: {
      year: preview.year,
      month: preview.month,
      fileName: preview.fileName,
      matchedCount: preview.matchedCount,
      unmatchedCount: preview.unmatchedCount,
    },
  });

  return { batchId: batch.id, importedWorkers: matchedRows.length };
}

export async function getEtasSummaries(params: {
  year: number;
  month: number;
  supplierId?: string;
}) {
  const { year, month, supplierId } = params;
  const [summaries, batches, suppliers, period] = await Promise.all([
    prisma.etasMonthlySummary.findMany({
      where: {
        year,
        month,
        ...(supplierId ? { employee: { supplierId } } : {}),
      },
      include: {
        employee: {
          select: {
            id: true,
            tCardNo: true,
            fullName: true,
            department: true,
            supplier: { select: { id: true, name: true, shiftHours: true } },
          },
        },
      },
      orderBy: [
        { employee: { supplier: { name: "asc" } } },
        { employee: { tCardNo: "asc" } },
      ],
    }),
    prisma.etasImportBatch.findMany({
      where: { year, month },
      orderBy: { createdAt: "desc" },
      take: 12,
      include: {
        supplier: { select: { name: true } },
        uploadedBy: { select: { username: true } },
      },
    }),
    prisma.supplier.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.payrollPeriod.findUnique({
      where: { year_month: { year, month } },
      select: { status: true },
    }),
  ]);

  return {
    year,
    month,
    monthLabel: getMonthLabel(year, month),
    isLocked: period?.status === "LOCKED",
    suppliers,
    batches: batches.map((b) => ({
      id: b.id,
      fileName: b.fileName,
      supplierName: b.supplier?.name ?? "All Suppliers",
      rowCount: b.rowCount,
      matchedCount: b.matchedCount,
      unmatchedCount: b.unmatchedCount,
      uploadedBy: b.uploadedBy.username,
      createdAt: b.createdAt.toISOString(),
      warnings: Array.isArray(b.warningsJson) ? (b.warningsJson as string[]) : [],
    })),
    summaries: summaries.map((s) => ({
      id: s.id,
      employeeId: s.employee.id,
      tCardNo: s.employee.tCardNo,
      fullName: s.employee.fullName,
      supplierId: s.employee.supplier.id,
      supplierName: s.employee.supplier.name,
      department: s.employee.department,
      totalHours: s.totalHours.toFixed(2),
      presentDays: s.presentDays.toFixed(4),
      rosterOffDays: s.rosterOffDays,
      confirmedOffDays: s.confirmedOffDays.toFixed(2),
      rosterAbsentDays: s.rosterAbsentDays,
      rosterNoDutyDays: s.rosterNoDutyDays,
      partialShiftCount: s.partialShiftCount,
      etasAbsentCount: s.etasAbsentCount,
      mismatchFlags: Array.isArray(s.mismatchFlags) ? (s.mismatchFlags as string[]) : [],
    })),
  };
}

export async function updateEtasConfirmedOff(
  summaryId: string,
  confirmedOffDays: string,
  actorUserId: string
) {
  const existing = await prisma.etasMonthlySummary.findUnique({
    where: { id: summaryId },
  });
  if (!existing) throw new ServiceError("ETAS summary record not found.", 404);

  const period = await prisma.payrollPeriod.findUnique({
    where: { year_month: { year: existing.year, month: existing.month } },
    select: { status: true },
  });
  if (period?.status === "LOCKED") {
    throw new ServiceError("Payroll is locked for this month.", 409);
  }

  const val = new Decimal(confirmedOffDays);
  if (!val.isFinite() || val.lt(0) || val.gt(31)) {
    throw new ServiceError("OFF days must be between 0 and 31.", 400);
  }

  const updated = await prisma.etasMonthlySummary.update({
    where: { id: summaryId },
    data: { confirmedOffDays: val.toFixed(2) },
  });

  await writeAuditLog({
    actorUserId,
    action: "ETAS_OFF_DAYS_ADJUSTED",
    entityType: "EtasMonthlySummary",
    entityId: summaryId,
    beforeData: { confirmedOffDays: existing.confirmedOffDays.toFixed(2) },
    afterData: { confirmedOffDays: updated.confirmedOffDays.toFixed(2) },
  });

  return { id: updated.id, confirmedOffDays: updated.confirmedOffDays.toFixed(2) };
}
