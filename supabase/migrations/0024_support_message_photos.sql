-- 0024: fotos nas mensagens da conversa do chamado (cliente e equipe).
-- Os arquivos ficam no bucket privado `support`, na pasta de quem enviou (<id do usuário>/chamados/...),
-- que as regras do bucket já permitem; quem vê recebe um link temporário gerado pelo servidor.

alter table support_messages add column if not exists attachments text[] not null default '{}';

-- mensagem pode ser só foto (texto vazio), mas nunca vazia de tudo
alter table support_messages drop constraint if exists support_messages_body_check;
alter table support_messages add constraint support_messages_body_check
  check (char_length(body) <= 4000 and (char_length(body) >= 1 or cardinality(attachments) > 0));

-- notificação de resposta: se a equipe mandou só foto, o aviso diz isso
create or replace function notify_support_reply() returns trigger
language plpgsql security definer set search_path = public as $$
declare t support_tickets;
begin
  if new.author <> 'staff' then return new; end if;
  select * into t from support_tickets where id = new.ticket_id;
  if t.user_id is null then return new; end if;
  insert into notifications (user_id, kind, title, body, link)
  values (t.user_id, 'support', 'Nova resposta no chamado #' || t.number,
          coalesce(nullif(left(new.body, 140), ''), '📷 Enviou ' || cardinality(new.attachments) || ' foto(s)'),
          '/suporte/' || t.id);
  return new;
end $$;
