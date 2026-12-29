import { requireAdminPage } from "@/lib/permissions/require-admin";
import { getTodayInQatar, parseCalendarDate } from "@/lib/dates/qatar";
import { getMonthlyRoster } from "@/services/roster.service";
import { AttendanceClient } from "@/components/attendance/attendance-client";

export const dynamic = "force-dynamic";

export default async function AttendancePage() {
  await requireAdminPage();
  const today = parseCalendarDate(getTodayInQatar());
  const data = await getMonthlyRoster({
    year: today.getUTCFullYear(),
    month: today.getUTCMonth() + 1,
  });
  return <AttendanceClient initialData={data} />;
}
