import { getTodayInQatar } from "@/lib/dates/qatar";
import { listOvertimeEntries } from "@/services/overtime.service";
import { OvertimeClient } from "@/components/overtime/overtime-client";

export const dynamic = "force-dynamic";

export default async function OvertimePage() {
  const todayIso = getTodayInQatar();
  const initialData = await listOvertimeEntries({});
  return <OvertimeClient initialData={initialData} todayIso={todayIso} />;
}
