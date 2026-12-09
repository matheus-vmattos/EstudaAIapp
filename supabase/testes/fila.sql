-- Teste da fila de envio do app: o que foi feito sem internet sobe depois,
-- talvez mais de uma vez (a resposta voltou sem a confirmação chegar). O
-- reenvio é o mesmo pedido do app (insert ... on conflict ... do nothing /
-- do update) e não pode duplicar nada nem contar a questão duas vezes. Tudo
-- numa transação desfeita no fim. Qualquer falha para com "FALHOU: ...".

begin;

create function pg_temp.confere(ok boolean, o_que text) returns void language plpgsql as $$
begin
  if ok is not true then
    raise exception 'FALHOU: %', o_que;
  end if;
end $$;

create function pg_temp.gente(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-9200-' || lpad(n::text, 12, '0'))::uuid
$$;

insert into auth.users (id) values (pg_temp.gente(1)), (pg_temp.gente(2));

-- uma questão do banco compartilhado, para ver a contagem
create function pg_temp.questao(enunciado text) returns jsonb language sql as $$
  select jsonb_build_object(
    'tipo', 'concurso', 'formato', 'multipla', 'materia', 'Conhecimentos Bancários',
    'assunto', 'SFN', 'nivel', 'medio', 'enunciado', enunciado,
    'alternativas', jsonb_build_object('A', 'a', 'B', 'b', 'C', 'c', 'D', 'd', 'E', 'e'),
    'gabarito', 'C', 'resolucao', 'O CMN normatiza; o Banco Central executa.'
  )
$$;

select set_config('request.jwt.claim.sub', pg_temp.gente(1)::text, true);
set local role authenticated;
insert into public.objetivos (id, tipo, titulo) values ('00000000-0000-4000-9200-0000000000a1', 'concurso', 'Banestes');
create temp table q on commit drop as
  select (public.guardar_questoes(jsonb_build_array(pg_temp.questao('Quem normatiza o Sistema Financeiro Nacional?'))) -> 0 ->> 'id')::uuid as id;
reset role;
-- a da IA de outra pessoa (pública) é a que conta para todo mundo
update public.questoes set situacao = 'publica' where id = (select id from q);

-- duas vezes o mesmo lote da fila (o primeiro subiu e a confirmação se perdeu)
select set_config('request.jwt.claim.sub', pg_temp.gente(1)::text, true);
set local role authenticated;
insert into public.respostas (id, objetivo_id, questao_id, materia, topico, marcada, certa, segundos, respondida_em) values
  ('00000000-0000-4000-9200-0000000000f1', '00000000-0000-4000-9200-0000000000a1', (select id from q)::text, 'Conhecimentos Bancários', null, 'C', true, 40, '2026-12-09T08:00:00Z'),
  ('00000000-0000-4000-9200-0000000000f2', '00000000-0000-4000-9200-0000000000a1', 'banestes-cb#1', 'Conhecimentos Bancários', 'SFN', 'A', false, 30, '2026-12-09T08:01:00Z')
  on conflict (id) do nothing;
insert into public.respostas (id, objetivo_id, questao_id, materia, topico, marcada, certa, segundos, respondida_em) values
  ('00000000-0000-4000-9200-0000000000f1', '00000000-0000-4000-9200-0000000000a1', (select id from q)::text, 'Conhecimentos Bancários', null, 'C', true, 40, '2026-12-09T08:00:00Z'),
  ('00000000-0000-4000-9200-0000000000f2', '00000000-0000-4000-9200-0000000000a1', 'banestes-cb#1', 'Conhecimentos Bancários', 'SFN', 'A', false, 30, '2026-12-09T08:01:00Z'),
  ('00000000-0000-4000-9200-0000000000f3', '00000000-0000-4000-9200-0000000000a1', 'banestes-cb#2', 'Conhecimentos Bancários', null, 'B', true, 20, '2026-12-09T08:02:00Z')
  on conflict (id) do nothing;
select pg_temp.confere((select count(*) = 3 from public.respostas), 'reenviar duplicou a resposta');
select pg_temp.confere(
  (select respondida_em = '2026-12-09T08:00:00Z' from public.respostas where id = '00000000-0000-4000-9200-0000000000f1'),
  'a hora da resposta é a do aparelho, não a do envio');

-- revisões: a última versão vence; dias: um por dia
insert into public.revisoes_de_cartao (objetivo_id, cartao_id, agenda, primeira_revisao, atualizado_em) values
  ('00000000-0000-4000-9200-0000000000a1', 'cb#c1', '{"due":"2026-12-10"}', '2026-12-09T08:00:00Z', '2026-12-09T08:00:00Z')
  on conflict (user_id, objetivo_id, cartao_id) do update set agenda = excluded.agenda, atualizado_em = excluded.atualizado_em;
insert into public.revisoes_de_cartao (objetivo_id, cartao_id, agenda, primeira_revisao, atualizado_em) values
  ('00000000-0000-4000-9200-0000000000a1', 'cb#c1', '{"due":"2026-12-12"}', '2026-12-09T08:00:00Z', '2026-12-09T09:00:00Z')
  on conflict (user_id, objetivo_id, cartao_id) do update set agenda = excluded.agenda, atualizado_em = excluded.atualizado_em;
insert into public.dias_de_estudo (dia) values ('2026-12-08'), ('2026-12-09') on conflict (user_id, dia) do nothing;
insert into public.dias_de_estudo (dia) values ('2026-12-09') on conflict (user_id, dia) do nothing;
select pg_temp.confere((select count(*) = 1 and max(agenda ->> 'due') = '2026-12-12' from public.revisoes_de_cartao), 'revisão reenviada duplicou ou ficou velha');
select pg_temp.confere((select count(*) = 2 from public.dias_de_estudo), 'dia reenviado duplicou');

-- o id de outra pessoa não entra pela fila de ninguém
select set_config('request.jwt.claim.sub', pg_temp.gente(2)::text, true);
select pg_temp.confere((select count(*) = 0 from public.respostas), 'a outra pessoa vê as respostas');
reset role;

-- a questão contou uma vez só
select pg_temp.confere(
  (select respostas_n = 1 and acertos_n = 1 from public.questoes where id = (select id from q)),
  'reenviar contou a questão de novo');

rollback;
