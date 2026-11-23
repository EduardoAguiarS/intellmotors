import Link from "next/link";
import { can, requirePermission } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getStoreScope } from "@/lib/admin-store";
import { Card, Flash, PageHeader, btn } from "@/components/admin/ui";
import type { AppointmentKind } from "@/lib/agenda";
import { createAppointment } from "../actions";
import { AppointmentForm } from "../form";

export const metadata = { title: "Novo compromisso" };

export default async function NovoCompromissoPage({
  searchParams,
}: {
  searchParams: Promise<{ lead?: string; tipo?: string; data?: string; erro?: string }>;
}) {
  const me = await requirePermission("agenda", "write");
  const sp = await searchParams;
  const scope = await getStoreScope(me.user_id);
  const stores = scope.stores.filter((s) => s.active);
  const supabase = await createClient();

  // vindo do lead solar: cliente, WhatsApp, endereço e loja já preenchidos
  const { data: lead } =
    sp.lead && can(me, "solar", "read")
      ? await supabase.from("solar_quotes").select("id, code, name, whatsapp, city, address, store_id").eq("id", sp.lead).maybeSingle()
      : { data: null };
  const { data: staffRows } = await createServiceClient().from("staff_users").select("user_id, display_name").eq("active", true).order("display_name");
  const people = (staffRows ?? []).map((s) => ({ user_id: s.user_id, name: s.display_name ?? "Equipe" }));
  const kind = (["visita", "instalacao", "manutencao", "homologacao"] as AppointmentKind[]).find((k) => k === sp.tipo) ?? "instalacao";
  const day = /^\d{4}-\d{2}-\d{2}$/.test(sp.data ?? "") ? sp.data! : null;

  return (
    <>
      <PageHeader
        title="Novo compromisso"
        desc={lead ? `Do pedido de orçamento ${lead.code} (${lead.name}).` : "Visita técnica, instalação, manutenção ou homologação."}
        actions={<Link href="/admin/agenda" className={btn("ghost", "sm")}>← Agenda</Link>}
      />
      <Flash erro={sp.erro} />
      <Card className="max-w-[820px] p-5 sm:p-7">
        <AppointmentForm
          action={createAppointment}
          stores={stores}
          people={people}
          submit="Criar compromisso"
          defaults={{
            kind,
            store_id: lead?.store_id ?? scope.current?.id ?? stores[0]?.id,
            quote_id: lead?.id ?? null,
            customer_name: lead?.name ?? null,
            customer_whatsapp: lead?.whatsapp ?? null,
            address: lead?.address ?? null,
            city: lead?.city ?? null,
            starts_at: day ? new Date(`${day}T08:00:00-03:00`).toISOString() : null,
          }}
        />
      </Card>
    </>
  );
}
