import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import JSZip from "jszip";
import { formatQAR } from "@/lib/utils";
import { formatMinutesLabel } from "@/lib/money/decimal";
import { getMonthLabel } from "@/lib/dates/qatar";
import type {
  PayrollItemView,
  PayrollPeriodView,
} from "@/services/payroll-period.service";

function loadBrandLogoPath(): string | null {
  try {
    const candidate = path.join(process.cwd(), "public", "logo.png");
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  } catch {
    // Ignore filesystem errors in restricted environments
  }
  return null;
}

function collectPdfBuffer(
  build: (doc: PDFKit.PDFDocument) => void
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 42, size: "A4" });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    build(doc);
    doc.end();
  });
}

function collectLandscapePdfBuffer(
  build: (doc: PDFKit.PDFDocument) => void
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 32, size: "A4", layout: "landscape" });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    build(doc);
    doc.end();
  });
}

export async function generatePayslipPdfBuffer(
  companyName: string,
  year: number,
  month: number,
  item: PayrollItemView,
  periodStatus: string
): Promise<Buffer> {
  const monthLabel = getMonthLabel(year, month);
  const generatedAt = new Date().toISOString().slice(0, 10);

  return collectPdfBuffer((doc) => {
    // Header (with prominent Refined Radiance gold crest if public/logo.png exists)
    const logoPath = loadBrandLogoPath();
    let headerTextX = 42;
    if (logoPath) {
      try {
        doc.image(logoPath, 42, 32, { fit: [72, 72], valign: "center" });
        headerTextX = 126;
      } catch {
        headerTextX = 42;
      }
    }
    doc
      .font("Helvetica-Bold")
      .fontSize(22)
      .fillColor("#101218")
      .text(companyName, headerTextX, 46);
    doc
      .font("Helvetica")
      .fontSize(10.5)
      .fillColor("#5a6578")
      .text(
        `Employee Payslip — ${monthLabel}  |  Status: ${periodStatus}`,
        headerTextX,
        74
      );
    doc.x = 42;
    doc.y = Math.max(doc.y, 112);

    doc
      .moveDown(0.5)
      .strokeColor("#cbd2dc")
      .lineWidth(1)
      .moveTo(42, doc.y)
      .lineTo(553, doc.y)
      .stroke();

    doc.moveDown(1);

    // Employee Info block
    const infoTop = doc.y;
    doc.font("Helvetica-Bold").fontSize(10).fillColor("#141923");
    doc.text("Employee Name:", 42, infoTop);
    doc.font("Helvetica").text(item.fullName, 145, infoTop);

    doc.font("Helvetica-Bold").text("Employee ID:", 330, infoTop);
    doc.font("Helvetica").text(item.employeeCode, 420, infoTop);

    doc.font("Helvetica-Bold").text("Department:", 42, infoTop + 18);
    doc.font("Helvetica").text(item.department || "—", 145, infoTop + 18);

    doc.font("Helvetica-Bold").text("Designation:", 330, infoTop + 18);
    doc.font("Helvetica").text(item.designation || "—", 420, infoTop + 18);

    doc.font("Helvetica-Bold").text("Pay Period:", 42, infoTop + 36);
    doc.font("Helvetica").text(monthLabel, 145, infoTop + 36);

    doc.font("Helvetica-Bold").text("Generated Date:", 330, infoTop + 36);
    doc.font("Helvetica").text(generatedAt, 420, infoTop + 36);

    doc.y = infoTop + 64;

    // Attendance Summary Box
    doc
      .roundedRect(42, doc.y, 511, 66, 4)
      .fillAndStroke("#f6f7f9", "#e2e6ec");
    const boxY = doc.y + 10;
    doc
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor("#244edb")
      .text("ATTENDANCE SUMMARY", 54, boxY);

    const colItems: Array<[string, string]> = [
      ["Present", String(item.presentDays)],
      ["Absent", String(item.absentDays)],
      ["Weekly OFF (Paid)", String(item.weeklyOffDays)],
      ["Paid Leave", String(item.paidLeaveDays)],
      ["Unpaid Leave", String(item.unpaidLeaveDays)],
      ["Holiday", String(item.publicHolidayDays)],
      ["Half Day", `${item.halfDayCount} (${item.halfDayEquivalent} eq.)`],
    ];
    let cx = 54;
    colItems.forEach(([label, val]) => {
      doc.font("Helvetica").fontSize(8).fillColor("#5a6578").text(label, cx, boxY + 18);
      doc.font("Helvetica-Bold").fontSize(10).fillColor("#141923").text(val, cx, boxY + 32);
      cx += 71;
    });

    doc.y = boxY + 72;

    // Earnings & Deductions Table
    doc
      .font("Helvetica-Bold")
      .fontSize(10)
      .fillColor("#244edb")
      .text("SALARY BREAKDOWN (QAR)", 42, doc.y);
    doc.moveDown(0.5);

    const drawLine = (label: string, value: string, bold = false) => {
      const y = doc.y;
      doc
        .font(bold ? "Helvetica-Bold" : "Helvetica")
        .fontSize(10)
        .fillColor("#141923")
        .text(label, 52, y);
      doc.text(value, 390, y, { width: 155, align: "right" });
      doc.y = y + 20;
      doc
        .strokeColor("#e2e6ec")
        .lineWidth(0.5)
        .moveTo(42, doc.y - 4)
        .lineTo(553, doc.y - 4)
        .stroke();
    };

    drawLine("Basic Monthly Salary", formatQAR(item.basicSalarySnapshot));
    if (item.prorationFactor !== "1.000000") {
      drawLine(
        `Prorated Basic (factor ${item.prorationFactor})`,
        formatQAR(item.calculationBreakdown.proratedBasicSalary)
      );
    }
    drawLine(
      "Salary Calculation Basis",
      `${item.divisorSnapshot} days`
    );
    drawLine("Daily Rate", formatQAR(item.dailyRateSnapshot));
    drawLine(
      `Absence / Unpaid Leave Deduction`,
      `- ${formatQAR(item.absenceDeduction)}`
    );
    drawLine(
      `Approved Overtime (${formatMinutesLabel(item.overtimeMinutes)} / ${item.overtimeMinutes} min)`,
      `+ ${formatQAR(item.overtimeAmount)}`
    );
    if (item.otherEarnings !== "0.00") {
      drawLine("Additional Earnings", `+ ${formatQAR(item.otherEarnings)}`);
    }
    if (item.otherDeductions !== "0.00") {
      drawLine("Other Deductions", `- ${formatQAR(item.otherDeductions)}`);
    }

    doc.moveDown(0.6);
    const netY = doc.y;
    doc.roundedRect(42, netY, 511, 36, 4).fill("#101218");
    doc
      .font("Helvetica-Bold")
      .fontSize(12)
      .fillColor("#ffffff")
      .text("NET SALARY PAYABLE", 56, netY + 11);
    doc.text(formatQAR(item.netSalary), 340, netY + 11, {
      width: 200,
      align: "right",
    });

    doc.y = netY + 54;

    // Formula steps
    doc
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor("#244edb")
      .text("CALCULATION EXPLANATION", 42, doc.y);
    doc.moveDown(0.4);
    doc.font("Helvetica").fontSize(8.5).fillColor("#5a6578");
    for (const step of item.calculationBreakdown.steps) {
      doc.text(`• ${step.label}: ${step.formula}  →  ${step.result}`, 48, doc.y, {
        width: 500,
      });
      doc.moveDown(0.2);
    }

    doc.moveDown(1.5);
    doc
      .fontSize(8)
      .fillColor("#7c8799")
      .text(
        "Issued by Refined Radiance. Figures reflect approved attendance and overtime records for the selected pay period.",
        42,
        doc.y,
        { width: 511, align: "center" }
      );
  });
}

export async function generatePayrollSummaryPdfBuffer(
  companyName: string,
  period: PayrollPeriodView
): Promise<Buffer> {
  const monthLabel = getMonthLabel(period.year, period.month);
  const generatedAt = new Date().toISOString().slice(0, 10);

  return collectLandscapePdfBuffer((doc) => {
    const logoPath = loadBrandLogoPath();
    let headerTextX = 32;
    if (logoPath) {
      try {
        doc.image(logoPath, 32, 22, { fit: [60, 60], valign: "center" });
        headerTextX = 102;
      } catch {
        headerTextX = 32;
      }
    }
    doc
      .font("Helvetica-Bold")
      .fontSize(19)
      .fillColor("#101218")
      .text(`${companyName} — Monthly Payroll Report`, headerTextX, 32);
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor("#5a6578")
      .text(
        `Period: ${monthLabel}  |  Status: ${period.status}  |  Employees: ${period.totals.employeeCount}  |  Generated: ${generatedAt}`,
        headerTextX,
        56
      );
    doc.x = 32;
    doc.y = Math.max(doc.y, 90);
    doc.moveDown(0.8);

    const cols = [
      { label: "ID", x: 32, w: 62 },
      { label: "Employee Name", x: 96, w: 145 },
      { label: "Basic (QAR)", x: 244, w: 72, align: "right" as const },
      { label: "Pres", x: 320, w: 36, align: "right" as const },
      { label: "Abs", x: 358, w: 34, align: "right" as const },
      { label: "OFF", x: 394, w: 34, align: "right" as const },
      { label: "Deduction", x: 432, w: 74, align: "right" as const },
      { label: "OT (min)", x: 510, w: 50, align: "right" as const },
      { label: "OT (QAR)", x: 564, w: 74, align: "right" as const },
      { label: "Net Salary (QAR)", x: 642, w: 100, align: "right" as const },
    ];

    const drawHeader = () => {
      const y = doc.y;
      doc.rect(32, y - 3, 778, 18).fill("#101218");
      doc.font("Helvetica-Bold").fontSize(8).fillColor("#ffffff");
      for (const col of cols) {
        doc.text(col.label, col.x + 2, y + 2, {
          width: col.w - 4,
          align: col.align ?? "left",
        });
      }
      doc.y = y + 19;
    };

    drawHeader();

    for (const item of period.items) {
      if (doc.y > 530) {
        doc.addPage();
        drawHeader();
      }
      const y = doc.y;
      doc.font("Helvetica").fontSize(8).fillColor("#141923");
      const vals = [
        item.employeeCode,
        item.fullName,
        item.basicSalarySnapshot,
        String(item.presentDays),
        String(item.absentDays),
        String(item.weeklyOffDays),
        item.absenceDeduction,
        String(item.overtimeMinutes),
        item.overtimeAmount,
        item.netSalary,
      ];
      cols.forEach((col, i) => {
        doc.text(vals[i] ?? "", col.x + 2, y, {
          width: col.w - 4,
          align: col.align ?? "left",
          ellipsis: true,
        });
      });
      doc.y = y + 15;
      doc
        .strokeColor("#e2e6ec")
        .lineWidth(0.5)
        .moveTo(32, doc.y - 3)
        .lineTo(810, doc.y - 3)
        .stroke();
    }

    // Totals row
    doc.moveDown(0.3);
    const ty = doc.y;
    doc.rect(32, ty - 2, 778, 20).fill("#eef2ff");
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#244edb");
    doc.text("TOTAL", 34, ty + 3);
    doc.text(period.totals.basicSalaryTotal, 244, ty + 3, {
      width: 70,
      align: "right",
    });
    doc.text(period.totals.absenceDeductionTotal, 432, ty + 3, {
      width: 72,
      align: "right",
    });
    doc.text(String(period.totals.overtimeMinutesTotal), 510, ty + 3, {
      width: 48,
      align: "right",
    });
    doc.text(period.totals.overtimeAmountTotal, 564, ty + 3, {
      width: 72,
      align: "right",
    });
    doc.text(formatQAR(period.totals.netSalaryTotal), 642, ty + 3, {
      width: 98,
      align: "right",
    });
  });
}

export async function generateBulkPayslipsZipBuffer(
  companyName: string,
  period: PayrollPeriodView
): Promise<Buffer> {
  const zip = new JSZip();
  const folderName = `payslips-${period.year}-${String(period.month).padStart(2, "0")}`;
  const folder = zip.folder(folderName);

  for (const item of period.items) {
    const pdf = await generatePayslipPdfBuffer(
      companyName,
      period.year,
      period.month,
      item,
      period.status
    );
    const safeCode = item.employeeCode.replace(/[^A-Za-z0-9._-]/g, "_");
    folder?.file(`${safeCode}-payslip.pdf`, pdf);
  }

  return zip.generateAsync({ type: "nodebuffer" });
}
