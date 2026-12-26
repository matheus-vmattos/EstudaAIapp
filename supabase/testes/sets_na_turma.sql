-- Teste dos sets na turma: o professor manda e atualiza; o aluno de dentro lê
-- e responde (quem corrige é o banco); quem é de fora não vê nada; o andamento
-- por parte só o professor lê. Tudo numa transação desfeita no fim. Qualquer
-- falha para com "FALHOU: ...".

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
create function pg_temp.entra(n int) returns void language sql as $$
  select set_config('request.jwt.claim.sub', pg_temp.gente(n)::text, true)
$$;
create function pg_temp.q(id text, g text) returns jsonb language sql as $$
  select jsonb_build_object('id', id, 'enunciado', 'Quanto é ' || id || '?', 'gabarito', g,
    'alternativas', '[{"letra":"A","texto":"1"},{"letra":"B","texto":"2"}]'::jsonb)
$$;

-- 1: professor; 2 e 3: alunos; 4: pediu e espera; 5: de fora
insert into auth.users (id) select pg_temp.gente(n) from generate_series(1, 5) n;
select pg_temp.entra(1);
set local role authenticated;
insert into public.turmas (nome, aprovar) values ('8º B', false);
reset role;
create temp table tt as select id, codigo from public.turmas where dono_id = pg_temp.gente(1);
grant select on tt to authenticated;
insert into public.membros_da_turma (turma_id, user_id, apelido, situacao)
  select tt.id, pg_temp.gente(n), 'Aluno ' || n, case when n = 4 then 'pedido' else 'dentro' end
  from tt, generate_series(2, 4) n;

-- o professor manda Frações com 2 partes e um tudo junto
set local role authenticated;
insert into public.sets_da_turma (turma_id, origem, titulo, partes, questoes)
  select id, 'seu:fracoes', 'Frações',
    '[{"set":"ia:1","titulo":"Soma","ids":["s1","s2"]},{"set":"cx:div","titulo":"Divisão","ids":["d1"]},{"set":"mix:1","titulo":"Tudo junto","ids":["s1","d1"]}]',
    jsonb_build_array(pg_temp.q('s1', 'A'), pg_temp.q('s2', 'B'), pg_temp.q('d1', 'A'))
  from tt;
reset role;
create temp table ss as select id from public.sets_da_turma;
grant select on ss to authenticated;
set local role authenticated;

-- malformado não entra
do $$ begin
  insert into public.sets_da_turma (turma_id, origem, titulo, partes, questoes)
    select id, 'seu:x', 'X', '[]', jsonb_build_array(pg_temp.q('s1', 'A')) from tt;
  raise exception 'FALHOU: set sem partes entrou';
exception when check_violation then null;
end $$;
do $$ begin
  insert into public.sets_da_turma (turma_id, origem, titulo, partes, questoes)
    select id, 'seu:x', 'X', '[{"set":"a","titulo":"A","ids":["s1"]}]', '[{"enunciado":"sem id","gabarito":"A"}]' from tt;
  raise exception 'FALHOU: questão sem id entrou';
exception when check_violation then null;
end $$;

-- o aluno 2 vê o set e responde
select pg_temp.entra(2);
select pg_temp.confere(
  (select jsonb_array_length(public.sets_para_mim()) = 1
    and public.sets_para_mim() -> 0 ->> 'turma' = '8º B'
    and public.sets_para_mim() -> 0 -> 'minhas' = '[]'::jsonb),
  'o aluno recebe o set, sem nada feito');
select pg_temp.confere(
  (select public.minhas_turmas() -> 0 -> 'sets_novos' = jsonb_build_array((select id from ss))),
  'o set não começado conta como novo');
select pg_temp.confere((select jsonb_array_length(questoes) = 3 from public.sets_da_turma), 'o aluno abre as questões');
insert into public.respostas_do_set (set_id, questao_id, letra) select id, 's1', 'A' from ss;
insert into public.respostas_do_set (set_id, questao_id, letra) select id, 's2', 'A' from ss;
select pg_temp.confere(
  (select count(*) = 2 and bool_or(certa and questao_id = 's1') and bool_or(not certa and questao_id = 's2')
    from public.respostas_do_set), 'o banco corrige cada resposta');
select pg_temp.confere((select public.minhas_turmas() -> 0 -> 'sets_novos' = '[]'::jsonb), 'começou: não é mais novo');

-- responder de novo troca; uma mais velha (da fila) não desfaz a mais nova
insert into public.respostas_do_set (set_id, questao_id, letra) select id, 's2', 'B' from ss
  on conflict (set_id, user_id, questao_id) do update set set_id = excluded.set_id,
    questao_id = excluded.questao_id, letra = excluded.letra, respondida_em = excluded.respondida_em;
select pg_temp.confere((select certa from public.respostas_do_set where questao_id = 's2'), 'refazer vale a última');
insert into public.respostas_do_set (set_id, questao_id, letra, respondida_em) select id, 's2', 'A', now() - interval '1 day' from ss
  on conflict (set_id, user_id, questao_id) do update set letra = excluded.letra, respondida_em = excluded.respondida_em;
select pg_temp.confere((select certa from public.respostas_do_set where questao_id = 's2'), 'a mais velha não desfaz');
-- questão que não é do set: fica de lado, sem erro
insert into public.respostas_do_set (set_id, questao_id, letra) select id, 'zz', 'A' from ss;
select pg_temp.confere((select count(*) = 2 from public.respostas_do_set), 'questão de fora não entra');
-- o aluno não escolhe se acertou, nem muda o set
do $$ begin
  insert into public.respostas_do_set (set_id, questao_id, letra, certa) select id, 'd1', 'B', true from ss;
  raise exception 'FALHOU: o aluno disse que acertou';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  insert into public.respostas_do_set (set_id, user_id, questao_id, letra) select id, pg_temp.gente(3), 'd1', 'B' from ss;
  raise exception 'FALHOU: respondeu por outro';
exception when insufficient_privilege then null;
end $$;
update public.sets_da_turma set titulo = 'meu';
delete from public.sets_da_turma;
select pg_temp.confere((select titulo = 'Frações' from public.sets_da_turma), 'o aluno não muda nem apaga o set');
do $$ begin
  insert into public.sets_da_turma (turma_id, origem, titulo, partes, questoes)
    select id, 'seu:y', 'Y', '[{"set":"a","titulo":"A","ids":["s1"]}]', jsonb_build_array(pg_temp.q('s1', 'A')) from tt;
  raise exception 'FALHOU: o aluno mandou um set';
exception when insufficient_privilege then null;
end $$;
select pg_temp.confere((select public.andamento_dos_sets((select id from tt)) = '[]'::jsonb), 'o andamento é só do professor');

-- o aluno 3 não vê as respostas do 2
select pg_temp.entra(3);
select pg_temp.confere((select count(*) = 0 from public.respostas_do_set), 'colega não vê respostas');
insert into public.respostas_do_set (set_id, questao_id, letra) select id, 's1', 'B' from ss;

-- quem espera e quem é de fora não veem nem respondem
do $$ declare n int; begin
  foreach n in array array[4, 5] loop
    perform pg_temp.entra(n);
    perform pg_temp.confere((select count(*) = 0 from public.sets_da_turma), 'de fora não lê o set');
    perform pg_temp.confere((select public.sets_para_mim() = '[]'::jsonb), 'de fora não recebe');
    insert into public.respostas_do_set (set_id, questao_id, letra) select id, 's1', 'A' from ss;
    perform pg_temp.confere((select count(*) = 0 from public.respostas_do_set), 'de fora não responde');
  end loop;
end $$;

-- o professor vê o andamento por parte
select pg_temp.entra(1);
create temp table an as select public.andamento_dos_sets((select id from tt)) -> 0 as s;
select pg_temp.confere(
  (select s -> 'partes' -> 0 @> '{"titulo":"Soma","total":2,"comecaram":2,"terminaram":1,"pct":67}' from an),
  'Soma: 2 começaram, 1 terminou, 67%');
select pg_temp.confere(
  (select s -> 'partes' -> 1 @> '{"titulo":"Divisão","total":1,"comecaram":0,"terminaram":0,"pct":null}' from an),
  'Divisão: ninguém');
select pg_temp.confere(
  (select s -> 'partes' -> 2 @> '{"titulo":"Tudo junto","comecaram":2,"terminaram":0}' from an),
  'Tudo junto conta as mesmas questões');

-- manda de novo com mais uma parte: atualiza a mesma cópia e nada se perde
insert into public.sets_da_turma (turma_id, origem, titulo, partes, questoes)
  select id, 'seu:fracoes', 'Frações 2',
    '[{"set":"ia:1","titulo":"Soma","ids":["s1","s2"]},{"set":"ia:2","titulo":"Multiplicação","ids":["m1"]}]',
    jsonb_build_array(pg_temp.q('s1', 'A'), pg_temp.q('s2', 'B'), pg_temp.q('m1', 'A'))
  from tt
  on conflict (turma_id, origem) do update set turma_id = excluded.turma_id, origem = excluded.origem,
    titulo = excluded.titulo, partes = excluded.partes, questoes = excluded.questoes;
select pg_temp.confere(
  (select count(*) = 1 and min(titulo) = 'Frações 2' and min(id::text) = (select id::text from ss) from public.sets_da_turma),
  'mandar de novo atualiza a mesma cópia');
select pg_temp.confere((select count(*) = 3 from public.respostas_do_set), 'as respostas dos alunos ficam');
-- o professor não responde por eles
insert into public.respostas_do_set (set_id, questao_id, letra) select id, 'm1', 'A' from ss;
select pg_temp.confere((select count(*) = 3 from public.respostas_do_set), 'professor não entra no andamento');

-- outro professor não mexe nesta turma
select pg_temp.entra(5);
insert into public.turmas (nome) values ('Outra');
delete from public.sets_da_turma;
select pg_temp.entra(1);
select pg_temp.confere((select count(*) = 1 from public.sets_da_turma), 'outro professor não apaga');

-- o aluno que saiu não conta mais, e a resposta atrasada dele não dá erro
select pg_temp.entra(2);
delete from public.membros_da_turma where user_id = pg_temp.gente(2);
insert into public.respostas_do_set (set_id, questao_id, letra) select id, 's1', 'B' from ss
  on conflict (set_id, user_id, questao_id) do update set letra = excluded.letra, respondida_em = excluded.respondida_em;
select pg_temp.confere((select public.sets_para_mim() = '[]'::jsonb), 'saiu: não recebe mais');
select pg_temp.entra(1);
select pg_temp.confere(
  (select public.andamento_dos_sets((select id from tt)) -> 0 -> 'partes' -> 0 @> '{"comecaram":1,"terminaram":0}'),
  'quem saiu não conta');

-- tirar o set leva as respostas
delete from public.sets_da_turma;
select pg_temp.confere((select count(*) = 0 from public.respostas_do_set), 'tirar apaga as respostas');
select pg_temp.entra(3);
insert into public.respostas_do_set (set_id, questao_id, letra) select id, 's1', 'A' from ss;
reset role;

select pg_temp.confere(
  not has_table_privilege('anon', 'public.sets_da_turma', 'select')
  and not has_table_privilege('anon', 'public.respostas_do_set', 'select')
  and not has_function_privilege('anon', 'public.sets_para_mim()', 'execute')
  and not has_function_privilege('anon', 'public.andamento_dos_sets(uuid)', 'execute'),
  'sem conta, nada');

rollback;
