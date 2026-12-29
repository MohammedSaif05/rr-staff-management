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
