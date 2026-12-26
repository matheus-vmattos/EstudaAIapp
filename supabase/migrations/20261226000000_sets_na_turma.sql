-- Sets na turma (canvas "Sets na turma", telas 5 a 7). O professor manda um
-- set seu inteiro para a turma, com as partes dele.
--   sets_da_turma: uma cópia do set. As questões vão junto porque as da IA do
--     professor são privadas: o aluno não as leria no banco. É treino, então o
--     gabarito vai (como o Treino da turma). "Atividade com nota" não passa por
--     aqui: vira uma atividades_da_turma, com a correção no servidor.
--   respostas_do_set: a última resposta do aluno a cada questão. Dela saem o
--     "3/10" do aluno e o andamento por parte do professor. Não conta na nota
--     das atividades nem no ranking.
-- Mandar de novo o mesmo set para a mesma turma atualiza a cópia; o que os
-- alunos já fizeram continua (é por questão).
-- Só acrescenta: nada do que existe muda (minhas_turmas ganha um campo).

create table public.sets_da_turma (
  id uuid primary key default gen_random_uuid(),
  turma_id uuid not null references public.turmas (id) on delete cascade,
  -- de qual set veio ("seu:<uuid>"): mandar de novo atualiza
  origem text not null check (char_length(origem) between 1 and 140),
  titulo text not null check (char_length(trim(titulo)) between 1 and 80),
  -- [{"set": "...", "titulo": "...", "ids": ["...", ...]}]
  partes jsonb not null
    check (public.partes_do_set_validas(partes) and jsonb_array_length(partes) >= 1),
  -- cada questão uma vez, com o id que as partes usam
  questoes jsonb not null check (
    jsonb_typeof(questoes) = 'array'
    and jsonb_array_length(questoes) between 1 and 300
    and pg_column_size(questoes) <= 1500000
    and not jsonb_path_exists(questoes, '$[*] ? (!(@.gabarito like_regex "^[A-E]$"))')
    and not jsonb_path_exists(questoes, '$[*] ? (!(@.id.type() == "string" && @.enunciado.type() == "string"))')
  ),
  enviado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (turma_id, origem)
);
create trigger marcar_atualizado before update on public.sets_da_turma
  for each row execute function public.marcar_atualizado();

create table public.respostas_do_set (
  set_id uuid not null references public.sets_da_turma (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  questao_id text not null check (char_length(questao_id) between 1 and 120),
  letra text not null check (letra ~ '^[A-E]$'),
  certa boolean not null,
  respondida_em timestamptz not null default now(),
  primary key (set_id, user_id, questao_id)
);
create index on public.respostas_do_set (user_id);

-- Quem corrige é o banco. A resposta pode chegar dias depois, da fila do
-- aparelho: se o set, a questão ou o aluno já não estão na turma, ela é
-- deixada de lado sem erro (a fila não trava); se já há uma mais nova, fica a
-- mais nova.
create function public.corrigir_resposta_do_set() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  t uuid;
  g text;
begin
  select s.turma_id,
      jsonb_path_query_first(s.questoes, '$[*] ? (@.id == $q)', jsonb_build_object('q', new.questao_id)) ->> 'gabarito'
    into t, g from public.sets_da_turma s where s.id = new.set_id;
  if t is null or g is null or not public.esta_na_turma(t) then
    return null;
  end if;
  new.respondida_em := least(new.respondida_em, now());
  if tg_op = 'UPDATE' and new.respondida_em < old.respondida_em then
    return null;
  end if;
  new.certa := new.letra = g;
  return new;
end $$;
revoke all on function public.corrigir_resposta_do_set() from public, anon, authenticated;
create trigger corrigir before insert or update on public.respostas_do_set
  for each row execute function public.corrigir_resposta_do_set();

alter table public.sets_da_turma enable row level security;
create policy "professor ou aluno le" on public.sets_da_turma for select to authenticated
  using (public.dono_da_turma(turma_id) or public.esta_na_turma(turma_id));
create policy "professor manda" on public.sets_da_turma for insert to authenticated
  with check (public.dono_da_turma(turma_id));
create policy "professor atualiza" on public.sets_da_turma for update to authenticated
  using (public.dono_da_turma(turma_id)) with check (public.dono_da_turma(turma_id));
create policy "professor tira" on public.sets_da_turma for delete to authenticated
  using (public.dono_da_turma(turma_id));
revoke insert, update on public.sets_da_turma from authenticated;
grant insert (turma_id, origem, titulo, partes, questoes) on public.sets_da_turma to authenticated;
grant update (turma_id, origem, titulo, partes, questoes) on public.sets_da_turma to authenticated;

alter table public.respostas_do_set enable row level security;
create policy "aluno ou professor le" on public.respostas_do_set for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.sets_da_turma s
      where s.id = set_id and public.dono_da_turma(s.turma_id)
    )
  );
-- estar na turma quem confere é o gatilho (sem erro para a fila)
create policy "aluno responde" on public.respostas_do_set for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "aluno responde de novo" on public.respostas_do_set for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke insert, update, delete on public.respostas_do_set from authenticated;
grant insert (set_id, questao_id, letra, respondida_em) on public.respostas_do_set to authenticated;
grant update (set_id, questao_id, letra, respondida_em) on public.respostas_do_set to authenticated;

revoke all on public.sets_da_turma, public.respostas_do_set from anon;

-- os sets das turmas em que a pessoa é aluna, sem as questões (só os ids):
-- as questões vêm quando ela abre o set
create function public.sets_para_mim() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id, 'turma_id', t.id, 'turma', t.nome,
    'professor', coalesce(nullif(trim(p.nome), ''), 'o professor'),
    'titulo', s.titulo, 'partes', s.partes,
    'enviado_em', s.enviado_em, 'atualizado_em', s.atualizado_em,
    'minhas', coalesce((
      select jsonb_agg(jsonb_build_object('q', r.questao_id, 'certa', r.certa, 'em', r.respondida_em))
      from public.respostas_do_set r where r.set_id = s.id and r.user_id = auth.uid()
    ), '[]'::jsonb)
  ) order by s.enviado_em desc), '[]'::jsonb)
  from public.membros_da_turma m
  join public.turmas t on t.id = m.turma_id
  join public.sets_da_turma s on s.turma_id = t.id
  left join public.perfis p on p.user_id = t.dono_id
  where m.user_id = auth.uid() and m.situacao = 'dentro'
$$;

-- o andamento da turma em cada parte (só o professor): quantos começaram,
-- quantos terminaram e o acerto de quem respondeu
create function public.andamento_dos_sets(p_turma uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.dono_da_turma(p_turma) then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id, 'origem', s.origem, 'titulo', s.titulo, 'enviado_em', s.enviado_em,
      'questoes', jsonb_array_length(s.questoes),
      'partes', (
        select jsonb_agg(jsonb_build_object(
          'titulo', x.p ->> 'titulo',
          'total', jsonb_array_length(x.p -> 'ids'),
          'comecaram', a.comecaram, 'terminaram', a.terminaram, 'pct', a.pct
        ) order by x.i)
        from jsonb_array_elements(s.partes) with ordinality as x(p, i)
        cross join lateral (
          select count(*)::int as comecaram,
            count(*) filter (where u.n >= jsonb_array_length(x.p -> 'ids'))::int as terminaram,
            round(100.0 * sum(u.certas) / nullif(sum(u.n), 0))::int as pct
          from (
            select r.user_id, count(*) as n, count(*) filter (where r.certa) as certas
            from public.respostas_do_set r
            join public.membros_da_turma m
              on m.turma_id = p_turma and m.user_id = r.user_id and m.situacao = 'dentro'
            where r.set_id = s.id and x.p -> 'ids' ? r.questao_id
            group by r.user_id
          ) u
        ) a
      )
    ) order by s.enviado_em desc)
    from public.sets_da_turma s where s.turma_id = p_turma
  ), '[]'::jsonb);
end $$;

revoke all on function public.sets_para_mim(), public.andamento_dos_sets(uuid) from public, anon;
grant execute on function public.sets_para_mim(), public.andamento_dos_sets(uuid) to authenticated;

-- as turmas da pessoa: + os sets que o aluno ainda não começou (o número da aba)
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
        )) else 0 end,
      'sets_novos', case when m.situacao = 'dentro' then coalesce((
        select jsonb_agg(s.id) from public.sets_da_turma s
        where s.turma_id = t.id and not exists (
          select 1 from public.respostas_do_set r
          where r.set_id = s.id and r.user_id = auth.uid()
        )), '[]'::jsonb) else '[]'::jsonb end
    )
    from public.membros_da_turma m
    join public.turmas t on t.id = m.turma_id
    left join public.perfis p on p.user_id = t.dono_id
    where m.user_id = auth.uid()
  ) s
$$;
