import Decimal from "decimal.js";
import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/audit/audit-log";
import type { SalaryModel } from "@/generated/prisma/client";

export class ServiceError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "ServiceError";
    this.status = status;
  }
}

export interface SupplierView {
  id: string;
  name: string;
  code: string | null;
  salaryModel: SalaryModel;
  defaultMonthlyPackage: string;
  defaultBasicPool: string | null;
  defaultDailyRate: string | null;
  defaultOtHourlyRate: string | null;
  shiftHours: string;
  otHoursPerShift: string;
  divisorDays: number;
  isActive: boolean;
  notes: string | null;
  employeeCount: number;
  effectiveDailyRatePreview: string;
}

export function previewSupplierDailyRate(s: {
  salaryModel: SalaryModel;
  defaultMonthlyPackage: string;
  defaultBasicPool: string | null;
  defaultDailyRate: string | null;
  divisorDays: number;
}): string {
  if (s.defaultDailyRate) {
    return new Decimal(s.defaultDailyRate).toFixed(4);
  }
  const base =
    s.salaryModel === "SPLIT_BASIC_OT"
      ? new Decimal(s.defaultBasicPool || "1000")
      : new Decimal(s.defaultMonthlyPackage || "0");
  const div = new Decimal(Math.max(1, s.divisorDays || 30));
  return base.div(div).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

function mapSupplier(
  row: {
    id: string;
    name: string;
    code: string | null;
    salaryModel: SalaryModel;
    defaultMonthlyPackage: Decimal;
    defaultBasicPool: Decimal | null;
    defaultDailyRate: Decimal | null;
    defaultOtHourlyRate: Decimal | null;
    shiftHours: Decimal;
    otHoursPerShift: Decimal;
    divisorDays: number;
    isActive: boolean;
    notes: string | null;
    _count: { employees: number };
  }
): SupplierView {
  const pkg = row.defaultMonthlyPackage.toFixed(2);
  const basic = row.defaultBasicPool ? row.defaultBasicPool.toFixed(2) : null;
  const daily = row.defaultDailyRate ? row.defaultDailyRate.toFixed(6) : null;
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    salaryModel: row.salaryModel,
    defaultMonthlyPackage: pkg,
    defaultBasicPool: basic,
    defaultDailyRate: daily,
    defaultOtHourlyRate: row.defaultOtHourlyRate
      ? row.defaultOtHourlyRate.toFixed(4)
      : null,
    shiftHours: row.shiftHours.toFixed(2),
    otHoursPerShift: row.otHoursPerShift.toFixed(2),
    divisorDays: row.divisorDays,
    isActive: row.isActive,
    notes: row.notes,
    employeeCount: row._count.employees,
    effectiveDailyRatePreview: previewSupplierDailyRate({
      salaryModel: row.salaryModel,
      defaultMonthlyPackage: pkg,
      defaultBasicPool: basic,
      defaultDailyRate: daily,
      divisorDays: row.divisorDays,
    }),
  };
}

export async function listSuppliers(includeInactive = true): Promise<SupplierView[]> {
  const rows = await prisma.supplier.findMany({
    where: includeInactive ? {} : { isActive: true },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    include: {
      _count: { select: { employees: { where: { employmentStatus: "ACTIVE" } } } },
    },
  });
  return rows.map(mapSupplier);
}

export async function createSupplier(
  input: {
    name: string;
    code?: string | null;
    salaryModel: SalaryModel;
    defaultMonthlyPackage: string;
    defaultBasicPool?: string | null;
    defaultDailyRate?: string | null;
    defaultOtHourlyRate?: string | null;
    shiftHours?: string;
    otHoursPerShift?: string;
    divisorDays?: number;
    isActive?: boolean;
    notes?: string | null;
  },
  actorUserId: string
): Promise<SupplierView> {
  const name = input.name.trim();
  const existing = await prisma.supplier.findFirst({
    where: { name: { equals: name, mode: "insensitive" } },
    select: { id: true },
  });
  if (existing) {
    throw new ServiceError(`Supplier "${name}" already exists.`, 409);
  }

  const created = await prisma.supplier.create({
    data: {
      name,
      code: input.code?.trim().toUpperCase() || null,
      salaryModel: input.salaryModel,
      defaultMonthlyPackage: new Decimal(input.defaultMonthlyPackage).toFixed(2),
      defaultBasicPool:
        input.salaryModel === "SPLIT_BASIC_OT" && input.defaultBasicPool
          ? new Decimal(input.defaultBasicPool).toFixed(2)
          : null,
      defaultDailyRate: input.defaultDailyRate
        ? new Decimal(input.defaultDailyRate).toFixed(6)
        : null,
      defaultOtHourlyRate:
        input.salaryModel === "SPLIT_BASIC_OT" && input.defaultOtHourlyRate
          ? new Decimal(input.defaultOtHourlyRate).toFixed(4)
          : null,
      shiftHours: new Decimal(input.shiftHours || "12").toFixed(2),
      otHoursPerShift:
        input.salaryModel === "SPLIT_BASIC_OT"
          ? new Decimal(input.otHoursPerShift || "4").toFixed(2)
          : "0.00",
      divisorDays: input.divisorDays ?? 30,
      isActive: input.isActive ?? true,
      notes: input.notes?.trim() || null,
    },
    include: {
      _count: { select: { employees: { where: { employmentStatus: "ACTIVE" } } } },
    },
  });

  await writeAuditLog({
    actorUserId,
    action: "SUPPLIER_CREATED",
    entityType: "Supplier",
    entityId: created.id,
    afterData: {
      name: created.name,
      salaryModel: created.salaryModel,
      defaultMonthlyPackage: created.defaultMonthlyPackage.toFixed(2),
    },
  });

  return mapSupplier(created);
}

export async function updateSupplier(
  id: string,
  input: {
    name: string;
    code?: string | null;
    salaryModel: SalaryModel;
    defaultMonthlyPackage: string;
    defaultBasicPool?: string | null;
    defaultDailyRate?: string | null;
    defaultOtHourlyRate?: string | null;
    shiftHours?: string;
    otHoursPerShift?: string;
    divisorDays?: number;
    isActive?: boolean;
    notes?: string | null;
  },
  actorUserId: string
): Promise<SupplierView> {
  const existing = await prisma.supplier.findUnique({ where: { id } });
  if (!existing) throw new ServiceError("Supplier not found", 404);

  const name = input.name.trim();
  const dup = await prisma.supplier.findFirst({
    where: {
      id: { not: id },
      name: { equals: name, mode: "insensitive" },
    },
    select: { id: true },
  });
  if (dup) {
    throw new ServiceError(`Supplier "${name}" already exists.`, 409);
  }

  const updated = await prisma.supplier.update({
    where: { id },
    data: {
      name,
      code: input.code?.trim().toUpperCase() || null,
      salaryModel: input.salaryModel,
      defaultMonthlyPackage: new Decimal(input.defaultMonthlyPackage).toFixed(2),
      defaultBasicPool:
        input.salaryModel === "SPLIT_BASIC_OT" && input.defaultBasicPool
          ? new Decimal(input.defaultBasicPool).toFixed(2)
          : null,
      defaultDailyRate: input.defaultDailyRate
        ? new Decimal(input.defaultDailyRate).toFixed(6)
        : null,
      defaultOtHourlyRate:
        input.salaryModel === "SPLIT_BASIC_OT" && input.defaultOtHourlyRate
          ? new Decimal(input.defaultOtHourlyRate).toFixed(4)
          : null,
      shiftHours: new Decimal(input.shiftHours || "12").toFixed(2),
      otHoursPerShift:
        input.salaryModel === "SPLIT_BASIC_OT"
          ? new Decimal(input.otHoursPerShift || "4").toFixed(2)
          : "0.00",
      divisorDays: input.divisorDays ?? 30,
      isActive: input.isActive ?? existing.isActive,
      notes: input.notes?.trim() || null,
    },
    include: {
      _count: { select: { employees: { where: { employmentStatus: "ACTIVE" } } } },
    },
  });

  await writeAuditLog({
    actorUserId,
    action: "SUPPLIER_UPDATED",
    entityType: "Supplier",
    entityId: id,
    beforeData: {
      name: existing.name,
      salaryModel: existing.salaryModel,
      defaultMonthlyPackage: existing.defaultMonthlyPackage.toFixed(2),
    },
    afterData: {
      name: updated.name,
      salaryModel: updated.salaryModel,
      defaultMonthlyPackage: updated.defaultMonthlyPackage.toFixed(2),
    },
  });

  return mapSupplier(updated);
}
