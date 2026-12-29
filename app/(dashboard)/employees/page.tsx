import { requireAdminPage } from "@/lib/permissions/require-admin";
import { getTodayInQatar } from "@/lib/dates/qatar";
import { listEmployeesV2 } from "@/services/employee-v2.service";
import { EmployeesClient } from "@/components/employees/employees-client";

export const dynamic = "force-dynamic";

export default async function EmployeesPage() {
  await requireAdminPage();
  const initialData = await listEmployeesV2({ page: 1, pageSize: 25, status: "ALL" });
  return <EmployeesClient initialData={initialData} todayIso={getTodayInQatar()} />;
}
