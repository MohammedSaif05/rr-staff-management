import { z } from "zod";
import Decimal from "decimal.js";
import { parseCalendarDate } from "@/lib/dates/qatar";

const CALENDAR_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const calendarDateSchema = z
  .string()
  .trim()
  .regex(CALENDAR_DATE_REGEX, "Use YYYY-MM-DD date format")
  .refine((val) => {
    try {
      parseCalendarDate(val);
      return true;
    } catch {
      return false;
    }
  }, "Enter a valid calendar date");

export function isValidDecimalString(
  raw: string,
  options: { allowZero?: boolean; maxDecimals?: number; max?: string } = {}
): boolean {
  const { allowZero = false, maxDecimals = 2, max = "10000000" } = options;
  const cleaned = raw.trim();
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return false;
  const parts = cleaned.split(".");
  if ((parts[1]?.length ?? 0) > maxDecimals) return false;
  try {
    const dec = new Decimal(cleaned);
    if (!dec.isFinite()) return false;
    if (allowZero ? dec.lt(0) : dec.lte(0)) return false;
    if (dec.gt(max)) return false;
    return true;
  } catch {
    return false;
  }
}

export const employmentStatusSchema = z.enum(["ACTIVE", "INACTIVE", "TERMINATED"]);

export const overtimeCategorySchema = z.enum([
  "NORMAL_DAY",
  "WEEKLY_OFF",
  "PUBLIC_HOLIDAY",
]);

export const overtimeMethodSchema = z.enum([
  "FIXED_HOURLY",
  "MANUAL_AMOUNT",
  "SALARY_MULTIPLIER",
  "FIXED_SHIFT",
]);

export const mvpOvertimeMethodSchema = z.enum(["FIXED_HOURLY", "MANUAL_AMOUNT"]);

export const createEmployeeSchema = z
  .object({
    employeeCode: z
      .string()
      .trim()
      .min(1, "Employee ID/code is required")
      .max(40, "Employee code must be 40 characters or less")
      .regex(
        /^[A-Za-z0-9._-]+$/,
        "Use only letters, numbers, dots, underscores, or hyphens"
      ),
    fullName: z
      .string()
      .trim()
      .min(2, "Full name is required")
      .max(120, "Full name is too long"),
    joiningDate: calendarDateSchema,
    leavingDate: calendarDateSchema.optional().or(z.literal("")),
    basicMonthlySalary: z
      .string()
      .trim()
      .refine(
        (v) => isValidDecimalString(v, { allowZero: false, maxDecimals: 2 }),
        "Enter a positive QAR amount (up to 2 decimals)"
      ),
    salaryEffectiveFrom: calendarDateSchema.optional().or(z.literal("")),
    employmentStatus: employmentStatusSchema.default("ACTIVE"),
    phone: z.string().trim().max(40, "Phone is too long").optional().or(z.literal("")),
    email: z
      .string()
      .trim()
      .email("Enter a valid email address")
      .max(160)
      .optional()
      .or(z.literal("")),
    department: z.string().trim().max(80).optional().or(z.literal("")),
    designation: z.string().trim().max(80).optional().or(z.literal("")),
    notes: z.string().trim().max(1000).optional().or(z.literal("")),
    overtimeMethod: mvpOvertimeMethodSchema.optional().or(z.literal("")),
    overtimeRate: z.string().trim().optional().or(z.literal("")),
  })
  .superRefine((data, ctx) => {
    if (data.leavingDate && data.leavingDate < data.joiningDate) {
      ctx.addIssue({
        code: "custom",
        path: ["leavingDate"],
        message: "Leaving date cannot be earlier than joining date",
      });
    }
    if (data.overtimeMethod === "FIXED_HOURLY") {
      if (
        !data.overtimeRate ||
        !isValidDecimalString(data.overtimeRate, {
          allowZero: false,
          maxDecimals: 4,
          max: "100000",
        })
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["overtimeRate"],
          message: "Enter a positive hourly QAR rate (up to 4 decimals)",
        });
      }
    }
  });

export const updateEmployeeSchema = z
  .object({
    employeeCode: z
      .string()
      .trim()
      .min(1, "Employee ID/code is required")
      .max(40)
      .regex(
        /^[A-Za-z0-9._-]+$/,
        "Use only letters, numbers, dots, underscores, or hyphens"
      ),
    fullName: z.string().trim().min(2, "Full name is required").max(120),
    joiningDate: calendarDateSchema,
    leavingDate: calendarDateSchema.optional().or(z.literal("")).nullable(),
    employmentStatus: employmentStatusSchema,
    phone: z.string().trim().max(40).optional().or(z.literal("")).nullable(),
    email: z
      .string()
      .trim()
      .email("Enter a valid email address")
      .max(160)
      .optional()
      .or(z.literal(""))
      .nullable(),
    department: z.string().trim().max(80).optional().or(z.literal("")).nullable(),
    designation: z.string().trim().max(80).optional().or(z.literal("")).nullable(),
    notes: z.string().trim().max(1000).optional().or(z.literal("")).nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.leavingDate && data.leavingDate < data.joiningDate) {
      ctx.addIssue({
        code: "custom",
        path: ["leavingDate"],
        message: "Leaving date cannot be earlier than joining date",
      });
    }
  });

export const createSalaryHistorySchema = z
  .object({
    basicMonthlySalary: z
      .string()
      .trim()
      .refine(
        (v) => isValidDecimalString(v, { allowZero: false, maxDecimals: 2 }),
        "Enter a positive QAR amount (up to 2 decimals)"
      ),
    effectiveFrom: calendarDateSchema,
    effectiveTo: calendarDateSchema.optional().or(z.literal("")).nullable(),
    closePreviousOpenEnded: z.boolean().optional().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.effectiveTo && data.effectiveTo < data.effectiveFrom) {
      ctx.addIssue({
        code: "custom",
        path: ["effectiveTo"],
        message: "Effective-to date cannot be before effective-from date",
      });
    }
  });

export const createOvertimeRuleSchema = z
  .object({
    category: overtimeCategorySchema.default("NORMAL_DAY"),
    method: mvpOvertimeMethodSchema,
    fixedHourlyRate: z.string().trim().optional().or(z.literal("")).nullable(),
    effectiveFrom: calendarDateSchema,
    effectiveTo: calendarDateSchema.optional().or(z.literal("")).nullable(),
    closePreviousOpenEnded: z.boolean().optional().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.effectiveTo && data.effectiveTo < data.effectiveFrom) {
      ctx.addIssue({
        code: "custom",
        path: ["effectiveTo"],
        message: "Effective-to date cannot be before effective-from date",
      });
    }
    if (data.method === "FIXED_HOURLY") {
      if (
        !data.fixedHourlyRate ||
        !isValidDecimalString(data.fixedHourlyRate, {
          allowZero: false,
          maxDecimals: 4,
          max: "100000",
        })
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["fixedHourlyRate"],
          message: "Enter a positive hourly QAR rate (up to 4 decimals)",
        });
      }
    }
  });

export const employeeQuerySchema = z.object({
  search: z.string().trim().max(120).optional().default(""),
  status: z
    .enum(["ALL", "ACTIVE", "INACTIVE", "TERMINATED"])
    .optional()
    .default("ALL"),
  department: z.string().trim().max(80).optional().default(""),
  sortBy: z
    .enum(["employeeCode", "fullName", "department", "joiningDate", "employmentStatus"])
    .optional()
    .default("employeeCode"),
  sortDir: z.enum(["asc", "desc"]).optional().default("asc"),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(10).max(100).optional().default(25),
});

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;
export type CreateSalaryHistoryInput = z.infer<typeof createSalaryHistorySchema>;
export type CreateOvertimeRuleInput = z.infer<typeof createOvertimeRuleSchema>;

