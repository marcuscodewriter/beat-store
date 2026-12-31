import { notFound } from "next/navigation";
import { BeatForm } from "@/components/admin/BeatForm";
import { getAdminBeat, listLicenseTypes, listTags } from "@/lib/beats/admin-queries";

export default async function EditBeatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const [beat, licenseTypes, tags] = await Promise.all([
    getAdminBeat(id),
    listLicenseTypes(true),
    listTags(),
  ]);

  if (!beat) notFound();

  return (
    <BeatForm beatId={beat.id} initial={beat} licenseTypes={licenseTypes} availableTags={tags} />
  );
}
