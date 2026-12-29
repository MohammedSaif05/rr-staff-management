import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import Decimal from "decimal.js";
import { getPayrollViewV2 } from "@/services/payroll-v2.service";
import { getDocumentExpiryAlerts } from "@/services/expiry-notification.service";
import { getEtasSummaries } from "@/services/etas.service";
import { sanitizeSpreadsheetCell } from "@/lib/exports/spreadsheet";
import { prisma } from "@/lib/db/prisma";
import { getMonthLabel } from "@/lib/dates/qatar";
import { ServiceError } from "@/services/supplier.service";
import type { PayCalculationStep } from "@/services/payroll-engine.service";

function getLogoBuffer(): Buffer | null {
  try {
    const p = path.join(process.cwd(), "public", "logo.png");
    if (fs.existsSync(p)) return fs.readFileSync(p);
    return null;
  } catch {
    return null;
  }
}

function safeSheetName(raw: string, used: Set<string>): string {
  const base = raw.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 28) || "Supplier";
  let name = base;
  let i = 2;
  while (used.has(name.toLowerCase())) {
    name = `${base.slice(0, 25)} ${i++}`;
  }
  used.add(name.toLowerCase());
  return name;
}

/**
 * Multi-tab Excel workbook mirroring the company's monthly supplier salary sheets.
 * Tab 1: Summary across all suppliers
 * Tabs 2+: One sheet per supplier
 */
export async function buildPayrollWorkbookXlsx(
  year: number,
  month: number,
  supplierId?: string
): Promise<Buffer> {
  const view = await getPayrollViewV2(year, month, supplierId);
  if (!view.period || view.items.length === 0) {
    throw new ServiceError(`No payroll data calculated for ${view.monthLabel}.`, 404);
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = "Refined Radiance";
  const usedNames = new Set<string>(["summary"]);

  // Summary Tab
  const sumWs = wb.addWorksheet("Summary");
  sumWs.mergeCells("A1:J1");
  const title = sumWs.getCell("A1");
  title.value = `REFINED RADIANCE — MONTHLY PAYROLL SUMMARY (${view.monthLabel.toUpperCase()})`;
  title.font = { bold: true, size: 12, color: { argb: "FFFFFFFF" } };
  title.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF101218" } };
  title.alignment = { horizontal: "center", vertical: "middle" };
  sumWs.getRow(1).height = 26;

  sumWs.getRow(3).values = [
    "Supplier",
    "Salary Model",
    "Workers",
    "Total Hours",
    "Basic Salary (QAR)",
    "OT Salary (QAR)",
    "Addition (QAR)",
    "Deduction (QAR)",
    "Refreshment (QAR)",
    "Final Salary (QAR)",
  ];
  const sHdr = sumWs.getRow(3);
  sHdr.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
  sHdr.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF244EDB" } };
  sHdr.alignment = { horizontal: "center", vertical: "middle" };

  sumWs.columns = [
    { width: 24 },
    { width: 18 },
    { width: 10 },
    { width: 13 },
    { width: 18 },
    { width: 16 },
    { width: 15 },
    { width: 15 },
    { width: 16 },
    { width: 18 },
  ];

  const groupsToExport = supplierId
    ? view.supplierSummaries.filter((g) => g.supplierId === supplierId)
    : view.supplierSummaries;

  for (const g of groupsToExport) {
    const r = sumWs.addRow([
      sanitizeSpreadsheetCell(g.supplierName),
      g.salaryModel === "SPLIT_BASIC_OT" ? "Split Basic + OT" : "All-In Daily",
      g.workerCount,
      Number(g.totalHours),
      Number(g.basicSalary),
      Number(g.otSalary),
      Number(g.addition),
      Number(g.deduction),
      Number(g.refreshment),
      Number(g.finalSalaryRounded),
    ]);
    for (let c = 4; c <= 10; c++) r.getCell(c).numFmt = "#,##0.00";
  }

  const gtRow = sumWs.addRow([
    "GRAND TOTAL",
    "",
    Number(view.totals.workerCount),
    Number(view.totals.totalHours),
    Number(view.totals.basicSalary),
    Number(view.totals.otSalary),
    Number(view.totals.addition),
    Number(view.totals.deduction),
    Number(view.totals.refreshment),
    Number(view.totals.finalSalaryRounded),
  ]);
  gtRow.font = { bold: true };
  gtRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
  for (let c = 4; c <= 10; c++) gtRow.getCell(c).numFmt = "#,##0.00";

  // One sheet per Supplier
  for (const g of groupsToExport) {
    const ws = wb.addWorksheet(safeSheetName(g.supplierName, usedNames));
    const isSplit = g.salaryModel === "SPLIT_BASIC_OT";
    const supItems = view.items.filter((it) => it.supplierId === g.supplierId);

    const headers = isSplit
      ? [
          "T-Card",
          "Name",
          "Total Hrs",
          "Present",
          "OFF",
          "Absent",
          "No Duty",
          "Total Days",
          "Daily Rate",
          "Basic Salary",
          "OT Hrs",
          "OT Rate",
          "OT Salary",
          "Addition",
          "Total Salary",
          "Deduction",
          "Refreshment",
          "Exact Final",
          "Final Salary",
        ]
      : [
          "T-Card",
          "Name",
          "Total Hrs",
          "Present",
          "OFF",
          "Absent",
          "No Duty",
          "Total Days",
          "Daily Rate",
          "Basic Salary",
          "Addition",
          "Total Salary",
          "Deduction",
          "Refreshment",
          "Exact Final",
          "Final Salary",
        ];

    ws.mergeCells(1, 1, 1, headers.length);
    const tc = ws.getCell(1, 1);
    tc.value = `${g.supplierName.toUpperCase()} — ${view.monthLabel.toUpperCase()} (${isSplit ? "SPLIT BASIC + OT" : "ALL-IN DAILY"})`;
    tc.font = { bold: true, size: 11, color: { argb: "FFFFFFFF" } };
    tc.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF101218" } };
    tc.alignment = { horizontal: "center", vertical: "middle" };
    ws.getRow(1).height = 24;

    const hr = ws.getRow(2);
    hr.values = headers;
    hr.font = { bold: true, size: 9, color: { argb: "FFFFFFFF" } };
    hr.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF244EDB" } };
    hr.alignment = { horizontal: "center", vertical: "middle" };

    ws.getColumn(1).width = 12;
    ws.getColumn(2).width = 28;
    for (let c = 3; c <= headers.length; c++) ws.getColumn(c).width = 13;

    for (const it of supItems) {
      const vals = isSplit
        ? [
            sanitizeSpreadsheetCell(it.tCardNo),
            sanitizeSpreadsheetCell(it.fullName),
            Number(it.totalHours),
            Number(it.presentDays),
            Number(it.offDays),
            it.absentDays,
            it.noDutyDays,
            Number(it.totalDays),
            Number(it.dailyRate),
            Number(it.basicSalary),
            Number(it.otHours),
            Number(it.otHourlyRate ?? "0"),
            Number(it.otSalary),
            Number(it.addition),
            Number(it.totalSalary),
            Number(it.deduction),
            Number(it.refreshment),
            Number(it.exactFinalSalary),
            Number(it.finalSalaryRounded),
          ]
        : [
            sanitizeSpreadsheetCell(it.tCardNo),
            sanitizeSpreadsheetCell(it.fullName),
            Number(it.totalHours),
            Number(it.presentDays),
            Number(it.offDays),
            it.absentDays,
            it.noDutyDays,
            Number(it.totalDays),
            Number(it.dailyRate),
            Number(it.basicSalary),
            Number(it.addition),
            Number(it.totalSalary),
            Number(it.deduction),
            Number(it.refreshment),
            Number(it.exactFinalSalary),
            Number(it.finalSalaryRounded),
          ];
      const row = ws.addRow(vals);
      row.font = { size: 9 };
      row.getCell(4).numFmt = "0.00";
      row.getCell(8).numFmt = "0.00";
      row.getCell(9).numFmt = "0.0000";
      for (let c = 10; c <= headers.length; c++) {
        row.getCell(c).numFmt = "#,##0.00";
      }
      row.getCell(headers.length).font = { bold: true, size: 9 };
    }

    const totalRow = ws.addRow(
      isSplit
        ? [
            "TOTAL",
            `${supItems.length} workers`,
            Number(g.totalHours),
            "",
            "",
            "",
            "",
            "",
            "",
            Number(g.basicSalary),
            "",
            "",
            Number(g.otSalary),
            Number(g.addition),
            Number(g.totalSalary),
            Number(g.deduction),
            Number(g.refreshment),
            Number(g.exactFinalSalary),
            Number(g.finalSalaryRounded),
          ]
        : [
            "TOTAL",
            `${supItems.length} workers`,
            Number(g.totalHours),
            "",
            "",
            "",
            "",
            "",
            "",
            Number(g.basicSalary),
            Number(g.addition),
            Number(g.totalSalary),
            Number(g.deduction),
            Number(g.refreshment),
            Number(g.exactFinalSalary),
            Number(g.finalSalaryRounded),
          ]
    );
    totalRow.font = { bold: true, size: 9 };
    totalRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
    for (let c = 10; c <= headers.length; c++) {
      totalRow.getCell(c).numFmt = "#,##0.00";
    }

    ws.views = [{ state: "frozen", xSplit: 2, ySplit: 2 }];
  }

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

/**
 * Individual Employee Payslip PDF with Refined Radiance branding.
 */
export async function buildEmployeePayslipPdf(
  payrollPeriodId: string,
  employeeId: string
): Promise<{ fileName: string; buffer: Buffer }> {
  const item = await prisma.payrollItem.findUnique({
    where: {
      payrollPeriodId_employeeId: { payrollPeriodId, employeeId },
    },
    include: {
      payrollPeriod: true,
      employee: { select: { department: true, position: true, rrcIdNo: true } },
    },
  });
  if (!item) throw new ServiceError("Payslip not found for this worker.", 404);

  const monthLabel = getMonthLabel(item.payrollPeriod.year, item.payrollPeriod.month);
  const logo = getLogoBuffer();

  const buffer = await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 42 });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    // Obsidian header bar
    doc.rect(0, 0, doc.page.width, 96).fill("#101218");
    if (logo) {
      try {
        doc.image(logo, 42, 16, { fit: [64, 64] });
      } catch {
        // Skip logo if unreadable
      }
    }
    doc
      .fillColor("#FFFFFF")
      .fontSize(20)
      .font("Helvetica-Bold")
      .text("Refined Radiance", 118, 28);
    doc
      .fillColor("#D4AF37")
      .fontSize(9)
      .font("Helvetica")
      .text("CLEANING  ·  QATAR", 118, 52);
    doc
      .fillColor("#CBD5E1")
      .fontSize(11)
      .text(`SALARY SLIP — ${monthLabel.toUpperCase()}`, 320, 38, {
        align: "right",
        width: doc.page.width - 362,
      });

    doc.y = 118;

    // Worker details grid
    doc.fillColor("#0F172A").fontSize(11).font("Helvetica-Bold").text("Employee Details", 42, 118);
    doc.moveTo(42, 134).lineTo(doc.page.width - 42, 134).strokeColor("#E2E8F0").stroke();

    const leftMeta: Array<[string, string]> = [
      ["Employee Name", item.employeeNameSnapshot],
      ["T-Card / Staff ID", item.tCardSnapshot],
      ["RRC ID", item.employee.rrcIdNo ?? "—"],
      ["Department", item.employee.department ?? "—"],
    ];
    const rightMeta: Array<[string, string]> = [
      ["Supplier", item.supplierNameSnapshot],
      ["Position", item.employee.position],
      [
        "Pay Structure",
        item.salaryModelSnapshot === "SPLIT_BASIC_OT"
          ? "Basic + Overtime"
          : "All-In Daily Rate",
      ],
      ["Pay Month", monthLabel],
    ];

    let y = 146;
    for (let i = 0; i < leftMeta.length; i++) {
      const lm = leftMeta[i]!;
      const rm = rightMeta[i]!;
      doc.font("Helvetica").fontSize(9).fillColor("#64748B").text(lm[0], 42, y);
      doc.font("Helvetica-Bold").fontSize(9.5).fillColor("#0F172A").text(lm[1], 145, y);
      doc.font("Helvetica").fontSize(9).fillColor("#64748B").text(rm[0], 315, y);
      doc.font("Helvetica-Bold").fontSize(9.5).fillColor("#0F172A").text(rm[1], 410, y);
      y += 20;
    }

    // Attendance summary strip
    y += 10;
    doc.rect(42, y, doc.page.width - 84, 52).fill("#F5F6F8");
    const stats: Array<[string, string]> = [
      ["Total Hours", `${item.totalHours.toFixed(2)} h`],
      ["Present Days", item.presentDays.toFixed(2)],
      ["Paid OFF", item.offDays.toFixed(2)],
      ["Absent", String(item.absentDays)],
      ["No Duty", String(item.noDutyDays)],
      ["Paid Days", item.totalDays.toFixed(2)],
    ];
    const colW = (doc.page.width - 84) / stats.length;
    stats.forEach(([lbl, val], idx) => {
      const sx = 42 + idx * colW;
      doc.font("Helvetica").fontSize(8).fillColor("#64748B").text(lbl, sx, y + 12, { width: colW, align: "center" });
      doc.font("Helvetica-Bold").fontSize(11).fillColor("#0F172A").text(val, sx, y + 26, { width: colW, align: "center" });
    });

    // Earnings & Deductions Table
    y += 74;
    doc.font("Helvetica-Bold").fontSize(11).fillColor("#0F172A").text("Salary Breakdown (QAR)", 42, y);
    y += 20;
    doc.rect(42, y, doc.page.width - 84, 24).fill("#101218");
    doc.font("Helvetica-Bold").fontSize(9).fillColor("#FFFFFF").text("Description", 52, y + 7);
    doc.text("Amount (QAR)", 360, y + 7, { width: 180, align: "right" });
    y += 24;

    const lineRows: Array<[string, string, boolean?]> = [
      [
        item.salaryModelSnapshot === "SPLIT_BASIC_OT" ? "Basic Salary" : "Base Earnings",
        item.basicSalary.toFixed(2),
      ],
    ];
    if (item.salaryModelSnapshot === "SPLIT_BASIC_OT") {
      lineRows.push([
        `Overtime Salary (${item.otHoursSnapshot.toFixed(2)} hrs)`,
        item.otSalary.toFixed(2),
      ]);
    }
    if (new Decimal(item.addition.toString()).gt(0)) {
      lineRows.push(["Addition / Bonus", item.addition.toFixed(2)]);
    }
    lineRows.push(["Total Earnings", item.totalSalary.toFixed(2), true]);
    if (new Decimal(item.deduction.toString()).gt(0)) {
      lineRows.push(["Deduction", `− ${item.deduction.toFixed(2)}`]);
    }
    if (new Decimal(item.refreshment.toString()).gt(0)) {
      lineRows.push(["Refreshment", `− ${item.refreshment.toFixed(2)}`]);
    }

    for (const [lbl, val, isBold] of lineRows) {
      doc.rect(42, y, doc.page.width - 84, 22).fill(isBold ? "#F1F5F9" : "#FFFFFF");
      doc.moveTo(42, y + 22).lineTo(doc.page.width - 42, y + 22).strokeColor("#E2E8F0").stroke();
      doc
        .font(isBold ? "Helvetica-Bold" : "Helvetica")
        .fontSize(9.5)
        .fillColor("#0F172A")
        .text(lbl, 52, y + 6);
      doc.text(val, 360, y + 6, { width: 180, align: "right" });
      y += 22;
    }

    // Net Payable Box
    y += 16;
    doc.rect(42, y, doc.page.width - 84, 54).fill("#244EDB");
    doc.font("Helvetica").fontSize(9).fillColor("#DBEAFE").text("NET PAYABLE SALARY", 56, y + 12);
    doc
      .font("Helvetica-Bold")
      .fontSize(18)
      .fillColor("#FFFFFF")
      .text(`QAR ${Number(item.finalSalaryRounded.toString()).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 56, y + 26);
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#DBEAFE")
      .text(`Exact amount: QAR ${item.exactFinalSalary.toFixed(2)}`, 340, y + 30, {
        width: 200,
        align: "right",
      });

    // Calculation notes
    const steps = (Array.isArray(item.calculationBreakdown)
      ? item.calculationBreakdown
      : []) as unknown as PayCalculationStep[];
    if (steps.length > 0) {
      y += 74;
      doc.font("Helvetica-Bold").fontSize(9.5).fillColor("#334155").text("Calculation Notes", 42, y);
      y += 16;
      for (const st of steps) {
        doc.font("Helvetica").fontSize(8.5).fillColor("#475569").text(`• ${st.label}: ${st.formula} = ${st.result}`, 48, y);
        y += 13;
      }
    }

    // Footer signatures
    const sigY = Math.max(y + 44, doc.page.height - 110);
    doc.moveTo(42, sigY).lineTo(200, sigY).strokeColor("#94A3B8").stroke();
    doc.font("Helvetica").fontSize(8.5).fillColor("#64748B").text("Prepared by (Refined Radiance)", 42, sigY + 6);
    doc.moveTo(doc.page.width - 200, sigY).lineTo(doc.page.width - 42, sigY).strokeColor("#94A3B8").stroke();
    doc.text("Employee Signature", doc.page.width - 200, sigY + 6, { width: 158, align: "right" });

    doc.end();
  });

  const safeCard = item.tCardSnapshot.replace(/[^A-Za-z0-9_-]/g, "_");
  return {
    fileName: `Payslip_${safeCard}_${item.payrollPeriod.year}_${String(item.payrollPeriod.month).padStart(2, "0")}.pdf`,
    buffer,
  };
}

/**
 * Consolidated Monthly Payroll Summary PDF.
 */
export async function buildPayrollSummaryPdf(
  year: number,
  month: number,
  supplierId?: string
): Promise<Buffer> {
  const view = await getPayrollViewV2(year, month, supplierId);
  if (!view.period || view.items.length === 0) {
    throw new ServiceError(`No payroll data calculated for ${view.monthLabel}.`, 404);
  }
  const logo = getLogoBuffer();

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 36 });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.rect(0, 0, doc.page.width, 64).fill("#101218");
    if (logo) {
      try { doc.image(logo, 36, 10, { fit: [44, 44] }); } catch { /* ignore */ }
    }
    doc.font("Helvetica-Bold").fontSize(15).fillColor("#FFFFFF").text("Refined Radiance — Monthly Payroll Register", 92, 18);
    doc.font("Helvetica").fontSize(9).fillColor("#D4AF37").text(`${view.monthLabel}  ·  ${view.totals.workerCount} Workers  ·  Total QAR ${Number(view.totals.finalSalaryRounded).toLocaleString("en-US", { minimumFractionDigits: 2 })}`, 92, 38);

    const cols: Array<{ label: string; x: number; w: number; align?: "left" | "right" }> = [
      { label: "T-Card", x: 36, w: 60 },
      { label: "Name", x: 96, w: 165 },
      { label: "Supplier", x: 261, w: 92 },
      { label: "Hrs", x: 353, w: 48, align: "right" },
      { label: "Days", x: 401, w: 45, align: "right" },
      { label: "Basic", x: 446, w: 65, align: "right" },
      { label: "OT", x: 511, w: 58, align: "right" },
      { label: "Add", x: 569, w: 52, align: "right" },
      { label: "Ded", x: 621, w: 52, align: "right" },
      { label: "Refr.", x: 673, w: 52, align: "right" },
      { label: "Final (QAR)", x: 725, w: 80, align: "right" },
    ];

    const drawHeader = (y: number) => {
      doc.rect(36, y, doc.page.width - 72, 20).fill("#244EDB");
      doc.font("Helvetica-Bold").fontSize(8).fillColor("#FFFFFF");
      for (const c of cols) {
        doc.text(c.label, c.x + 2, y + 6, { width: c.w - 4, align: c.align ?? "left" });
      }
      return y + 20;
    };

    let y = drawHeader(80);
    doc.font("Helvetica").fontSize(7.5).fillColor("#0F172A");

    view.items.forEach((it, idx) => {
      if (y > doc.page.height - 56) {
        doc.addPage();
        y = drawHeader(36);
        doc.font("Helvetica").fontSize(7.5).fillColor("#0F172A");
      }
      if (idx % 2 === 1) doc.rect(36, y, doc.page.width - 72, 16).fill("#F8FAFC");
      doc.fillColor("#0F172A");
      const vals = [
        it.tCardNo,
        it.fullName.slice(0, 28),
        it.supplierName.slice(0, 16),
        it.totalHours,
        Number(it.totalDays).toFixed(2),
        it.basicSalary,
        it.otSalary,
        it.addition,
        it.deduction,
        it.refreshment,
        it.finalSalaryRounded,
      ];
      cols.forEach((c, ci) => {
        doc.text(vals[ci] ?? "", c.x + 2, y + 4, { width: c.w - 4, align: c.align ?? "left" });
      });
      y += 16;
    });

    // Grand total row
    doc.rect(36, y + 2, doc.page.width - 72, 20).fill("#101218");
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#FFFFFF");
    doc.text("GRAND TOTAL", 40, y + 8);
    doc.text(view.totals.basicSalary, 448, y + 8, { width: 61, align: "right" });
    doc.text(view.totals.otSalary, 513, y + 8, { width: 54, align: "right" });
    doc.text(view.totals.addition, 571, y + 8, { width: 48, align: "right" });
    doc.text(view.totals.deduction, 623, y + 8, { width: 48, align: "right" });
    doc.text(view.totals.refreshment, 675, y + 8, { width: 48, align: "right" });
    doc.text(view.totals.finalSalaryRounded, 727, y + 8, { width: 76, align: "right" });

    doc.end();
  });
}

export async function buildExpiryReportXlsx(): Promise<Buffer> {
  const data = await getDocumentExpiryAlerts();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Document Expiries");
  ws.columns = [
    { header: "Urgency", width: 15 },
    { header: "T-Card No", width: 14 },
    { header: "Employee Name", width: 28 },
    { header: "Supplier", width: 20 },
    { header: "Department", width: 18 },
    { header: "Document", width: 14 },
    { header: "Document No", width: 18 },
    { header: "Expiry Date", width: 14 },
    { header: "Days Left", width: 12 },
    { header: "Status", width: 14 },
  ];
  const hdr = ws.getRow(1);
  hdr.font = { bold: true, color: { argb: "FFFFFFFF" } };
  hdr.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF101218" } };

  for (const it of data.items) {
    ws.addRow([
      it.severity.replace("_", " "),
      sanitizeSpreadsheetCell(it.tCardNo),
      sanitizeSpreadsheetCell(it.fullName),
      sanitizeSpreadsheetCell(it.supplierName),
      sanitizeSpreadsheetCell(it.department ?? ""),
      it.docType,
      sanitizeSpreadsheetCell(it.documentNumber ?? ""),
      it.expiryDate,
      it.daysRemaining,
      it.acknowledged ? "Acknowledged" : "Pending",
    ]);
  }
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

export async function buildEtasReconciliationXlsx(
  year: number,
  month: number,
  supplierId?: string
): Promise<Buffer> {
  const data = await getEtasSummaries({ year, month, supplierId });
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("ETAS Reconciliation");
  ws.columns = [
    { header: "T-Card", width: 12 },
    { header: "Name", width: 28 },
    { header: "Supplier", width: 18 },
    { header: "Total Hours", width: 13 },
    { header: "Present Days", width: 13 },
    { header: "Roster OFF", width: 12 },
    { header: "Confirmed OFF", width: 14 },
    { header: "Absent", width: 10 },
    { header: "No Duty", width: 10 },
    { header: "Partial Shifts", width: 14 },
    { header: "Notes", width: 42 },
  ];
  const hdr = ws.getRow(1);
  hdr.font = { bold: true, color: { argb: "FFFFFFFF" } };
  hdr.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF101218" } };

  for (const s of data.summaries) {
    ws.addRow([
      sanitizeSpreadsheetCell(s.tCardNo),
      sanitizeSpreadsheetCell(s.fullName),
      sanitizeSpreadsheetCell(s.supplierName),
      Number(s.totalHours),
      Number(s.presentDays),
      s.rosterOffDays,
      Number(s.confirmedOffDays),
      s.rosterAbsentDays,
      s.rosterNoDutyDays,
      s.partialShiftCount,
      sanitizeSpreadsheetCell(s.mismatchFlags.join("; ")),
    ]);
  }
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}
