import { StoreHeader } from "@/components/store/header";
import { StoreFooter } from "@/components/store/footer";
import { WhatsAppFloat } from "@/components/store/whatsapp-float";
import { getOwner } from "@/lib/settings";
import { getSiteContact } from "@/lib/site-store";

export default async function LojaLayout({ children }: { children: React.ReactNode }) {
  // contato (WhatsApp, horário) da loja que o site está mostrando para esta pessoa (multiloja, etapa 4a)
  const [owner, contact] = await Promise.all([getOwner(), getSiteContact()]);
  return (
    <>
      <StoreHeader />
      <main className="min-h-[60vh]">{children}</main>
      <StoreFooter />
      <WhatsAppFloat photo={owner.photo} name={owner.name} whatsapp={contact.whatsapp} hours={contact.hours} />
    </>
  );
}
