-- Teste das turmas: o professor cria e convida; o aluno vê o convite, pede
-- para entrar e espera a aprovação; só quem está dentro abre a atividade, e
-- sem o gabarito até entregar; a correção é do banco (o aluno não escolhe se
-- acertou) e a entrega vale uma vez; o ranking só sai se o professor ligar;
-- cartões vão para a turma toda ou para um colega só; quem é de fora não vê
-- nada. Tudo numa transação desfeita no fim.

begin;

create function pg_temp.confere(ok boolean, o_que text) returns void language plpgsql as $$
begin
  if ok is not true then
    raise exception 'FALHOU: %', o_que;
  end if;
end $$;

create function pg_temp.gente(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-9500-' || lpad(n::text, 12, '0'))::uuid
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

-- 1 João (professor), 2 Fernanda, 3 Alice, 4 Bruno, 5 de fora
insert into auth.users (id) values (pg_temp.gente(1)), (pg_temp.gente(2)), (pg_temp.gente(3)),
  (pg_temp.gente(4)), (pg_temp.gente(5));
update public.perfis set nome = 'João Pereira' where user_id = pg_temp.gente(1);

-- o código sai certo e não repete
select pg_temp.confere(
  (select count(distinct public.novo_codigo_de_turma()) = 200 from generate_series(1, 200)),
  'o código repetiu em 200');
select pg_temp.confere(public.novo_codigo_de_turma() ~ '^[A-HJKMNP-Z2-9]{8}$', 'código com letra confusa');

-- ---- João cria a turma ----
select pg_temp.ser(1);
insert into public.turmas (nome) values ('Matemática · 8º B');
create temp table t as select id, codigo from public.turmas;
grant select on t to authenticated;
select pg_temp.confere((select dono_id from public.turmas) = pg_temp.gente(1), 'dono não é o João');
select pg_temp.confere((select aprovar and ranking = 'desligado' from public.turmas), 'padrão errado');
-- o código não se escolhe
select pg_temp.confere(pg_temp.recusa($$update public.turmas set codigo = 'AAAAAAAA'$$), 'mudou o código à mão');
select pg_temp.confere(pg_temp.recusa($$insert into public.turmas (nome, dono_id) values ('x', '00000000-0000-4000-9500-000000000002')$$),
  'criou turma em nome de outro');

-- ---- de fora não vê ----
select pg_temp.ser(5);
select pg_temp.confere((select count(*) = 0 from public.turmas), 'de fora viu a turma');
select pg_temp.confere(pg_temp.recusa($$insert into public.membros_da_turma (turma_id, apelido, situacao)
  select id, 'x', 'dentro' from t$$), 'entrou sem convite');

-- ---- Fernanda vê o convite e pede ----
select pg_temp.ser(2);
select pg_temp.confere(
  (select (public.ver_convite(lower(substr(codigo, 1, 4)) || '-' || lower(substr(codigo, 5))) ->> 'professor') = 'João Pereira' from t),
  'o convite (com traço e minúsculas) não mostrou o professor');
select pg_temp.confere(public.ver_convite('ZZZZZZZZ') is null, 'convite inventado achou turma');
select pg_temp.confere((select public.entrar_na_turma(codigo, 'Fernanda S.') ->> 'situacao' = 'pedido' from t), 'não ficou em pedido');
-- pedindo, vê o nome da turma, mas não a atividade nem os colegas
select pg_temp.confere((select count(*) = 1 from public.turmas), 'quem pediu não vê o nome da turma');
select pg_temp.confere(pg_temp.recusa($$update public.membros_da_turma set situacao = 'dentro'$$)
  or (select situacao = 'pedido' from public.membros_da_turma), 'aluno se aprovou sozinho');

select pg_temp.ser(3);
select pg_temp.confere((select public.entrar_na_turma(codigo, 'Alice R.') ->> 'situacao' = 'pedido' from t), 'Alice não pediu');
select pg_temp.ser(4);
select pg_temp.confere((select public.entrar_na_turma(codigo, 'Bruno L.') ->> 'situacao' = 'pedido' from t), 'Bruno não pediu');

-- ---- João aceita e passa uma atividade ----
select pg_temp.ser(1);
select pg_temp.confere((select (x -> 0 ->> 'pedidos')::int = 3 from public.minhas_turmas() x), 'minhas_turmas sem os pedidos');
update public.membros_da_turma set situacao = 'dentro';
select pg_temp.confere((select count(*) = 3 from public.membros_da_turma where situacao = 'dentro'), 'não aceitou');
insert into public.atividades_da_turma (turma_id, nome, questoes)
  select id, 'Multiplicação de frações', '[
    {"enunciado":"2/3 × 4/5 = ?","alternativas":[{"letra":"A","texto":"6/8"},{"letra":"B","texto":"8/15"},{"letra":"C","texto":"10/12"},{"letra":"D","texto":"6/15"},{"letra":"E","texto":"8/8"}],"gabarito":"B","resolucao":"8/15","comentarios":{"C":"multiplicou em cruz"}},
    {"enunciado":"1/2 × 1/2 = ?","alternativas":[{"letra":"A","texto":"1/4"},{"letra":"B","texto":"1/2"},{"letra":"C","texto":"1"},{"letra":"D","texto":"2/4"},{"letra":"E","texto":"2"}],"gabarito":"A","resolucao":"1/4"}
  ]'::jsonb from t;
create temp table at as select id from public.atividades_da_turma;
grant select on at to authenticated;
select pg_temp.confere(pg_temp.recusa($$insert into public.atividades_da_turma (turma_id, nome, questoes)
  select id, 'x', '[{"enunciado":"?","gabarito":"F"}]' from t$$), 'aceitou gabarito F');

-- ---- de fora não abre nem entrega ----
select pg_temp.ser(5);
select pg_temp.confere((select public.abrir_atividade(id) is null from at), 'de fora abriu a atividade');
select pg_temp.confere(pg_temp.recusa($$select public.entregar_atividade(id, '["B","A"]') from at$$), 'de fora entregou');
select pg_temp.confere((select public.atividades_para_mim(id) = '[]'::jsonb from t), 'de fora viu as atividades');

-- ---- Fernanda: abre sem gabarito, entrega, vê a correção ----
select pg_temp.ser(2);
select pg_temp.confere((select count(*) = 0 from public.atividades_da_turma), 'aluno leu a tabela com gabarito');
select pg_temp.confere((select public.abrir_atividade(id) -> 'questoes' -> 0 ? 'gabarito' = false from at), 'o gabarito foi para o aluno antes de entregar');
select pg_temp.confere((select (public.atividades_para_mim(id) -> 0 ->> 'entregue')::boolean = false from t), 'já constava entregue');
select pg_temp.confere(pg_temp.recusa($$select public.entregar_atividade(id, '["B"]') from at$$), 'entregou com letras a menos');
select pg_temp.confere((select public.entregar_atividade(id, '["B","A"]') -> 'questoes' -> 0 ->> 'gabarito' = 'B' from at),
  'depois de entregar não veio a correção');
-- entregar de novo não muda
select public.entregar_atividade(id, '["C","C"]') from at;
select pg_temp.confere((select count(*) = 2 and bool_and(certa) from public.respostas_da_atividade), 'a segunda entrega mudou as respostas');
select pg_temp.confere(pg_temp.recusa($$insert into public.respostas_da_atividade (atividade_id, user_id, n, letra, certa)
  select id, '00000000-0000-4000-9500-000000000002', 0, 'C', true from at$$), 'aluno gravou resposta (e o acerto) à mão');

select pg_temp.ser(3);
select public.entregar_atividade(id, '["C",null]') from at;
select pg_temp.confere((select count(*) = 2 from public.respostas_da_atividade), 'Alice viu as respostas dos colegas');
select pg_temp.confere((select count(*) filter (where certa) = 0 from public.respostas_da_atividade), 'em branco contou como certa');

-- ranking desligado: aluno não vê
select pg_temp.confere((select public.ranking_da_turma(id) = '[]'::jsonb from t), 'ranking apareceu desligado');

-- ---- João vê tudo e liga o ranking ----
select pg_temp.ser(1);
select pg_temp.confere((select count(*) = 4 from public.respostas_da_atividade), 'o professor não viu as respostas');
select pg_temp.confere((select jsonb_array_length(public.ranking_da_turma(id)) = 3 from t), 'o professor não viu o ranking');
update public.turmas set ranking = 'cinco';

select pg_temp.ser(3);
select pg_temp.confere(
  (select r -> 0 ->> 'apelido' = 'Fernanda S.' and (r -> 0 ->> 'pct')::int = 100
     and (r -> 0 ->> 'questoes')::int = 2
     and (r -> 1 ->> 'eu')::boolean and (r -> 1 ->> 'pct')::int = 0
     and r -> 2 ->> 'posicao' is null and (r -> 2 ->> 'questoes')::int = 0
   from (select public.ranking_da_turma(id) r from t) x),
  'ranking errado (ordem, nota, quem não fez)');

-- ---- cartões: Fernanda manda só para a Alice ----
select pg_temp.ser(2);
insert into public.grupos_de_cartoes (turma_id, para_id, nome, cartoes)
  select id, pg_temp.gente(3), 'Frações em 2 cartões',
    '[{"frente":"2/3 × 4/5?","verso":"8/15"},{"frente":"2/3 ÷ 4/5?","verso":"5/6"}]' from t;
select pg_temp.confere(pg_temp.recusa($$insert into public.grupos_de_cartoes (turma_id, para_id, nome, cartoes)
  select id, '00000000-0000-4000-9500-000000000005', 'x', '[{"frente":"a","verso":"b"}]' from t$$),
  'mandou cartão para alguém de fora');
select pg_temp.confere(pg_temp.recusa($$insert into public.grupos_de_cartoes (turma_id, nome, cartoes)
  select id, 'x', '[{"frente":1}]' from t$$), 'aceitou cartão sem verso');
select pg_temp.ser(3);
select pg_temp.confere((select count(*) = 1 from public.grupos_de_cartoes), 'Alice não recebeu');
select pg_temp.ser(4);
select pg_temp.confere((select count(*) = 0 from public.grupos_de_cartoes), 'Bruno viu o que era só da Alice');
select pg_temp.confere((select count(*) = 3 from public.membros_da_turma), 'aluno não vê os colegas para mandar cartão');
-- o professor modera
select pg_temp.ser(1);
select pg_temp.confere((select count(*) = 1 from public.grupos_de_cartoes), 'o professor não viu os cartões');

-- ---- sair, trocar convite, convite vencido ----
select pg_temp.ser(4);
delete from public.membros_da_turma where user_id = pg_temp.gente(4);
select pg_temp.confere((select count(*) = 0 from public.turmas), 'quem saiu ainda vê a turma');
select pg_temp.ser(1);
select pg_temp.confere((select public.trocar_convite(id, 1) <> codigo from t), 'não trocou o código');
update public.turmas set convite_vence_em = now() - interval '1 minute';
reset role;
create temp table c2 as select codigo from public.turmas;
grant select on c2 to authenticated;
select pg_temp.ser(5);
select pg_temp.confere((select (public.ver_convite(codigo) ->> 'vencido')::boolean from c2), 'convite vencido não avisou');
select pg_temp.confere(pg_temp.recusa($$select public.entrar_na_turma(codigo, 'x') from c2$$), 'entrou com convite vencido');
select pg_temp.confere(pg_temp.recusa($$select public.entrar_na_turma('ZZZZZZZZ', 'x')$$), 'entrou com convite que não existe');
select pg_temp.confere(pg_temp.recusa($$select public.trocar_convite(id, 7) from t$$), 'de fora trocou o convite');
reset role;
select set_config('request.jwt.claim.sub', '', true);
set local role authenticated;
select pg_temp.confere(pg_temp.recusa($$select public.entrar_na_turma(codigo, 'x') from c2$$), 'sem sessão entrou');
reset role;

-- apagar a conta do professor leva a turma e tudo dela
delete from auth.users where id = pg_temp.gente(1);
select pg_temp.confere((select count(*) = 0 from public.turmas)
  and (select count(*) = 0 from public.respostas_da_atividade)
  and (select count(*) = 0 from public.grupos_de_cartoes), 'apagar o professor deixou restos');

rollback;
