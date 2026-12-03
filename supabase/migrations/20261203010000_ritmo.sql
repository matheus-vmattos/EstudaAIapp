-- Ritmo escolhido no cadastro e de onde veio o edital.

alter table public.objetivos
  -- id do catálogo do app (ex.: 'banestes-tb-2026'); null quando o edital foi colado
  add column catalogo_id text,
  add column minutos_por_dia smallint not null default 60
    check (minutos_por_dia between 10 and 600),
  -- de segunda a domingo
  add column dias_semana boolean[] not null default '{t,t,t,t,t,f,f}'
    check (cardinality(dias_semana) = 7),
  -- hora do lembrete diário (hora local do aparelho); null = sem lembrete
  add column lembrete time,
  add column resumo_semanal boolean not null default true;

-- um objetivo ativo por pessoa
create unique index objetivos_um_ativo on public.objetivos (user_id) where ativo;
