/**
 * Protects CSV and XLSX exports against spreadsheet formula injection (CWE-1236).
 * Prefixes values starting with formula trigger characters with a single quote.
 */
export function sanitizeSpreadsheetCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (str.length === 0) return "";
  const firstChar = str[0];
  if (
    firstChar === "=" ||
    firstChar === "+" ||
    firstChar === "-" ||
    firstChar === "@" ||
    firstChar === "\t" ||
    firstChar === "\r"
  ) {
    return `'${str}`;
  }
  return str;
}

/**
 * Normalizes a header string from uploaded CSV/XLSX files for reliable matching.
 */
export function normalizeHeader(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/^\ufeff/, "")
    .replace(/[\s-]+/g, "_");
}

export const EMPLOYEE_IMPORT_HEADERS = [
  "employee_code",
  "full_name",
  "joining_date",
  "basic_monthly_salary",
  "phone",
  "email",
  "department",
  "designation",
  "overtime_method",
  "overtime_rate",
] as const;

export const REQUIRED_IMPORT_HEADERS = [
  "employee_code",
  "full_name",
  "joining_date",
  "basic_monthly_salary",
] as const;

