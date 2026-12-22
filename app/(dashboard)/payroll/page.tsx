import { getTodayInQatar } from "@/lib/dates/qatar";
import { getPayrollPeriodView } from "@/services/payroll-period.service";
import { PayrollClient } from "@/components/payroll/payroll-client";

export const dynamic = "force-dynamic";

export default async function PayrollPage() {
  const [yStr, mStr] = getTodayInQatar().split("-");
  const initialPeriod = await getPayrollPeriodView(Number(yStr), Number(mStr));
  return <PayrollClient initialPeriod={initialPeriod} />;
}
