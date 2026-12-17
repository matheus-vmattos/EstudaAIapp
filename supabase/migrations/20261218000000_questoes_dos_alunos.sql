-- Alunos criam questões para a turma (canvas "Turmas · reforma", tela 4).
--   O professor decide: alunos_criam (desligado até ele ligar) e
--   aprovar_questoes (passam por ele antes de a turma ver).
--   questoes_da_turma: o conjunto que um aluno mandou (pela IA dele ou
--     escrito). Aprovado, vira o Treino da turma, com o nome de quem criou;
--     não conta nas atividades nem no ranking. O treino mostra o gabarito
--     (é para treinar, como as questões da pessoa).
-- Só acrescenta: nada do que existe muda (minhas_turmas ganha campos).

alter table public.turmas
  add column alunos_criam boolean not null default false,
  add column aprovar_questoes boolean not null default true;
grant insert (alunos_criam, aprovar_questoes) on public.turmas to authenticated;
grant update (alunos_criam, aprovar_questoes) on public.turmas to authenticated;

create table public.questoes_da_turma (
  id uuid primary key default gen_random_uuid(),
  turma_id uuid not null references public.turmas (id) on delete cascade,
  autor_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome text not null check (char_length(trim(nome)) between 1 and 120),
  -- como o aluno fez: pela IA dele ou escrevendo
  origem text not null default 'escrita' check (origem in ('ia', 'escrita')),
  questoes jsonb not null check (
    jsonb_typeof(questoes) = 'array'
    and jsonb_array_length(questoes) between 1 and 30
    and pg_column_size(questoes) <= 300000
    and not jsonb_path_exists(questoes, '$[*] ? (!(@.gabarito like_regex "^[A-E]$"))')
  ),
  -- esperando: só o autor e o professor veem; aprovada: a turma toda
  situacao text not null default 'esperando' check (situacao in ('esperando', 'aprovada')),
  criada_em timestamptz not null default now()
);
create index on public.questoes_da_turma (turma_id, criada_em);

-- quem manda não escolhe a situação: depende da turma
create function public.situacao_da_questao_nova() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.situacao := case
    when (select aprovar_questoes from public.turmas where id = new.turma_id) then 'esperando'
    else 'aprovada' end;
  return new;
end $$;
revoke all on function public.situacao_da_questao_nova() from public, anon, authenticated;
create trigger situacao_da_questao_nova before insert on public.questoes_da_turma
  for each row execute function public.situacao_da_questao_nova();

alter table public.questoes_da_turma enable row level security;
create policy "autor, professor ou turma le" on public.questoes_da_turma for select to authenticated
  using (
    autor_id = (select auth.uid())
    or public.dono_da_turma(turma_id)
    or (situacao = 'aprovada' and public.esta_na_turma(turma_id))
  );
-- manda quem está dentro, se o professor ligou
create policy "aluno manda" on public.questoes_da_turma for insert to authenticated
  with check (
    autor_id = (select auth.uid())
    and public.esta_na_turma(turma_id)
    and exists (select 1 from public.turmas t where t.id = questoes_da_turma.turma_id and t.alunos_criam)
  );
-- o professor corrige e aprova
create policy "professor corrige" on public.questoes_da_turma for update to authenticated
  using (public.dono_da_turma(turma_id)) with check (public.dono_da_turma(turma_id));
create policy "autor ou professor apaga" on public.questoes_da_turma for delete to authenticated
  using (autor_id = (select auth.uid()) or public.dono_da_turma(turma_id));
revoke insert, update on public.questoes_da_turma from authenticated;
grant insert (turma_id, nome, origem, questoes) on public.questoes_da_turma to authenticated;
grant update (nome, questoes, situacao) on public.questoes_da_turma to authenticated;
revoke all on public.questoes_da_turma from anon;

-- as turmas da pessoa: + as escolhas das questões dos alunos e quantas
-- esperam o professor
create or replace function public.minhas_turmas() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x ->> 'criada_em'), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', t.id, 'nome', t.nome, 'papel', 'professor', 'situacao', 'dentro',
      'codigo', t.codigo, 'convite_vence_em', t.convite_vence_em, 'aprovar', t.aprovar,
      'ranking', t.ranking, 'criada_em', t.criada_em,
      'alunos_criam', t.alunos_criam, 'aprovar_questoes', t.aprovar_questoes,
      'alunos', (select count(*) from public.membros_da_turma m where m.turma_id = t.id and m.situacao = 'dentro'),
      'pedidos', (select count(*) from public.membros_da_turma m where m.turma_id = t.id and m.situacao = 'pedido'),
      'atividades', (select count(*) from public.atividades_da_turma a where a.turma_id = t.id),
      'questoes_esperando', (select count(*) from public.questoes_da_turma q where q.turma_id = t.id and q.situacao = 'esperando')
    ) as x
    from public.turmas t where t.dono_id = auth.uid()
    union all
    select jsonb_build_object(
      'id', t.id, 'nome', t.nome, 'papel', 'aluno', 'situacao', m.situacao,
      'ranking', t.ranking, 'criada_em', m.entrou_em, 'apelido', m.apelido,
      'alunos_criam', t.alunos_criam, 'aprovar_questoes', t.aprovar_questoes,
      'professor', coalesce(nullif(trim(p.nome), ''), 'o professor'),
      'para_fazer', case when m.situacao = 'dentro' then (
        select count(*) from public.atividades_da_turma a
        where a.turma_id = t.id and not exists (
          select 1 from public.respostas_da_atividade r
          where r.atividade_id = a.id and r.user_id = auth.uid()
        )) else 0 end
    )
    from public.membros_da_turma m
    join public.turmas t on t.id = m.turma_id
    left join public.perfis p on p.user_id = t.dono_id
    where m.user_id = auth.uid()
  ) s
$$;
