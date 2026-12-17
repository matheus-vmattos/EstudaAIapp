-- Teste das questões dos alunos: desligado até o professor ligar; quem é
-- de fora (ou só pediu para entrar) não manda; com "passam por mim", a
-- questão espera e só o autor e o professor a veem; o aluno não se aprova;
-- aprovada, a turma toda vê; sem aprovação, entra direto; o professor
-- corrige, aprova e apaga; o autor apaga a dele. Transação desfeita no fim.

begin;

create function pg_temp.confere(ok boolean, o_que text) returns void language plpgsql as $$
begin
  if ok is not true then
    raise exception 'FALHOU: %', o_que;
  end if;
end $$;

create function pg_temp.gente(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-9600-' || lpad(n::text, 12, '0'))::uuid
$$;

create function pg_temp.recusa(sql text) returns boolean language plpgsql as $$
begin
  execute sql;
  return false;
exception when others then
  return true;
end $$;

create function pg_temp.ser(n int) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claim.sub', pg_temp.gente(n)::text, true);
  set local role authenticated;
end $$;

create function pg_temp.q(gabarito text) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object(
    'enunciado', '1/2 + 1/4 = ?',
    'alternativas', '[{"letra":"A","texto":"1/4"},{"letra":"B","texto":"1/2"},{"letra":"C","texto":"3/4"},{"letra":"D","texto":"1"},{"letra":"E","texto":"2"}]'::jsonb,
    'gabarito', gabarito))
$$;

-- 1 João (professor), 2 Fernanda, 3 Alice, 4 Bruno (só pediu), 5 de fora
insert into auth.users (id) values (pg_temp.gente(1)), (pg_temp.gente(2)), (pg_temp.gente(3)),
  (pg_temp.gente(4)), (pg_temp.gente(5));

select pg_temp.ser(1);
insert into public.turmas (nome) values ('Matemática · 8º B');
create temp table t as select id, codigo from public.turmas;
grant select on t to authenticated;
select pg_temp.confere((select not alunos_criam and aprovar_questoes from public.turmas),
  'padrão errado (devia começar desligado e com aprovação)');
select pg_temp.confere((select x -> 0 ->> 'alunos_criam' = 'false' and (x -> 0 ->> 'questoes_esperando')::int = 0
  from public.minhas_turmas() x), 'minhas_turmas sem os campos novos');

select pg_temp.ser(2);
select public.entrar_na_turma(codigo, 'Fernanda S.') from t;
select pg_temp.ser(3);
select public.entrar_na_turma(codigo, 'Alice R.') from t;
select pg_temp.ser(4);
select public.entrar_na_turma(codigo, 'Bruno L.') from t;
select pg_temp.ser(1);
update public.membros_da_turma set situacao = 'dentro' where user_id in (pg_temp.gente(2), pg_temp.gente(3));

-- ---- desligado: ninguém manda ----
select pg_temp.ser(2);
select pg_temp.confere(pg_temp.recusa($$insert into public.questoes_da_turma (turma_id, nome, questoes)
  select id, 'Frações', pg_temp.q('C') from t$$), 'mandou com a opção desligada');
select pg_temp.confere(pg_temp.recusa($$update public.turmas set alunos_criam = true$$)
  or (select count(*) = 0 from public.turmas where alunos_criam), 'aluno ligou sozinho');

select pg_temp.ser(1);
update public.turmas set alunos_criam = true;

-- ---- ligado, com aprovação ----
select pg_temp.ser(2);
select pg_temp.confere(pg_temp.recusa($$insert into public.questoes_da_turma (turma_id, nome, questoes, situacao)
  select id, 'x', pg_temp.q('C'), 'aprovada' from t$$), 'a aluna mandou já aprovada');
insert into public.questoes_da_turma (turma_id, nome, origem, questoes)
  select id, 'Frações equivalentes', 'ia', pg_temp.q('C') from t;
create temp table qf as select id from public.questoes_da_turma;
grant select on qf to authenticated;
select pg_temp.confere((select situacao = 'esperando' and autor_id = pg_temp.gente(2) from public.questoes_da_turma),
  'não ficou esperando o professor');
select pg_temp.confere(pg_temp.recusa($$update public.questoes_da_turma set situacao = 'aprovada'$$)
  or (select situacao = 'esperando' from public.questoes_da_turma), 'a aluna se aprovou');
select pg_temp.confere(pg_temp.recusa($$insert into public.questoes_da_turma (turma_id, nome, questoes)
  select id, 'x', pg_temp.q('F') from t$$), 'aceitou gabarito F');
select pg_temp.confere(pg_temp.recusa($$insert into public.questoes_da_turma (turma_id, autor_id, nome, questoes)
  select id, '00000000-0000-4000-9600-000000000003', 'x', pg_temp.q('A') from t$$), 'mandou em nome da colega');

select pg_temp.ser(3);
select pg_temp.confere((select count(*) = 0 from public.questoes_da_turma), 'a colega viu antes de aprovar');
select pg_temp.ser(4);
select pg_temp.confere(pg_temp.recusa($$insert into public.questoes_da_turma (turma_id, nome, questoes)
  select id, 'x', pg_temp.q('A') from t$$), 'quem só pediu para entrar mandou');
select pg_temp.ser(5);
select pg_temp.confere(pg_temp.recusa($$insert into public.questoes_da_turma (turma_id, nome, questoes)
  select id, 'x', pg_temp.q('A') from t$$), 'de fora mandou');

-- ---- o professor vê, corrige e aprova ----
select pg_temp.ser(1);
select pg_temp.confere((select (x -> 0 ->> 'questoes_esperando')::int = 1 from public.minhas_turmas() x),
  'o professor não viu a que espera');
update public.questoes_da_turma set questoes = pg_temp.q('B'), nome = 'Frações (corrigida)', situacao = 'aprovada';
select pg_temp.confere(pg_temp.recusa($$update public.questoes_da_turma set autor_id = '00000000-0000-4000-9600-000000000001'$$),
  'o professor trocou o autor');

select pg_temp.ser(3);
select pg_temp.confere((select count(*) = 1 and bool_and(questoes -> 0 ->> 'gabarito' = 'B') from public.questoes_da_turma),
  'a turma não viu a aprovada (corrigida)');
select pg_temp.confere(pg_temp.recusa($$delete from public.questoes_da_turma$$)
  or (select count(*) = 1 from public.questoes_da_turma), 'a colega apagou a questão da outra');
select pg_temp.ser(5);
select pg_temp.confere((select count(*) = 0 from public.questoes_da_turma), 'de fora viu o treino');

-- ---- sem aprovação, entra direto ----
select pg_temp.ser(1);
update public.turmas set aprovar_questoes = false;
select pg_temp.ser(3);
insert into public.questoes_da_turma (turma_id, nome, questoes) select id, 'Porcentagem', pg_temp.q('A') from t;
select pg_temp.confere((select situacao = 'aprovada' and origem = 'escrita' from public.questoes_da_turma where nome = 'Porcentagem'),
  'sem aprovação não entrou direto');
-- o autor apaga a dele
delete from public.questoes_da_turma where nome = 'Porcentagem';
select pg_temp.confere((select count(*) = 1 from public.questoes_da_turma), 'a autora não apagou a dela');

-- ---- o professor apaga; sair da turma tira o treino ----
select pg_temp.ser(1);
select pg_temp.confere((select count(*) = 0 from public.atividades_da_turma), 'contou como atividade');
select pg_temp.ser(2);
delete from public.membros_da_turma where user_id = pg_temp.gente(2);
select pg_temp.confere((select count(*) = 1 from public.questoes_da_turma), 'a autora não vê mais a dela');
select pg_temp.ser(1);
delete from public.questoes_da_turma;
select pg_temp.confere((select count(*) = 0 from public.questoes_da_turma), 'o professor não apagou');

reset role;
delete from auth.users where id = pg_temp.gente(1);
select pg_temp.confere((select count(*) = 0 from public.turmas), 'apagar o professor deixou a turma');

rollback;
