import { prisma } from "@/lib/db/prisma";
import { getTodayInQatar } from "@/lib/dates/qatar";
import { ReportsClient } from "@/components/reports/reports-client";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const todayIso = getTodayInQatar();
  const [yStr, mStr] = todayIso.split("-");
  const employees = await prisma.employee.findMany({
    orderBy: { employeeCode: "asc" },
    select: { id: true, employeeCode: true, fullName: true, department: true },
  });

  return (
    <ReportsClient
      defaultYear={Number(yStr)}
      defaultMonth={Number(mStr)}
      todayIso={todayIso}
      employees={employees}
    />
  );
}
