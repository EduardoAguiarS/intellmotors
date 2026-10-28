"use client";
import { useEffect, type ReactNode } from "react";
import { claimSubscription } from "@/app/admin/notificacoes/actions";

/*
 * Aparelho × conta (notificações push). Um celular pode ser usado por mais de uma pessoa da equipe
 * (sair e entrar com outra conta). A inscrição de push é do APARELHO; aqui ela acompanha quem está logado:
 *   - ao entrar: <PushOwnerSync> liga o aparelho à conta atual (uma vez por sessão, em qualquer tela do painel);
 *   - ao sair:   <LogoutForm> envia o endereço do aparelho e o servidor apaga a inscrição, então ninguém recebe
 *                avisos de uma conta que já saiu. A permissão do navegador continua dada: quem entrar depois
 *                volta a receber os avisos DELE sem precisar reativar.
 */

/** Inscrição de push deste aparelho, se houver (sem esperar o service worker se ele não existir). */
async function deviceSubscription(): Promise<PushSubscription | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window)) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

export function PushOwnerSync({ userId }: { userId: string }) {
  useEffect(() => {
    const key = "painel-push-dono";
    if (sessionStorage.getItem(key) === userId) return;
    void deviceSubscription()
      .then(async (sub) => {
        if (sub) await claimSubscription(sub.toJSON(), navigator.userAgent);
        sessionStorage.setItem(key, userId);
      })
      .catch(() => {});
  }, [userId]);
  return null;
}

/** Formulário de "Sair" do painel que também desliga este aparelho dos avisos da conta que está saindo. */
export function LogoutForm({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <form
      action="/admin/sair"
      method="post"
      className={className}
      onSubmit={(e) => {
        const form = e.currentTarget;
        if (form.dataset.pronto) return; // segunda passada: segue o envio normal
        e.preventDefault();
        const done = () => {
          form.dataset.pronto = "1";
          sessionStorage.removeItem("painel-push-dono");
          form.submit();
        };
        // no máximo 2 s: sair nunca pode travar por causa das notificações
        const timer = setTimeout(done, 2000);
        void deviceSubscription()
          .then((sub) => {
            if (sub) (form.elements.namedItem("endpoint") as HTMLInputElement).value = sub.endpoint;
          })
          .catch(() => {})
          .finally(() => {
            clearTimeout(timer);
            if (!form.dataset.pronto) done();
          });
      }}
    >
      <input type="hidden" name="endpoint" value="" />
      {children}
    </form>
  );
}
