-- Respostas às questões do banco (uma linha por vez que respondeu; refazer
-- cria outra). É daqui que saem o próximo passo, a causa raiz e a nota.
create table public.respostas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  objetivo_id uuid not null references public.objetivos (id) on delete cascade,
  -- id estável do banco: "<arquivo>#<n>"
  questao_id text not null check (char_length(questao_id) between 1 and 200),
  materia text not null check (char_length(materia) <= 200),
  topico text check (char_length(topico) <= 300),
  marcada char(1) not null check (marcada in ('A', 'B', 'C', 'D', 'E')),
  certa boolean not null,
  segundos int check (segundos between 0 and 86400),
  respondida_em timestamptz not null default now()
);
create index on public.respostas (user_id, objetivo_id, respondida_em desc);

alter table public.respostas enable row level security;
create policy "dono le" on public.respostas for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.respostas for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.objetivos o where o.id = objetivo_id and o.user_id = (select auth.uid()))
);
create policy "dono apaga" on public.respostas for delete to authenticated using (user_id = (select auth.uid()));

-- causas raiz que a pessoa dispensou ("Agora não"): não voltam
alter table public.objetivos add column causas_dispensadas text[] not null default '{}';
