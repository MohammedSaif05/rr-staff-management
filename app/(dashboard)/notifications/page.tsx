import { requireAdminPage } from "@/lib/permissions/require-admin";
import { getDocumentExpiryAlerts } from "@/services/expiry-notification.service";
import { NotificationsClient } from "@/components/notifications/notifications-client";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  await requireAdminPage();
  const alerts = await getDocumentExpiryAlerts();
  return <NotificationsClient initialData={alerts} />;
}
