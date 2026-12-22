import { listEmployees } from "@/services/employee.service";
import { getTodayInQatar } from "@/lib/dates/qatar";
import { EmployeesClient } from "@/components/employees/employees-client";

export const dynamic = "force-dynamic";

export default async function EmployeesPage() {
  const initialData = await listEmployees({ page: 1, pageSize: 25 });
  return (
    <EmployeesClient
      initialData={initialData}
      todayIso={getTodayInQatar()}
    />
  );
}
