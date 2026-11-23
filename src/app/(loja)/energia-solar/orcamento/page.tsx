import type { Metadata } from "next";
import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SOLAR_CUSTOMER_TYPES, type SolarQuestion } from "@/lib/solar";
import { SolarQuoteForm } from "@/components/store/solar-quote-form";

export const metadata: Metadata = {
  title: "Orçamento de energia solar",
  description: "Envie a sua conta de luz e receba um orçamento de energia solar pelo WhatsApp.",
};

export default async function OrcamentoSolarPage({ searchParams }: { searchParams: Promise<{ kit?: string; tipo?: string; valor?: string }> }) {
  const { kit: kitSlug, tipo, valor } = await searchParams;
  const supabase = await createClient();
  const { data: kit } = kitSlug
    ? await supabase.from("products").select("id, name").eq("slug", kitSlug).eq("active", true).maybeSingle()
    : { data: null };
  const user = await getUser();
  const [{ data: questions }, { data: profile }] = await Promise.all([
    supabase
      .from("solar_questions")
      .select("id, label, help, kind, options, required, audience, sort_order, active")
      .eq("active", true)
      .order("sort_order"),
    user
      ? supabase.from("profiles").select("full_name, whatsapp, city, state, cep").eq("id", user.id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const defaults = {
    name: profile?.full_name ?? "",
    whatsapp: profile?.whatsapp ?? "",
    email: user?.email ?? "",
    city: profile?.city ?? "",
    state: profile?.state ?? "",
    cep: profile?.cep ?? "",
  };

  return (
    <div className="mx-auto max-w-[880px] px-5 pb-10 pt-8">
      <div className="mb-7">
        <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-brand-700">☀️ Energia solar</span>
        <h1 className="font-display mt-2 text-[clamp(30px,4.5vw,44px)] font-semibold leading-tight">Peça o seu orçamento</h1>
        <p className="mt-2 max-w-xl text-[16px] text-muted">Leva poucos minutos. A loja analisa e responde pelo WhatsApp.</p>
      </div>
      <SolarQuoteForm questions={(questions ?? []) as SolarQuestion[]} defaults={defaults}
        kit={kit}
        initial={{ type: SOLAR_CUSTOMER_TYPES.find((t) => t.id === tipo)?.id ?? null, value: valor?.replace(/[^\d,.]/g, "").slice(0, 12) || null }}
      />
    </div>
  );
}
