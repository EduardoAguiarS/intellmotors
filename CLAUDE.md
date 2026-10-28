# Instruções para o assistente neste projeto

- A cada implementação, revise também o que estiver em volta: bugs, textos desatualizados, tipos, casos de erro
  e impacto em outras telas. Corrija o que achar (ou anote em "O que ainda falta" se for grande) e conte ao usuário.
  Sempre que o servidor local estiver no ar, teste no navegador (computador e celular) antes de entregar.
- Ao terminar QUALQUER implementação ou mudança de comportamento, atualize `docs/DOCUMENTACAO.md`:
  a seção afetada (em linguagem para leigos) e uma entrada no "Histórico de mudanças" com a data
  e os arquivos principais. Ajuste também "Última atualização" no topo e "O que ainda falta".
- Atualize o `README.md` quando mudar setup, estrutura de pastas, variáveis/segredos ou a situação geral.
- Toda configuração nova que dependa de domínio, chave de produção ou dado real da loja entra no
  "Checklist de entrega" (seção 14 de `docs/DOCUMENTACAO.md`).
- Migrations novas: próximo número da sequência em `supabase/migrations`, começando com um comentário
  que explica o que faz e por quê. Tabela nova: RLS ligado e grants explícitos.
- Tabela ou coluna nova: atualize `src/lib/supabase/database.types.ts` (ou peça para rodar `npm run db:types`).
- Autoria (`docs/AUDITORIA.md`): tabela nova de cadastro entra no carimbo `zz_stamp`; se mexe com dinheiro, estoque ou
  acesso, também no histórico `zz_log_change`. Gravações no servidor usam `createServiceClient()` (já envia quem fez);
  Edge Function nova usa `adminClient({ via })`. Tela de detalhe/edição nova mostra `<Authorship>`.
- Datas na tela: sempre pelas funções de `src/lib/format.ts` (`fmtDateTime`, `fmtDate`, `fmtDayTime`, `fmtWith`), que
  fixam o horário de Brasília. Nunca `toLocaleString`/`toLocaleDateString` sem `timeZone` (a Vercel roda em UTC).
- Textos de interface em português, sem jargão; o operador do painel não é técnico.
- Painel é usado no celular pelos vendedores: toda tabela nova usa a classe `rtable` (ver o comentário em
  `src/app/globals.css`) com `data-main`, `data-label` e `data-actions` nas células; filtros em largura
  total no celular; formulário que fica abaixo da lista recebe `id="formulario"` e os links "Editar" usam `#formulario`.
