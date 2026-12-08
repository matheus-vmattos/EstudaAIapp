-- Teste da aba Anotações: cada um só vê e mexe na própria árvore e nos
-- próprios áudios; as colunas novas e os limites. Tudo numa transação
-- desfeita no fim. Qualquer falha para com "FALHOU: ...".

begin;

create function pg_temp.confere(ok boolean, o_que text) returns void language plpgsql as $$
begin
  if ok is not true then
    raise exception 'FALHOU: %', o_que;
  end if;
end $$;

create function pg_temp.gente(n int) returns uuid language sql as $$
  select ('00000000-0000-4000-9100-' || lpad(n::text, 12, '0'))::uuid
$$;

insert into auth.users (id) values (pg_temp.gente(1)), (pg_temp.gente(2));

-- a pessoa 1 monta a árvore
select set_config('request.jwt.claim.sub', pg_temp.gente(1)::text, true);
set local role authenticated;
insert into public.objetivos (id, tipo, titulo) values ('00000000-0000-4000-9100-0000000000a1', 'concurso', 'Banestes');
insert into public.materias (id, objetivo_id, nome) values ('00000000-0000-4000-9100-0000000000b1', '00000000-0000-4000-9100-0000000000a1', 'Matemática Financeira');
insert into public.topicos (id, materia_id, pai_id, nome, nota, nota_do_claude) values
  ('00000000-0000-4000-9100-0000000000c1', '00000000-0000-4000-9100-0000000000b1', null, 'Taxas', '', null),
  ('00000000-0000-4000-9100-0000000000c2', '00000000-0000-4000-9100-0000000000b1', '00000000-0000-4000-9100-0000000000c1', 'Nominal e efetiva', '## Nominal', '## Nominal');
insert into public.audios (id, topico_id, caminho, duracao_ms) values
  ('00000000-0000-4000-9100-0000000000d1', '00000000-0000-4000-9100-0000000000c2', pg_temp.gente(1)::text || '/x.m4a', 48000);
-- pai e filho no mesmo insert (a importação do Claude faz assim)
insert into public.topicos (id, materia_id, pai_id, nome) values
  ('00000000-0000-4000-9100-0000000000e1', '00000000-0000-4000-9100-0000000000b1', null, 'Descontos'),
  ('00000000-0000-4000-9100-0000000000e2', '00000000-0000-4000-9100-0000000000b1', '00000000-0000-4000-9100-0000000000e1', 'Desconto simples');
-- a mesma importação em dois aparelhos: o mesmo id entra uma vez só
insert into public.topicos (id, materia_id, pai_id, nome) values
  ('00000000-0000-4000-9100-0000000000e1', '00000000-0000-4000-9100-0000000000b1', null, 'Descontos')
  on conflict (id) do nothing;
select pg_temp.confere(
  (select count(*) from public.topicos where nome = 'Descontos') = 1,
  'importação repetida duplicou o tópico');
-- mover um tópico para dentro dele mesmo (ou de um filho) não pode
do $$ begin
  update public.topicos set pai_id = '00000000-0000-4000-9100-0000000000e2' where id = '00000000-0000-4000-9100-0000000000e1';
  raise exception 'FALHOU: ciclo na árvore';
exception when invalid_parameter_value then null;
end $$;
update public.topicos set pai_id = '00000000-0000-4000-9100-0000000000c1' where id = '00000000-0000-4000-9100-0000000000e2';
select pg_temp.confere((select pai_id = '00000000-0000-4000-9100-0000000000c1' from public.topicos where id = '00000000-0000-4000-9100-0000000000e2'), 'mover para outro assunto da matéria');
update public.topicos set aberta_em = now() where id = '00000000-0000-4000-9100-0000000000c2';
select pg_temp.confere((select aberta_em is not null and nota = nota_do_claude from public.topicos where id = '00000000-0000-4000-9100-0000000000c2'), 'a dona abre e lê a própria anotação');

-- áudio de mais de 5 minutos não entra
do $$ begin
  insert into public.audios (topico_id, caminho, duracao_ms) values ('00000000-0000-4000-9100-0000000000c2', 'x', 400000);
  raise exception 'FALHOU: áudio longo demais entrou';
exception when check_violation then null;
end $$;
-- nome vazio não entra
do $$ begin
  insert into public.topicos (materia_id, nome) values ('00000000-0000-4000-9100-0000000000b1', '');
  raise exception 'FALHOU: tópico sem nome entrou';
exception when check_violation then null;
end $$;
reset role;

-- a pessoa 2 não vê nem muda nada da 1
select set_config('request.jwt.claim.sub', pg_temp.gente(2)::text, true);
set local role authenticated;
select pg_temp.confere((select count(*) = 0 from public.topicos), 'outra pessoa não vê os tópicos');
select pg_temp.confere((select count(*) = 0 from public.audios), 'outra pessoa não vê os áudios');
update public.topicos set nota = 'invadi' where id = '00000000-0000-4000-9100-0000000000c2';
do $$ begin
  insert into public.topicos (materia_id, nome) values ('00000000-0000-4000-9100-0000000000b1', 'intruso');
  raise exception 'FALHOU: outra pessoa criou tópico na matéria alheia';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  insert into public.audios (topico_id, caminho) values ('00000000-0000-4000-9100-0000000000c2', 'y');
  raise exception 'FALHOU: outra pessoa pendurou áudio no tópico alheio';
exception when insufficient_privilege then null;
end $$;
reset role;
select pg_temp.confere((select nota = '## Nominal' from public.topicos where id = '00000000-0000-4000-9100-0000000000c2'), 'a anotação não foi mudada por outra pessoa');

-- apagar o assunto leva os tópicos de dentro e os áudios deles
delete from public.topicos where id = '00000000-0000-4000-9100-0000000000c1';
select pg_temp.confere((select count(*) = 0 from public.topicos where id in ('00000000-0000-4000-9100-0000000000c1', '00000000-0000-4000-9100-0000000000c2', '00000000-0000-4000-9100-0000000000e2')), 'apagar o pai apaga os filhos (e o que foi movido para dentro)');
select pg_temp.confere((select count(*) = 1 from public.topicos where id = '00000000-0000-4000-9100-0000000000e1'), 'o outro assunto continua');
select pg_temp.confere((select count(*) = 0 from public.audios where id = '00000000-0000-4000-9100-0000000000d1'), 'apagar o tópico apaga o áudio');

rollback;
