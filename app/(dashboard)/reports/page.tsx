import { requireAdminPage } from "@/lib/permissions/require-admin";
import { getTodayInQatar, parseCalendarDate } from "@/lib/dates/qatar";
import { prisma } from "@/lib/db/prisma";
import { ReportsClient } from "@/components/reports/reports-client";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  await requireAdminPage();
  const today = parseCalendarDate(getTodayInQatar());
  const suppliers = await prisma.supplier.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  return (
    <ReportsClient
      defaultYear={today.getUTCFullYear()}
      defaultMonth={today.getUTCMonth() + 1}
      suppliers={suppliers}
    />
  );
}
