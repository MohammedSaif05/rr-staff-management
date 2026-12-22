import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatQAR(value: string | number | { toString(): string }): string {
  const raw = typeof value === "string" ? value : value.toString();
  const negative = raw.startsWith("-");
  const clean = negative ? raw.slice(1) : raw;
  const [intPart = "0", decPart = ""] = clean.split(".");
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const paddedDec = (decPart + "00").slice(0, 2);
  return `${negative ? "-" : ""}QAR ${formattedInt}.${paddedDec}`;
}

