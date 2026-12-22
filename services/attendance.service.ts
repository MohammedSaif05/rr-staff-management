import { prisma } from "@/lib/db/prisma";
import {
  formatCalendarDate,
  getTodayInQatar,
  parseCalendarDate,
} from "@/lib/dates/qatar";
import {
  describeWeeklyOffConfig,
  parseWeeklyOffConfig,
  resolveDaySchedule,
  type DayScheduleKind,
} from "@/lib/calendar/weekly-off";
import { ServiceError } from "@/services/employee.service";
import type { AttendanceStatus, Prisma } from "@/generated/prisma/client";

export interface DailyAttendanceRow {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  department: string | null;
  designation: string | null;
  joiningDate: string;
  leavingDate: string | null;
  scheduledKind: DayScheduleKind;
  recordId: string | null;
  status: AttendanceStatus | "UNMARKED";
  checkIn: string | null;
  checkOut: string | null;
  notes: string | null;
  version: number | null;
  overtimeMinutes: number;
  overtimeStatus: string | null;
  updatedAt: string | null;
}

export interface DailyAttendanceSheet {
  date: string;
  todayIso: string;
  isPastDate: boolean;
  isPeriodLocked: boolean;
  holidayName: string | null;
  weeklyOffSummary: string;
  enableHalfDay: boolean;
  departments: string[];
  summary: {
    total: number;
    present: number;
    absent: number;
    weeklyOff: number;
    paidLeave: number;
    unpaidLeave: number;
    publicHoliday: number;
    halfDay: number;
    unmarked: number;
  };
  rows: DailyAttendanceRow[];
}

export async function isPayrollMonthLocked(isoDate: string): Promise<boolean> {
  const [yStr, mStr] = isoDate.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const period = await prisma.payrollPeriod.findUnique({
    where: { year_month: { year, month } },
    select: { status: true },
  });
  return period?.status === "LOCKED";
}

export async function assertPayrollMonthNotLocked(isoDate: string): Promise<void> {
  const locked = await isPayrollMonthLocked(isoDate);
  if (locked) {
    const [yStr, mStr] = isoDate.split("-");
    throw new ServiceError(
      `Attendance cannot be edited because payroll for ${yStr}-${mStr} is locked. Reopen the payroll period with a reason first.`,
      409
    );
  }
}

function normalizeOptional(val: string | null | undefined): string | null {
  if (val === null || val === undefined) return null;
  const trimmed = val.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export async function getDailyAttendanceSheet(
  isoDate: string,
  filters?: { search?: string; department?: string; status?: string }
): Promise<DailyAttendanceSheet> {
  const targetDate = parseCalendarDate(isoDate);
  const todayIso = getTodayInQatar();
  const [yStr, mStr] = isoDate.split("-");
  const year = Number(yStr);
  const month = Number(mStr);

  const [settings, holiday, period, employees, attendanceRecords, overtimeEntries] =
    await Promise.all([
      prisma.companySettings.findUnique({ where: { id: "default" } }),
      prisma.publicHoliday.findUnique({ where: { holidayDate: targetDate } }),
      prisma.payrollPeriod.findUnique({
        where: { year_month: { year, month } },
        select: { status: true },
      }),
      prisma.employee.findMany({
        where: {
          joiningDate: { lte: targetDate },
          OR: [{ leavingDate: null }, { leavingDate: { gte: targetDate } }],
          employmentStatus: { in: ["ACTIVE", "TERMINATED", "INACTIVE"] },
        },
        orderBy: { employeeCode: "asc" },
        select: {
          id: true,
          employeeCode: true,
          fullName: true,
          department: true,
          designation: true,
          joiningDate: true,
          leavingDate: true,
          employmentStatus: true,
          weeklyOffOverride: true,
        },
      }),
      prisma.attendanceRecord.findMany({
        where: { attendanceDate: targetDate },
      }),
      prisma.overtimeEntry.groupBy({
        by: ["employeeId"],
        where: { overtimeDate: targetDate },
        _sum: { durationMinutes: true },
        _count: { _all: true },
      }),
    ]);

  const weeklyOffConfig = parseWeeklyOffConfig(settings?.weeklyOffConfiguration);
  const holidayDates = new Set<string>(holiday ? [isoDate] : []);
  const recordByEmployee = new Map(attendanceRecords.map((r) => [r.employeeId, r]));
  const otByEmployee = new Map(
    overtimeEntries.map((o) => [o.employeeId, o._sum.durationMinutes ?? 0])
  );

  // Include active employees + inactive/terminated employees who already have an attendance record on this date
  const eligibleEmployees = employees.filter(
    (emp) => emp.employmentStatus === "ACTIVE" || recordByEmployee.has(emp.id)
  );

  const departmentSet = new Set<string>();
  const allRows: DailyAttendanceRow[] = eligibleEmployees.map((emp) => {
    if (emp.department) departmentSet.add(emp.department);
    const rec = recordByEmployee.get(emp.id) ?? null;
    const joiningStr = formatCalendarDate(emp.joiningDate);
    const leavingStr = emp.leavingDate ? formatCalendarDate(emp.leavingDate) : null;
    const scheduledKind = resolveDaySchedule({
      isoDate,
      joiningDate: joiningStr,
      leavingDate: leavingStr,
      companyConfig: weeklyOffConfig,
      employeeOverride: emp.weeklyOffOverride,
      holidayDates,
    });

    return {
      employeeId: emp.id,
      employeeCode: emp.employeeCode,
      fullName: emp.fullName,
      department: emp.department,
      designation: emp.designation,
      joiningDate: joiningStr,
      leavingDate: leavingStr,
      scheduledKind,
      recordId: rec?.id ?? null,
      status: rec?.status ?? "UNMARKED",
      checkIn: rec?.checkIn ?? null,
      checkOut: rec?.checkOut ?? null,
      notes: rec?.notes ?? null,
      version: rec?.version ?? null,
      overtimeMinutes: otByEmployee.get(emp.id) ?? 0,
      overtimeStatus: (otByEmployee.get(emp.id) ?? 0) > 0 ? "RECORDED" : null,
      updatedAt: rec ? rec.updatedAt.toISOString() : null,
    };
  });

  const summary = {
    total: allRows.length,
    present: 0,
    absent: 0,
    weeklyOff: 0,
    paidLeave: 0,
    unpaidLeave: 0,
    publicHoliday: 0,
    halfDay: 0,
    unmarked: 0,
  };
  for (const row of allRows) {
    switch (row.status) {
      case "PRESENT":
        summary.present++;
        break;
      case "ABSENT":
        summary.absent++;
        break;
      case "WEEKLY_OFF":
        summary.weeklyOff++;
        break;
      case "PAID_LEAVE":
        summary.paidLeave++;
        break;
      case "UNPAID_LEAVE":
        summary.unpaidLeave++;
        break;
      case "PUBLIC_HOLIDAY":
        summary.publicHoliday++;
        break;
      case "HALF_DAY":
        summary.halfDay++;
        break;
      default:
        summary.unmarked++;
        break;
    }
  }

  let filtered = allRows;
  const search = filters?.search?.trim().toLowerCase() ?? "";
  if (search) {
    filtered = filtered.filter(
      (r) =>
        r.employeeCode.toLowerCase().includes(search) ||
        r.fullName.toLowerCase().includes(search) ||
        (r.department?.toLowerCase().includes(search) ?? false)
    );
  }
  if (filters?.department?.trim()) {
    const dept = filters.department.trim();
    filtered = filtered.filter((r) => r.department === dept);
  }
  if (filters?.status?.trim() && filters.status !== "ALL") {
    filtered = filtered.filter((r) => r.status === filters.status);
  }

  return {
    date: isoDate,
    todayIso,
    isPastDate: isoDate < todayIso,
    isPeriodLocked: period?.status === "LOCKED",
    holidayName: holiday?.name ?? null,
    weeklyOffSummary: describeWeeklyOffConfig(weeklyOffConfig),
    enableHalfDay: settings?.enableHalfDay ?? true,
    departments: Array.from(departmentSet).sort((a, b) => a.localeCompare(b)),
    summary,
    rows: filtered,
  };
}

export async function saveBulkAttendance(
  input: {
    attendanceDate: string;
    reason?: string;
    entries: Array<{
      employeeId: string;
      status: AttendanceStatus;
      checkIn?: string | null;
      checkOut?: string | null;
      notes?: string | null;
      expectedVersion?: number | null;
    }>;
  },
  actorUserId: string
) {
  await assertPayrollMonthNotLocked(input.attendanceDate);
  const targetDate = parseCalendarDate(input.attendanceDate);
  const todayIso = getTodayInQatar();
  const isPastDate = input.attendanceDate < todayIso;
  const reason = normalizeOptional(input.reason);

  // Deduplicate by employeeId (last entry wins within same submission)
  const entryMap = new Map(input.entries.map((e) => [e.employeeId, e]));
  const employeeIds = Array.from(entryMap.keys());

  const result = await prisma.$transaction(async (tx) => {
    const [settings, existingEmployees, existingRecords] = await Promise.all([
      tx.companySettings.findUnique({ where: { id: "default" } }),
      tx.employee.findMany({
        where: { id: { in: employeeIds } },
        select: { id: true, employeeCode: true, fullName: true },
      }),
      tx.attendanceRecord.findMany({
        where: {
          attendanceDate: targetDate,
          employeeId: { in: employeeIds },
        },
      }),
    ]);

    const enableHalfDay = settings?.enableHalfDay ?? true;
    const empById = new Map(existingEmployees.map((e) => [e.id, e]));
    const recByEmp = new Map(existingRecords.map((r) => [r.employeeId, r]));

    // Require reason when modifying an already-recorded entry on a past date
    let modifyingPastRecord = false;
    for (const [employeeId, entry] of entryMap.entries()) {
      if (!empById.has(employeeId)) {
        throw new ServiceError(`Unknown employee ID: ${employeeId}`, 400);
      }
      if (!enableHalfDay && entry.status === "HALF_DAY") {
        throw new ServiceError(
          "Half Day attendance is disabled in Company Settings.",
          400
        );
      }

      const prev = recByEmp.get(employeeId);
      if (prev) {
        if (
          entry.expectedVersion !== undefined &&
          entry.expectedVersion !== null &&
          prev.version !== entry.expectedVersion
        ) {
          const emp = empById.get(employeeId);
          throw new ServiceError(
            `Attendance for ${emp?.employeeCode ?? employeeId} (${emp?.fullName ?? ""}) was modified in another session. Reload the sheet and try again.`,
            409
          );
        }

        const changed =
          prev.status !== entry.status ||
          (prev.checkIn ?? null) !== normalizeOptional(entry.checkIn) ||
          (prev.checkOut ?? null) !== normalizeOptional(entry.checkOut) ||
          (prev.notes ?? null) !== normalizeOptional(entry.notes);
        if (changed && isPastDate) {
          modifyingPastRecord = true;
        }
      } else if (
        entry.expectedVersion !== undefined &&
        entry.expectedVersion !== null &&
        entry.expectedVersion > 0
      ) {
        const emp = empById.get(employeeId);
        throw new ServiceError(
          `Attendance record state changed for ${emp?.employeeCode ?? employeeId}. Reload the sheet and try again.`,
          409
        );
      }
    }

    if (modifyingPastRecord && !reason) {
      throw new ServiceError(
        "A correction reason is required when editing previously saved historical attendance.",
        400
      );
    }

    let created = 0;
    let updated = 0;
    let unchanged = 0;
    const auditLogsToCreate: Prisma.AttendanceAuditLogCreateManyInput[] = [];

    for (const [employeeId, entry] of entryMap.entries()) {
      const checkIn = normalizeOptional(entry.checkIn);
      const checkOut = normalizeOptional(entry.checkOut);
      const notes = normalizeOptional(entry.notes);
      const prev = recByEmp.get(employeeId);

      if (!prev) {
        const rec = await tx.attendanceRecord.create({
          data: {
            employeeId,
            attendanceDate: targetDate,
            status: entry.status,
            checkIn,
            checkOut,
            notes,
            version: 1,
            createdById: actorUserId,
            updatedById: actorUserId,
          },
        });
        created++;
        auditLogsToCreate.push({
          attendanceRecordId: rec.id,
          employeeId,
          attendanceDate: targetDate,
          oldValues: undefined,
          newValues: { status: entry.status, checkIn, checkOut, notes },
          reason,
          changedById: actorUserId,
        });
      } else {
        const changed =
          prev.status !== entry.status ||
          (prev.checkIn ?? null) !== checkIn ||
          (prev.checkOut ?? null) !== checkOut ||
          (prev.notes ?? null) !== notes;

        if (!changed) {
          unchanged++;
          continue;
        }

        const rec = await tx.attendanceRecord.update({
          where: { id: prev.id },
          data: {
            status: entry.status,
            checkIn,
            checkOut,
            notes,
            version: { increment: 1 },
            updatedById: actorUserId,
          },
        });
        updated++;
        auditLogsToCreate.push({
          attendanceRecordId: rec.id,
          employeeId,
          attendanceDate: targetDate,
          oldValues: {
            status: prev.status,
            checkIn: prev.checkIn,
            checkOut: prev.checkOut,
            notes: prev.notes,
          },
          newValues: { status: entry.status, checkIn, checkOut, notes },
          reason,
          changedById: actorUserId,
        });
      }
    }

    if (auditLogsToCreate.length > 0) {
      await tx.attendanceAuditLog.createMany({ data: auditLogsToCreate });
    }

    return { created, updated, unchanged };
  });

  return result;
}

/**
 * Safely marks ONLY currently UNMARKED eligible employees.
 * Never overwrites existing records and never marks anyone ABSENT.
 */
export async function markAllEligibleAttendance(
  input: {
    attendanceDate: string;
    status: "PRESENT" | "WEEKLY_OFF" | "PUBLIC_HOLIDAY";
    applyToScheduleOnly?: boolean;
  },
  actorUserId: string
) {
  await assertPayrollMonthNotLocked(input.attendanceDate);
  const targetDate = parseCalendarDate(input.attendanceDate);

  const [settings, holiday, activeEmployees, existingRecords] = await Promise.all([
    prisma.companySettings.findUnique({ where: { id: "default" } }),
    prisma.publicHoliday.findUnique({ where: { holidayDate: targetDate } }),
    prisma.employee.findMany({
      where: {
        employmentStatus: "ACTIVE",
        joiningDate: { lte: targetDate },
        OR: [{ leavingDate: null }, { leavingDate: { gte: targetDate } }],
      },
      select: {
        id: true,
        joiningDate: true,
        leavingDate: true,
        weeklyOffOverride: true,
      },
    }),
    prisma.attendanceRecord.findMany({
      where: { attendanceDate: targetDate },
      select: { employeeId: true },
    }),
  ]);

  const weeklyOffConfig = parseWeeklyOffConfig(settings?.weeklyOffConfiguration);
  const holidayDates = new Set<string>(holiday ? [input.attendanceDate] : []);
  const alreadyMarked = new Set(existingRecords.map((r) => r.employeeId));

  const toInsert: Array<{
    employeeId: string;
    status: AttendanceStatus;
  }> = [];

  for (const emp of activeEmployees) {
    if (alreadyMarked.has(emp.id)) continue;

    const scheduled = resolveDaySchedule({
      isoDate: input.attendanceDate,
      joiningDate: formatCalendarDate(emp.joiningDate),
      leavingDate: emp.leavingDate ? formatCalendarDate(emp.leavingDate) : null,
      companyConfig: weeklyOffConfig,
      employeeOverride: emp.weeklyOffOverride,
      holidayDates,
    });

    if (input.applyToScheduleOnly) {
      if (scheduled === "PUBLIC_HOLIDAY") {
        toInsert.push({ employeeId: emp.id, status: "PUBLIC_HOLIDAY" });
      } else if (scheduled === "WEEKLY_OFF") {
        toInsert.push({ employeeId: emp.id, status: "WEEKLY_OFF" });
      }
    } else if (input.status === "PRESENT" && scheduled === "WORKING_DAY") {
      toInsert.push({ employeeId: emp.id, status: "PRESENT" });
    } else if (
      input.status === "WEEKLY_OFF" &&
      scheduled === "WEEKLY_OFF"
    ) {
      toInsert.push({ employeeId: emp.id, status: "WEEKLY_OFF" });
    } else if (
      input.status === "PUBLIC_HOLIDAY" &&
      scheduled === "PUBLIC_HOLIDAY"
    ) {
      toInsert.push({ employeeId: emp.id, status: "PUBLIC_HOLIDAY" });
    }
  }

  if (toInsert.length === 0) {
    return { created: 0 };
  }

  const createdCount = await prisma.$transaction(async (tx) => {
    const res = await tx.attendanceRecord.createMany({
      data: toInsert.map((item) => ({
        employeeId: item.employeeId,
        attendanceDate: targetDate,
        status: item.status,
        version: 1,
        createdById: actorUserId,
        updatedById: actorUserId,
      })),
      skipDuplicates: true,
    });

    await tx.attendanceAuditLog.createMany({
      data: toInsert.map((item) => ({
        employeeId: item.employeeId,
        attendanceDate: targetDate,
        newValues: { status: item.status, source: "BULK_ELIGIBLE" },
        reason: input.applyToScheduleOnly
          ? "Applied scheduled Weekly OFF / Public Holiday"
          : `Bulk marked eligible employees as ${item.status}`,
        changedById: actorUserId,
      })),
    });

    return res.count;
  });

  return { created: createdCount };
}

export async function getAttendanceAuditHistory(query: {
  employeeId?: string;
  date?: string;
  fromDate?: string;
  toDate?: string;
  limit?: number;
}) {
  const where: Prisma.AttendanceAuditLogWhereInput = {};
  if (query.employeeId) where.employeeId = query.employeeId;
  if (query.date) {
    where.attendanceDate = parseCalendarDate(query.date);
  } else if (query.fromDate || query.toDate) {
    where.attendanceDate = {
      ...(query.fromDate ? { gte: parseCalendarDate(query.fromDate) } : {}),
      ...(query.toDate ? { lte: parseCalendarDate(query.toDate) } : {}),
    };
  }

  const rows = await prisma.attendanceAuditLog.findMany({
    where,
    orderBy: { changedAt: "desc" },
    take: Math.min(200, query.limit ?? 100),
    include: {
      employee: { select: { employeeCode: true, fullName: true } },
      changedBy: { select: { username: true, fullName: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    employeeId: row.employeeId,
    employeeCode: row.employee.employeeCode,
    employeeName: row.employee.fullName,
    attendanceDate: formatCalendarDate(row.attendanceDate),
    oldValues: row.oldValues,
    newValues: row.newValues,
    reason: row.reason,
    changedBy: row.changedBy.fullName || row.changedBy.username,
    changedAt: row.changedAt.toISOString(),
  }));
}

