import { getTodayInQatar } from "@/lib/dates/qatar";
import { getDailyAttendanceSheet } from "@/services/attendance.service";
import { AttendanceClient } from "@/components/attendance/attendance-client";

export const dynamic = "force-dynamic";

export default async function AttendancePage() {
  const todayIso = getTodayInQatar();
  const initialSheet = await getDailyAttendanceSheet(todayIso);
  return <AttendanceClient initialSheet={initialSheet} />;
}
