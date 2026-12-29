import { requireAdminPage } from "@/lib/permissions/require-admin";
import { getTodayInQatar, parseCalendarDate } from "@/lib/dates/qatar";
import { getPayrollViewV2 } from "@/services/payroll-v2.service";
import { PayrollClient } from "@/components/payroll/payroll-client";

export const dynamic = "force-dynamic";

export default async function PayrollPage() {
  await requireAdminPage();
  const today = parseCalendarDate(getTodayInQatar());
  const data = await getPayrollViewV2(
    today.getUTCFullYear(),
    today.getUTCMonth() + 1
  );
  return <PayrollClient initialData={data} />;
}
