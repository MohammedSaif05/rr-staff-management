import Decimal from "decimal.js";
import { prisma } from "@/lib/db/prisma";
import {
  formatCalendarDate,
  getTodayInQatar,
  parseCalendarDate,
} from "@/lib/dates/qatar";
import { writeAuditLog } from "@/lib/audit/audit-log";
import type {
  CreateEmployeeInput,
  CreateOvertimeRuleInput,
  CreateSalaryHistoryInput,
  UpdateEmployeeInput,
} from "@/lib/validation/employee";
import type {
  EmploymentStatus,
  OvertimeCategory,
  Prisma,
} from "@/generated/prisma/client";

export class ServiceError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "ServiceError";
    this.status = status;
  }
}

/**
 * Checks whether two inclusive calendar date ranges overlap.
 * A null `end` represents an open-ended period (+infinity).
 */
export function dateRangesOverlap(
  aStart: string,
  aEnd: string | null,
  bStart: string,
  bEnd: string | null
): boolean {
  const aEndsBeforeBStarts = aEnd !== null && aEnd < bStart;
  const bEndsBeforeAStarts = bEnd !== null && bEnd < aStart;
  return !aEndsBeforeBStarts && !bEndsBeforeAStarts;
}

export function subtractOneDay(isoDate: string): string {
  const d = parseCalendarDate(isoDate);
  d.setUTCDate(d.getUTCDate() - 1);
  return formatCalendarDate(d);
}

function normalizeOptional(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function isPrismaUniqueError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

export interface EmployeeListQuery {
  search?: string;
  status?: "ALL" | EmploymentStatus;
  department?: string;
  sortBy?:
    | "employeeCode"
    | "fullName"
    | "department"
    | "joiningDate"
    | "employmentStatus";
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export async function listEmployees(query: EmployeeListQuery) {
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(100, Math.max(10, query.pageSize ?? 25));
  const skip = (page - 1) * pageSize;
  const search = query.search?.trim() ?? "";
  const department = query.department?.trim() ?? "";
  const status = query.status ?? "ALL";

  const where: Prisma.EmployeeWhereInput = {};

  if (status !== "ALL") {
    where.employmentStatus = status;
  }
  if (department) {
    where.department = department;
  }
  if (search) {
    where.OR = [
      { employeeCode: { contains: search, mode: "insensitive" } },
      { fullName: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
      { department: { contains: search, mode: "insensitive" } },
      { designation: { contains: search, mode: "insensitive" } },
      { phone: { contains: search, mode: "insensitive" } },
    ];
  }

  const sortField = query.sortBy ?? "employeeCode";
  const sortDir = query.sortDir ?? "asc";
  const orderBy: Prisma.EmployeeOrderByWithRelationInput = {
    [sortField]: sortDir,
  };

  const today = parseCalendarDate(getTodayInQatar());

  const [total, rows, deptGroups] = await Promise.all([
    prisma.employee.count({ where }),
    prisma.employee.findMany({
      where,
      orderBy,
      skip,
      take: pageSize,
      include: {
        salaryHistories: {
          orderBy: { effectiveFrom: "desc" },
          take: 5,
        },
        overtimeRules: {
          where: { category: "NORMAL_DAY" },
          orderBy: { effectiveFrom: "desc" },
          take: 5,
        },
      },
    }),
    prisma.employee.findMany({
      where: { department: { not: null } },
      distinct: ["department"],
      select: { department: true },
      orderBy: { department: "asc" },
    }),
  ]);

  const items = rows.map((emp) => {
    const activeSalary =
      emp.salaryHistories.find(
        (s) =>
          s.effectiveFrom <= today &&
          (s.effectiveTo === null || s.effectiveTo >= today)
      ) ??
      emp.salaryHistories[0] ??
      null;

    const activeOtRule =
      emp.overtimeRules.find(
        (r) =>
          r.effectiveFrom <= today &&
          (r.effectiveTo === null || r.effectiveTo >= today)
      ) ??
      emp.overtimeRules[0] ??
      null;

    return {
      id: emp.id,
      employeeCode: emp.employeeCode,
      fullName: emp.fullName,
      phone: emp.phone,
      email: emp.email,
      department: emp.department,
      designation: emp.designation,
      joiningDate: formatCalendarDate(emp.joiningDate),
      leavingDate: emp.leavingDate ? formatCalendarDate(emp.leavingDate) : null,
      employmentStatus: emp.employmentStatus,
      currentSalary: activeSalary
        ? {
            amount: activeSalary.basicMonthlySalary.toFixed(2),
            currency: activeSalary.currency,
            effectiveFrom: formatCalendarDate(activeSalary.effectiveFrom),
          }
        : null,
      currentOvertimeRule: activeOtRule
        ? {
            method: activeOtRule.method,
            fixedHourlyRate: activeOtRule.fixedHourlyRate
              ? activeOtRule.fixedHourlyRate.toString()
              : null,
            effectiveFrom: formatCalendarDate(activeOtRule.effectiveFrom),
          }
        : null,
    };
  });

  const departments = deptGroups
    .map((d) => d.department)
    .filter((d): d is string => Boolean(d));

  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    departments,
  };
}

export async function getEmployeeById(id: string) {
  const employee = await prisma.employee.findUnique({
    where: { id },
    include: {
      salaryHistories: {
        orderBy: { effectiveFrom: "desc" },
        include: {
          createdBy: { select: { username: true, fullName: true } },
        },
      },
      overtimeRules: {
        orderBy: [{ category: "asc" }, { effectiveFrom: "desc" }],
        include: {
          createdBy: { select: { username: true, fullName: true } },
        },
      },
      _count: {
        select: {
          attendanceRecords: true,
          overtimeEntries: true,
          payrollItems: true,
        },
      },
    },
  });

  if (!employee) {
    throw new ServiceError("Employee not found", 404);
  }

  return {
    id: employee.id,
    employeeCode: employee.employeeCode,
    fullName: employee.fullName,
    phone: employee.phone,
    email: employee.email,
    department: employee.department,
    designation: employee.designation,
    joiningDate: formatCalendarDate(employee.joiningDate),
    leavingDate: employee.leavingDate
      ? formatCalendarDate(employee.leavingDate)
      : null,
    employmentStatus: employee.employmentStatus,
    notes: employee.notes,
    createdAt: employee.createdAt.toISOString(),
    updatedAt: employee.updatedAt.toISOString(),
    historyCounts: employee._count,
    salaryHistories: employee.salaryHistories.map((s) => ({
      id: s.id,
      basicMonthlySalary: s.basicMonthlySalary.toFixed(2),
      currency: s.currency,
      effectiveFrom: formatCalendarDate(s.effectiveFrom),
      effectiveTo: s.effectiveTo ? formatCalendarDate(s.effectiveTo) : null,
      createdBy: s.createdBy.fullName || s.createdBy.username,
      createdAt: s.createdAt.toISOString(),
    })),
    overtimeRules: employee.overtimeRules.map((r) => ({
      id: r.id,
      category: r.category,
      method: r.method,
      fixedHourlyRate: r.fixedHourlyRate ? r.fixedHourlyRate.toString() : null,
      multiplier: r.multiplier ? r.multiplier.toString() : null,
      hourlyBaseMethod: r.hourlyBaseMethod,
      fixedShiftAmount: r.fixedShiftAmount ? r.fixedShiftAmount.toFixed(2) : null,
      effectiveFrom: formatCalendarDate(r.effectiveFrom),
      effectiveTo: r.effectiveTo ? formatCalendarDate(r.effectiveTo) : null,
      createdBy: r.createdBy.fullName || r.createdBy.username,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export async function createEmployee(
  input: CreateEmployeeInput,
  actorUserId: string
) {
  const joiningDate = parseCalendarDate(input.joiningDate);
  const leavingDate = input.leavingDate ? parseCalendarDate(input.leavingDate) : null;
  const effectiveFrom = parseCalendarDate(
    input.salaryEffectiveFrom || input.joiningDate
  );
  const salaryDecimal = new Decimal(input.basicMonthlySalary).toFixed(2);
  const normalizedCode = input.employeeCode.trim().toUpperCase();

  try {
    const created = await prisma.$transaction(async (tx) => {
      const existing = await tx.employee.findFirst({
        where: {
          employeeCode: { equals: normalizedCode, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (existing) {
        throw new ServiceError(
          `Employee code "${normalizedCode}" already exists.`,
          409
        );
      }

      const employee = await tx.employee.create({
        data: {
          employeeCode: normalizedCode,
          fullName: input.fullName.trim(),
          joiningDate,
          leavingDate,
          employmentStatus: input.employmentStatus,
          phone: normalizeOptional(input.phone),
          email: normalizeOptional(input.email)?.toLowerCase() ?? null,
          department: normalizeOptional(input.department),
          designation: normalizeOptional(input.designation),
          notes: normalizeOptional(input.notes),
        },
      });

      await tx.employeeSalaryHistory.create({
        data: {
          employeeId: employee.id,
          basicMonthlySalary: salaryDecimal,
          currency: "QAR",
          effectiveFrom,
          effectiveTo: null,
          createdById: actorUserId,
        },
      });

      if (input.overtimeMethod) {
        await tx.employeeOvertimeRule.create({
          data: {
            employeeId: employee.id,
            category: "NORMAL_DAY",
            method: input.overtimeMethod,
            fixedHourlyRate:
              input.overtimeMethod === "FIXED_HOURLY" && input.overtimeRate
                ? new Decimal(input.overtimeRate).toFixed(4)
                : null,
            effectiveFrom,
            effectiveTo: null,
            createdById: actorUserId,
          },
        });
      }

      return employee;
    });

    await writeAuditLog({
      actorUserId,
      action: "EMPLOYEE_CREATED",
      entityType: "Employee",
      entityId: created.id,
      afterData: {
        employeeCode: created.employeeCode,
        fullName: created.fullName,
        joiningDate: input.joiningDate,
        basicMonthlySalary: salaryDecimal,
        overtimeMethod: input.overtimeMethod || null,
      },
    });

    return getEmployeeById(created.id);
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    if (isPrismaUniqueError(error)) {
      throw new ServiceError(
        `Employee code "${normalizedCode}" already exists.`,
        409
      );
    }
    throw error;
  }
}

export async function updateEmployee(
  id: string,
  input: UpdateEmployeeInput,
  actorUserId: string
) {
  const existing = await prisma.employee.findUnique({ where: { id } });
  if (!existing) {
    throw new ServiceError("Employee not found", 404);
  }

  const normalizedCode = input.employeeCode.trim().toUpperCase();
  if (normalizedCode !== existing.employeeCode.toUpperCase()) {
    const duplicate = await prisma.employee.findFirst({
      where: {
        id: { not: id },
        employeeCode: { equals: normalizedCode, mode: "insensitive" },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new ServiceError(
        `Employee code "${normalizedCode}" is already assigned to another employee.`,
        409
      );
    }
  }

  const updated = await prisma.employee.update({
    where: { id },
    data: {
      employeeCode: normalizedCode,
      fullName: input.fullName.trim(),
      joiningDate: parseCalendarDate(input.joiningDate),
      leavingDate: input.leavingDate ? parseCalendarDate(input.leavingDate) : null,
      employmentStatus: input.employmentStatus,
      phone: normalizeOptional(input.phone),
      email: normalizeOptional(input.email)?.toLowerCase() ?? null,
      department: normalizeOptional(input.department),
      designation: normalizeOptional(input.designation),
      notes: normalizeOptional(input.notes),
    },
  });

  await writeAuditLog({
    actorUserId,
    action: "EMPLOYEE_UPDATED",
    entityType: "Employee",
    entityId: id,
    beforeData: {
      employeeCode: existing.employeeCode,
      fullName: existing.fullName,
      joiningDate: formatCalendarDate(existing.joiningDate),
      leavingDate: existing.leavingDate
        ? formatCalendarDate(existing.leavingDate)
        : null,
      employmentStatus: existing.employmentStatus,
      phone: existing.phone,
      email: existing.email,
      department: existing.department,
      designation: existing.designation,
    },
    afterData: {
      employeeCode: updated.employeeCode,
      fullName: updated.fullName,
      joiningDate: formatCalendarDate(updated.joiningDate),
      leavingDate: updated.leavingDate
        ? formatCalendarDate(updated.leavingDate)
        : null,
      employmentStatus: updated.employmentStatus,
      phone: updated.phone,
      email: updated.email,
      department: updated.department,
      designation: updated.designation,
    },
  });

  return getEmployeeById(id);
}

export async function addSalaryHistory(
  employeeId: string,
  input: CreateSalaryHistoryInput,
  actorUserId: string
) {
  const newFromStr = input.effectiveFrom;
  const newToStr = normalizeOptional(input.effectiveTo);
  const salaryStr = new Decimal(input.basicMonthlySalary).toFixed(2);

  await prisma.$transaction(
    async (tx) => {
      const employee = await tx.employee.findUnique({
        where: { id: employeeId },
        select: { id: true, employeeCode: true },
      });
      if (!employee) {
        throw new ServiceError("Employee not found", 404);
      }

      const existingRows = await tx.employeeSalaryHistory.findMany({
        where: { employeeId },
        orderBy: { effectiveFrom: "asc" },
      });

      const recordsToClose: string[] = [];

      for (const row of existingRows) {
        const rowFrom = formatCalendarDate(row.effectiveFrom);
        const rowTo = row.effectiveTo ? formatCalendarDate(row.effectiveTo) : null;

        if (dateRangesOverlap(newFromStr, newToStr, rowFrom, rowTo)) {
          if (
            input.closePreviousOpenEnded &&
            rowTo === null &&
            rowFrom < newFromStr
          ) {
            recordsToClose.push(row.id);
          } else {
            throw new ServiceError(
              `Salary period ${newFromStr} to ${newToStr ?? "open-ended"} overlaps an existing salary record (${rowFrom} to ${rowTo ?? "open-ended"}).`,
              409
            );
          }
        }
      }

      const closeDate = parseCalendarDate(subtractOneDay(newFromStr));
      for (const rowId of recordsToClose) {
        await tx.employeeSalaryHistory.update({
          where: { id: rowId },
          data: { effectiveTo: closeDate },
        });
      }

      const created = await tx.employeeSalaryHistory.create({
        data: {
          employeeId,
          basicMonthlySalary: salaryStr,
          currency: "QAR",
          effectiveFrom: parseCalendarDate(newFromStr),
          effectiveTo: newToStr ? parseCalendarDate(newToStr) : null,
          createdById: actorUserId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId,
          action: "SALARY_HISTORY_ADDED",
          entityType: "EmployeeSalaryHistory",
          entityId: created.id,
          afterData: {
            employeeId,
            employeeCode: employee.employeeCode,
            basicMonthlySalary: salaryStr,
            currency: "QAR",
            effectiveFrom: newFromStr,
            effectiveTo: newToStr,
            autoClosedPreviousIds: recordsToClose,
          },
        },
      });
    },
    { isolationLevel: "Serializable" }
  );

  return getEmployeeById(employeeId);
}

export async function addOvertimeRule(
  employeeId: string,
  input: CreateOvertimeRuleInput,
  actorUserId: string
) {
  const newFromStr = input.effectiveFrom;
  const newToStr = normalizeOptional(input.effectiveTo);
  const category: OvertimeCategory = input.category;
  const hourlyRateStr =
    input.method === "FIXED_HOURLY" && input.fixedHourlyRate
      ? new Decimal(input.fixedHourlyRate).toFixed(4)
      : null;

  await prisma.$transaction(
    async (tx) => {
      const employee = await tx.employee.findUnique({
        where: { id: employeeId },
        select: { id: true, employeeCode: true },
      });
      if (!employee) {
        throw new ServiceError("Employee not found", 404);
      }

      const existingRows = await tx.employeeOvertimeRule.findMany({
        where: { employeeId, category },
        orderBy: { effectiveFrom: "asc" },
      });

      const recordsToClose: string[] = [];

      for (const row of existingRows) {
        const rowFrom = formatCalendarDate(row.effectiveFrom);
        const rowTo = row.effectiveTo ? formatCalendarDate(row.effectiveTo) : null;

        if (dateRangesOverlap(newFromStr, newToStr, rowFrom, rowTo)) {
          if (
            input.closePreviousOpenEnded &&
            rowTo === null &&
            rowFrom < newFromStr
          ) {
            recordsToClose.push(row.id);
          } else {
            throw new ServiceError(
              `Overtime rule for ${category} (${newFromStr} to ${newToStr ?? "open-ended"}) overlaps an existing rule (${rowFrom} to ${rowTo ?? "open-ended"}).`,
              409
            );
          }
        }
      }

      const closeDate = parseCalendarDate(subtractOneDay(newFromStr));
      for (const rowId of recordsToClose) {
        await tx.employeeOvertimeRule.update({
          where: { id: rowId },
          data: { effectiveTo: closeDate },
        });
      }

      const created = await tx.employeeOvertimeRule.create({
        data: {
          employeeId,
          category,
          method: input.method,
          fixedHourlyRate: hourlyRateStr,
          effectiveFrom: parseCalendarDate(newFromStr),
          effectiveTo: newToStr ? parseCalendarDate(newToStr) : null,
          createdById: actorUserId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId,
          action: "OVERTIME_RULE_ADDED",
          entityType: "EmployeeOvertimeRule",
          entityId: created.id,
          afterData: {
            employeeId,
            employeeCode: employee.employeeCode,
            category,
            method: input.method,
            fixedHourlyRate: hourlyRateStr,
            effectiveFrom: newFromStr,
            effectiveTo: newToStr,
            autoClosedPreviousIds: recordsToClose,
          },
        },
      });
    },
    { isolationLevel: "Serializable" }
  );

  return getEmployeeById(employeeId);
}

