import { AreaSync } from "@/components/store/area-switch";

/** Tudo em /energia-solar é da área solar: garante a escolha guardada (menu, cor e WhatsApp de solar). */
export default function EnergiaSolarLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AreaSync area="solar" />
      {children}
    </>
  );
}
