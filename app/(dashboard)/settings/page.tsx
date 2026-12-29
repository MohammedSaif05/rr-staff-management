import { requireAdminPage } from "@/lib/permissions/require-admin";
import { getV2Settings } from "@/services/settings-v2.service";
import { SettingsClient } from "@/components/settings/settings-client";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  await requireAdminPage();
  const settings = await getV2Settings();
  return <SettingsClient initialSettings={settings} />;
}
