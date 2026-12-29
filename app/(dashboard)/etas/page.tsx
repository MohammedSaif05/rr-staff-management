import { requireAdminPage } from "@/lib/permissions/require-admin";
import { getTodayInQatar, parseCalendarDate } from "@/lib/dates/qatar";
import { getEtasSummaries } from "@/services/etas.service";
import { EtasClient } from "@/components/etas/etas-client";

export const dynamic = "force-dynamic";

export default async function EtasPage() {
  await requireAdminPage();
  const today = parseCalendarDate(getTodayInQatar());
  const data = await getEtasSummaries({
    year: today.getUTCFullYear(),
    month: today.getUTCMonth() + 1,
  });
  return <EtasClient initialData={data} />;
}
