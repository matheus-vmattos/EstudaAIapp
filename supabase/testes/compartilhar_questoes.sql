-- Teste da escolha de compartilhar as questões geradas (Perfil). Tudo numa
-- transação desfeita no fim. Qualquer falha para com "FALHOU: ...".

begin;

create function pg_temp.confere(ok boolean, o_que text) returns void language plpgsql as $$
begin
  if ok is not true then
    raise exception 'FALHOU: %', o_que;
  end if;
end $$;

create function pg_temp.como(quem uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(quem::text, ''), true);
end $$;

create function pg_temp.gente(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-9000-' || lpad(n::text, 12, '0'))::uuid
$$;

create function pg_temp.questao(enunciado text) returns jsonb language sql as $$
  select jsonb_build_object(
    'tipo', 'concurso', 'formato', 'multipla', 'materia', 'Ética, Compliance e ESG',
    'assunto', 'Conflito de interesses', 'nivel', 'medio', 'enunciado', enunciado,
    'alternativas', jsonb_build_object('A', 'a', 'B', 'b', 'C', 'c', 'D', 'd', 'E', 'e'),
    'gabarito', 'C', 'resolucao', 'Declara o conflito e não participa.'
  )
$$;

create function pg_temp.guardar(n int, enunciado text) returns jsonb language plpgsql as $$
declare r jsonb;
begin
  perform pg_temp.como(pg_temp.gente(n));
  set local role authenticated;
  r := public.guardar_questoes(jsonb_build_array(pg_temp.questao(enunciado)));
  reset role;
  return r -> 0;
end $$;

create function pg_temp.responder(n int, q uuid) returns void language plpgsql as $$
begin
  perform pg_temp.como(pg_temp.gente(n));
  set local role authenticated;
  insert into public.respostas (objetivo_id, questao_id, materia, marcada, certa)
  select o.id, q::text, 'Ética', 'C', true from public.objetivos o where o.user_id = pg_temp.gente(n);
  reset role;
end $$;

create function pg_temp.compartilhar(n int, sim boolean) returns void language plpgsql as $$
begin
  perform pg_temp.como(pg_temp.gente(n));
  set local role authenticated;
  update public.perfis set compartilhar_questoes = sim where user_id = pg_temp.gente(n);
  reset role;
end $$;

-- quantas a pessoa n enxerga com esse enunciado
create function pg_temp.ve(n int, enunciado text) returns int language plpgsql as $$
declare k int;
begin
  perform pg_temp.como(pg_temp.gente(n));
  set local role authenticated;
  select count(*) into k from public.questoes where questoes.enunciado = ve.enunciado;
  reset role;
  return k;
end $$;

insert into auth.users (id, email)
select pg_temp.gente(n), 'comp' || n || '@banco.test' from generate_series(1, 3) n;
insert into public.objetivos (user_id, tipo, titulo)
select id, 'concurso', 'Banestes' from auth.users where email like 'comp%@banco.test';

-- conta nova compartilha (o padrão)
select pg_temp.confere(
  (select compartilhar_questoes from public.perfis where user_id = pg_temp.gente(1)), 'padrão ligado');

-- 1 desliga: a questão dela fica privada mesmo depois de responder
select pg_temp.compartilhar(1, false);
create temp table q1 as select (pg_temp.guardar(1, 'Questão gerada pela pessoa 1') ->> 'id')::uuid as id;
grant select on q1 to authenticated;
select pg_temp.responder(1, (select id from q1));
select pg_temp.confere(
  (select situacao = 'privada' and respostas_n = 1 from public.questoes where id = (select id from q1)),
  'desligado: continua privada');
select pg_temp.confere(pg_temp.ve(2, 'Questão gerada pela pessoa 1') = 0, 'outra pessoa não vê');

-- 2 gera a mesma: não ganha a do 1 (que não compartilha)
select pg_temp.confere(pg_temp.guardar(2, 'Questão gerada pela pessoa 1') = jsonb_build_object('i', 0, 'erro', 'repetida'),
  'repetida de quem não compartilha');
select pg_temp.confere(
  (select situacao = 'privada' from public.questoes where id = (select id from q1)), 'continua privada');

-- 1 liga de novo: a que já respondeu entra em teste
select pg_temp.compartilhar(1, true);
select pg_temp.confere(
  (select situacao = 'em_teste' from public.questoes where id = (select id from q1)), 'ligou: em teste');
select pg_temp.confere(pg_temp.ve(2, 'Questão gerada pela pessoa 1') = 1, 'agora a outra vê');

-- quem compartilha: a mesma gerada por outro vai para o teste na hora
create temp table q3 as select (pg_temp.guardar(3, 'Questão gerada pela pessoa 3') ->> 'id')::uuid as id;
select pg_temp.confere((pg_temp.guardar(2, 'Questão gerada pela pessoa 3') ->> 'id')::uuid = (select id from q3), 'mesmo id');
select pg_temp.confere(
  (select situacao = 'em_teste' from public.questoes where id = (select id from q3)), 'duas pessoas: em teste');

-- o aluno muda só o que pode: o plano continua só do servidor
select pg_temp.como(pg_temp.gente(2));
set local role authenticated;
do $$
begin
  begin
    update public.perfis set plano = 'premium' where user_id = pg_temp.gente(2);
    raise exception 'FALHOU: mudou o plano';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

rollback;
