import { prisma } from "@/lib/db/prisma";
import {
  formatCalendarDate,
  getTodayInQatar,
  parseCalendarDate,
} from "@/lib/dates/qatar";
import { daysUntilDate } from "@/lib/dates/age-tenure";
import type { ExpiryDocType } from "@/generated/prisma/client";

export type ExpirySeverity = "EXPIRED" | "CRITICAL" | "EXPIRING_SOON";

export interface ExpiryAlertItem {
  id: string;
  employeeId: string;
  tCardNo: string;
  fullName: string;
  supplierName: string;
  department: string | null;
  docType: ExpiryDocType;
  documentNumber: string | null;
  expiryDate: string;
  daysRemaining: number;
  severity: ExpirySeverity;
  acknowledged: boolean;
  acknowledgedAt: string | null;
}

export interface ExpiryAlertsSummary {
  leadDays: number;
  todayIso: string;
  totalAlerts: number;
  unreadCount: number;
  expiredCount: number;
  criticalCount: number;
  soonCount: number;
  items: ExpiryAlertItem[];
}

export async function getDocumentExpiryAlerts(): Promise<ExpiryAlertsSummary> {
  const todayIso = getTodayInQatar();
  const settings = await prisma.companySettings.findUnique({
    where: { id: "default" },
    select: { expiryAlertDaysBefore: true },
  });
  const leadDays = settings?.expiryAlertDaysBefore ?? 30;
  const horizonDate = parseCalendarDate(todayIso);
  horizonDate.setUTCDate(horizonDate.getUTCDate() + leadDays);

  const [employees, acks] = await Promise.all([
    prisma.employee.findMany({
      where: {
        employmentStatus: "ACTIVE",
        OR: [
          { passportValidity: { lte: horizonDate } },
          { qidValidity: { lte: horizonDate } },
          { moiExpiryDate: { lte: horizonDate } },
        ],
      },
      include: { supplier: { select: { name: true } } },
      orderBy: { fullName: "asc" },
    }),
    prisma.documentNotificationState.findMany({
      select: {
        employeeId: true,
        docType: true,
        expiryDate: true,
        acknowledgedAt: true,
      },
    }),
  ]);

  const ackMap = new Map<string, string>();
  for (const a of acks) {
    ackMap.set(
      `${a.employeeId}:${a.docType}:${formatCalendarDate(a.expiryDate)}`,
      a.acknowledgedAt.toISOString()
    );
  }

  const items: ExpiryAlertItem[] = [];

  for (const emp of employees) {
    const checks: Array<{
      docType: ExpiryDocType;
      number: string | null;
      date: Date | null;
    }> = [
      { docType: "PASSPORT", number: emp.passportNo, date: emp.passportValidity },
      { docType: "QID", number: emp.qidNo, date: emp.qidValidity },
      { docType: "MOI", number: null, date: emp.moiExpiryDate },
    ];

    for (const c of checks) {
      if (!c.date) continue;
      const expiryIso = formatCalendarDate(c.date);
      const daysRemaining = daysUntilDate(expiryIso, todayIso);
      if (daysRemaining > leadDays) continue;

      const severity: ExpirySeverity =
        daysRemaining < 0
          ? "EXPIRED"
          : daysRemaining <= 7
            ? "CRITICAL"
            : "EXPIRING_SOON";
      const key = `${emp.id}:${c.docType}:${expiryIso}`;
      const ackAt = ackMap.get(key) ?? null;

      items.push({
        id: key,
        employeeId: emp.id,
        tCardNo: emp.tCardNo,
        fullName: emp.fullName,
        supplierName: emp.supplier.name,
        department: emp.department,
        docType: c.docType,
        documentNumber: c.number,
        expiryDate: expiryIso,
        daysRemaining,
        severity,
        acknowledged: Boolean(ackAt),
        acknowledgedAt: ackAt,
      });
    }
  }

  // Sort most urgent first
  items.sort((a, b) => a.daysRemaining - b.daysRemaining);

  return {
    leadDays,
    todayIso,
    totalAlerts: items.length,
    unreadCount: items.filter((i) => !i.acknowledged).length,
    expiredCount: items.filter((i) => i.severity === "EXPIRED").length,
    criticalCount: items.filter((i) => i.severity === "CRITICAL").length,
    soonCount: items.filter((i) => i.severity === "EXPIRING_SOON").length,
    items,
  };
}

export async function getUnreadExpiryCount(): Promise<number> {
  const summary = await getDocumentExpiryAlerts().catch(() => null);
  return summary?.unreadCount ?? 0;
}

export async function acknowledgeExpiryAlert(
  params: {
    employeeId: string;
    docType: ExpiryDocType;
    expiryDate: string;
  },
  actorUserId: string
): Promise<void> {
  const dt = parseCalendarDate(params.expiryDate);
  await prisma.documentNotificationState.upsert({
    where: {
      employeeId_docType_expiryDate: {
        employeeId: params.employeeId,
        docType: params.docType,
        expiryDate: dt,
      },
    },
    update: {
      acknowledgedAt: new Date(),
      acknowledgedById: actorUserId,
    },
    create: {
      employeeId: params.employeeId,
      docType: params.docType,
      expiryDate: dt,
      acknowledgedById: actorUserId,
    },
  });
}
