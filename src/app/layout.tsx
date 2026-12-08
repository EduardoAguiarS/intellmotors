import type { Metadata } from "next";
import { siteUrl } from "@/lib/store";
import { Suspense } from "react";
import { DialogHost } from "@/components/dialog";
import { NavigationLoader } from "@/components/navigation-loader";
import "./globals.css";

export const metadata: Metadata = {
  // endereço base: as prévias de link (og:image) precisam de URL completa
  metadataBase: new URL(siteUrl()),
  title: { default: "Intell Solar & Motors", template: "%s · Intell Solar & Motors" },
  description: "Energia solar e mobilidade elétrica: kits solares, bicicletas, scooters, triciclos e motos elétricas em Presidente Venceslau e região.",
  // prévia ao compartilhar (WhatsApp, Instagram): a imagem padrão vem de app/opengraph-image.tsx
  openGraph: { siteName: "Intell Solar & Motors", locale: "pt_BR", type: "website" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Inter+Tight:wght@500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      {/* suppressHydrationWarning: extensões do navegador (Gemini, Grammarly…) injetam atributos e geravam aviso falso */}
      <body suppressHydrationWarning>
        {children}
        {/* janelas de confirmação/aviso no visual do site (confirmDialog / alertDialog) */}
        <DialogHost />
        {/* carregamento entre páginas: só aparece se demorar, e então fica no mínimo 1 s */}
        <Suspense fallback={null}>
          <NavigationLoader />
        </Suspense>
      </body>
    </html>
  );
}
