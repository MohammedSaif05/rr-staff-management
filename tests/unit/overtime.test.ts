import { describe, expect, it } from "vitest";
import {
  calculateFixedHourlyOvertime,
  formatMinutesLabel,
  roundMinutesToIncrement,
} from "@/lib/money/decimal";
import { createOvertimeSchema } from "@/lib/validation/overtime";

describe("Overtime integer-minute & Decimal calculations", () => {
  it("calculates exact fixed-hourly overtime without float drift", () => {
    const res = calculateFixedHourlyOvertime({
      durationMinutes: 630, // 10h 30m
      fixedHourlyRate: "15.00",
      roundingIncrementMinutes: 1,
      roundingMode: "HALF_UP",
    });
    expect(res.roundedMinutes).toBe(630);
    expect(res.amount.toFixed(2)).toBe("157.50");
  });

  it("handles tricky repeating decimals (e.g. 20 min @ QAR 10/hr)", () => {
    const res = calculateFixedHourlyOvertime({
      durationMinutes: 20,
      fixedHourlyRate: "10.00",
      roundingIncrementMinutes: 1,
      roundingMode: "HALF_UP",
    });
    expect(res.amount.toFixed(2)).toBe("3.33");
  });

  it("rounds minutes to configured increments", () => {
    expect(roundMinutesToIncrement(67, 15)).toBe(60);
    expect(roundMinutesToIncrement(68, 15)).toBe(75);
    expect(roundMinutesToIncrement(46, 30)).toBe(60);
    expect(roundMinutesToIncrement(44, 30)).toBe(30);
    expect(roundMinutesToIncrement(67, 1)).toBe(67);
  });

  it("supports different overtime rates per employee accurately", () => {
    const workerA = calculateFixedHourlyOvertime({
      durationMinutes: 90,
      fixedHourlyRate: "12.50",
      roundingIncrementMinutes: 1,
      roundingMode: "HALF_UP",
    });
    const workerB = calculateFixedHourlyOvertime({
      durationMinutes: 90,
      fixedHourlyRate: "22.75",
      roundingIncrementMinutes: 1,
      roundingMode: "HALF_UP",
    });
    expect(workerA.amount.toFixed(2)).toBe("18.75");
    expect(workerB.amount.toFixed(2)).toBe("34.13");
  });

  it("formats minutes clearly", () => {
    expect(formatMinutesLabel(45)).toBe("45m");
    expect(formatMinutesLabel(120)).toBe("2h");
    expect(formatMinutesLabel(150)).toBe("2h 30m");
  });

  it("rejects fractional or negative overtime minutes via Zod", () => {
    expect(
      createOvertimeSchema.safeParse({
        employeeId: "emp1",
        overtimeDate: "2026-12-22",
        durationMinutes: 1.5,
      }).success
    ).toBe(false);

    expect(
      createOvertimeSchema.safeParse({
        employeeId: "emp1",
        overtimeDate: "2026-12-22",
        durationMinutes: 0,
      }).success
    ).toBe(false);
  });
});

