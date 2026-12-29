import { z } from "zod";
import Decimal from "decimal.js";
import { parseCalendarDate } from "@/lib/dates/qatar";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const optionalDateSchema = z
  .string()
  .trim()
  .optional()
  .or(z.literal(""))
  .nullable()
  .refine(
    (v) => {
      if (!v) return true;
      if (!DATE_RE.test(v)) return false;
      try {
        parseCalendarDate(v);
        return true;
      } catch {
        return false;
      }
    },
    { message: "Use a valid YYYY-MM-DD date" }
  );

export const requiredDateSchema = z
  .string()
  .trim()
  .regex(DATE_RE, "Use YYYY-MM-DD date format")
  .refine((v) => {
    try {
      parseCalendarDate(v);
      return true;
    } catch {
      return false;
    }
  }, "Enter a valid calendar date");

export function isDecimal(
  raw: string | null | undefined,
  opts: { allowZero?: boolean; maxDecimals?: number; max?: string; allowNegative?: boolean } = {}
): boolean {
  if (raw === null || raw === undefined) return false;
  const s = raw.trim();
  if (!s) return false;
  const pattern = opts.allowNegative ? /^-?\d+(\.\d+)?$/ : /^\d+(\.\d+)?$/;
  if (!pattern.test(s)) return false;
  const decLen = s.split(".")[1]?.length ?? 0;
  if (decLen > (opts.maxDecimals ?? 6)) return false;
  try {
    const d = new Decimal(s);
    if (!d.isFinite()) return false;
    if (!opts.allowNegative && (opts.allowZero ? d.lt(0) : d.lte(0))) return false;
    if (opts.max && d.gt(opts.max)) return false;
    return true;
  } catch {
    return false;
  }
}

export const salaryModelSchema = z.enum(["SPLIT_BASIC_OT", "ALL_IN_DAILY"]);

export const employmentStatusSchema = z.enum(["ACTIVE", "INACTIVE", "TERMINATED"]);

export const rosterShiftCodeSchema = z.enum([
  "MORNING_7",
  "NIGHT_19",
  "OFF",
  "ABSENT",
  "NO_DUTY",
]);

export const supplierSchema = z
  .object({
    name: z.string().trim().min(2, "Supplier name is required").max(80),
    code: z.string().trim().max(24).optional().or(z.literal("")).nullable(),
    salaryModel: salaryModelSchema,
    defaultMonthlyPackage: z
      .string()
      .trim()
      .refine((v) => isDecimal(v, { allowZero: false, maxDecimals: 2 }), "Enter a valid monthly package in QAR"),
    defaultBasicPool: z.string().trim().optional().or(z.literal("")).nullable(),
    defaultDailyRate: z.string().trim().optional().or(z.literal("")).nullable(),
    defaultOtHourlyRate: z.string().trim().optional().or(z.literal("")).nullable(),
    shiftHours: z
      .string()
      .trim()
      .optional()
      .default("12")
      .refine((v) => isDecimal(v, { allowZero: false, maxDecimals: 2, max: "24" }), "Shift hours must be between 1 and 24"),
    otHoursPerShift: z
      .string()
      .trim()
      .optional()
      .default("4")
      .refine((v) => isDecimal(v, { allowZero: true, maxDecimals: 2, max: "16" }), "OT hours per shift must be between 0 and 16"),
    divisorDays: z.coerce.number().int().min(1).max(31).default(30),
    isActive: z.boolean().optional().default(true),
    notes: z.string().trim().max(500).optional().or(z.literal("")).nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.defaultDailyRate && !isDecimal(data.defaultDailyRate, { allowZero: false, maxDecimals: 6 })) {
      ctx.addIssue({
        code: "custom",
        path: ["defaultDailyRate"],
        message: "Daily rate must be a positive number",
      });
    }
    if (data.salaryModel === "SPLIT_BASIC_OT") {
      if (!data.defaultBasicPool || !isDecimal(data.defaultBasicPool, { allowZero: false, maxDecimals: 2 })) {
        ctx.addIssue({
          code: "custom",
          path: ["defaultBasicPool"],
          message: "Enter the monthly basic pool (e.g. 1000.00)",
        });
      }
      if (!data.defaultOtHourlyRate || !isDecimal(data.defaultOtHourlyRate, { allowZero: true, maxDecimals: 4 })) {
        ctx.addIssue({
          code: "custom",
          path: ["defaultOtHourlyRate"],
          message: "Enter the OT hourly rate (e.g. 1.92, 3.84, 4.80)",
        });
      }
    }
  });

export const employeeUpsertSchema = z.object({
  tCardNo: z
    .string()
    .trim()
    .min(1, "T-Card / ID Card No. is required")
    .max(40)
    .regex(/^[A-Za-z0-9._-]+$/, "Use letters, numbers, dots, underscores, or hyphens"),
  rrcIdNo: z.string().trim().max(40).optional().or(z.literal("")).nullable(),
  fullName: z.string().trim().min(2, "Full name is required").max(160),
  supplierId: z.string().min(1, "Select a supplier"),
  department: z.string().trim().max(80).optional().or(z.literal("")).nullable(),
  position: z.string().trim().max(80).optional().default("CLEANER"),
  dateOfBirth: optionalDateSchema,
  campEntryDate: optionalDateSchema,
  joiningDate: requiredDateSchema,
  newJoiningDate: optionalDateSchema,
  leavingDate: optionalDateSchema,
  gender: z.string().trim().max(24).optional().or(z.literal("")).nullable(),
  maritalStatus: z.string().trim().max(32).optional().or(z.literal("")).nullable(),
  nationality: z.string().trim().max(60).optional().or(z.literal("")).nullable(),
  passportNo: z.string().trim().max(60).optional().or(z.literal("")).nullable(),
  passportValidity: optionalDateSchema,
  qidNo: z.string().trim().max(60).optional().or(z.literal("")).nullable(),
  qidValidity: optionalDateSchema,
  moiExpiryDate: optionalDateSchema,
  mobileNo: z.string().trim().max(40).optional().or(z.literal("")).nullable(),
  hasInsurance: z.boolean().optional().default(false),
  employmentStatus: employmentStatusSchema.optional().default("ACTIVE"),
  remarks: z.string().trim().max(1000).optional().or(z.literal("")).nullable(),
  overrideSalaryModel: salaryModelSchema.optional().or(z.literal("")).nullable(),
  overrideMonthlyPackage: z.string().trim().optional().or(z.literal("")).nullable(),
  overrideBasicPool: z.string().trim().optional().or(z.literal("")).nullable(),
  overrideDailyRate: z.string().trim().optional().or(z.literal("")).nullable(),
  overrideOtHourlyRate: z.string().trim().optional().or(z.literal("")).nullable(),
});

export const bulkRosterSaveSchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100),
  month: z.coerce.number().int().min(1).max(12),
  reason: z.string().trim().max(500).optional().or(z.literal("")),
  changes: z
    .array(
      z.object({
        employeeId: z.string().min(1),
        rosterDate: requiredDateSchema,
        shiftCode: rosterShiftCodeSchema.nullable(),
      })
    )
    .min(1)
    .max(5000),
});

export const payrollAdjustmentSchema = z.object({
  addition: z
    .string()
    .trim()
    .refine((v) => isDecimal(v, { allowZero: true, maxDecimals: 2 }), "Enter a valid Addition amount"),
  deduction: z
    .string()
    .trim()
    .refine((v) => isDecimal(v, { allowZero: true, maxDecimals: 2 }), "Enter a valid Deduction amount"),
  refreshment: z
    .string()
    .trim()
    .refine((v) => isDecimal(v, { allowZero: true, maxDecimals: 2 }), "Enter a valid Refreshment amount"),
});

export const v2SettingsSchema = z.object({
  companyName: z.string().trim().min(2, "Company name is required").max(120),
  defaultDivisorDays: z.coerce.number().int().min(1).max(31),
  capTotalDaysAtDivisor: z.boolean(),
  roundFinalToWholeQar: z.boolean(),
  defaultShiftHours: z
    .string()
    .trim()
    .refine((v) => isDecimal(v, { allowZero: false, maxDecimals: 2, max: "24" }), "Shift hours must be 1–24"),
  defaultOtHoursShift: z
    .string()
    .trim()
    .refine((v) => isDecimal(v, { allowZero: true, maxDecimals: 2, max: "16" }), "OT hours per shift must be 0–16"),
  expiryAlertDaysBefore: z.coerce.number().int().min(1).max(180),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: z.string().min(12, "New password must be at least 12 characters").max(200),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "New passwords do not match",
  });
