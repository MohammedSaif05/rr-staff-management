import { z } from "zod";
import {
  calendarDateSchema,
  isValidDecimalString,
  overtimeCategorySchema,
} from "@/lib/validation/employee";

export const overtimeQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
  employeeId: z.string().trim().optional(),
  status: z
    .enum(["ALL", "PENDING", "APPROVED", "REJECTED"])
    .optional()
    .default("ALL"),
  category: z
    .enum(["ALL", "NORMAL_DAY", "WEEKLY_OFF", "PUBLIC_HOLIDAY"])
    .optional()
    .default("ALL"),
});

export const createOvertimeSchema = z
  .object({
    employeeId: z.string().min(1, "Select an employee"),
    overtimeDate: calendarDateSchema,
    durationMinutes: z.coerce
      .number()
      .int("Duration must be a whole number of minutes")
      .min(1, "Duration must be at least 1 minute")
      .max(1440, "Duration cannot exceed 24 hours (1440 minutes) in one entry"),
    overtimeCategory: overtimeCategorySchema.default("NORMAL_DAY"),
    methodOverride: z
      .enum(["USE_RULE", "MANUAL_AMOUNT"])
      .optional()
      .default("USE_RULE"),
    manualAmount: z.string().trim().optional().or(z.literal("")).nullable(),
    notes: z.string().trim().max(500).optional().or(z.literal("")).nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.methodOverride === "MANUAL_AMOUNT") {
      if (
        !data.manualAmount ||
        !isValidDecimalString(data.manualAmount, {
          allowZero: true,
          maxDecimals: 2,
          max: "100000",
        })
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["manualAmount"],
          message: "Enter a valid manual overtime amount in QAR (up to 2 decimals)",
        });
      }
    }
  });

export const updateOvertimeSchema = z.object({
  durationMinutes: z.coerce
    .number()
    .int("Duration must be a whole number of minutes")
    .min(1, "Duration must be at least 1 minute")
    .max(1440)
    .optional(),
  overtimeCategory: overtimeCategorySchema.optional(),
  manualAmount: z
    .string()
    .trim()
    .refine(
      (v) => isValidDecimalString(v, { allowZero: true, maxDecimals: 2, max: "100000" }),
      "Enter a valid QAR amount"
    )
    .optional()
    .nullable(),
  notes: z.string().trim().max(500).optional().or(z.literal("")).nullable(),
});

export const approveOvertimeSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
  reason: z.string().trim().max(500).optional().or(z.literal("")),
});

export const bulkApproveOvertimeSchema = z.object({
  ids: z.array(z.string().min(1)).min(1, "Select at least one entry").max(500),
  action: z.enum(["APPROVE", "REJECT"]),
  reason: z.string().trim().max(500).optional().or(z.literal("")),
});

