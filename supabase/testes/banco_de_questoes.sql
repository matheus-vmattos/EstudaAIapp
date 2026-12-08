-- Teste do banco compartilhado de questões. SQL puro, tudo numa transação
-- desfeita no fim: roda no Postgres do CI e, se preciso, no banco de verdade
-- sem deixar rastro (por isso as contagens olham só as criadas aqui: criado_em
-- = now(), o início da transação). Qualquer falha para com "FALHOU: ...".

begin;

create function pg_temp.confere(ok boolean, o_que text) returns void language plpgsql as $$
begin
  if ok is not true then
    raise exception 'FALHOU: %', o_que;
  end if;
end $$;

-- entra como a pessoa (ou anônimo, com null)
create function pg_temp.como(quem uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(quem::text, ''), true);
end $$;

-- uma questão válida de múltipla escolha, com o enunciado dado
create function pg_temp.questao(enunciado text, gabarito text default 'B') returns jsonb
language sql as $$
  select jsonb_build_object(
    'tipo', 'vestibular', 'formato', 'multipla', 'materia', 'Matemática',
    'assunto', 'Desvio padrão', 'nivel', 'medio', 'enunciado', enunciado,
    'alternativas', jsonb_build_object('A', '1', 'B', '2', 'C', '4', 'D', '8', 'E', '16'),
    'gabarito', gabarito,
    'resolucao', 'A variância é 4; o desvio padrão é a raiz dela, 2.',
    'comentarios', jsonb_build_object('C', 'Essa é a variância.'),
    'enganos', jsonb_build_object('C', 'parou na variância')
  )
$$;

-- gente: A gera, B e mais 30 respondem
insert into auth.users (id, email)
select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'teste' || n || '@banco.test'
from generate_series(1, 32) n;
insert into public.objetivos (user_id, tipo, titulo)
select id, 'vestibular', 'Medicina' from auth.users where email like '%@banco.test';

create function pg_temp.gente(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid
$$;

-- responde como a pessoa n
create function pg_temp.responder(n int, q uuid, letra text) returns void language plpgsql as $$
begin
  perform pg_temp.como(pg_temp.gente(n));
  set local role authenticated;
  insert into public.respostas (objetivo_id, questao_id, materia, marcada, certa)
  select o.id, q::text, 'Matemática', letra, false
  from public.objetivos o where o.user_id = pg_temp.gente(n);
  reset role;
end $$;

-- ---------- a chave de texto (a mesma do app) ----------
select pg_temp.confere(public.chave_de_texto('Matemática  Financeira') = 'matematica financeira', 'chave 1');
select pg_temp.confere(public.chave_de_texto('LÍNGUA PORTUGUESA') = 'lingua portuguesa', 'chave 2');
select pg_temp.confere(public.chave_de_texto(' Ética, Compliance e ESG ') = 'etica compliance e esg', 'chave 3');
select pg_temp.confere(public.chave_de_texto('Noções de Probabilidade/Estatística') = 'nocoes de probabilidade estatistica', 'chave 4');
select pg_temp.confere(public.chave_de_texto(null) = '', 'chave 5');

-- ---------- guardar ----------
create temp table r (j jsonb);
grant all on r to authenticated;
select pg_temp.como(pg_temp.gente(1));
set local role authenticated;
insert into r select public.guardar_questoes(jsonb_build_array(
  pg_temp.questao('Se a variância de um conjunto é 4, o desvio padrão é'),
  pg_temp.questao('Questão com gabarito que não existe', 'F'),
  pg_temp.questao('Se a variância de um conjunto é 4, o desvio padrão é'),
  pg_temp.questao('Questão sem alternativas') - 'alternativas',
  pg_temp.questao('Questão de tipo inventado') || '{"tipo":"mestrado"}',
  pg_temp.questao('Comentário em letra que não existe') || '{"comentarios":{"Z":"x"}}',
  pg_temp.questao('Alternativas numa lista') || '{"alternativas":["1","2","3","4","5"]}',
  pg_temp.questao('Comentários num texto solto') || '{"comentarios":"tudo certo"}',
  pg_temp.questao('Alternativa vazia') || '{"alternativas":{"A":" ","B":"2","C":"4","D":"8","E":"16"}}',
  '"não é objeto"'::jsonb
));
reset role;
select pg_temp.confere((select j -> 0 ? 'id' from r), 'a válida entra');
select pg_temp.confere((select j -> 1 ->> 'erro' = 'invalida' from r), 'gabarito F fica de fora');
select pg_temp.confere((select j -> 2 ->> 'id' = j -> 0 ->> 'id' from r), 'a repetida vira a mesma');
select pg_temp.confere((select j -> 3 ->> 'erro' = 'invalida' from r), 'sem alternativas fica de fora');
select pg_temp.confere((select j -> 4 ->> 'erro' = 'invalida' from r), 'tipo inventado fica de fora');
select pg_temp.confere((select j -> 5 ->> 'erro' = 'invalida' from r), 'comentário em letra estranha fica de fora');
select pg_temp.confere((select j -> 6 ->> 'erro' = 'invalida' from r), 'alternativas em lista ficam de fora');
select pg_temp.confere((select j -> 7 ->> 'erro' = 'invalida' from r), 'comentários soltos ficam de fora');
select pg_temp.confere((select j -> 8 ->> 'erro' = 'invalida' from r), 'alternativa vazia fica de fora');
select pg_temp.confere((select j -> 9 ->> 'erro' = 'invalida' from r), 'item que não é objeto fica de fora');
select pg_temp.confere((select count(*) = 1 from public.questoes where materia_chave = 'matematica' and criado_em = now()), 'só uma gravada');
select pg_temp.confere((select situacao = 'privada' and origem = 'ia_do_aluno' and autor_id = pg_temp.gente(1)
  from public.questoes where id = (select (j -> 0 ->> 'id')::uuid from r)), 'nasce privada, do aluno');

-- certo/errado
select pg_temp.como(pg_temp.gente(1));
set local role authenticated;
select pg_temp.confere(public.guardar_questoes(jsonb_build_array(jsonb_build_object(
  'tipo', 'concurso', 'formato', 'certo_errado', 'materia', 'Direito', 'banca', 'Cebraspe',
  'enunciado', 'Julgue: o desvio padrão é a raiz quadrada da variância.',
  'alternativas', '{"C":"Certo","E":"Errado"}'::jsonb, 'gabarito', 'c',
  'resolucao', 'Por definição, o desvio padrão é a raiz da variância.'
))) -> 0 ? 'id', 'certo/errado entra (gabarito minúsculo vira maiúsculo)');
reset role;

-- ---------- quem vê o quê ----------
select pg_temp.como(pg_temp.gente(1));
set local role authenticated;
select pg_temp.confere((select count(*) = 2 from public.questoes where situacao = 'privada' and criado_em = now()), 'A vê as privadas dele');
reset role;
select pg_temp.como(pg_temp.gente(2));
set local role authenticated;
select pg_temp.confere((select count(*) = 0 from public.questoes where criado_em = now()), 'B não vê a privada de A');
do $$ begin
  insert into public.questoes (tipo, formato, materia, enunciado, alternativas, gabarito, resolucao, origem, impressao)
  values ('enem', 'multipla', 'X', 'xxxxxxxxxxxx', '{}', 'A', 'xxxxxxxxxxxx', 'curada', 'x');
  raise exception 'FALHOU: aluno gravou direto na tabela';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  perform autor_id from public.questoes;
  raise exception 'FALHOU: autor_id aparece na API';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  perform public.reavaliar_questao(gen_random_uuid());
  raise exception 'FALHOU: aluno chamou a função interna';
exception when insufficient_privilege then null;
end $$;
reset role;

select pg_temp.como(null);
set local role anon;
do $$ begin
  perform public.guardar_questoes('[]'::jsonb);
  raise exception 'FALHOU: anônimo guardou';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  perform 1 from public.questoes;
  raise exception 'FALHOU: anônimo leu';
exception when insufficient_privilege then null;
end $$;
reset role;

-- ---------- a impressão guarda sinais e números ----------
select pg_temp.como(pg_temp.gente(31));
create temp table imp as select public.guardar_questoes(jsonb_build_array(
  pg_temp.questao('Calcule o resultado de 2 + 3.'),
  pg_temp.questao('Calcule o resultado de 2 - 3.'),
  pg_temp.questao('Calcule o resultado de 2,5 x 2.'),
  pg_temp.questao('Calcule o resultado de 25 x 2.'),
  pg_temp.questao('  CALCULE o resultado   de 2 + 3. ')
)) j;
select pg_temp.confere((select count(distinct e ->> 'id') = 4 and min(imp.j -> 0 ->> 'id') = min(imp.j -> 4 ->> 'id')
  from imp, jsonb_array_elements(imp.j) e),
  'sinais e vírgula separam questões; espaço e maiúscula não');

-- ---------- a vida da questão ----------
create temp table q1 as select (j -> 0 ->> 'id')::uuid id from r;
grant select on q1 to authenticated;
-- A responde a própria: vai para o teste
select pg_temp.responder(1, (select id from q1), 'B');
select pg_temp.confere((select situacao = 'em_teste' and respostas_n = 1 and acertos_n = 1
  from public.questoes where id = (select id from q1)), 'A respondeu: em teste');
select pg_temp.como(pg_temp.gente(2));
set local role authenticated;
select pg_temp.confere((select count(*) = 1 from public.questoes where situacao = 'em_teste' and criado_em = now()), 'B vê a em teste');
reset role;
-- B responde duas vezes: conta uma; o "certa" do app não vale, vale o gabarito
select pg_temp.responder(2, (select id from q1), 'C');
select pg_temp.responder(2, (select id from q1), 'B');
select pg_temp.confere((select respostas_n = 2 and acertos_n = 1 and marcadas = '{"B":1,"C":1}'::jsonb
  from public.questoes where id = (select id from q1)), 'segunda resposta de B não conta');
-- B apaga as respostas e responde de novo: continua contando uma
select pg_temp.como(pg_temp.gente(2));
set local role authenticated;
delete from public.respostas where questao_id = (select id::text from q1);
reset role;
select pg_temp.responder(2, (select id from q1), 'B');
select pg_temp.responder(2, (select id from q1), 'B');
select pg_temp.confere((select respostas_n = 2 and acertos_n = 1
  from public.questoes where id = (select id from q1)), 'apagar e responder de novo não vira voto novo');
select pg_temp.como(pg_temp.gente(2));
set local role authenticated;
do $$
begin
  perform 1 from public.votos_de_questao;
  raise exception 'FALHOU: aluno leu os votos';
exception when insufficient_privilege then null;
end $$;
reset role;
-- mais 18 pessoas, quase todas no gabarito: pública
select pg_temp.responder(n, (select id from q1), case when n % 6 = 0 then 'C' else 'B' end)
from generate_series(3, 20) n;
select pg_temp.confere((select situacao = 'publica' and respostas_n = 20
  from public.questoes where id = (select id from q1)), '20 respostas, sem denúncia: pública');

-- resposta de questão do conteúdo curado (id de arquivo) não mexe no banco
select pg_temp.como(pg_temp.gente(3));
set local role authenticated;
insert into public.respostas (objetivo_id, questao_id, materia, marcada, certa)
select id, 'banestes-bancarios-p2#1', 'Conhecimentos Bancários', 'A', true from public.objetivos;
reset role;

-- gabarito errado: a turma marca outra letra
select pg_temp.como(pg_temp.gente(1));
set local role authenticated;
create temp table q2 as select (public.guardar_questoes(jsonb_build_array(
  pg_temp.questao('Questão com gabarito errado: variância 9, desvio padrão?', 'A')
)) -> 0 ->> 'id')::uuid id;
reset role;
select pg_temp.responder(n, (select id from q2), case when n <= 3 then 'A' else 'C' end)
from generate_series(1, 9) n;
select pg_temp.confere((select situacao = 'em_teste' from public.questoes where id = (select id from q2)),
  'com 9 respostas ainda não decide');
select pg_temp.responder(10, (select id from q2), 'C');
select pg_temp.confere((select situacao = 'retirada' from public.questoes where id = (select id from q2)),
  '10 respostas, outra letra na frente: retirada');
select pg_temp.como(pg_temp.gente(5));
set local role authenticated;
select pg_temp.confere((select count(*) = 0 from public.questoes where id = (select id from q2)),
  'a retirada some para todos');
reset role;
-- gerar de novo a retirada não a traz de volta
select pg_temp.como(pg_temp.gente(4));
set local role authenticated;
select pg_temp.confere(public.guardar_questoes(jsonb_build_array(
  pg_temp.questao('Questão com gabarito errado: variância 9, desvio padrão?', 'A')
)) -> 0 ->> 'erro' = 'retirada', 'a retirada não volta');
reset role;

-- denúncias: do autor retira na hora; de outros, duas retiram a em teste
select pg_temp.como(pg_temp.gente(1));
set local role authenticated;
create temp table q3 as select (public.guardar_questoes(jsonb_build_array(
  pg_temp.questao('Questão que o próprio autor denuncia depois de responder')
)) -> 0 ->> 'id')::uuid id;
reset role;
select pg_temp.responder(1, (select id from q3), 'B');
select pg_temp.como(pg_temp.gente(1));
set local role authenticated;
insert into public.denuncias_de_questao (questao_id, motivo) select id, 'enunciado_confuso' from q3;
reset role;
select pg_temp.confere((select situacao = 'retirada' from public.questoes where id = (select id from q3)),
  'denúncia do autor retira');

select pg_temp.como(pg_temp.gente(1));
set local role authenticated;
create temp table q4 as select (public.guardar_questoes(jsonb_build_array(
  pg_temp.questao('Questão que dois colegas denunciam')
)) -> 0 ->> 'id')::uuid id;
reset role;
select pg_temp.responder(1, (select id from q4), 'B');
select pg_temp.como(pg_temp.gente(2));
set local role authenticated;
insert into public.denuncias_de_questao (questao_id, motivo, texto) select id, 'gabarito_errado', 'acho que é C' from q4;
do $$ begin
  insert into public.denuncias_de_questao (questao_id, motivo) select id, 'outro' from q4;
  raise exception 'FALHOU: denunciou duas vezes';
exception when unique_violation then null;
end $$;
reset role;
select pg_temp.confere((select situacao = 'em_teste' from public.questoes where id = (select id from q4)),
  'uma denúncia de colega ainda não retira');
select pg_temp.como(pg_temp.gente(3));
set local role authenticated;
insert into public.denuncias_de_questao (questao_id, motivo) select id, 'gabarito_errado' from q4;
reset role;
select pg_temp.confere((select situacao = 'retirada' and denuncias_n = 2 from public.questoes where id = (select id from q4)),
  'duas denúncias retiram a em teste');

-- quem não vê a questão não denuncia
select pg_temp.como(pg_temp.gente(1));
set local role authenticated;
create temp table q5 as select (public.guardar_questoes(jsonb_build_array(
  pg_temp.questao('Questão privada que ninguém mais vê')
)) -> 0 ->> 'id')::uuid id;
reset role;
select pg_temp.como(pg_temp.gente(2));
set local role authenticated;
do $$ begin
  insert into public.denuncias_de_questao (questao_id, motivo) select id, 'outro' from q5;
  raise exception 'FALHOU: denunciou a privada de outro';
exception when insufficient_privilege then null;
end $$;
reset role;

-- a mesma questão gerada por duas pessoas já vai para o teste
select pg_temp.como(pg_temp.gente(2));
set local role authenticated;
select pg_temp.confere(public.guardar_questoes(jsonb_build_array(
  pg_temp.questao('Questão privada que ninguém mais vê')
)) -> 0 ->> 'id' = (select id::text from q5), 'gerada de novo por outro: a mesma');
reset role;
select pg_temp.confere((select situacao = 'em_teste' from public.questoes where id = (select id from q5)),
  'gerada por duas pessoas: em teste');

-- ---------- cota do dia ----------
select pg_temp.como(pg_temp.gente(6));
set local role authenticated;
select public.guardar_questoes((select jsonb_agg(pg_temp.questao('Lote da cota número ' || n || ' x' || k))
  from generate_series(1, 60) n)) from generate_series(1, 6) k;
do $$ begin
  perform public.guardar_questoes((select jsonb_agg(pg_temp.questao('Lote que estoura a cota ' || n))
    from generate_series(1, 60) n));
  raise exception 'FALHOU: passou de 400 no dia';
exception when raise_exception then
  if sqlerrm like 'FALHOU%' then raise; end if;
end $$;
do $$ begin
  perform public.guardar_questoes((select jsonb_agg(pg_temp.questao('Lote grande demais ' || n))
    from generate_series(1, 61) n));
  raise exception 'FALHOU: aceitou lote de 61';
exception when invalid_parameter_value then null;
end $$;
reset role;

-- ---------- conteúdo curado (semear_questoes) ----------
create function pg_temp.curada(gabarito text default 'B') returns jsonb language sql as $$
  select (pg_temp.questao('Questão curada de base: variância 4, desvio padrão?', gabarito) - 'tipo')
    || '{"chave":"teste-base-01","areas":["matematica"],"fontes":["conta conferida em Python"]}'
$$;
select pg_temp.confere(public.semear_questoes(jsonb_build_array(pg_temp.curada())) = 1, 'semeia uma');
create temp table c1 as select id from public.questoes where chave = 'teste-base-01';
grant select on c1 to authenticated;
select pg_temp.confere((select situacao = 'publica' and origem = 'curada' and tipo is null
  and areas = '{matematica}' and autor_id is null from public.questoes where id = (select id from c1)),
  'curada nasce pública, de base, sem autor');
select pg_temp.como(pg_temp.gente(7));
set local role authenticated;
select pg_temp.confere((select count(*) = 1 from public.questoes
  where tipo is null and areas && '{matematica,logica}' and id = (select id from c1)),
  'aluno acha a de base pela área');
do $$ begin
  perform public.semear_questoes('[]'::jsonb);
  raise exception 'FALHOU: aluno semeou';
exception when insufficient_privilege then null;
end $$;
reset role;
-- a turma contesta: a curada não sai, fica para revisar
select pg_temp.responder(n, (select id from c1), 'D') from generate_series(21, 30) n;
select pg_temp.confere((select situacao = 'publica' and revisar from public.questoes where id = (select id from c1)),
  'curada contestada fica pública e marcada para revisar');
-- semear de novo com outro gabarito: mesmo id, contagem zerada, revisão limpa
select public.semear_questoes(jsonb_build_array(pg_temp.curada('D')));
select pg_temp.confere((select id = (select id from c1) and gabarito = 'D' and respostas_n = 0
  and marcadas = '{}'::jsonb and not revisar from public.questoes where chave = 'teste-base-01'),
  'semear de novo mantém o id e zera a contagem se o gabarito mudou');
do $$ begin
  perform public.semear_questoes(jsonb_build_array(pg_temp.curada() - 'fontes' || '{"chave":"teste-base-02"}'));
  raise exception 'FALHOU: curada sem fonte entrou';
exception when check_violation then null;
end $$;

-- ---------- apagar a conta ----------
select pg_temp.como(pg_temp.gente(1));
set local role authenticated;
select public.apagar_minha_conta();
reset role;
select pg_temp.confere((select count(*) = 0 from public.questoes where id = (select id from q3)),
  'a retirada de quem saiu é apagada');
select pg_temp.confere((select autor_id is null and situacao = 'publica' from public.questoes where id = (select id from q1)),
  'a pública fica, sem autor');
select pg_temp.confere((select respostas_n = 20 from public.questoes where id = (select id from q1)),
  'a contagem fica');

select 'banco de questões: tudo certo' as resultado;
rollback;
