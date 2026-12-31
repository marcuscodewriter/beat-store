import { randomUUID } from "node:crypto";
import { BeatForm } from "@/components/admin/BeatForm";
import { listLicenseTypes, listTags } from "@/lib/beats/admin-queries";

export default async function NewBeatPage() {
  const [licenseTypes, tags] = await Promise.all([listLicenseTypes(), listTags()]);

  // Minted here so uploads can be filed under the beat's own folder before the
  // row exists; the same id is used when the form is saved.
  const beatId = randomUUID();

  return <BeatForm beatId={beatId} initial={null} licenseTypes={licenseTypes} availableTags={tags} />;
}
