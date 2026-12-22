import { parseCalendarDate } from "@/lib/dates/qatar";

/**
 * Weekly OFF configuration stored in CompanySettings.weeklyOffConfiguration
 * and optionally overridden per employee in Employee.weeklyOffOverride.
 */
export type WeeklyOffConfig =
  | {
      mode: "UNCONFIGURED";
      description?: string;
      offWeekdays?: number[];
    }
  | {
      mode: "FIXED_WEEKDAY";
      /** 0 = Sunday, 1 = Monday, ..., 5 = Friday, 6 = Saturday */
      offWeekdays: number[];
      effectiveFrom?: string;
    }
  | {
      mode: "EMPLOYEE_SPECIFIC";
      /** Fallback weekdays when an employee has no personal override */
      offWeekdays?: number[];
      effectiveFrom?: string;
    }
  | {
      mode: "ROLLING_CYCLE";
      /** Number of working days before each paid OFF day (e.g. 6) */
      workingDays: number;
      /** Number of paid OFF days per cycle (e.g. 1) */
      offDays: number;
      /** Default anchor date (YYYY-MM-DD) for day 0 of the cycle */
      anchorDate: string;
      effectiveFrom?: string;
    };

export const WEEKDAY_LABELS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export type DayScheduleKind = "WORKING_DAY" | "WEEKLY_OFF" | "PUBLIC_HOLIDAY" | "NOT_EMPLOYED";

export function isDateWithinEmployment(
  isoDate: string,
  joiningDate: string,
  leavingDate: string | null
): boolean {
  if (isoDate < joiningDate) return false;
  if (leavingDate && isoDate > leavingDate) return false;
  return true;
}

export function diffDaysUtc(laterIso: string, earlierIso: string): number {
  const a = parseCalendarDate(laterIso).getTime();
  const b = parseCalendarDate(earlierIso).getTime();
  return Math.round((a - b) / (24 * 60 * 60 * 1000));
}

export function parseWeeklyOffConfig(raw: unknown): WeeklyOffConfig {
  if (!raw || typeof raw !== "object") {
    return { mode: "UNCONFIGURED", offWeekdays: [] };
  }
  const obj = raw as Record<string, unknown>;
  const mode = obj.mode;

  if (mode === "FIXED_WEEKDAY" && Array.isArray(obj.offWeekdays)) {
    return {
      mode: "FIXED_WEEKDAY",
      offWeekdays: obj.offWeekdays.filter(
        (d): d is number => typeof d === "number" && d >= 0 && d <= 6
      ),
      effectiveFrom:
        typeof obj.effectiveFrom === "string" ? obj.effectiveFrom : undefined,
    };
  }

  if (mode === "EMPLOYEE_SPECIFIC") {
    return {
      mode: "EMPLOYEE_SPECIFIC",
      offWeekdays: Array.isArray(obj.offWeekdays)
        ? obj.offWeekdays.filter(
            (d): d is number => typeof d === "number" && d >= 0 && d <= 6
          )
        : [],
      effectiveFrom:
        typeof obj.effectiveFrom === "string" ? obj.effectiveFrom : undefined,
    };
  }

  if (
    mode === "ROLLING_CYCLE" &&
    typeof obj.workingDays === "number" &&
    typeof obj.offDays === "number" &&
    typeof obj.anchorDate === "string"
  ) {
    return {
      mode: "ROLLING_CYCLE",
      workingDays: Math.max(1, Math.floor(obj.workingDays)),
      offDays: Math.max(1, Math.floor(obj.offDays)),
      anchorDate: obj.anchorDate,
      effectiveFrom:
        typeof obj.effectiveFrom === "string" ? obj.effectiveFrom : undefined,
    };
  }

  return { mode: "UNCONFIGURED", offWeekdays: [] };
}

/**
 * Pure deterministic helper: determines whether a given calendar date is
 * a weekly OFF day under the company config + optional employee override.
 */
export function isScheduledWeeklyOff(
  isoDate: string,
  companyConfig: WeeklyOffConfig,
  employeeOverride?: unknown,
  joiningDate?: string
): boolean {
  const override = employeeOverride ? parseWeeklyOffConfig(employeeOverride) : null;
  const activeConfig =
    override && override.mode !== "UNCONFIGURED" ? override : companyConfig;

  if (activeConfig.mode === "UNCONFIGURED") {
    return false;
  }

  if (activeConfig.effectiveFrom && isoDate < activeConfig.effectiveFrom) {
    return false;
  }

  const weekday = parseCalendarDate(isoDate).getUTCDay();

  if (activeConfig.mode === "FIXED_WEEKDAY") {
    return activeConfig.offWeekdays.includes(weekday);
  }

  if (activeConfig.mode === "EMPLOYEE_SPECIFIC") {
    return (activeConfig.offWeekdays ?? []).includes(weekday);
  }

  if (activeConfig.mode === "ROLLING_CYCLE") {
    const cycleLength = activeConfig.workingDays + activeConfig.offDays;
    if (cycleLength <= 0) return false;
    const anchor = joiningDate && !activeConfig.anchorDate
      ? joiningDate
      : activeConfig.anchorDate;
    const delta = diffDaysUtc(isoDate, anchor);
    const pos = ((delta % cycleLength) + cycleLength) % cycleLength;
    return pos >= activeConfig.workingDays;
  }

  return false;
}

/**
 * Resolves the schedule classification for a specific employee and date.
 */
export function resolveDaySchedule(params: {
  isoDate: string;
  joiningDate: string;
  leavingDate: string | null;
  companyConfig: WeeklyOffConfig;
  employeeOverride?: unknown;
  holidayDates: Set<string>;
}): DayScheduleKind {
  if (
    !isDateWithinEmployment(
      params.isoDate,
      params.joiningDate,
      params.leavingDate
    )
  ) {
    return "NOT_EMPLOYED";
  }
  if (params.holidayDates.has(params.isoDate)) {
    return "PUBLIC_HOLIDAY";
  }
  if (
    isScheduledWeeklyOff(
      params.isoDate,
      params.companyConfig,
      params.employeeOverride,
      params.joiningDate
    )
  ) {
    return "WEEKLY_OFF";
  }
  return "WORKING_DAY";
}

export function describeWeeklyOffConfig(config: WeeklyOffConfig): string {
  switch (config.mode) {
    case "FIXED_WEEKDAY": {
      if (config.offWeekdays.length === 0) return "Fixed weekday (none selected)";
      return `Fixed OFF: ${config.offWeekdays.map((d) => WEEKDAY_LABELS[d]).join(", ")}`;
    }
    case "EMPLOYEE_SPECIFIC":
      return config.offWeekdays && config.offWeekdays.length > 0
        ? `Per-employee OFF (fallback: ${config.offWeekdays.map((d) => WEEKDAY_LABELS[d]).join(", ")})`
        : "Per-employee weekly OFF weekday";
    case "ROLLING_CYCLE":
      return `Rolling ${config.workingDays} working + ${config.offDays} paid OFF (anchor ${config.anchorDate})`;
    default:
      return "Not yet configured";
  }
}
