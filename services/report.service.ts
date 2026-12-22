import ExcelJS from "exceljs";
import { stringify as stringifyCsv } from "csv-stringify/sync";
import { prisma } from "@/lib/db/prisma";
import {
  formatCalendarDate,
  parseCalendarDate,
} from "@/lib/dates/qatar";
import { sanitizeSpreadsheetCell } from "@/lib/exports/spreadsheet";
import { parseWeeklyOffConfig, resolveDaySchedule } from "@/lib/calendar/weekly-off";
import {
  enumerateCalendarDates,
  getMonthPeriodBounds,
} from "@/services/payroll-calculation.service";
import { getPayrollPeriodView } from "@/services/payroll-period.service";
import { getDailyAttendanceSheet } from "@/services/attendance.service";

export type ReportFormat = "csv" | "xlsx";

async function rowsToXlsx(
  sheetName: string,
  headers: string[],
  rows: Array<Record<string, unknown>>
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName.slice(0, 31));
  sheet.columns = headers.map((key) => ({
    header: key,
    key,
    width: key.includes("name") || key.includes("dates") ? 28 : 18,
  }));
  sheet.getRow(1).font = { bold: true };
  for (const row of rows) {
    sheet.addRow(row);
  }
  const buf = await workbook.xlsx.writeBuffer();
  return Buffer.from(buf);
}

function serializeRows(
  sheetName: string,
  headers: string[],
  rows: Array<Record<string, string | number>>,
  format: ReportFormat
): Promise<Buffer> | Buffer {
  if (format === "csv") {
    const csv = stringifyCsv(rows, { header: true, columns: headers });
    return Buffer.from(csv, "utf8");
  }
  return rowsToXlsx(sheetName, headers, rows);
}

export async function exportPayrollReport(
  year: number,
  month: number,
  format: ReportFormat
): Promise<Buffer> {
  const period = await getPayrollPeriodView(year, month);
  const headers = [
    "employee_code",
    "full_name",
    "department",
    "designation",
    "basic_salary_qar",
    "divisor",
    "daily_rate_qar",
    "scheduled_days",
    "present_days",
    "absent_days",
    "weekly_off_days",
    "paid_leave_days",
    "unpaid_leave_days",
    "public_holiday_days",
    "half_day_count",
    "absence_deduction_qar",
    "overtime_minutes",
    "overtime_amount_qar",
    "other_earnings_qar",
    "other_deductions_qar",
    "net_salary_qar",
    "period_status",
  ];
  const rows = period.items.map((item) => ({
    employee_code: sanitizeSpreadsheetCell(item.employeeCode),
    full_name: sanitizeSpreadsheetCell(item.fullName),
    department: sanitizeSpreadsheetCell(item.department ?? ""),
    designation: sanitizeSpreadsheetCell(item.designation ?? ""),
    basic_salary_qar: item.basicSalarySnapshot,
    divisor: item.divisorSnapshot,
    daily_rate_qar: item.dailyRateSnapshot,
    scheduled_days: item.scheduledDays,
    present_days: item.presentDays,
    absent_days: item.absentDays,
    weekly_off_days: item.weeklyOffDays,
    paid_leave_days: item.paidLeaveDays,
    unpaid_leave_days: item.unpaidLeaveDays,
    public_holiday_days: item.publicHolidayDays,
    half_day_count: item.halfDayCount,
    absence_deduction_qar: item.absenceDeduction,
    overtime_minutes: item.overtimeMinutes,
    overtime_amount_qar: item.overtimeAmount,
    other_earnings_qar: item.otherEarnings,
    other_deductions_qar: item.otherDeductions,
    net_salary_qar: item.netSalary,
    period_status: period.status,
  }));
  return serializeRows("Monthly Payroll", headers, rows, format);
}

export async function exportDailyAttendanceReport(
  isoDate: string,
  format: ReportFormat
): Promise<Buffer> {
  const sheet = await getDailyAttendanceSheet(isoDate);
  const headers = [
    "date",
    "employee_code",
    "full_name",
    "department",
    "status",
    "scheduled_kind",
    "check_in",
    "check_out",
    "overtime_minutes",
    "notes",
  ];
  const rows = sheet.rows.map((r) => ({
    date: isoDate,
    employee_code: sanitizeSpreadsheetCell(r.employeeCode),
    full_name: sanitizeSpreadsheetCell(r.fullName),
    department: sanitizeSpreadsheetCell(r.department ?? ""),
    status: r.status,
    scheduled_kind: r.scheduledKind,
    check_in: r.checkIn ?? "",
    check_out: r.checkOut ?? "",
    overtime_minutes: r.overtimeMinutes,
    notes: sanitizeSpreadsheetCell(r.notes ?? ""),
  }));
  return serializeRows(`Attendance ${isoDate}`, headers, rows, format);
}

export async function exportMonthlyAttendanceReport(
  year: number,
  month: number,
  mode: "summary" | "absence" | "unmarked",
  format: ReportFormat
): Promise<Buffer> {
  const bounds = getMonthPeriodBounds(year, month);
  const startDate = parseCalendarDate(bounds.periodStart);
  const endDate = parseCalendarDate(bounds.periodEnd);
  const dates = enumerateCalendarDates(bounds.periodStart, bounds.periodEnd);

  const [settings, holidays, employees, records] = await Promise.all([
    prisma.companySettings.findUnique({ where: { id: "default" } }),
    prisma.publicHoliday.findMany({
      where: { holidayDate: { gte: startDate, lte: endDate } },
      select: { holidayDate: true },
    }),
    prisma.employee.findMany({
      where: {
        employmentStatus: "ACTIVE",
        joiningDate: { lte: endDate },
        OR: [{ leavingDate: null }, { leavingDate: { gte: startDate } }],
      },
      orderBy: { employeeCode: "asc" },
    }),
    prisma.attendanceRecord.findMany({
      where: { attendanceDate: { gte: startDate, lte: endDate } },
    }),
  ]);

  const weeklyOffConfig = parseWeeklyOffConfig(settings?.weeklyOffConfiguration);
  const holidayDates = new Set(
    holidays.map((h) => formatCalendarDate(h.holidayDate))
  );
  const statusMap = new Map<string, string>();
  for (const r of records) {
    statusMap.set(`${r.employeeId}:${formatCalendarDate(r.attendanceDate)}`, r.status);
  }

  if (mode === "unmarked") {
    const headers = [
      "employee_code",
      "full_name",
      "department",
      "unmarked_count",
      "unmarked_dates",
    ];
    const rows: Array<Record<string, string | number>> = [];
    for (const emp of employees) {
      const joining = formatCalendarDate(emp.joiningDate);
      const leaving = emp.leavingDate ? formatCalendarDate(emp.leavingDate) : null;
      const missing: string[] = [];
      for (const iso of dates) {
        const sched = resolveDaySchedule({
          isoDate: iso,
          joiningDate: joining,
          leavingDate: leaving,
          companyConfig: weeklyOffConfig,
          employeeOverride: emp.weeklyOffOverride,
          holidayDates,
        });
        if (sched === "NOT_EMPLOYED") continue;
        if (!statusMap.has(`${emp.id}:${iso}`)) missing.push(iso);
      }
      if (missing.length > 0) {
        rows.push({
          employee_code: sanitizeSpreadsheetCell(emp.employeeCode),
          full_name: sanitizeSpreadsheetCell(emp.fullName),
          department: sanitizeSpreadsheetCell(emp.department ?? ""),
          unmarked_count: missing.length,
          unmarked_dates: missing.join(", "),
        });
      }
    }
    return serializeRows("Unmarked Attendance", headers, rows, format);
  }

  if (mode === "absence") {
    const headers = [
      "employee_code",
      "full_name",
      "department",
      "absent_days",
      "unpaid_leave_days",
      "half_days",
      "absent_dates",
    ];
    const rows: Array<Record<string, string | number>> = [];
    for (const emp of employees) {
      let absent = 0;
      let unpaid = 0;
      let half = 0;
      const absentDates: string[] = [];
      for (const iso of dates) {
        const s = statusMap.get(`${emp.id}:${iso}`);
        if (s === "ABSENT") {
          absent++;
          absentDates.push(iso);
        } else if (s === "UNPAID_LEAVE") {
          unpaid++;
          absentDates.push(`${iso} (Unpaid Leave)`);
        } else if (s === "HALF_DAY") {
          half++;
          absentDates.push(`${iso} (Half Day)`);
        }
      }
      if (absent + unpaid + half > 0) {
        rows.push({
          employee_code: sanitizeSpreadsheetCell(emp.employeeCode),
          full_name: sanitizeSpreadsheetCell(emp.fullName),
          department: sanitizeSpreadsheetCell(emp.department ?? ""),
          absent_days: absent,
          unpaid_leave_days: unpaid,
          half_days: half,
          absent_dates: absentDates.join(", "),
        });
      }
    }
    return serializeRows("Absence Report", headers, rows, format);
  }

  // Monthly attendance summary
  const headers = [
    "employee_code",
    "full_name",
    "department",
    "present",
    "absent",
    "weekly_off",
    "paid_leave",
    "unpaid_leave",
    "public_holiday",
    "half_day",
    "unmarked",
  ];
  const rows = employees.map((emp) => {
    const joining = formatCalendarDate(emp.joiningDate);
    const leaving = emp.leavingDate ? formatCalendarDate(emp.leavingDate) : null;
    const counts = {
      present: 0,
      absent: 0,
      weekly_off: 0,
      paid_leave: 0,
      unpaid_leave: 0,
      public_holiday: 0,
      half_day: 0,
      unmarked: 0,
    };
    for (const iso of dates) {
      const sched = resolveDaySchedule({
        isoDate: iso,
        joiningDate: joining,
        leavingDate: leaving,
        companyConfig: weeklyOffConfig,
        employeeOverride: emp.weeklyOffOverride,
        holidayDates,
      });
      if (sched === "NOT_EMPLOYED") continue;
      const s = statusMap.get(`${emp.id}:${iso}`);
      if (s === "PRESENT") counts.present++;
      else if (s === "ABSENT") counts.absent++;
      else if (s === "WEEKLY_OFF") counts.weekly_off++;
      else if (s === "PAID_LEAVE") counts.paid_leave++;
      else if (s === "UNPAID_LEAVE") counts.unpaid_leave++;
      else if (s === "PUBLIC_HOLIDAY") counts.public_holiday++;
      else if (s === "HALF_DAY") counts.half_day++;
      else counts.unmarked++;
    }
    return {
      employee_code: sanitizeSpreadsheetCell(emp.employeeCode),
      full_name: sanitizeSpreadsheetCell(emp.fullName),
      department: sanitizeSpreadsheetCell(emp.department ?? ""),
      ...counts,
    };
  });
  return serializeRows("Monthly Attendance", headers, rows, format);
}

export async function exportIndividualAttendanceReport(
  employeeId: string,
  year: number,
  month: number,
  format: ReportFormat
): Promise<Buffer> {
  const bounds = getMonthPeriodBounds(year, month);
  const startDate = parseCalendarDate(bounds.periodStart);
  const endDate = parseCalendarDate(bounds.periodEnd);

  const [emp, records] = await Promise.all([
    prisma.employee.findUnique({ where: { id: employeeId } }),
    prisma.attendanceRecord.findMany({
      where: {
        employeeId,
        attendanceDate: { gte: startDate, lte: endDate },
      },
      orderBy: { attendanceDate: "asc" },
    }),
  ]);

  const byDate = new Map(records.map((r) => [formatCalendarDate(r.attendanceDate), r]));
  const headers = [
    "date",
    "employee_code",
    "full_name",
    "status",
    "check_in",
    "check_out",
    "notes",
  ];
  const rows = enumerateCalendarDates(bounds.periodStart, bounds.periodEnd).map(
    (iso) => {
      const rec = byDate.get(iso);
      return {
        date: iso,
        employee_code: sanitizeSpreadsheetCell(emp?.employeeCode ?? ""),
        full_name: sanitizeSpreadsheetCell(emp?.fullName ?? ""),
        status: rec?.status ?? "UNMARKED",
        check_in: rec?.checkIn ?? "",
        check_out: rec?.checkOut ?? "",
        notes: sanitizeSpreadsheetCell(rec?.notes ?? ""),
      };
    }
  );
  return serializeRows("Individual Attendance", headers, rows, format);
}

export async function exportOvertimeReport(
  year: number,
  month: number,
  format: ReportFormat
): Promise<Buffer> {
  const bounds = getMonthPeriodBounds(year, month);
  const entries = await prisma.overtimeEntry.findMany({
    where: {
      overtimeDate: {
        gte: parseCalendarDate(bounds.periodStart),
        lte: parseCalendarDate(bounds.periodEnd),
      },
    },
    include: {
      employee: {
        select: { employeeCode: true, fullName: true, department: true },
      },
    },
    orderBy: [{ overtimeDate: "asc" }, { employee: { employeeCode: "asc" } }],
  });

  const headers = [
    "overtime_date",
    "employee_code",
    "full_name",
    "department",
    "category",
    "duration_minutes",
    "amount_qar",
    "status",
    "notes",
  ];
  const rows = entries.map((e) => ({
    overtime_date: formatCalendarDate(e.overtimeDate),
    employee_code: sanitizeSpreadsheetCell(e.employee.employeeCode),
    full_name: sanitizeSpreadsheetCell(e.employee.fullName),
    department: sanitizeSpreadsheetCell(e.employee.department ?? ""),
    category: e.overtimeCategory,
    duration_minutes: e.durationMinutes,
    amount_qar: e.amount.toFixed(2),
    status: e.status,
    notes: sanitizeSpreadsheetCell(e.notes ?? ""),
  }));
  return serializeRows("Overtime Report", headers, rows, format);
}

