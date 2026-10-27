/*
 * Service worker do app do painel (instalado no celular).
 *
 * - Faz o Android reconhecer o painel como app instalável.
 * - Mostra um aviso amigável quando o celular está sem internet.
 * - Recebe as notificações push da equipe (pedido pago, chamado novo, estoque…) e, ao tocar,
 *   abre o painel na tela certa.
 * De propósito, NÃO guarda páginas nem dados: o painel tem dados de clientes e pedidos,
 * que não devem ficar salvos no aparelho.
 *
 * Mudou este arquivo? Troque a VERSAO para os celulares pegarem a versão nova.
 */
const VERSAO = "painel-v2";
const ICONE = "/pwa/app-icon?size=192";
const ICONE_BARRA = "/pwa/app-icon?size=96&badge=1"; // silhueta branca para a barra de status do Android

const OFFLINE_HTML = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#14161A">
<title>Sem internet · Painel Intell</title>
<style>
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f5f5f7;
       font-family:Inter,system-ui,sans-serif;color:#1d1d1f;text-align:center;padding:24px;box-sizing:border-box}
  .card{max-width:340px}
  .icon{font-size:48px}
  h1{font-size:22px;margin:16px 0 6px}
  p{margin:0;color:#6e6e73;font-size:15px;line-height:1.5}
  button{margin-top:22px;border:0;border-radius:999px;background:#0088c7;color:#fff;font-size:15px;
         font-weight:600;padding:13px 26px}
</style>
</head>
<body>
  <div class="card">
    <div class="icon">📶</div>
    <h1>Sem internet</h1>
    <p>O painel precisa de conexão para mostrar pedidos e estoque atualizados. Confira o Wi-Fi ou os dados móveis.</p>
    <button onclick="location.reload()">Tentar de novo</button>
  </div>
</body>
</html>`;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // limpa caches de versões antigas (se algum dia existirem)
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== VERSAO).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

// ---------- notificações push ----------
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Painel Intell", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Painel Intell";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: ICONE,
      badge: ICONE_BARRA,
      tag: data.tag, // o mesmo aviso nunca aparece duas vezes
      data: { url: data.url || "/admin" },
      vibrate: [80, 40, 80],
    })
  );
});

// tocou na notificação: usa a janela do painel que já estiver aberta; senão, abre uma
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = (event.notification.data && event.notification.data.url) || "/admin";
  const target = new URL(path.startsWith("/admin") ? path : "/admin", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const painel = wins.find((w) => new URL(w.url).pathname.startsWith("/admin"));
      if (painel) {
        await painel.focus();
        if ("navigate" in painel) return painel.navigate(target);
      }
      return self.clients.openWindow(target);
    })()
  );
});

// só abre páginas pela rede; se a rede falhar, mostra o aviso de "sem internet"
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(OFFLINE_HTML, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } })
    )
  );
});
