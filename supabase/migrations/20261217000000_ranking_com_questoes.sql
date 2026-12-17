-- Ranking da turma com o número de questões de cada um: a % soma todas as
-- atividades entregues, e o número mostra quanto ela cobre (100% de 1
-- questão não parece 100% de 20). Só a função muda; nenhum dado.

create or replace function public.ranking_da_turma(p_turma uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  modo text;
  professor boolean := public.dono_da_turma(p_turma);
begin
  select ranking into modo from public.turmas where id = p_turma;
  if not found or not (professor or (public.esta_na_turma(p_turma) and modo <> 'desligado')) then
    return '[]'::jsonb;
  end if;
  return coalesce((
    with notas as (
      select m.user_id, m.apelido,
        s.pct, coalesce(s.questoes, 0) as questoes
      from public.membros_da_turma m
      left join lateral (
        select round(100.0 * count(*) filter (where r.certa) / nullif(count(*), 0)) as pct,
          count(*)::int as questoes
        from public.respostas_da_atividade r
        join public.atividades_da_turma a on a.id = r.atividade_id
        where a.turma_id = p_turma and r.user_id = m.user_id
      ) s on true
      where m.turma_id = p_turma and m.situacao = 'dentro'
    ), postos as (
      select *, case when pct is null then null else rank() over (order by pct desc nulls last) end as posicao,
        row_number() over (order by pct desc nulls last, apelido) as linha
      from notas
    )
    select jsonb_agg(jsonb_build_object(
      'posicao', posicao, 'apelido', apelido, 'pct', pct, 'questoes', questoes, 'eu', user_id = auth.uid()
    ) order by linha)
    from postos
    where professor or modo = 'todos' or linha <= 5 or user_id = auth.uid()
  ), '[]'::jsonb);
end $$;
