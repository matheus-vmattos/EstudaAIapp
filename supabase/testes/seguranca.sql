-- Teste das trancas gerais: quem não entrou não tem privilégio em tabela
-- nenhuma, ninguém da API esvazia tabela, toda tabela tem RLS, toda função com
-- poder de dono fixa o search_path e toda chave estrangeira tem índice. Vale
-- para as tabelas e funções que vierem depois.

begin;

create function pg_temp.nenhum(lista text, o_que text) returns void language plpgsql as $$
begin
  if lista is not null then
    raise exception 'FALHOU: % (%)', o_que, lista;
  end if;
end $$;

select pg_temp.nenhum(
  (select string_agg(distinct table_name, ', ') from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'anon'),
  'tabela com privilégio para quem não entrou');

select pg_temp.nenhum(
  (select string_agg(distinct table_name, ', ') from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'authenticated'
      and privilege_type in ('TRUNCATE', 'TRIGGER', 'REFERENCES')),
  'tabela que a API poderia esvaziar');

select pg_temp.nenhum(
  (select string_agg(relname, ', ') from pg_class
    where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity),
  'tabela sem RLS');

select pg_temp.nenhum(
  (select string_agg(oid::regprocedure::text, ', ') from pg_proc
    where pronamespace = 'public'::regnamespace and prosecdef
      and not exists (select 1 from unnest(proconfig) c where c like 'search_path=%')),
  'função com poder de dono sem search_path fixo');

select pg_temp.nenhum(
  (select string_agg(oid::regprocedure::text, ', ') from pg_proc
    where pronamespace = 'public'::regnamespace and prosecdef
      and has_function_privilege('anon', oid, 'execute')),
  'função com poder de dono aberta a quem não entrou');

select pg_temp.nenhum(
  (select string_agg(k.conrelid::regclass || '.' || k.conname, ', ') from pg_constraint k
    where k.contype = 'f' and k.connamespace = 'public'::regnamespace
      and not exists (
        select 1 from pg_index i
        where i.indrelid = k.conrelid
          and (i.indkey::int2[])[0:cardinality(k.conkey) - 1] @> k.conkey)),
  'chave estrangeira sem índice');

-- os gatilhos seguem funcionando sem o privilégio de chamar a função
insert into auth.users (id) values ('00000000-0000-4000-9300-000000000001');
select set_config('request.jwt.claim.sub', '00000000-0000-4000-9300-000000000001', true);
set local role authenticated;
insert into public.objetivos (id, tipo, titulo)
  values ('00000000-0000-4000-9300-0000000000a1', 'concurso', 'Banestes');
update public.objetivos set titulo = 'Banestes TB' where id = '00000000-0000-4000-9300-0000000000a1';
insert into public.materias (id, objetivo_id, nome)
  values ('00000000-0000-4000-9300-0000000000b1', '00000000-0000-4000-9300-0000000000a1', 'Português');
insert into public.topicos (materia_id, nome) values ('00000000-0000-4000-9300-0000000000b1', 'Crase');
select pg_temp.nenhum(
  (select 'perfil' where not exists (select 1 from public.perfis)), 'a conta nova ficou sem perfil');

do $$ begin
  update public.objetivos set titulo = repeat('x', 501);
  raise exception 'FALHOU: aceitou título gigante';
exception when check_violation then null;
end $$;

rollback;
