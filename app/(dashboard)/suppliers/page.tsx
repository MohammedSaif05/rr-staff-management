import { requireAdminPage } from "@/lib/permissions/require-admin";
import { listSuppliers } from "@/services/supplier.service";
import { SuppliersClient } from "@/components/suppliers/suppliers-client";

export const dynamic = "force-dynamic";

export default async function SuppliersPage() {
  await requireAdminPage();
  const suppliers = await listSuppliers(true);
  return <SuppliersClient initialSuppliers={suppliers} />;
}
