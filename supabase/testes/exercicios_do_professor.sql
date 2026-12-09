-- Teste dos exercícios do professor: o objetivo 'escola' (criança, conta do
-- adulto), a lista com os exercícios e as tentativas. Só o dono vê e mexe;
-- ninguém pendura nada no objetivo ou na lista de outro; apagar a lista leva
-- os exercícios e as tentativas; reenviar a mesma tentativa não duplica; os
-- objetivos que já existem continuam. Tudo numa transação desfeita no fim.

begin;

create function pg_temp.confere(ok boolean, o_que text) returns void language plpgsql as $$
begin
  if ok is not true then
    raise exception 'FALHOU: %', o_que;
  end if;
end $$;

create function pg_temp.gente(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-9400-' || lpad(n::text, 12, '0'))::uuid
$$;

-- tenta e devolve se a conta recusou
create function pg_temp.recusa(sql text) returns boolean language plpgsql as $$
begin
  execute sql;
  return false;
exception when others then
  return true;
end $$;

insert into auth.users (id) values (pg_temp.gente(1)), (pg_temp.gente(2));

select pg_temp.confere(
  (select array_agg(e order by e) from unnest(enum_range(null::public.tipo_objetivo)) e)::text[]
    @> array['concurso', 'enem', 'escola', 'faculdade', 'livre', 'oab', 'vestibular'],
  'o tipo de objetivo perdeu um valor ou não tem escola');

-- a mãe do Gabriel (conta dela) cria o objetivo escola e uma lista
select set_config('request.jwt.claim.sub', pg_temp.gente(1)::text, true);
set local role authenticated;
insert into public.objetivos (id, tipo, titulo, edital)
  values ('00000000-0000-4000-9400-0000000000a1', 'escola', 'Gabriel · 4º ano',
    '{"nome":"Gabriel · 4º ano","banca":"","dataProva":"","materias":[],
      "escola":{"crianca":{"nome":"Gabriel","ano":"4º ano","autorizadoEm":"2026-12-09T20:00:00Z"}}}');
insert into public.listas_de_exercicios (id, objetivo_id, nome)
  values ('00000000-0000-4000-9400-0000000000b1', '00000000-0000-4000-9400-0000000000a1', 'Matemática · tarefa de 9/12');
insert into public.exercicios (id, lista_id, n, enunciado, resposta, unidade, dica, de_quem)
  values
  ('00000000-0000-4000-9400-0000000000c1', '00000000-0000-4000-9400-0000000000b1', 1, 'Quanto é 3 × 8?', '24', null, null, 'professor'),
  ('00000000-0000-4000-9400-0000000000c2', '00000000-0000-4000-9400-0000000000b1', 2,
   'A Ana tinha 45 figurinhas e ganhou mais 18. Com quantas ela ficou?', '63', 'figurinhas',
   'Some as dezenas primeiro: 40 + 10. Depois as unidades: 5 + 8.', 'ia');
insert into public.tentativas_de_exercicio (id, exercicio_id, digitada, certa, segundos)
  values ('00000000-0000-4000-9400-0000000000d1', '00000000-0000-4000-9400-0000000000c2', '53', false, 20);
-- a fila reenvia a mesma: não duplica
insert into public.tentativas_de_exercicio (id, exercicio_id, digitada, certa, segundos)
  values ('00000000-0000-4000-9400-0000000000d1', '00000000-0000-4000-9400-0000000000c2', '53', false, 20)
  on conflict (id) do nothing;
select pg_temp.confere((select count(*) = 1 from public.tentativas_de_exercicio), 'a tentativa reenviada duplicou');
-- o adulto confere a resposta da IA
update public.exercicios set conferido = true where id = '00000000-0000-4000-9400-0000000000c2';
select pg_temp.confere((select conferido from public.exercicios where id = '00000000-0000-4000-9400-0000000000c2'), 'não marcou conferido');
-- resposta vazia não entra
select pg_temp.confere(pg_temp.recusa($q$insert into public.exercicios (lista_id, n, enunciado, resposta, de_quem)
  values ('00000000-0000-4000-9400-0000000000b1', 3, 'Quanto é 2 + 2?', '  ', 'professor')$q$), 'aceitou resposta vazia');
select pg_temp.confere(pg_temp.recusa($q$insert into public.exercicios (lista_id, n, enunciado, resposta, de_quem)
  values ('00000000-0000-4000-9400-0000000000b1', 3, 'Quanto é 2 + 2?', '4', 'aluno')$q$), 'aceitou de_quem inválido');
reset role;

-- outra pessoa não vê nem pendura nada
select set_config('request.jwt.claim.sub', pg_temp.gente(2)::text, true);
set local role authenticated;
select pg_temp.confere((select count(*) = 0 from public.listas_de_exercicios), 'outra pessoa vê a lista');
select pg_temp.confere((select count(*) = 0 from public.exercicios), 'outra pessoa vê os exercícios');
select pg_temp.confere((select count(*) = 0 from public.tentativas_de_exercicio), 'outra pessoa vê as tentativas');
select pg_temp.confere(pg_temp.recusa($q$insert into public.listas_de_exercicios (objetivo_id, nome)
  values ('00000000-0000-4000-9400-0000000000a1', 'Intrusa')$q$), 'criou lista no objetivo de outra pessoa');
select pg_temp.confere(pg_temp.recusa($q$insert into public.exercicios (lista_id, n, enunciado, resposta, de_quem)
  values ('00000000-0000-4000-9400-0000000000b1', 9, 'Intrusa?', '1', 'professor')$q$), 'criou exercício na lista de outra pessoa');
select pg_temp.confere(pg_temp.recusa($q$insert into public.tentativas_de_exercicio (id, exercicio_id, digitada, certa)
  values (gen_random_uuid(), '00000000-0000-4000-9400-0000000000c1', '24', true)$q$), 'respondeu exercício de outra pessoa');
update public.exercicios set resposta = '99';
delete from public.listas_de_exercicios;
reset role;
select pg_temp.confere((select resposta = '24' from public.exercicios where id = '00000000-0000-4000-9400-0000000000c1'), 'outra pessoa mudou a resposta');
select pg_temp.confere((select count(*) = 1 from public.listas_de_exercicios), 'outra pessoa apagou a lista');

-- sem conta, nada
set local role anon;
select pg_temp.confere(pg_temp.recusa('select 1 from public.exercicios'), 'anon lê exercícios');
reset role;

-- apagar a lista leva os exercícios e as tentativas
select set_config('request.jwt.claim.sub', pg_temp.gente(1)::text, true);
set local role authenticated;
delete from public.listas_de_exercicios where id = '00000000-0000-4000-9400-0000000000b1';
reset role;
select pg_temp.confere((select count(*) = 0 from public.exercicios), 'sobrou exercício da lista apagada');
select pg_temp.confere((select count(*) = 0 from public.tentativas_de_exercicio), 'sobrou tentativa da lista apagada');

-- apagar a conta leva tudo
insert into public.listas_de_exercicios (id, user_id, objetivo_id, nome)
  values ('00000000-0000-4000-9400-0000000000b2', pg_temp.gente(1), '00000000-0000-4000-9400-0000000000a1', 'Outra');
delete from auth.users where id = pg_temp.gente(1);
select pg_temp.confere((select count(*) = 0 from public.listas_de_exercicios), 'a conta apagada deixou lista');

rollback;
