import { requireAdminPage } from "@/lib/permissions/require-admin";
import { ImportWizardClient } from "@/components/employees/import-wizard-client";

export const dynamic = "force-dynamic";

export default async function EmployeeImportPage() {
  await requireAdminPage();
  return <ImportWizardClient />;
}
