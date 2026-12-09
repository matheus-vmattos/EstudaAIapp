-- Teste do objetivo "por conta própria" (tipo 'livre'): cria sem data, sem
-- banca e sem nota; guarda a trilha no edital; as questões da IA entram no
-- banco com o tipo 'livre' e a etapa no assunto, e quem estuda o mesmo
-- assunto as acha pelo filtro do app. Os objetivos que já existem continuam.
-- Tudo numa transação desfeita no fim. Qualquer falha para com "FALHOU: ...".

begin;

create function pg_temp.confere(ok boolean, o_que text) returns void language plpgsql as $$
begin
  if ok is not true then
    raise exception 'FALHOU: %', o_que;
  end if;
end $$;

create function pg_temp.gente(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-9300-' || lpad(n::text, 12, '0'))::uuid
$$;

insert into auth.users (id) values (pg_temp.gente(1)), (pg_temp.gente(2)), (pg_temp.gente(3));

-- o enum ganhou o valor sem perder os antigos
select pg_temp.confere(
  (select array_agg(e order by e) from unnest(enum_range(null::public.tipo_objetivo)) e)::text[]
    @> array['concurso', 'enem', 'faculdade', 'livre', 'oab', 'vestibular'],
  'o tipo de objetivo perdeu um valor ou não tem livre');

-- quem já estuda para concurso não muda
select set_config('request.jwt.claim.sub', pg_temp.gente(3)::text, true);
set local role authenticated;
insert into public.objetivos (tipo, titulo, banca, data_prova, nota_minima)
  values ('concurso', 'Banestes', 'FCC', '2027-01-24', 6);
reset role;

-- Dona Elaine: inglês, sem prova
select set_config('request.jwt.claim.sub', pg_temp.gente(1)::text, true);
set local role authenticated;
insert into public.objetivos (id, tipo, titulo, banca, data_prova, nota_minima, edital)
  values ('00000000-0000-4000-9300-0000000000a1', 'livre', 'Inglês', null, null, null,
    '{"nome":"Inglês","banca":"","dataProva":"","materias":[{"nome":"Inglês","questoes":10,"peso":1,"texto":""}],
      "livre":{"assunto":"Inglês","paraQue":"","nivel":1,"ouvir":true,"trilha":[]}}');
select pg_temp.confere((select count(*) = 1 from public.objetivos where tipo = 'livre'), 'não criou o objetivo livre');

-- a trilha chegou da IA: o app grava no edital
update public.objetivos
  set edital = jsonb_set(edital, '{livre,trilha}', '["Cumprimentar e se apresentar", "Números, preços e horas"]')
  where id = '00000000-0000-4000-9300-0000000000a1';
select pg_temp.confere(
  (select jsonb_array_length(edital -> 'livre' -> 'trilha') = 2 from public.objetivos where id = '00000000-0000-4000-9300-0000000000a1'),
  'a trilha não ficou guardada');

-- as questões da IA dela entram com o tipo livre e a etapa no assunto
select pg_temp.confere(
  (select (public.guardar_questoes(jsonb_build_array(jsonb_build_object(
    'tipo', 'livre', 'formato', 'multipla', 'materia', 'Inglês',
    'assunto', 'Cumprimentar e se apresentar', 'nivel', 'facil',
    'enunciado', 'Como se diz "bom dia" em inglês?',
    'alternativas', jsonb_build_object('A', 'Good morning', 'B', 'Good night', 'C', 'Goodbye', 'D', 'Hello', 'E', 'Thanks'),
    'gabarito', 'A', 'resolucao', 'Good morning é o cumprimento da manhã.'
  ))) -> 0 ? 'id')),
  'o banco recusou a questão do objetivo livre');
select pg_temp.confere(
  (select count(*) = 1 from public.questoes
    where tipo = 'livre' and materia = 'Inglês' and assunto = 'Cumprimentar e se apresentar'),
  'a questão não ficou com o tipo livre e a etapa');
reset role;

-- outra pessoa não vê o objetivo dela; a questão, só quando sair do privado
update public.questoes set situacao = 'em_teste' where tipo = 'livre';
select set_config('request.jwt.claim.sub', pg_temp.gente(2)::text, true);
set local role authenticated;
select pg_temp.confere((select count(*) = 0 from public.objetivos), 'a outra pessoa vê o objetivo da Dona Elaine');
-- o filtro do app: do mesmo tipo (ou de base), no formato, da matéria
select pg_temp.confere(
  (select count(*) = 1 from public.questoes
    where (tipo = 'livre' or tipo is null) and formato = 'multipla' and materia = 'Inglês'
      and situacao in ('privada', 'em_teste', 'publica')),
  'quem estuda inglês por conta própria não acha a questão em teste');
reset role;

-- o concurso continua igual
select pg_temp.confere(
  (select count(*) = 1 from public.objetivos
    where user_id = pg_temp.gente(3) and tipo = 'concurso' and banca = 'FCC' and nota_minima = 6),
  'o objetivo de concurso mudou');

rollback;
