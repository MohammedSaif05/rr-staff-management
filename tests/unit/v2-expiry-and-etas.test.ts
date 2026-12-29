import { describe, expect, it } from "vitest";
import {
  computeAgeYears,
  daysUntilDate,
  formatTenure,
} from "@/lib/dates/age-tenure";
import { parseFlexibleDate } from "@/services/employee-excel.service";
import { previewSupplierDailyRate } from "@/services/supplier.service";

describe("v2 Date, Expiry & Onboarding Helpers", () => {
  it("computes age accurately around birthdays", () => {
    expect(computeAgeYears("1995-05-15", "2026-05-14")).toBe(30);
    expect(computeAgeYears("1995-05-15", "2026-05-15")).toBe(31);
    expect(computeAgeYears(null, "2026-05-15")).toBeNull();
  });

  it("formats tenure neatly", () => {
    expect(formatTenure("2024-01-15", "2026-05-15")).toBe("2y 4m");
    expect(formatTenure("2026-01-01", "2026-05-15")).toBe("4m");
    expect(formatTenure("2026-05-10", "2026-05-15")).toBe("< 1m");
    expect(formatTenure("2027-01-01", "2026-05-15")).toBe("Upcoming");
  });

  it("computes expiry days remaining for alert tiers", () => {
    expect(daysUntilDate("2026-12-20", "2026-12-29")).toBe(-9); // EXPIRED
    expect(daysUntilDate("2027-01-04", "2026-12-29")).toBe(6); // CRITICAL <= 7
    expect(daysUntilDate("2027-01-20", "2026-12-29")).toBe(22); // EXPIRING_SOON <= 30
    expect(daysUntilDate("2027-03-01", "2026-12-29")).toBe(62); // valid
  });

  it("parses mixed Excel date formats from real employee spreadsheets", () => {
    expect(parseFlexibleDate("2026-05-14")).toBe("2026-05-14");
    expect(parseFlexibleDate("14-05-2026")).toBe("2026-05-14");
    expect(parseFlexibleDate("14/05/2026")).toBe("2026-05-14");
    expect(parseFlexibleDate("14-May-26")).toBe("2026-05-14");
    expect(parseFlexibleDate(new Date(Date.UTC(2026, 4, 14)))).toBe("2026-05-14");
    expect(parseFlexibleDate("N/A")).toBeNull();
    expect(parseFlexibleDate("")).toBeNull();
  });

  it("previews supplier daily rate correctly for both models", () => {
    expect(
      previewSupplierDailyRate({
        salaryModel: "SPLIT_BASIC_OT",
        defaultMonthlyPackage: "1400.00",
        defaultBasicPool: "1000.00",
        defaultDailyRate: null,
        divisorDays: 30,
      })
    ).toBe("33.3333");
    expect(
      previewSupplierDailyRate({
        salaryModel: "ALL_IN_DAILY",
        defaultMonthlyPackage: "1200.00",
        defaultBasicPool: null,
        defaultDailyRate: null,
        divisorDays: 30,
      })
    ).toBe("40.0000");
    expect(
      previewSupplierDailyRate({
        salaryModel: "ALL_IN_DAILY",
        defaultMonthlyPackage: "1300.00",
        defaultBasicPool: null,
        defaultDailyRate: "43.33",
        divisorDays: 30,
      })
    ).toBe("43.3300");
  });
});
