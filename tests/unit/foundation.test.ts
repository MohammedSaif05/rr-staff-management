import { describe, expect, it } from "vitest";
import { formatCalendarDate, parseCalendarDate } from "@/lib/dates/qatar";
import { formatQAR } from "@/lib/utils";
import { hashPassword, verifyPassword } from "@/lib/auth/password";

describe("Phase 1 foundation utilities", () => {
  it("round-trips YYYY-MM-DD calendar dates without timezone shift", () => {
    const parsed = parseCalendarDate("2026-12-22");
    expect(parsed.toISOString()).toBe("2026-12-22T00:00:00.000Z");
    expect(formatCalendarDate(parsed)).toBe("2026-12-22");
  });

  it("rejects invalid calendar dates", () => {
    expect(() => parseCalendarDate("2026-02-30")).toThrow(/Invalid calendar date/);
    expect(() => parseCalendarDate("22-12-2026")).toThrow(/Invalid calendar date format/);
  });

  it("formats QAR currency strings accurately without float conversion", () => {
    expect(formatQAR("3000")).toBe("QAR 3,000.00");
    expect(formatQAR("2957.5")).toBe("QAR 2,957.50");
    expect(formatQAR("-1234567.89")).toBe("-QAR 1,234,567.89");
    expect(formatQAR("0")).toBe("QAR 0.00");
  });

  it("hashes and verifies passwords with Argon2id", async () => {
    const hashed = await hashPassword("StrongTestPass!2026");
    expect(hashed).toContain("$argon2id$");
    expect(hashed).not.toContain("StrongTestPass!2026");
    expect(await verifyPassword(hashed, "StrongTestPass!2026")).toBe(true);
    expect(await verifyPassword(hashed, "WrongPassword")).toBe(false);
  });
});

