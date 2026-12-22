import { notFound } from "next/navigation";
import { getEmployeeById, ServiceError } from "@/services/employee.service";
import { getTodayInQatar } from "@/lib/dates/qatar";
import { EmployeeDetailClient } from "@/components/employees/employee-detail-client";

export const dynamic = "force-dynamic";

export default async function EmployeeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let employee;
  try {
    employee = await getEmployeeById(id);
  } catch (err) {
    if (err instanceof ServiceError && err.status === 404) {
      notFound();
    }
    throw err;
  }

  return (
    <EmployeeDetailClient
      initialEmployee={employee}
      todayIso={getTodayInQatar()}
    />
  );
}

