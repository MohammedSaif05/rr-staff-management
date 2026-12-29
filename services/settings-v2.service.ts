import Decimal from "decimal.js";
import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/audit/audit-log";

export interface V2SettingsView {
  companyName: string;
  currency: string;
  timezone: string;
  defaultDivisorDays: number;
  capTotalDaysAtDivisor: boolean;
  roundFinalToWholeQar: boolean;
  defaultShiftHours: string;
  defaultOtHoursShift: string;
  expiryAlertDaysBefore: number;
  updatedAt: string;
}

export async function getV2Settings(): Promise<V2SettingsView> {
  const row = await prisma.companySettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      companyName: "Refined Radiance",
      currency: "QAR",
      timezone: "Asia/Qatar",
      defaultDivisorDays: 30,
      capTotalDaysAtDivisor: false,
      roundFinalToWholeQar: true,
      defaultShiftHours: "12.00",
      defaultOtHoursShift: "4.00",
      expiryAlertDaysBefore: 30,
    },
  });

  return {
    companyName: row.companyName,
    currency: row.currency,
    timezone: row.timezone,
    defaultDivisorDays: row.defaultDivisorDays,
    capTotalDaysAtDivisor: row.capTotalDaysAtDivisor,
    roundFinalToWholeQar: row.roundFinalToWholeQar,
    defaultShiftHours: row.defaultShiftHours.toFixed(2),
    defaultOtHoursShift: row.defaultOtHoursShift.toFixed(2),
    expiryAlertDaysBefore: row.expiryAlertDaysBefore,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function updateV2Settings(
  input: {
    companyName: string;
    defaultDivisorDays: number;
    capTotalDaysAtDivisor: boolean;
    roundFinalToWholeQar: boolean;
    defaultShiftHours: string;
    defaultOtHoursShift: string;
    expiryAlertDaysBefore: number;
  },
  actorUserId: string
): Promise<V2SettingsView> {
  const before = await getV2Settings();

  await prisma.companySettings.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      companyName: input.companyName.trim(),
      currency: "QAR",
      timezone: "Asia/Qatar",
      defaultDivisorDays: input.defaultDivisorDays,
      capTotalDaysAtDivisor: input.capTotalDaysAtDivisor,
      roundFinalToWholeQar: input.roundFinalToWholeQar,
      defaultShiftHours: new Decimal(input.defaultShiftHours).toFixed(2),
      defaultOtHoursShift: new Decimal(input.defaultOtHoursShift).toFixed(2),
      expiryAlertDaysBefore: input.expiryAlertDaysBefore,
    },
    update: {
      companyName: input.companyName.trim(),
      defaultDivisorDays: input.defaultDivisorDays,
      capTotalDaysAtDivisor: input.capTotalDaysAtDivisor,
      roundFinalToWholeQar: input.roundFinalToWholeQar,
      defaultShiftHours: new Decimal(input.defaultShiftHours).toFixed(2),
      defaultOtHoursShift: new Decimal(input.defaultOtHoursShift).toFixed(2),
      expiryAlertDaysBefore: input.expiryAlertDaysBefore,
    },
  });

  const after = await getV2Settings();
  await writeAuditLog({
    actorUserId,
    action: "SETTINGS_UPDATED",
    entityType: "CompanySettings",
    entityId: "default",
    beforeData: before,
    afterData: after,
  });

  return after;
}
