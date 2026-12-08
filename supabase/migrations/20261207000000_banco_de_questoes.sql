-- Banco compartilhado de questões.
--
-- O que um aluno gera com a IA dele serve aos próximos, depois de passar
-- pela qualidade:
--   privada   só quem gerou vê; vira "em teste" quando ele mesmo responde
--   em_teste  todos da mesma matéria veem (com aviso); conta acertos e denúncias
--   publica   20 pessoas responderam, ninguém denunciou e o gabarito é a letra
--             mais marcada
--   retirada  denunciada, ou a turma marca outra letra mais que o gabarito
-- O conteúdo curado do dono (conteudo/ do app de PC) continua no GitHub e não
-- passa por aqui. Questões curadas (semear_questoes, ex.: o nivelamento de
-- Matemática e Lógica) ou de prova oficial nunca saem sozinhas: ficam
-- marcadas para revisar.

-- ---------- chave de texto: sem acento, minúscula, só letras e números ----------
-- A mesma regra de chaveDeTexto() em packages/core/src/bancoCompartilhado.ts.
-- o texto que entra na impressão (achar a mesma questão gerada de novo): só
-- junta espaços e maiúsculas; sinais, números e vírgulas ficam, porque
-- "2 + 3" e "2 - 3" são questões diferentes
create function public.texto_da_impressao(t text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select lower(regexp_replace(btrim(coalesce(t, '')), '\s+', ' ', 'g'))
$$;

create function public.chave_de_texto(t text) returns text
language sql immutable parallel safe set search_path = '' as $$
  -- tira o que não é A–Z/0–9 antes do lower(): assim o resultado não
  -- depende do idioma do servidor
  select lower(trim(regexp_replace(translate(coalesce(t, ''),
    'áàâãäåéèêëíìîïóòôõöúùûüçñýÿÁÀÂÃÄÅÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑÝ',
    'aaaaaaeeeeiiiiooooouuuucnyyAAAAAAEEEEIIIIOOOOOUUUUCNY'), '[^A-Za-z0-9]+', ' ', 'g')))
$$;

create type public.origem_da_questao as enum ('curada', 'prova_oficial', 'ia_do_aluno');
create type public.situacao_da_questao as enum ('privada', 'em_teste', 'publica', 'retirada');
create type public.formato_da_questao as enum ('multipla', 'certo_errado');
create type public.motivo_da_denuncia as enum (
  'gabarito_errado', 'enunciado_confuso', 'fora_do_assunto', 'improprio', 'outro'
);

-- alternativas: exatamente A–E (múltipla) ou C e E (certo/errado), cada uma
-- um texto de 1 a 1500 caracteres; o gabarito é uma delas
create function public.questao_bem_formada(
  formato public.formato_da_questao, alternativas jsonb, gabarito text
) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  -- o case protege as funções de objeto de um valor que não é objeto; o
  -- coalesce não deixa um nulo passar na checagem
  select coalesce(case when jsonb_typeof(alternativas) = 'object' then
    (select array_agg(k order by k) from jsonb_object_keys(alternativas) k)
        = case formato when 'multipla' then array['A','B','C','D','E'] else array['C','E'] end
    and not exists (
      select 1 from jsonb_each(alternativas) e
      where jsonb_typeof(e.value) <> 'string'
         or char_length(trim(e.value #>> '{}')) not between 1 and 1500
    )
    and alternativas ? gabarito
  end, false)
$$;

-- áreas gerais da questão (ex.: {matematica, logica}): o que liga uma questão
-- de base às matérias de editais diferentes
create function public.areas_validas(a text[]) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select cardinality(a) = 0 or (
    cardinality(a) <= 5
    and coalesce(array_to_string(a, ',') ~ '^[a-z][a-z-]{1,40}(,[a-z][a-z-]{1,40})*$', false)
  )
$$;

-- um objeto { letra: texto } pequeno (comentários e enganos por letra)
create function public.textos_por_letra(j jsonb) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select j is null or coalesce(case when jsonb_typeof(j) = 'object' then
    octet_length(j::text) <= 12000
    and not exists (
      select 1 from jsonb_each(j) e
      where e.key !~ '^[A-E]$' or jsonb_typeof(e.value) <> 'string'
    )
  end, false)
$$;

create table public.questoes (
  id uuid primary key default gen_random_uuid(),
  -- a quem serve: tipo de objetivo (null: qualquer um), formato da prova,
  -- matéria e áreas gerais
  tipo public.tipo_objetivo,
  formato public.formato_da_questao not null,
  materia text not null check (char_length(materia) between 1 and 200),
  materia_chave text generated always as (public.chave_de_texto(materia)) stored,
  areas text[] not null default '{}' check (public.areas_validas(areas)),
  assunto text check (char_length(assunto) <= 300),
  banca text check (char_length(banca) <= 100),
  -- de qual concurso do catálogo veio (ex.: 'banestes-tb-2026'): junta a turma
  catalogo_id text check (catalogo_id ~ '^[a-z0-9-]{1,80}$'),
  nivel text check (nivel in ('facil', 'medio', 'dificil')),
  -- o conteúdo
  enunciado text not null check (char_length(enunciado) between 10 and 6000),
  alternativas jsonb not null,
  gabarito text not null,
  resolucao text not null check (char_length(resolucao) between 10 and 6000),
  -- por que cada letra está certa ou errada
  comentarios jsonb check (public.textos_por_letra(comentarios)),
  -- o engano que cada letra errada testa (ex.: "parou na variância")
  enganos jsonb check (public.textos_por_letra(enganos)),
  conceito text check (char_length(conceito) <= 3000),
  habilidade text check (char_length(habilidade) <= 100),
  fontes text[] not null default '{}' check (cardinality(fontes) <= 20),
  -- de onde veio e em que pé está
  origem public.origem_da_questao not null,
  situacao public.situacao_da_questao not null default 'privada',
  -- quem gerou; nunca sai na API (ver os grants no fim)
  autor_id uuid references auth.users (id) on delete set null,
  -- a mesma questão gerada duas vezes vira uma só
  impressao text not null unique,
  -- nome fixo da curada (ex.: 'nivelamento-mat-01'): atualizar não muda o id
  chave text unique check (chave ~ '^[a-z0-9-]{3,80}$'),
  -- contagem da primeira resposta de cada pessoa
  respostas_n int not null default 0,
  acertos_n int not null default 0,
  marcadas jsonb not null default '{}'::jsonb,
  denuncias_n int not null default 0,
  -- curada ou oficial contestada: alguém confere
  revisar boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint bem_formada check (public.questao_bem_formada(formato, alternativas, gabarito)),
  constraint privada_tem_autor check (situacao <> 'privada' or autor_id is not null),
  -- a do aluno sempre diz para qual tipo de objetivo foi gerada
  constraint do_aluno_tem_tipo check (origem <> 'ia_do_aluno' or tipo is not null),
  constraint curada_tem_fonte check (origem = 'ia_do_aluno' or cardinality(fontes) > 0)
);
create index questoes_por_materia on public.questoes (formato, materia_chave)
  where situacao <> 'retirada';
create index questoes_por_area on public.questoes using gin (areas)
  where situacao <> 'retirada';
create index questoes_por_autor on public.questoes (autor_id) where autor_id is not null;
create trigger marcar_atualizado before update on public.questoes
  for each row execute function public.marcar_atualizado();

alter table public.questoes enable row level security;
create policy "todos leem as abertas, o autor as dele" on public.questoes for select to authenticated
  using (situacao in ('em_teste', 'publica') or autor_id = (select auth.uid()));
-- escrever, só pelas funções abaixo
revoke all on public.questoes from anon, authenticated;
grant select (
  id, tipo, formato, materia, materia_chave, areas, assunto, banca, catalogo_id, nivel, enunciado, alternativas,
  gabarito, resolucao, comentarios, enganos, conceito, habilidade, fontes, origem, situacao,
  respostas_n, acertos_n, marcadas, denuncias_n, criado_em
) on public.questoes to authenticated;

-- ---------- denúncias ----------
create table public.denuncias_de_questao (
  questao_id uuid not null references public.questoes (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  motivo public.motivo_da_denuncia not null,
  texto text check (char_length(texto) <= 500),
  criado_em timestamptz not null default now(),
  primary key (questao_id, user_id)
);
alter table public.denuncias_de_questao enable row level security;
create policy "dono le" on public.denuncias_de_questao for select to authenticated
  using (user_id = (select auth.uid()));
-- só denuncia a questão que consegue ver
create policy "dono denuncia" on public.denuncias_de_questao for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.questoes q where q.id = questao_id)
  );
revoke all on public.denuncias_de_questao from anon, authenticated;
grant select, insert on public.denuncias_de_questao to authenticated;

-- ---------- cota: quantas questões cada pessoa guarda por dia ----------
create table public.cotas_de_questoes (
  user_id uuid not null references auth.users (id) on delete cascade,
  dia date not null,
  n int not null,
  primary key (user_id, dia)
);
alter table public.cotas_de_questoes enable row level security;
revoke all on public.cotas_de_questoes from anon, authenticated;

-- ---------- a qualidade: decide a situação pelos números ----------
create function public.reavaliar_questao(p_id uuid) returns void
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
  elsif q.situacao = 'privada' and q.respostas_n >= 1 then
    update public.questoes set situacao = 'em_teste' where id = p_id;
  elsif q.situacao = 'em_teste' and q.respostas_n >= 20 and q.denuncias_n = 0
        and gab_n >= outra_n then
    update public.questoes set situacao = 'publica' where id = p_id;
  end if;
end $$;

-- quem já votou em cada questão. Fica à parte das respostas (que a pessoa
-- pode apagar) e fora da API: apagar a resposta não abre um voto novo
create table public.votos_de_questao (
  questao_id uuid not null references public.questoes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  primary key (questao_id, user_id)
);
alter table public.votos_de_questao enable row level security;
revoke all on public.votos_de_questao from anon, authenticated;

-- cada resposta a uma questão do banco entra na contagem (só a primeira de
-- cada pessoa; o acerto é conferido aqui, pelo gabarito, não pelo app)
create function public.contar_resposta() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  q public.questoes;
begin
  if new.questao_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return null;
  end if;
  select * into q from public.questoes where id = new.questao_id::uuid for update;
  if not found then
    return null;
  end if;
  insert into public.votos_de_questao (questao_id, user_id)
  values (q.id, new.user_id)
  on conflict do nothing;
  if not found then
    return null;
  end if;
  update public.questoes set
    respostas_n = respostas_n + 1,
    acertos_n = acertos_n + (new.marcada = q.gabarito)::int,
    marcadas = marcadas || jsonb_build_object(
      new.marcada, coalesce((marcadas ->> new.marcada)::int, 0) + 1
    )
  where id = q.id;
  perform public.reavaliar_questao(q.id);
  return null;
end $$;
create trigger contar_resposta after insert on public.respostas
  for each row execute function public.contar_resposta();

-- denúncia do próprio autor retira na hora; as outras somam
create function public.contar_denuncia() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.questoes set
    denuncias_n = denuncias_n + 1,
    situacao = case
      when origem = 'ia_do_aluno' and autor_id = new.user_id then 'retirada'
      else situacao
    end
  where id = new.questao_id;
  perform public.reavaliar_questao(new.questao_id);
  return null;
end $$;
create trigger contar_denuncia after insert on public.denuncias_de_questao
  for each row execute function public.contar_denuncia();

-- ---------- guardar o que a IA do aluno gerou ----------
-- Recebe uma lista de questões (até 60) e devolve, para cada uma, o id ou o
-- motivo de ter ficado de fora: [{"i":0,"id":"..."}, {"i":1,"erro":"invalida"}].
-- Cada pessoa guarda até 400 por dia.
create function public.guardar_questoes(lote jsonb) returns jsonb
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
        -- duas pessoas geraram a mesma questão: já pode ir para o teste
        if achada.situacao = 'privada' and achada.autor_id <> eu then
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

-- ---------- semear o conteúdo curado (só o dono do banco, fora da API) ----------
-- Recebe a lista do arquivo supabase/semente/*.json. Cada questão tem uma
-- chave fixa: semear de novo atualiza o texto sem mudar o id (as respostas
-- continuam valendo). Se o gabarito mudar, a contagem recomeça. Tudo ou nada.
create function public.semear_questoes(lote jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare
  item jsonb;
  n int := 0;
begin
  for item in select value from jsonb_array_elements(lote) loop
    insert into public.questoes as q (
      chave, tipo, formato, materia, areas, assunto, banca, catalogo_id, nivel, enunciado,
      alternativas, gabarito, resolucao, comentarios, enganos, conceito, habilidade, fontes,
      origem, situacao, impressao
    ) values (
      item ->> 'chave',
      (item ->> 'tipo')::public.tipo_objetivo,
      (item ->> 'formato')::public.formato_da_questao,
      item ->> 'materia',
      array(select jsonb_array_elements_text(coalesce(item -> 'areas', '[]'))),
      item ->> 'assunto',
      item ->> 'banca',
      item ->> 'catalogo_id',
      item ->> 'nivel',
      item ->> 'enunciado',
      item -> 'alternativas',
      item ->> 'gabarito',
      item ->> 'resolucao',
      item -> 'comentarios',
      item -> 'enganos',
      item ->> 'conceito',
      item ->> 'habilidade',
      array(select jsonb_array_elements_text(item -> 'fontes')),
      coalesce((item ->> 'origem')::public.origem_da_questao, 'curada'),
      'publica',
      md5('curada|' || (item ->> 'chave'))
    )
    on conflict (chave) do update set
      tipo = excluded.tipo, formato = excluded.formato, materia = excluded.materia,
      areas = excluded.areas, assunto = excluded.assunto, banca = excluded.banca,
      catalogo_id = excluded.catalogo_id, nivel = excluded.nivel,
      enunciado = excluded.enunciado, alternativas = excluded.alternativas,
      gabarito = excluded.gabarito, resolucao = excluded.resolucao,
      comentarios = excluded.comentarios, enganos = excluded.enganos,
      conceito = excluded.conceito, habilidade = excluded.habilidade,
      fontes = excluded.fontes, origem = excluded.origem, situacao = 'publica', revisar = false,
      respostas_n = case when q.gabarito = excluded.gabarito then q.respostas_n else 0 end,
      acertos_n = case when q.gabarito = excluded.gabarito then q.acertos_n else 0 end,
      marcadas = case when q.gabarito = excluded.gabarito then q.marcadas else '{}'::jsonb end;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.semear_questoes(jsonb) from public, anon, authenticated;

revoke all on function public.guardar_questoes(jsonb) from public, anon;
grant execute on function public.guardar_questoes(jsonb) to authenticated;
revoke all on function public.reavaliar_questao(uuid) from public, anon, authenticated;
revoke all on function public.contar_resposta() from public, anon, authenticated;
revoke all on function public.contar_denuncia() from public, anon, authenticated;

-- ---------- apagar a conta leva também as questões que só a pessoa via ----------
create or replace function public.apagar_minha_conta()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'sem sessão' using errcode = '42501';
  end if;
  -- as em teste ou públicas ficam no banco, sem o nome de ninguém
  delete from public.questoes where autor_id = auth.uid() and situacao in ('privada', 'retirada');
  delete from auth.users where id = auth.uid();
end;
$$;
