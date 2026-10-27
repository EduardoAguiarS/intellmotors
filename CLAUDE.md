# Instruções para o assistente neste projeto

- Ao terminar QUALQUER implementação ou mudança de comportamento, atualize `docs/DOCUMENTACAO.md`:
  a seção afetada (em linguagem para leigos) e uma entrada no "Histórico de mudanças" com a data
  e os arquivos principais. Ajuste também "Última atualização" no topo e "O que ainda falta".
- Atualize o `README.md` quando mudar setup, estrutura de pastas, variáveis/segredos ou a situação geral.
- Migrations novas: próximo número da sequência em `supabase/migrations`, começando com um comentário
  que explica o que faz e por quê. Tabela nova: RLS ligado e grants explícitos.
- Tabela ou coluna nova: atualize `src/lib/supabase/database.types.ts` (ou peça para rodar `npm run db:types`).
- Textos de interface em português, sem jargão; o operador do painel não é técnico.
