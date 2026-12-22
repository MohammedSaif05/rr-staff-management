import Decimal from "decimal.js";
import { prisma } from "@/lib/db/prisma";
import { formatCalendarDate, parseCalendarDate } from "@/lib/dates/qatar";
import { writeAuditLog } from "@/lib/audit/audit-log";
import { parseWeeklyOffConfig, type WeeklyOffConfig } from "@/lib/calendar/weekly-off";
import { ServiceError } from "@/services/employee.service";
import type { Prisma } from "@/generated/prisma/client";

export interface CompanySettingsView {
  companyName: string;
  currency: string;
  timezone: string;
  salaryDivisorMethod:
    | "FIXED_30"
    | "ACTUAL_CALENDAR_DAYS"
    | "SCHEDULED_WORKING_DAYS"
    | "CUSTOM";
  customSalaryDivisor: string | null;
  weeklyOffConfiguration: WeeklyOffConfig;
  enableHalfDay: boolean;
  halfDayAbsenceWeight: string;
  publicHolidayPolicy: "PAID_NO_DEDUCTION" | "FOLLOW_SCHEDULE";
  overtimeRoundingMinutes: number;
  roundingMode: "HALF_UP" | "HALF_EVEN" | "DOWN" | "UP";
  roundingStage: "LINE_ITEM" | "FINAL_TOTAL_ONLY";
  prorationPolicy:
    | "BY_DIVISOR_DAYS"
    | "BY_CALENDAR_DAYS"
    | "BY_SCHEDULED_DAYS"
    | "NONE";
  policyConfirmed: boolean;
  updatedAt: string;
}

export async function getCompanySettings(): Promise<CompanySettingsView> {
  const row = await prisma.companySettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      companyName: "Refined Radiance",
      currency: process.env.DEFAULT_CURRENCY || "QAR",
      timezone: process.env.COMPANY_TIMEZONE || "Asia/Qatar",
      salaryDivisorMethod: "FIXED_30",
      weeklyOffConfiguration: {
        mode: "UNCONFIGURED",
        offWeekdays: [],
      },
      enableHalfDay: true,
      halfDayAbsenceWeight: "0.50",
      publicHolidayPolicy: "PAID_NO_DEDUCTION",
      overtimeRoundingMinutes: 1,
      roundingMode: "HALF_UP",
      roundingStage: "LINE_ITEM",
      prorationPolicy: "BY_DIVISOR_DAYS",
      policyConfirmed: false,
    },
  });

  return {
    companyName: row.companyName,
    currency: row.currency,
    timezone: row.timezone,
    salaryDivisorMethod: row.salaryDivisorMethod,
    customSalaryDivisor: row.customSalaryDivisor
      ? row.customSalaryDivisor.toFixed(2)
      : null,
    weeklyOffConfiguration: parseWeeklyOffConfig(row.weeklyOffConfiguration),
    enableHalfDay: row.enableHalfDay,
    halfDayAbsenceWeight: row.halfDayAbsenceWeight.toFixed(2),
    publicHolidayPolicy: row.publicHolidayPolicy,
    overtimeRoundingMinutes: row.overtimeRoundingMinutes,
    roundingMode: row.roundingMode,
    roundingStage: row.roundingStage,
    prorationPolicy: row.prorationPolicy,
    policyConfirmed: row.policyConfirmed,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function updateCompanySettings(
  input: {
    companyName: string;
    salaryDivisorMethod:
      | "FIXED_30"
      | "ACTUAL_CALENDAR_DAYS"
      | "SCHEDULED_WORKING_DAYS"
      | "CUSTOM";
    customSalaryDivisor?: string | null;
    weeklyOffConfiguration: WeeklyOffConfig;
    enableHalfDay: boolean;
    halfDayAbsenceWeight: string;
    publicHolidayPolicy: "PAID_NO_DEDUCTION" | "FOLLOW_SCHEDULE";
    overtimeRoundingMinutes: number;
    roundingMode: "HALF_UP" | "HALF_EVEN" | "DOWN" | "UP";
    roundingStage: "LINE_ITEM" | "FINAL_TOTAL_ONLY";
    prorationPolicy:
      | "BY_DIVISOR_DAYS"
      | "BY_CALENDAR_DAYS"
      | "BY_SCHEDULED_DAYS"
      | "NONE";
    policyConfirmed: boolean;
  },
  actorUserId: string
): Promise<CompanySettingsView> {
  const before = await getCompanySettings();

  const customDivisor =
    input.salaryDivisorMethod === "CUSTOM" && input.customSalaryDivisor
      ? new Decimal(input.customSalaryDivisor).toFixed(2)
      : null;

  await prisma.companySettings.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      companyName: input.companyName,
      currency: "QAR",
      timezone: process.env.COMPANY_TIMEZONE || "Asia/Qatar",
      salaryDivisorMethod: input.salaryDivisorMethod,
      customSalaryDivisor: customDivisor,
      weeklyOffConfiguration:
        input.weeklyOffConfiguration as unknown as Prisma.InputJsonValue,
      enableHalfDay: input.enableHalfDay,
      halfDayAbsenceWeight: new Decimal(input.halfDayAbsenceWeight).toFixed(2),
      publicHolidayPolicy: input.publicHolidayPolicy,
      overtimeRoundingMinutes: input.overtimeRoundingMinutes,
      roundingMode: input.roundingMode,
      roundingStage: input.roundingStage,
      prorationPolicy: input.prorationPolicy,
      policyConfirmed: input.policyConfirmed,
    },
    update: {
      companyName: input.companyName,
      salaryDivisorMethod: input.salaryDivisorMethod,
      customSalaryDivisor: customDivisor,
      weeklyOffConfiguration:
        input.weeklyOffConfiguration as unknown as Prisma.InputJsonValue,
      enableHalfDay: input.enableHalfDay,
      halfDayAbsenceWeight: new Decimal(input.halfDayAbsenceWeight).toFixed(2),
      publicHolidayPolicy: input.publicHolidayPolicy,
      overtimeRoundingMinutes: input.overtimeRoundingMinutes,
      roundingMode: input.roundingMode,
      roundingStage: input.roundingStage,
      prorationPolicy: input.prorationPolicy,
      policyConfirmed: input.policyConfirmed,
    },
  });

  const after = await getCompanySettings();

  await writeAuditLog({
    actorUserId,
    action: "COMPANY_SETTINGS_UPDATED",
    entityType: "CompanySettings",
    entityId: "default",
    beforeData: before,
    afterData: after,
  });

  return after;
}

export async function listPublicHolidays(year?: number) {
  const where: Prisma.PublicHolidayWhereInput = year
    ? {
        holidayDate: {
          gte: new Date(Date.UTC(year, 0, 1)),
          lte: new Date(Date.UTC(year, 11, 31)),
        },
      }
    : {};

  const rows = await prisma.publicHoliday.findMany({
    where,
    orderBy: { holidayDate: "asc" },
    include: {
      createdBy: { select: { username: true, fullName: true } },
    },
  });

  return rows.map((h) => ({
    id: h.id,
    holidayDate: formatCalendarDate(h.holidayDate),
    name: h.name,
    isPaid: h.isPaid,
    createdBy: h.createdBy.fullName || h.createdBy.username,
    createdAt: h.createdAt.toISOString(),
  }));
}

export async function createPublicHoliday(
  input: { holidayDate: string; name: string; isPaid: boolean },
  actorUserId: string
) {
  const parsedDate = parseCalendarDate(input.holidayDate);
  const existing = await prisma.publicHoliday.findUnique({
    where: { holidayDate: parsedDate },
    select: { id: true, name: true },
  });
  if (existing) {
    throw new ServiceError(
      `A public holiday ("${existing.name}") already exists on ${input.holidayDate}.`,
      409
    );
  }

  const created = await prisma.publicHoliday.create({
    data: {
      holidayDate: parsedDate,
      name: input.name.trim(),
      isPaid: input.isPaid,
      createdById: actorUserId,
    },
  });

  await writeAuditLog({
    actorUserId,
    action: "PUBLIC_HOLIDAY_CREATED",
    entityType: "PublicHoliday",
    entityId: created.id,
    afterData: {
      holidayDate: input.holidayDate,
      name: created.name,
      isPaid: created.isPaid,
    },
  });

  return {
    id: created.id,
    holidayDate: formatCalendarDate(created.holidayDate),
    name: created.name,
    isPaid: created.isPaid,
  };
}

export async function deletePublicHoliday(id: string, actorUserId: string) {
  const existing = await prisma.publicHoliday.findUnique({ where: { id } });
  if (!existing) {
    throw new ServiceError("Public holiday not found", 404);
  }

  await prisma.publicHoliday.delete({ where: { id } });

  await writeAuditLog({
    actorUserId,
    action: "PUBLIC_HOLIDAY_DELETED",
    entityType: "PublicHoliday",
    entityId: id,
    beforeData: {
      holidayDate: formatCalendarDate(existing.holidayDate),
      name: existing.name,
      isPaid: existing.isPaid,
    },
  });
}

