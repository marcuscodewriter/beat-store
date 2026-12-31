import { LicenseTypeEditor } from "@/components/admin/LicenseTypeEditor";
import { listLicenseTypes } from "@/lib/beats/admin-queries";

export default async function AdminLicensesPage() {
  const tiers = await listLicenseTypes(true);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-bold tracking-[0.12em] uppercase">License tiers</h1>
        <p className="mt-1 max-w-2xl text-sm text-fg-muted">
          Templates shared by every beat. Prices here are the defaults suggested when you add a
          beat; each beat can override them. Terms are shown on the licensing page and included in
          the delivery email.
        </p>
      </div>

      <LicenseTypeEditor tiers={tiers} />
    </div>
  );
}
