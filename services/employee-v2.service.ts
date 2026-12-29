import Decimal from "decimal.js";
import { prisma } from "@/lib/db/prisma";
import {
  formatCalendarDate,
  getTodayInQatar,
  parseCalendarDate,
} from "@/lib/dates/qatar";
import { computeAgeYears, formatTenure } from "@/lib/dates/age-tenure";
import { writeAuditLog } from "@/lib/audit/audit-log";
import { ServiceError } from "@/services/supplier.service";
import type {
  EmploymentStatus,
  Prisma,
  SalaryModel,
} from "@/generated/prisma/client";

function cleanOpt(val: string | null | undefined): string | null {
  if (val === null || val === undefined) return null;
  const s = val.trim();
  return s.length === 0 ? null : s;
}

function optDate(val: string | null | undefined): Date | null {
  const s = cleanOpt(val);
  return s ? parseCalendarDate(s) : null;
}

function optDec(val: string | null | undefined, scale = 2): string | null {
  const s = cleanOpt(val);
  return s ? new Decimal(s).toFixed(scale) : null;
}

export interface EmployeeListItem {
  id: string;
  tCardNo: string;
  rrcIdNo: string | null;
  fullName: string;
  supplierId: string;
  supplierName: string;
  department: string | null;
  position: string;
  joiningDate: string | null;
  tenureLabel: string;
  ageYears: number | null;
  nationality: string | null;
  mobileNo: string | null;
  hasInsurance: boolean;
  employmentStatus: EmploymentStatus;
  effectiveSalaryModel: SalaryModel;
  effectiveMonthlyPackage: string;
  effectiveOtHourlyRate: string | null;
  passportValidity: string | null;
  qidValidity: string | null;
  moiExpiryDate: string | null;
}

export async function listEmployeesV2(query: {
  search?: string;
  supplierId?: string;
  department?: string;
  status?: "ALL" | EmploymentStatus;
  page?: number;
  pageSize?: number;
}) {
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(100, Math.max(10, query.pageSize ?? 25));
  const skip = (page - 1) * pageSize;
  const search = query.search?.trim() ?? "";
  const status = query.status ?? "ALL";
  const todayIso = getTodayInQatar();

  const where: Prisma.EmployeeWhereInput = {};
  if (status !== "ALL") where.employmentStatus = status;
  if (query.supplierId) where.supplierId = query.supplierId;
  if (query.department) where.department = query.department;
  if (search) {
    where.OR = [
      { tCardNo: { contains: search, mode: "insensitive" } },
      { rrcIdNo: { contains: search, mode: "insensitive" } },
      { fullName: { contains: search, mode: "insensitive" } },
      { department: { contains: search, mode: "insensitive" } },
      { nationality: { contains: search, mode: "insensitive" } },
      { passportNo: { contains: search, mode: "insensitive" } },
      { qidNo: { contains: search, mode: "insensitive" } },
      { mobileNo: { contains: search, mode: "insensitive" } },
    ];
  }

  const [total, rows, deptGroups, suppliers] = await Promise.all([
    prisma.employee.count({ where }),
    prisma.employee.findMany({
      where,
      skip,
      take: pageSize,
      orderBy: [{ supplier: { name: "asc" } }, { tCardNo: "asc" }],
      include: { supplier: true },
    }),
    prisma.employee.findMany({
      where: { department: { not: null } },
      distinct: ["department"],
      select: { department: true },
      orderBy: { department: "asc" },
    }),
    prisma.supplier.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, salaryModel: true, defaultMonthlyPackage: true },
    }),
  ]);

  const items: EmployeeListItem[] = rows.map((e) => {
    const dobIso = e.dateOfBirth ? formatCalendarDate(e.dateOfBirth) : null;
    const joinIso = e.joiningDate ? formatCalendarDate(e.joiningDate) : null;
    return {
      id: e.id,
      tCardNo: e.tCardNo,
      rrcIdNo: e.rrcIdNo,
      fullName: e.fullName,
      supplierId: e.supplierId,
      supplierName: e.supplier.name,
      department: e.department,
      position: e.position,
      joiningDate: joinIso,
      tenureLabel: formatTenure(joinIso, todayIso),
      ageYears: computeAgeYears(dobIso, todayIso),
      nationality: e.nationality,
      mobileNo: e.mobileNo,
      hasInsurance: e.hasInsurance,
      employmentStatus: e.employmentStatus,
      effectiveSalaryModel: e.overrideSalaryModel ?? e.supplier.salaryModel,
      effectiveMonthlyPackage: (
        e.overrideMonthlyPackage ?? e.supplier.defaultMonthlyPackage
      ).toFixed(2),
      effectiveOtHourlyRate:
        (e.overrideSalaryModel ?? e.supplier.salaryModel) === "SPLIT_BASIC_OT"
          ? (e.overrideOtHourlyRate ?? e.supplier.defaultOtHourlyRate)?.toFixed(4) ?? null
          : null,
      passportValidity: e.passportValidity
        ? formatCalendarDate(e.passportValidity)
        : null,
      qidValidity: e.qidValidity ? formatCalendarDate(e.qidValidity) : null,
      moiExpiryDate: e.moiExpiryDate ? formatCalendarDate(e.moiExpiryDate) : null,
    };
  });

  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    departments: deptGroups
      .map((d) => d.department)
      .filter((d): d is string => Boolean(d)),
    suppliers: suppliers.map((s) => ({
      id: s.id,
      name: s.name,
      salaryModel: s.salaryModel,
      defaultMonthlyPackage: s.defaultMonthlyPackage.toFixed(2),
    })),
  };
}

export async function getEmployeeDetailV2(id: string) {
  const todayIso = getTodayInQatar();
  const emp = await prisma.employee.findUnique({
    where: { id },
    include: {
      supplier: true,
      _count: {
        select: {
          rosterEntries: true,
          etasMonthlySums: true,
          payrollItems: true,
        },
      },
    },
  });
  if (!emp) throw new ServiceError("Employee not found", 404);

  const dobIso = emp.dateOfBirth ? formatCalendarDate(emp.dateOfBirth) : null;
  const joinIso = emp.joiningDate ? formatCalendarDate(emp.joiningDate) : null;

  return {
    id: emp.id,
    tCardNo: emp.tCardNo,
    rrcIdNo: emp.rrcIdNo,
    fullName: emp.fullName,
    supplierId: emp.supplierId,
    supplierName: emp.supplier.name,
    supplierDefaults: {
      salaryModel: emp.supplier.salaryModel,
      defaultMonthlyPackage: emp.supplier.defaultMonthlyPackage.toFixed(2),
      defaultBasicPool: emp.supplier.defaultBasicPool
        ? emp.supplier.defaultBasicPool.toFixed(2)
        : null,
      defaultDailyRate: emp.supplier.defaultDailyRate
        ? emp.supplier.defaultDailyRate.toFixed(6)
        : null,
      defaultOtHourlyRate: emp.supplier.defaultOtHourlyRate
        ? emp.supplier.defaultOtHourlyRate.toFixed(4)
        : null,
    },
    department: emp.department,
    position: emp.position,
    dateOfBirth: dobIso,
    ageYears: computeAgeYears(dobIso, todayIso),
    campEntryDate: emp.campEntryDate ? formatCalendarDate(emp.campEntryDate) : null,
    joiningDate: joinIso,
    tenureLabel: formatTenure(joinIso, todayIso),
    newJoiningDate: emp.newJoiningDate
      ? formatCalendarDate(emp.newJoiningDate)
      : null,
    leavingDate: emp.leavingDate ? formatCalendarDate(emp.leavingDate) : null,
    gender: emp.gender,
    maritalStatus: emp.maritalStatus,
    nationality: emp.nationality,
    passportNo: emp.passportNo,
    passportValidity: emp.passportValidity
      ? formatCalendarDate(emp.passportValidity)
      : null,
    qidNo: emp.qidNo,
    qidValidity: emp.qidValidity ? formatCalendarDate(emp.qidValidity) : null,
    moiExpiryDate: emp.moiExpiryDate ? formatCalendarDate(emp.moiExpiryDate) : null,
    mobileNo: emp.mobileNo,
    hasInsurance: emp.hasInsurance,
    employmentStatus: emp.employmentStatus,
    remarks: emp.remarks,
    overrideSalaryModel: emp.overrideSalaryModel,
    overrideMonthlyPackage: emp.overrideMonthlyPackage
      ? emp.overrideMonthlyPackage.toFixed(2)
      : null,
    overrideBasicPool: emp.overrideBasicPool
      ? emp.overrideBasicPool.toFixed(2)
      : null,
    overrideDailyRate: emp.overrideDailyRate
      ? emp.overrideDailyRate.toFixed(6)
      : null,
    overrideOtHourlyRate: emp.overrideOtHourlyRate
      ? emp.overrideOtHourlyRate.toFixed(4)
      : null,
    historyCounts: emp._count,
  };
}

export async function createEmployeeV2(
  input: Record<string, unknown>,
  actorUserId: string
) {
  const tCardNo = String(input.tCardNo ?? "").trim().toUpperCase();
  const rrcIdNo = cleanOpt(input.rrcIdNo as string | null)?.toUpperCase() ?? null;

  const [existingTCard, existingRrc, supplier] = await Promise.all([
    prisma.employee.findUnique({ where: { tCardNo }, select: { id: true } }),
    rrcIdNo
      ? prisma.employee.findUnique({ where: { rrcIdNo }, select: { id: true } })
      : Promise.resolve(null),
    prisma.supplier.findUnique({
      where: { id: String(input.supplierId) },
      select: { id: true },
    }),
  ]);

  if (existingTCard) {
    throw new ServiceError(`T-Card No. "${tCardNo}" already exists.`, 409);
  }
  if (existingRrc) {
    throw new ServiceError(`RRC ID "${rrcIdNo}" already exists.`, 409);
  }
  if (!supplier) {
    throw new ServiceError("Selected supplier not found.", 400);
  }

  const created = await prisma.employee.create({
    data: {
      tCardNo,
      rrcIdNo,
      fullName: String(input.fullName).trim(),
      supplierId: supplier.id,
      department: cleanOpt(input.department as string | null),
      position: cleanOpt(input.position as string | null) ?? "CLEANER",
      dateOfBirth: optDate(input.dateOfBirth as string | null),
      campEntryDate: optDate(input.campEntryDate as string | null),
      joiningDate: optDate(input.joiningDate as string | null),
      newJoiningDate: optDate(input.newJoiningDate as string | null),
      leavingDate: optDate(input.leavingDate as string | null),
      gender: cleanOpt(input.gender as string | null),
      maritalStatus: cleanOpt(input.maritalStatus as string | null),
      nationality: cleanOpt(input.nationality as string | null),
      passportNo: cleanOpt(input.passportNo as string | null),
      passportValidity: optDate(input.passportValidity as string | null),
      qidNo: cleanOpt(input.qidNo as string | null),
      qidValidity: optDate(input.qidValidity as string | null),
      moiExpiryDate: optDate(input.moiExpiryDate as string | null),
      mobileNo: cleanOpt(input.mobileNo as string | null),
      hasInsurance: Boolean(input.hasInsurance),
      employmentStatus: (input.employmentStatus as EmploymentStatus) ?? "ACTIVE",
      remarks: cleanOpt(input.remarks as string | null),
      overrideSalaryModel:
        (cleanOpt(input.overrideSalaryModel as string | null) as SalaryModel | null) ??
        null,
      overrideMonthlyPackage: optDec(input.overrideMonthlyPackage as string | null, 2),
      overrideBasicPool: optDec(input.overrideBasicPool as string | null, 2),
      overrideDailyRate: optDec(input.overrideDailyRate as string | null, 6),
      overrideOtHourlyRate: optDec(input.overrideOtHourlyRate as string | null, 4),
    },
  });

  await writeAuditLog({
    actorUserId,
    action: "EMPLOYEE_CREATED",
    entityType: "Employee",
    entityId: created.id,
    afterData: {
      tCardNo: created.tCardNo,
      fullName: created.fullName,
      supplierId: created.supplierId,
      department: created.department,
    },
  });

  return getEmployeeDetailV2(created.id);
}

export async function updateEmployeeV2(
  id: string,
  input: Record<string, unknown>,
  actorUserId: string
) {
  const existing = await prisma.employee.findUnique({ where: { id } });
  if (!existing) throw new ServiceError("Employee not found", 404);

  const tCardNo = String(input.tCardNo ?? "").trim().toUpperCase();
  const rrcIdNo = cleanOpt(input.rrcIdNo as string | null)?.toUpperCase() ?? null;

  if (tCardNo !== existing.tCardNo) {
    const dup = await prisma.employee.findFirst({
      where: { id: { not: id }, tCardNo },
      select: { id: true },
    });
    if (dup) throw new ServiceError(`T-Card No. "${tCardNo}" is already used.`, 409);
  }
  if (rrcIdNo && rrcIdNo !== existing.rrcIdNo) {
    const dup = await prisma.employee.findFirst({
      where: { id: { not: id }, rrcIdNo },
      select: { id: true },
    });
    if (dup) throw new ServiceError(`RRC ID "${rrcIdNo}" is already used.`, 409);
  }

  await prisma.employee.update({
    where: { id },
    data: {
      tCardNo,
      rrcIdNo,
      fullName: String(input.fullName).trim(),
      supplierId: String(input.supplierId),
      department: cleanOpt(input.department as string | null),
      position: cleanOpt(input.position as string | null) ?? "CLEANER",
      dateOfBirth: optDate(input.dateOfBirth as string | null),
      campEntryDate: optDate(input.campEntryDate as string | null),
      joiningDate: optDate(input.joiningDate as string | null),
      newJoiningDate: optDate(input.newJoiningDate as string | null),
      leavingDate: optDate(input.leavingDate as string | null),
      gender: cleanOpt(input.gender as string | null),
      maritalStatus: cleanOpt(input.maritalStatus as string | null),
      nationality: cleanOpt(input.nationality as string | null),
      passportNo: cleanOpt(input.passportNo as string | null),
      passportValidity: optDate(input.passportValidity as string | null),
      qidNo: cleanOpt(input.qidNo as string | null),
      qidValidity: optDate(input.qidValidity as string | null),
      moiExpiryDate: optDate(input.moiExpiryDate as string | null),
      mobileNo: cleanOpt(input.mobileNo as string | null),
      hasInsurance: Boolean(input.hasInsurance),
      employmentStatus: (input.employmentStatus as EmploymentStatus) ?? "ACTIVE",
      remarks: cleanOpt(input.remarks as string | null),
      overrideSalaryModel:
        (cleanOpt(input.overrideSalaryModel as string | null) as SalaryModel | null) ??
        null,
      overrideMonthlyPackage: optDec(input.overrideMonthlyPackage as string | null, 2),
      overrideBasicPool: optDec(input.overrideBasicPool as string | null, 2),
      overrideDailyRate: optDec(input.overrideDailyRate as string | null, 6),
      overrideOtHourlyRate: optDec(input.overrideOtHourlyRate as string | null, 4),
    },
  });

  await writeAuditLog({
    actorUserId,
    action: "EMPLOYEE_UPDATED",
    entityType: "Employee",
    entityId: id,
    afterData: { tCardNo, fullName: input.fullName, status: input.employmentStatus },
  });

  return getEmployeeDetailV2(id);
}
