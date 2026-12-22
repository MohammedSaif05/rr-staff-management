import Decimal from "decimal.js";
import type { RoundingMode } from "@/generated/prisma/client";

export function toDecimalRoundingMode(mode: RoundingMode): Decimal.Rounding {
  switch (mode) {
    case "HALF_UP":
      return Decimal.ROUND_HALF_UP;
    case "HALF_EVEN":
      return Decimal.ROUND_HALF_EVEN;
    case "DOWN":
      return Decimal.ROUND_DOWN;
    case "UP":
      return Decimal.ROUND_UP;
    default:
      return Decimal.ROUND_HALF_UP;
  }
}

/**
 * Rounds an integer duration in minutes to the nearest configured increment
 * (e.g., 1 = exact, 15 = nearest 15 minutes, 30 = nearest half hour).
 */
export function roundMinutesToIncrement(
  minutes: number,
  increment: number
): number {
  if (!Number.isInteger(minutes) || minutes <= 0) {
    throw new Error("Duration minutes must be a positive integer");
  }
  const inc = Math.max(1, Math.floor(increment));
  if (inc === 1) return minutes;
  return Math.round(minutes / inc) * inc;
}

/**
 * Rounds a Decimal monetary amount to 2 decimal places (QAR dirhams).
 */
export function roundMoney(
  value: Decimal,
  mode: RoundingMode = "HALF_UP"
): Decimal {
  return value.toDecimalPlaces(2, toDecimalRoundingMode(mode));
}

/**
 * Computes fixed-hourly overtime pay strictly using Decimal arithmetic:
 * amount = (roundedMinutes / 60) * fixedHourlyRate
 */
export function calculateFixedHourlyOvertime(params: {
  durationMinutes: number;
  fixedHourlyRate: string;
  roundingIncrementMinutes: number;
  roundingMode: RoundingMode;
}): {
  rawMinutes: number;
  roundedMinutes: number;
  unroundedAmount: Decimal;
  amount: Decimal;
} {
  const roundedMinutes = roundMinutesToIncrement(
    params.durationMinutes,
    params.roundingIncrementMinutes
  );
  const rate = new Decimal(params.fixedHourlyRate);
  if (rate.isNegative() || !rate.isFinite()) {
    throw new Error("Overtime hourly rate must be a finite non-negative amount");
  }
  const hours = new Decimal(roundedMinutes).div(60);
  const unroundedAmount = hours.mul(rate);
  const amount = roundMoney(unroundedAmount, params.roundingMode);
  return {
    rawMinutes: params.durationMinutes,
    roundedMinutes,
    unroundedAmount,
    amount,
  };
}

export function formatMinutesLabel(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

