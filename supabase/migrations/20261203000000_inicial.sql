-- EstudaAI (produto): esquema inicial.
-- Regra de ouro: cada usuário só enxerga e muda as próprias linhas (RLS).
-- Tabelas por tipo, em vez de um JSON único: sincroniza só o que mudou e
-- aguenta muitos usuários no plano grátis do Supabase.

create extension if not exists pgcrypto;

-- ---------- tipos ----------
create type public.tipo_objetivo as enum ('enem', 'concurso', 'vestibular', 'oab', 'faculdade');
create type public.plano as enum ('free', 'premium');
create type public.tipo_cartao as enum ('basico', 'lacuna');
create type public.tipo_link as enum ('video', 'pdf', 'lei', 'site');

-- ---------- atualizado_em automático ----------
create function public.marcar_atualizado() returns trigger
language plpgsql as $$
begin
  new.atualizado_em := now();
  return new;
end $$;

-- ---------- perfil (1 por conta) ----------
create table public.perfis (
  user_id uuid primary key references auth.users (id) on delete cascade,
  nome text not null default '',
  -- só o servidor muda o plano (assinatura); o app só lê
  plano public.plano not null default 'free',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- conta nova ganha perfil na hora
create function public.criar_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfis (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger criar_perfil after insert on auth.users
  for each row execute function public.criar_perfil();

-- ---------- objetivo (ENEM, concurso...) ----------
create table public.objetivos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tipo public.tipo_objetivo not null,
  titulo text not null,
  banca text,
  data_prova date,
  nota_minima numeric(4, 2),
  -- estrutura da prova: provas, matérias, número de questões e pesos
  edital jsonb not null default '{}'::jsonb,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- ---------- matérias e tópicos (árvore das anotações) ----------
create table public.materias (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  objetivo_id uuid references public.objetivos (id) on delete set null,
  nome text not null,
  ordem int not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.topicos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  materia_id uuid not null references public.materias (id) on delete cascade,
  -- null = assunto na raiz da matéria; senão, filho de outro tópico
  pai_id uuid references public.topicos (id) on delete cascade,
  nome text not null,
  ordem int not null default 0,
  -- a anotação em si (markdown com fórmulas)
  nota text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- ---------- flashcards ----------
create table public.cartoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  topico_id uuid references public.topicos (id) on delete set null,
  tipo public.tipo_cartao not null default 'basico',
  frente text not null,
  verso text not null default '',
  -- estado da revisão espaçada (FSRS, do @estudaai/core)
  agenda jsonb,
  proxima timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- ---------- áudios (arquivo no Storage, bucket "audios") ----------
create table public.audios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  topico_id uuid references public.topicos (id) on delete cascade,
  cartao_id uuid references public.cartoes (id) on delete cascade,
  -- só para cartão: 'frente' ou 'verso'
  lado text check (lado in ('frente', 'verso')),
  caminho text not null,
  duracao_ms int not null default 0,
  criado_em timestamptz not null default now(),
  check ((topico_id is not null) <> (cartao_id is not null))
);

-- ---------- simulados ----------
create table public.simulados (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  objetivo_id uuid references public.objetivos (id) on delete set null,
  titulo text not null,
  -- questões e respostas como o @estudaai/core lê (formato do app de PC)
  questoes jsonb not null default '[]'::jsonb,
  respostas jsonb not null default '{}'::jsonb,
  acertos int,
  total int not null default 0,
  tempo_ms bigint not null default 0,
  iniciado_em timestamptz,
  entregue_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- ---------- links ----------
create table public.links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  materia_id uuid references public.materias (id) on delete set null,
  url text not null check (url ~* '^https?://'),
  titulo text not null,
  tipo public.tipo_link not null default 'site',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- ---------- bloco de notas (rascunho rápido; só na web) ----------
create table public.notas_rapidas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  titulo text not null default '',
  texto text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- ---------- dias de estudo (sequência) ----------
create table public.dias_de_estudo (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  dia date not null,
  minutos int not null default 0,
  primary key (user_id, dia)
);

-- ---------- índices ----------
create index on public.objetivos (user_id);
create index on public.materias (user_id, objetivo_id);
create index on public.topicos (user_id, materia_id);
create index on public.topicos (pai_id);
create index on public.cartoes (user_id, proxima);
create index on public.cartoes (topico_id);
create index on public.audios (user_id);
create index on public.audios (topico_id);
create index on public.audios (cartao_id);
create index on public.simulados (user_id, criado_em desc);
create index on public.links (user_id, materia_id);
create index on public.notas_rapidas (user_id, atualizado_em desc);

-- ---------- atualizado_em ----------
do $$
declare t text;
begin
  foreach t in array array['perfis', 'objetivos', 'materias', 'topicos', 'cartoes', 'simulados', 'links', 'notas_rapidas']
  loop
    execute format('create trigger marcar_atualizado before update on public.%I for each row execute function public.marcar_atualizado()', t);
  end loop;
end $$;

-- ---------- RLS: cada um só o que é seu ----------
do $$
declare t text;
begin
  foreach t in array array['objetivos', 'materias', 'topicos', 'cartoes', 'audios', 'simulados', 'links', 'notas_rapidas', 'dias_de_estudo']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "dono le" on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy "dono cria" on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy "dono muda" on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create policy "dono apaga" on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end $$;

alter table public.perfis enable row level security;
create policy "dono le" on public.perfis for select to authenticated using (user_id = (select auth.uid()));
create policy "dono muda" on public.perfis for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- o usuário muda o nome, nunca o plano
revoke update on public.perfis from authenticated, anon;
grant update (nome) on public.perfis to authenticated;

-- ---------- Storage: áudios em audios/<user_id>/... ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('audios', 'audios', false, 20971520, array['audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac', 'audio/mpeg', 'audio/webm', 'audio/ogg'])
on conflict (id) do nothing;

create policy "audio: dono le" on storage.objects for select to authenticated
  using (bucket_id = 'audios' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "audio: dono envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'audios' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "audio: dono troca" on storage.objects for update to authenticated
  using (bucket_id = 'audios' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "audio: dono apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'audios' and (storage.foldername(name))[1] = (select auth.uid())::text);
