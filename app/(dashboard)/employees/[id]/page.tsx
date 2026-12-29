import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/permissions/require-admin";
import { getTodayInQatar } from "@/lib/dates/qatar";
import { getEmployeeDetailV2 } from "@/services/employee-v2.service";
import { prisma } from "@/lib/db/prisma";
import { ServiceError } from "@/services/supplier.service";
import { EmployeeDetailClient } from "@/components/employees/employee-detail-client";

export const dynamic = "force-dynamic";

export default async function EmployeeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdminPage();
  const { id } = await params;

  try {
    const [employee, suppliers] = await Promise.all([
      getEmployeeDetailV2(id),
      prisma.supplier.findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
    ]);
    return (
      <EmployeeDetailClient
        initialEmployee={employee}
        suppliers={suppliers}
        todayIso={getTodayInQatar()}
      />
    );
  } catch (err) {
    if (err instanceof ServiceError && err.status === 404) {
      notFound();
    }
    throw err;
  }
}
