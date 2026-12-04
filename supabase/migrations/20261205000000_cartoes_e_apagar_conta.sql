-- Revisão dos cartões prontos da caixa: uma linha por cartão estudado, com a
-- agenda do FSRS. O cartão em si não fica aqui (vem da caixa, só leitura).
create table public.revisoes_de_cartao (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  objetivo_id uuid not null references public.objetivos (id) on delete cascade,
  -- id estável da caixa: "<arquivo>#<hash da frente>"
  cartao_id text not null check (char_length(cartao_id) between 1 and 200),
  agenda jsonb not null check (jsonb_typeof(agenda) = 'object' and pg_column_size(agenda) < 2000),
  primeira_revisao timestamptz,
  atualizado_em timestamptz not null default now(),
  primary key (user_id, objetivo_id, cartao_id)
);

alter table public.revisoes_de_cartao enable row level security;
create policy "dono le" on public.revisoes_de_cartao for select to authenticated
  using (user_id = (select auth.uid()));
create policy "dono cria" on public.revisoes_de_cartao for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.objetivos o where o.id = objetivo_id and o.user_id = (select auth.uid()))
);
create policy "dono muda" on public.revisoes_de_cartao for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.objetivos o where o.id = objetivo_id and o.user_id = (select auth.uid()))
  );
create policy "dono apaga" on public.revisoes_de_cartao for delete to authenticated
  using (user_id = (select auth.uid()));

-- Apagar a própria conta, de dentro do app (exigência das lojas). Apaga o
-- usuário do login; todas as tabelas do app apagam junto (on delete cascade).
-- Roda como dono do banco, mas só apaga quem chamou: auth.uid().
create function public.apagar_minha_conta()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'sem sessão' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;
revoke all on function public.apagar_minha_conta() from public, anon;
grant execute on function public.apagar_minha_conta() to authenticated;
