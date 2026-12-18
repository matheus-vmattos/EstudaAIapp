-- Sets seus (canvas "Aba Questões", telas 2 a 4). A pessoa monta um set
-- juntando sets inteiros que já tem (um lote do EstudaAI, uma resposta da
-- sua IA). Nunca questões soltas: cada parte é um set inteiro, com as
-- questões que ele tinha quando entrou. Treina uma parte, todas, ou liga e
-- desliga partes e sorteia 10, 20 ou todas.
-- Só do dono, dentro de um objetivo dele. Só acrescenta: nada do que existe
-- muda.

-- cada parte: {"set": "cx:...", "titulo": "...", "ids": ["...", ...]}
create function public.partes_do_set_validas(p jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'array'
    and jsonb_array_length(p) <= 40
    and not exists (
      select 1 from jsonb_array_elements(p) x
      where case
        when jsonb_typeof(x) <> 'object' then true
        when jsonb_typeof(x -> 'set') is distinct from 'string' then true
        when jsonb_typeof(x -> 'titulo') is distinct from 'string' then true
        when jsonb_typeof(x -> 'ids') is distinct from 'array' then true
        when char_length(x ->> 'set') not between 1 and 120 then true
        when char_length(x ->> 'titulo') not between 1 and 200 then true
        when jsonb_array_length(x -> 'ids') not between 1 and 200 then true
        when exists (
          select 1 from jsonb_array_elements(x -> 'ids') i
          where jsonb_typeof(i) <> 'string' or char_length(i #>> '{}') not between 1 and 120
        ) then true
        else false
      end
    )
$$;

create table public.sets_seus (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  objetivo_id uuid not null references public.objetivos (id) on delete cascade,
  titulo text not null check (char_length(trim(titulo)) between 1 and 80),
  partes jsonb not null default '[]'::jsonb
    check (public.partes_do_set_validas(partes) and pg_column_size(partes) <= 300000),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index on public.sets_seus (user_id, objetivo_id);
create trigger marcar_atualizado before update on public.sets_seus
  for each row execute function public.marcar_atualizado();

alter table public.sets_seus enable row level security;
create policy "dono le" on public.sets_seus for select to authenticated
  using (user_id = (select auth.uid()));
-- o objetivo também tem de ser dele (ninguém pendura set no objetivo dos outros)
create policy "dono cria" on public.sets_seus for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.objetivos o
      where o.id = objetivo_id and o.user_id = (select auth.uid())
    )
  );
create policy "dono muda" on public.sets_seus for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.objetivos o
      where o.id = objetivo_id and o.user_id = (select auth.uid())
    )
  );
create policy "dono apaga" on public.sets_seus for delete to authenticated
  using (user_id = (select auth.uid()));

-- o app escreve só o título e as partes (e o objetivo ao criar)
revoke all on public.sets_seus from anon;
revoke insert, update on public.sets_seus from authenticated;
grant insert (id, objetivo_id, titulo, partes) on public.sets_seus to authenticated;
grant update (titulo, partes) on public.sets_seus to authenticated;
revoke all on function public.partes_do_set_validas(jsonb) from anon;
