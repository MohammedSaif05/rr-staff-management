import { describe, expect, it } from "vitest";
import {
  describeWeeklyOffConfig,
  isScheduledWeeklyOff,
  resolveDaySchedule,
  type WeeklyOffConfig,
} from "@/lib/calendar/weekly-off";
import {
  bulkAttendanceSaveSchema,
  updateSettingsSchema,
} from "@/lib/validation/attendance";

describe("Working calendar and weekly OFF rules", () => {
  it("never assumes a weekly OFF weekday when unconfigured", () => {
    const config: WeeklyOffConfig = { mode: "UNCONFIGURED", offWeekdays: [] };
    // Friday 2026-12-25, Saturday 2026-12-26, Sunday 2026-12-27
    expect(isScheduledWeeklyOff("2026-12-25", config)).toBe(false);
    expect(isScheduledWeeklyOff("2026-12-26", config)).toBe(false);
    expect(isScheduledWeeklyOff("2026-12-27", config)).toBe(false);
    expect(describeWeeklyOffConfig(config)).toBe("Not yet configured");
  });

  it("supports fixed weekday weekly OFF", () => {
    // 5 = Friday
    const config: WeeklyOffConfig = {
      mode: "FIXED_WEEKDAY",
      offWeekdays: [5],
      effectiveFrom: "2026-01-01",
    };
    expect(isScheduledWeeklyOff("2026-12-25", config)).toBe(true); // Friday
    expect(isScheduledWeeklyOff("2026-12-24", config)).toBe(false); // Thursday
    expect(isScheduledWeeklyOff("2025-12-26", config)).toBe(false); // Before effectiveFrom
  });

  it("supports rolling 6-working-days / 1-paid-OFF cycle", () => {
    const config: WeeklyOffConfig = {
      mode: "ROLLING_CYCLE",
      workingDays: 6,
      offDays: 1,
      anchorDate: "2026-01-01",
    };
    expect(isScheduledWeeklyOff("2026-01-01", config)).toBe(false); // day 0 (work)
    expect(isScheduledWeeklyOff("2026-01-06", config)).toBe(false); // day 5 (work)
    expect(isScheduledWeeklyOff("2026-01-07", config)).toBe(true); // day 6 (OFF)
    expect(isScheduledWeeklyOff("2026-01-08", config)).toBe(false); // day 7 (cycle resets)
    expect(isScheduledWeeklyOff("2026-01-14", config)).toBe(true); // day 13 (OFF)
  });

  it("prioritizes employee override and handles employment bounds & holidays", () => {
    const companyConfig: WeeklyOffConfig = {
      mode: "FIXED_WEEKDAY",
      offWeekdays: [5],
    };
    const employeeOverride = {
      mode: "FIXED_WEEKDAY",
      offWeekdays: [6], // Saturday
    };
    const holidays = new Set(["2026-12-18"]);

    expect(
      resolveDaySchedule({
        isoDate: "2026-12-26", // Saturday
        joiningDate: "2026-01-01",
        leavingDate: null,
        companyConfig,
        employeeOverride,
        holidayDates: holidays,
      })
    ).toBe("WEEKLY_OFF");

    expect(
      resolveDaySchedule({
        isoDate: "2026-12-18",
        joiningDate: "2026-01-01",
        leavingDate: null,
        companyConfig,
        holidayDates: holidays,
      })
    ).toBe("PUBLIC_HOLIDAY");

    expect(
      resolveDaySchedule({
        isoDate: "2025-12-31",
        joiningDate: "2026-01-01",
        leavingDate: null,
        companyConfig,
        holidayDates: holidays,
      })
    ).toBe("NOT_EMPLOYED");

    expect(
      resolveDaySchedule({
        isoDate: "2026-12-20",
        joiningDate: "2026-01-01",
        leavingDate: "2026-12-15",
        companyConfig,
        holidayDates: holidays,
      })
    ).toBe("NOT_EMPLOYED");
  });
});

describe("Attendance & Settings validation schemas", () => {
  it("validates bulk attendance entries and HH:mm time fields", () => {
    const good = bulkAttendanceSaveSchema.safeParse({
      attendanceDate: "2026-12-22",
      entries: [
        {
          employeeId: "emp1",
          status: "PRESENT",
          checkIn: "08:00",
          checkOut: "17:00",
          notes: "",
          expectedVersion: 0,
        },
      ],
    });
    expect(good.success).toBe(true);

    const badTime = bulkAttendanceSaveSchema.safeParse({
      attendanceDate: "2026-12-22",
      entries: [
        {
          employeeId: "emp1",
          status: "PRESENT",
          checkIn: "25:99",
        },
      ],
    });
    expect(badTime.success).toBe(false);
  });

  it("requires customSalaryDivisor when salaryDivisorMethod is CUSTOM", () => {
    const invalid = updateSettingsSchema.safeParse({
      companyName: "Test Co",
      salaryDivisorMethod: "CUSTOM",
      customSalaryDivisor: "",
      weeklyOffConfiguration: { mode: "FIXED_WEEKDAY", offWeekdays: [5] },
      enableHalfDay: true,
      halfDayAbsenceWeight: "0.50",
      publicHolidayPolicy: "PAID_NO_DEDUCTION",
      overtimeRoundingMinutes: 15,
      roundingMode: "HALF_UP",
      roundingStage: "LINE_ITEM",
      prorationPolicy: "BY_DIVISOR_DAYS",
      policyConfirmed: true,
    });
    expect(invalid.success).toBe(false);
  });
});

