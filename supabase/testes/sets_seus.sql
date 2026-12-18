-- Teste dos sets seus: cada um só vê e mexe nos próprios sets, dentro de um
-- objetivo seu; as partes têm a forma certa. Tudo numa transação desfeita no
-- fim. Qualquer falha para com "FALHOU: ...".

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

-- a pessoa 1 monta um set com dois sets inteiros
select set_config('request.jwt.claim.sub', pg_temp.gente(1)::text, true);
set local role authenticated;
insert into public.objetivos (id, tipo, titulo) values ('00000000-0000-4000-9200-0000000000a1', 'concurso', 'Banestes');
insert into public.sets_seus (id, objetivo_id, titulo, partes) values (
  '00000000-0000-4000-9200-0000000000b1', '00000000-0000-4000-9200-0000000000a1', 'Frações',
  '[{"set": "cx:soma", "titulo": "Soma", "ids": ["q1", "q2"]},
    {"set": "ia:2026-12-18T10:00:00Z", "titulo": "Subtração", "ids": ["q3"]}]'
);
select pg_temp.confere(
  (select jsonb_array_length(partes) = 2 and user_id = pg_temp.gente(1) from public.sets_seus),
  'a dona cria o set com as partes');
update public.sets_seus set titulo = 'Frações (todas)', partes = partes || '[{"set": "cx:div", "titulo": "Divisão", "ids": ["q4"]}]'
  where id = '00000000-0000-4000-9200-0000000000b1';
select pg_temp.confere(
  (select jsonb_array_length(partes) = 3 and titulo = 'Frações (todas)' from public.sets_seus),
  'a dona renomeia e põe outro set');

-- parte sem questões, sem título ou com questão que não é texto: não entra
do $$ begin
  update public.sets_seus set partes = '[{"set": "cx:x", "titulo": "X", "ids": []}]';
  raise exception 'FALHOU: parte vazia entrou';
exception when check_violation then null;
end $$;
do $$ begin
  update public.sets_seus set partes = '[{"set": "cx:x", "ids": ["q1"]}]';
  raise exception 'FALHOU: parte sem título entrou';
exception when check_violation then null;
end $$;
do $$ begin
  update public.sets_seus set partes = '[{"set": "cx:x", "titulo": "X", "ids": [1]}]';
  raise exception 'FALHOU: id que não é texto entrou';
exception when check_violation then null;
end $$;
do $$ begin
  update public.sets_seus set partes = '{"set": "cx:x"}';
  raise exception 'FALHOU: partes que não são lista entraram';
exception when check_violation then null;
end $$;
-- título vazio não entra
do $$ begin
  insert into public.sets_seus (objetivo_id, titulo) values ('00000000-0000-4000-9200-0000000000a1', '  ');
  raise exception 'FALHOU: título vazio entrou';
exception when check_violation then null;
end $$;
-- não passa o set para outra pessoa
do $$ begin
  update public.sets_seus set user_id = '00000000-0000-4000-9200-000000000002';
  raise exception 'FALHOU: mudou o dono do set';
exception when insufficient_privilege then null;
end $$;

-- a pessoa 2 não vê, não muda, não apaga e não pendura set no objetivo da 1
select set_config('request.jwt.claim.sub', pg_temp.gente(2)::text, true);
select pg_temp.confere((select count(*) = 0 from public.sets_seus), 'outra pessoa vê o set');
update public.sets_seus set titulo = 'meu' where id = '00000000-0000-4000-9200-0000000000b1';
delete from public.sets_seus where id = '00000000-0000-4000-9200-0000000000b1';
do $$ begin
  insert into public.sets_seus (objetivo_id, titulo) values ('00000000-0000-4000-9200-0000000000a1', 'Intruso');
  raise exception 'FALHOU: set no objetivo de outra pessoa';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  insert into public.sets_seus (user_id, objetivo_id, titulo) values (pg_temp.gente(1), '00000000-0000-4000-9200-0000000000a1', 'Em nome dela');
  raise exception 'FALHOU: set criado em nome de outra pessoa';
exception when insufficient_privilege then null;
end $$;

-- anon não lê
reset role;
set local role anon;
do $$ begin
  perform 1 from public.sets_seus;
  raise exception 'FALHOU: anon lê sets';
exception when insufficient_privilege then null;
end $$;

-- nada mudou para a dona; ela apaga; apagar o objetivo leva os sets
reset role;
select set_config('request.jwt.claim.sub', pg_temp.gente(1)::text, true);
set local role authenticated;
select pg_temp.confere(
  (select titulo = 'Frações (todas)' from public.sets_seus where id = '00000000-0000-4000-9200-0000000000b1'),
  'a outra pessoa mudou o set');
insert into public.sets_seus (objetivo_id, titulo) values ('00000000-0000-4000-9200-0000000000a1', 'Vazio');
delete from public.sets_seus where titulo = 'Vazio';
select pg_temp.confere((select count(*) = 1 from public.sets_seus), 'a dona apaga o set');
delete from public.objetivos where id = '00000000-0000-4000-9200-0000000000a1';
select pg_temp.confere((select count(*) = 0 from public.sets_seus), 'apagar o objetivo leva os sets');

rollback;
