-- Exercícios do professor (canvas "Gabriel · exercícios do professor").
--   tipo_objetivo 'escola': quem faz a tarefa da escola no app. Pode ser uma
--     criança (menos de 12): a conta é do adulto, que autoriza (LGPD, art. 14)
--     e o edital guarda só o nome e o ano dela.
--   listas_de_exercicios › exercicios: o que o professor passou, com a
--     resposta (da folha ou da IA, até um adulto conferir). Só do dono: nunca
--     entram no banco compartilhado de questões.
--   tentativas_de_exercicio: cada vez que respondeu (resposta aberta, digitada).
-- Só acrescenta: nada do que existe muda.

alter type public.tipo_objetivo add value if not exists 'escola';

create table public.listas_de_exercicios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  objetivo_id uuid not null references public.objetivos (id) on delete cascade,
  nome text not null check (char_length(trim(nome)) between 1 and 120),
  criada_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index on public.listas_de_exercicios (user_id, objetivo_id, criada_em desc);
create trigger marcar_atualizado before update on public.listas_de_exercicios
  for each row execute function public.marcar_atualizado();

create table public.exercicios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lista_id uuid not null references public.listas_de_exercicios (id) on delete cascade,
  n int not null check (n between 1 and 200),
  enunciado text not null check (char_length(trim(enunciado)) between 1 and 3000),
  -- uma ou mais respostas aceitas, separadas por "|" (ex.: "63|sessenta e três")
  resposta text not null check (char_length(trim(resposta)) between 1 and 200),
  unidade text check (char_length(unidade) <= 40),
  dica text check (char_length(dica) <= 1000),
  -- de onde veio a resposta: da folha (ou digitada por quem cadastrou) ou da IA
  de_quem text not null check (de_quem in ('professor', 'ia')),
  -- a da IA fica marcada até um adulto conferir
  conferido boolean not null default false,
  atualizado_em timestamptz not null default now(),
  unique (lista_id, n)
);
create trigger marcar_atualizado before update on public.exercicios
  for each row execute function public.marcar_atualizado();

create table public.tentativas_de_exercicio (
  -- gerado no aparelho: reenviar da fila não duplica
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exercicio_id uuid not null references public.exercicios (id) on delete cascade,
  digitada text not null check (char_length(digitada) between 1 and 200),
  certa boolean not null,
  segundos int check (segundos between 0 and 86400),
  respondida_em timestamptz not null default now()
);
create index on public.tentativas_de_exercicio (user_id, exercicio_id, respondida_em);

-- Só do dono. Pendurar algo exige que o pai (objetivo, lista, exercício) seja
-- da mesma pessoa.
alter table public.listas_de_exercicios enable row level security;
create policy "dono le" on public.listas_de_exercicios for select to authenticated
  using (user_id = (select auth.uid()));
create policy "dono cria" on public.listas_de_exercicios for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.objetivos o where o.id = objetivo_id and o.user_id = (select auth.uid()))
);
create policy "dono muda" on public.listas_de_exercicios for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.objetivos o where o.id = objetivo_id and o.user_id = (select auth.uid()))
  );
create policy "dono apaga" on public.listas_de_exercicios for delete to authenticated
  using (user_id = (select auth.uid()));

alter table public.exercicios enable row level security;
create policy "dono le" on public.exercicios for select to authenticated
  using (user_id = (select auth.uid()));
create policy "dono cria" on public.exercicios for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.listas_de_exercicios l where l.id = lista_id and l.user_id = (select auth.uid()))
);
create policy "dono muda" on public.exercicios for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.listas_de_exercicios l where l.id = lista_id and l.user_id = (select auth.uid()))
  );
create policy "dono apaga" on public.exercicios for delete to authenticated
  using (user_id = (select auth.uid()));

alter table public.tentativas_de_exercicio enable row level security;
create policy "dono le" on public.tentativas_de_exercicio for select to authenticated
  using (user_id = (select auth.uid()));
create policy "dono cria" on public.tentativas_de_exercicio for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.exercicios e where e.id = exercicio_id and e.user_id = (select auth.uid()))
);
create policy "dono apaga" on public.tentativas_de_exercicio for delete to authenticated
  using (user_id = (select auth.uid()));

-- sem conta, nada (a RLS já barra; aqui nem o acesso à tabela)
revoke all on public.listas_de_exercicios, public.exercicios, public.tentativas_de_exercicio from anon;
