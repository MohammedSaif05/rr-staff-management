import { z } from "zod";
import { calendarDateSchema, isValidDecimalString } from "@/lib/validation/employee";

export const attendanceStatusSchema = z.enum([
  "PRESENT",
  "ABSENT",
  "WEEKLY_OFF",
  "PAID_LEAVE",
  "UNPAID_LEAVE",
  "PUBLIC_HOLIDAY",
  "HALF_DAY",
]);

const timeStringSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:mm 24-hour format")
  .optional()
  .or(z.literal(""))
  .nullable();

export const bulkAttendanceItemSchema = z.object({
  employeeId: z.string().min(1),
  status: attendanceStatusSchema,
  checkIn: timeStringSchema,
  checkOut: timeStringSchema,
  notes: z.string().trim().max(500).optional().or(z.literal("")).nullable(),
  expectedVersion: z.number().int().min(0).optional().nullable(),
});

export const bulkAttendanceSaveSchema = z.object({
  attendanceDate: calendarDateSchema,
  reason: z.string().trim().max(500).optional().or(z.literal("")),
  entries: z.array(bulkAttendanceItemSchema).min(1, "No attendance changes submitted").max(1000),
});

export const markAllEligibleSchema = z.object({
  attendanceDate: calendarDateSchema,
  status: z.enum(["PRESENT", "WEEKLY_OFF", "PUBLIC_HOLIDAY"]).default("PRESENT"),
  applyToScheduleOnly: z.boolean().optional().default(false),
});

export const attendanceHistoryQuerySchema = z.object({
  employeeId: z.string().trim().optional(),
  date: calendarDateSchema.optional(),
  fromDate: calendarDateSchema.optional(),
  toDate: calendarDateSchema.optional(),
  limit: z.coerce.number().int().min(1).max(200).optional().default(100),
});

export const weeklyOffConfigSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("UNCONFIGURED"),
    offWeekdays: z.array(z.number().int().min(0).max(6)).optional(),
  }),
  z.object({
    mode: z.literal("FIXED_WEEKDAY"),
    offWeekdays: z
      .array(z.number().int().min(0).max(6))
      .min(1, "Select at least one weekly OFF weekday")
      .max(2, "Select at most 2 weekly OFF weekdays"),
    effectiveFrom: calendarDateSchema.optional().or(z.literal("")),
  }),
  z.object({
    mode: z.literal("EMPLOYEE_SPECIFIC"),
    offWeekdays: z.array(z.number().int().min(0).max(6)).max(2).optional().default([]),
    effectiveFrom: calendarDateSchema.optional().or(z.literal("")),
  }),
  z.object({
    mode: z.literal("ROLLING_CYCLE"),
    workingDays: z.coerce.number().int().min(1).max(30),
    offDays: z.coerce.number().int().min(1).max(7),
    anchorDate: calendarDateSchema,
    effectiveFrom: calendarDateSchema.optional().or(z.literal("")),
  }),
]);

export const updateSettingsSchema = z
  .object({
    companyName: z.string().trim().min(2, "Company name is required").max(120),
    salaryDivisorMethod: z.enum([
      "FIXED_30",
      "ACTUAL_CALENDAR_DAYS",
      "SCHEDULED_WORKING_DAYS",
      "CUSTOM",
    ]),
    customSalaryDivisor: z.string().trim().optional().or(z.literal("")).nullable(),
    weeklyOffConfiguration: weeklyOffConfigSchema,
    enableHalfDay: z.boolean(),
    halfDayAbsenceWeight: z
      .string()
      .trim()
      .refine(
        (v) => isValidDecimalString(v, { allowZero: true, maxDecimals: 2, max: "1" }),
        "Half-day absence weight must be between 0 and 1 (e.g., 0.50)"
      ),
    publicHolidayPolicy: z.enum(["PAID_NO_DEDUCTION", "FOLLOW_SCHEDULE"]),
    overtimeRoundingMinutes: z.coerce.number().int().refine(
      (v) => [1, 5, 10, 15, 30, 60].includes(v),
      "Select a valid overtime rounding increment (1, 5, 10, 15, 30, or 60 minutes)"
    ),
    roundingMode: z.enum(["HALF_UP", "HALF_EVEN", "DOWN", "UP"]),
    roundingStage: z.enum(["LINE_ITEM", "FINAL_TOTAL_ONLY"]),
    prorationPolicy: z.enum([
      "BY_DIVISOR_DAYS",
      "BY_CALENDAR_DAYS",
      "BY_SCHEDULED_DAYS",
      "NONE",
    ]),
    policyConfirmed: z.boolean(),
  })
  .superRefine((data, ctx) => {
    if (data.salaryDivisorMethod === "CUSTOM") {
      if (
        !data.customSalaryDivisor ||
        !isValidDecimalString(data.customSalaryDivisor, {
          allowZero: false,
          maxDecimals: 2,
          max: "366",
        })
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["customSalaryDivisor"],
          message: "Enter a custom salary divisor between 1 and 366",
        });
      }
    }
  });

export const createPublicHolidaySchema = z.object({
  holidayDate: calendarDateSchema,
  name: z.string().trim().min(2, "Holiday name is required").max(120),
  isPaid: z.boolean().default(true),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: z
      .string()
      .min(12, "New password must be at least 12 characters")
      .max(200),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "New passwords do not match",
  });

