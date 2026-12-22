import { getTodayInQatar } from "@/lib/dates/qatar";
import {
  getCompanySettings,
  listPublicHolidays,
} from "@/services/settings.service";
import { SettingsClient } from "@/components/settings/settings-client";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const [settings, holidays] = await Promise.all([
    getCompanySettings(),
    listPublicHolidays(),
  ]);

  return (
    <SettingsClient
      initialSettings={settings}
      initialHolidays={holidays}
      todayIso={getTodayInQatar()}
    />
  );
}
