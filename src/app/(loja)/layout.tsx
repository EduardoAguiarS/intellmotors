import { StoreHeader } from "@/components/store/header";
import { StoreFooter } from "@/components/store/footer";
import { StoreTour } from "@/components/store/store-tour";
import { WhatsAppFloat } from "@/components/store/whatsapp-float";
import { SiteContactProvider } from "@/components/store/site-contact";
import { getOwner } from "@/lib/settings";
import { getOnlineStores, getSiteContact, getSiteStore, isSiteStoreConfirmed } from "@/lib/site-store";
import { areaWhatsapp, getSiteArea } from "@/lib/site-area";

export default async function LojaLayout({ children }: { children: React.ReactNode }) {
  // contato (WhatsApp, horário) da loja que o site está mostrando para esta pessoa (multiloja, etapas 4a/4b);
  // o provider entrega o mesmo contato para os botões de WhatsApp dos componentes do navegador
  const [owner, contact, onlineStores] = await Promise.all([getOwner(), getSiteContact(), getOnlineStores()]);
  // cor de marca por área: Mobilidade azul, Solar laranja (globals.css, theme-mobilidade)
  const area = await getSiteArea();
  return (
    <SiteContactProvider value={{ ...contact, whatsapp: await areaWhatsapp(contact.whatsapp), multi: onlineStores.length > 1, confirmed: await isSiteStoreConfirmed() }}>
      {area === "mobilidade" && <span hidden className="theme-mobilidade" />}
      <StoreHeader />
      <main className="min-h-[60vh]">{children}</main>
      <StoreFooter />
      <StoreTour />
      <WhatsAppFloat storeName={(await getSiteStore())?.name ?? "Intellsolar Motors"} whatsapp={await areaWhatsapp(contact.whatsapp)} hours={contact.hours} />
    </SiteContactProvider>
  );
}
