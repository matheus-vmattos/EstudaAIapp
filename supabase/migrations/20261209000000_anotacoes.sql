-- Aba Anotações. A árvore já existe desde a migração inicial (materias ›
-- topicos, com a anotação em topicos.nota) e os áudios também (tabela audios
-- e o bucket "audios", só do dono). Aqui entra o que falta:
--   nota_do_claude: o texto que o Claude pôs na anotação. Enquanto nota for
--     igual a ele, a anotação é "do Claude" e uma versão corrigida pode
--     substituí-la; editou, é sua e o Claude não mexe mais.
--   aberta_em: quando a anotação foi aberta pela primeira vez (as do Claude
--     ainda não abertas aparecem como novas).
-- Só acrescenta colunas que aceitam nulo e limites folgados: nada do que
-- existe muda.

alter table public.topicos
  add column nota_do_claude text,
  add column aberta_em timestamptz;

-- limites contra abuso; muito acima de qualquer anotação de verdade
alter table public.topicos
  add constraint topicos_nome_tamanho check (char_length(nome) between 1 and 300) not valid,
  add constraint topicos_nota_tamanho check (char_length(nota) <= 100000) not valid,
  add constraint topicos_nota_do_claude_tamanho check (char_length(nota_do_claude) <= 100000) not valid;
alter table public.topicos validate constraint topicos_nome_tamanho;
alter table public.topicos validate constraint topicos_nota_tamanho;
alter table public.topicos validate constraint topicos_nota_do_claude_tamanho;

-- um áudio tem no máximo 5 minutos (o app para sozinho antes)
alter table public.audios
  add constraint audios_duracao check (duracao_ms between 0 and 330000) not valid;
alter table public.audios validate constraint audios_duracao;

-- a árvore de uma matéria vem inteira de uma vez
create index if not exists topicos_materia_pai on public.topicos (materia_id, pai_id, ordem);

-- A RLS só olha o dono da linha. Um tópico também tem de estar numa matéria
-- da mesma pessoa e, se tiver pai, sob um tópico dela na mesma matéria, sem
-- virar ciclo ao mover (ninguém pendura nada na árvore dos outros). Roda com
-- os direitos de quem chama: só enxerga as próprias matérias e tópicos.
create function public.conferir_topico()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.materias m where m.id = new.materia_id and m.user_id = new.user_id
  ) then
    raise exception 'a matéria não é sua' using errcode = '42501';
  end if;
  if new.pai_id is not null then
    if not exists (
      select 1 from public.topicos p
      where p.id = new.pai_id and p.user_id = new.user_id and p.materia_id = new.materia_id
    ) then
      raise exception 'o tópico de cima não é seu ou é de outra matéria' using errcode = '42501';
    end if;
    if new.pai_id = new.id or exists (
      with recursive acima (id, pai_id) as (
        select p.id, p.pai_id from public.topicos p where p.id = new.pai_id
        union all
        select p.id, p.pai_id from public.topicos p join acima a on p.id = a.pai_id
      )
      select 1 from acima where acima.id = new.id
    ) then
      raise exception 'um tópico não pode ir para dentro dele mesmo' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
create trigger conferir_topico
  before insert or update of materia_id, pai_id, user_id on public.topicos
  for each row execute function public.conferir_topico();

-- áudio só num tópico ou cartão da mesma pessoa
create function public.conferir_audio()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.topico_id is not null and not exists (
    select 1 from public.topicos t where t.id = new.topico_id and t.user_id = new.user_id
  ) then
    raise exception 'o tópico não é seu' using errcode = '42501';
  end if;
  if new.cartao_id is not null and not exists (
    select 1 from public.cartoes c where c.id = new.cartao_id and c.user_id = new.user_id
  ) then
    raise exception 'o cartão não é seu' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger conferir_audio
  before insert or update of topico_id, cartao_id, user_id on public.audios
  for each row execute function public.conferir_audio();
