import { notFound, redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { canSeeStore, getStoreScope } from "@/lib/admin-store";
import { loadProposal } from "@/lib/proposal-data";
import { ProposalScreen } from "../../proposal-screen";

export const metadata = { title: "Proposta" };

/** Proposta do orçamento solar para a equipe (08/12/2026). */
export default async function PropostaSolarPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await getStaff();
  if (!staff) redirect("/admin/entrar");
  if (!can(staff, "solar", "read")) redirect("/admin");
  const { id } = await params;
  const { data: seen } = await (await createClient()).from("solar_quotes").select("id, store_id").eq("id", id).maybeSingle();
  if (!seen) notFound();
  if (!canSeeStore(await getStoreScope(staff.user_id), seen.store_id)) notFound();
  const p = await loadProposal({ id });
  if (!p) notFound();
  return <ProposalScreen p={p} back={`/admin/solar/${id}`} />;
}
