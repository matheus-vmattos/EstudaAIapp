-- Gerar com a sua IA: a pessoa escolhe, no Perfil, se as questões que a IA
-- dela gera entram em teste no banco (sem o nome dela) para quem estuda o
-- mesmo edital. Ligado por padrão; desligado, elas ficam só com ela.
-- Vale para as que ainda não entraram em teste: as que já estão em teste ou
-- públicas continuam (sem o nome dela, como sempre).

alter table public.perfis
  add column compartilhar_questoes boolean not null default true;
grant update (nome, compartilhar_questoes) on public.perfis to authenticated;

-- quem gerou deixa compartilhar? (sem perfil: sim, o padrão)
create function public.autor_compartilha(autor uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select p.compartilhar_questoes from public.perfis p where p.user_id = autor),
    true
  )
$$;
revoke all on function public.autor_compartilha(uuid) from public, anon, authenticated;

-- a mesma regra de antes; a privada só entra em teste se o autor compartilha
create or replace function public.reavaliar_questao(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  q public.questoes;
  gab_n int;
  outra_n int;
  contestada boolean;
begin
  select * into q from public.questoes where id = p_id for update;
  if not found or q.situacao = 'retirada' then
    return;
  end if;
  gab_n := coalesce((q.marcadas ->> q.gabarito)::int, 0);
  select coalesce(max(e.value::int), 0) into outra_n
    from jsonb_each_text(q.marcadas) e where e.key <> q.gabarito;
  -- com 10 ou mais respostas, outra letra mais marcada que o gabarito
  contestada := q.respostas_n >= 10 and outra_n > gab_n;

  if q.origem <> 'ia_do_aluno' then
    if (contestada or q.denuncias_n >= 3) and not q.revisar then
      update public.questoes set revisar = true where id = p_id;
    end if;
    return;
  end if;

  if contestada or q.denuncias_n >= (case q.situacao when 'publica' then 3 else 2 end) then
    update public.questoes set situacao = 'retirada' where id = p_id;
  elsif q.situacao = 'privada' and q.respostas_n >= 1
        and public.autor_compartilha(q.autor_id) then
    update public.questoes set situacao = 'em_teste' where id = p_id;
  elsif q.situacao = 'em_teste' and q.respostas_n >= 20 and q.denuncias_n = 0
        and gab_n >= outra_n then
    update public.questoes set situacao = 'publica' where id = p_id;
  end if;
end $$;

-- guardar_questoes: duas pessoas geraram a mesma questão. Antes, a privada
-- da outra ia direto para o teste; agora só se a outra compartilha. Se não
-- compartilha, a questão é dela e fica de fora para você ("repetida").
create or replace function public.guardar_questoes(lote jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  eu uuid := auth.uid();
  item jsonb;
  i int := -1;
  saida jsonb := '[]'::jsonb;
  usados int;
  imp text;
  achada record;
  nova uuid;
begin
  if eu is null then
    raise exception 'sem sessão' using errcode = '42501';
  end if;
  if jsonb_typeof(lote) is distinct from 'array'
     or jsonb_array_length(lote) not between 1 and 60 then
    raise exception 'mande de 1 a 60 questões' using errcode = '22023';
  end if;
  insert into public.cotas_de_questoes as c (user_id, dia, n)
    values (eu, current_date, jsonb_array_length(lote))
    on conflict (user_id, dia) do update set n = c.n + excluded.n
    returning c.n into usados;
  if usados > 400 then
    raise exception 'limite de questões do dia' using errcode = 'P0001';
  end if;

  for item in select value from jsonb_array_elements(lote) loop
    i := i + 1;
    begin
      if jsonb_typeof(item) <> 'object' then
        raise exception 'item' using errcode = '23514';
      end if;
      imp := md5(concat_ws('|',
        public.texto_da_impressao(item ->> 'enunciado'),
        public.texto_da_impressao(item #>> '{alternativas,A}'),
        public.texto_da_impressao(item #>> '{alternativas,B}'),
        public.texto_da_impressao(item #>> '{alternativas,C}'),
        public.texto_da_impressao(item #>> '{alternativas,D}'),
        public.texto_da_impressao(item #>> '{alternativas,E}')
      ));
      select id, situacao, autor_id into achada from public.questoes where impressao = imp;
      if found then
        if achada.situacao = 'retirada' then
          saida := saida || jsonb_build_object('i', i, 'erro', 'retirada');
          continue;
        end if;
        if achada.situacao = 'privada' and achada.autor_id <> eu then
          if not public.autor_compartilha(achada.autor_id) then
            saida := saida || jsonb_build_object('i', i, 'erro', 'repetida');
            continue;
          end if;
          -- duas pessoas geraram a mesma questão: já pode ir para o teste
          update public.questoes set situacao = 'em_teste' where id = achada.id;
        end if;
        saida := saida || jsonb_build_object('i', i, 'id', achada.id);
        continue;
      end if;
      insert into public.questoes (
        tipo, formato, materia, areas, assunto, banca, catalogo_id, nivel, enunciado, alternativas, gabarito,
        resolucao, comentarios, enganos, conceito, habilidade, origem, situacao, autor_id,
        impressao
      ) values (
        (item ->> 'tipo')::public.tipo_objetivo,
        (item ->> 'formato')::public.formato_da_questao,
        trim(item ->> 'materia'),
        coalesce(array(select jsonb_array_elements_text(item -> 'areas')), '{}'),
        nullif(trim(item ->> 'assunto'), ''),
        nullif(trim(item ->> 'banca'), ''),
        nullif(trim(item ->> 'catalogo_id'), ''),
        item ->> 'nivel',
        trim(item ->> 'enunciado'),
        item -> 'alternativas',
        upper(trim(item ->> 'gabarito')),
        trim(item ->> 'resolucao'),
        nullif(item -> 'comentarios', 'null'::jsonb),
        nullif(item -> 'enganos', 'null'::jsonb),
        nullif(trim(item ->> 'conceito'), ''),
        nullif(trim(item ->> 'habilidade'), ''),
        'ia_do_aluno', 'privada', eu, imp
      ) returning id into nova;
      saida := saida || jsonb_build_object('i', i, 'id', nova);
    exception
      when check_violation or not_null_violation or invalid_text_representation
        or string_data_right_truncation or invalid_parameter_value then
        saida := saida || jsonb_build_object('i', i, 'erro', 'invalida');
      when unique_violation then
        -- outra pessoa guardou a mesma agora há pouco
        select id into nova from public.questoes where impressao = imp;
        saida := saida || jsonb_build_object('i', i, 'id', nova);
    end;
  end loop;
  return saida;
end $$;

-- ligou de novo: as que você já respondeu entram em teste agora
create function public.ao_ligar_compartilhar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.compartilhar_questoes and not old.compartilhar_questoes then
    update public.questoes set situacao = 'em_teste'
    where autor_id = new.user_id and situacao = 'privada' and respostas_n >= 1;
  end if;
  return null;
end $$;
revoke all on function public.ao_ligar_compartilhar() from public, anon, authenticated;
create trigger ao_ligar_compartilhar after update of compartilhar_questoes on public.perfis
  for each row execute function public.ao_ligar_compartilhar();
