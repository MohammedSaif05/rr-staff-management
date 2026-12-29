import { requireAdminPage } from "@/lib/permissions/require-admin";
import { prisma } from "@/lib/db/prisma";
import { getTodayInQatar } from "@/lib/dates/qatar";
import { getUnreadExpiryCount } from "@/services/expiry-notification.service";
import { AppShell } from "@/components/layout/app-shell";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireAdminPage();
  const [settings, unreadExpiryCount] = await Promise.all([
    prisma.companySettings
      .findUnique({
        where: { id: "default" },
        select: { companyName: true },
      })
      .catch(() => null),
    getUnreadExpiryCount(),
  ]);

  const todayIso = getTodayInQatar();
  const todayLabel = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(`${todayIso}T00:00:00.000Z`));

  return (
    <AppShell
      user={{
        username: user.username,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      }}
      companyName={settings?.companyName || "Refined Radiance"}
      todayLabel={todayLabel}
      unreadExpiryCount={unreadExpiryCount}
    >
      {children}
    </AppShell>
  );
}
