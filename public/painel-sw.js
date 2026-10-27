/*
 * Service worker do app do painel (instalado no celular).
 *
 * Existe para o Android reconhecer o painel como app instalável e para mostrar um aviso
 * amigável quando o celular está sem internet. De propósito, NÃO guarda páginas nem dados:
 * o painel tem dados de clientes e pedidos, que não devem ficar salvos no aparelho.
 *
 * Mudou este arquivo? Troque a VERSAO para os celulares pegarem a versão nova.
 */
const VERSAO = "painel-v1";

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

// só abre páginas pela rede; se a rede falhar, mostra o aviso de "sem internet"
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(OFFLINE_HTML, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } })
    )
  );
});
