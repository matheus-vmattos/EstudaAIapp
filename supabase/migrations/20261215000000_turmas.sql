-- Turmas (canvas "Turmas · professor e alunos").
--   Qualquer pessoa cria uma turma e vira o professor dela (dono_id). Os
--   alunos entram por um convite (código de 8 letras, com validade) e, se o
--   professor quiser, esperam a aprovação.
--   atividades_da_turma: questões A–E que o professor passou (escritas por
--     ele ou geradas pela IA dele). O gabarito nunca vai para o aluno antes
--     de ele entregar: o aluno abre e entrega por funções que corrigem aqui.
--   respostas_da_atividade: a letra de cada questão, uma entrega por aluno.
--   grupos_de_cartoes: cartões que alguém da turma (aluno ou professor) fez
--     para a turma toda ou para um colega.
--   O ranking é opcional (desligado, 5 primeiros ou a turma toda) e sai por
--   uma função: o aluno nunca lê as respostas dos colegas.
-- Só acrescenta: nada do que existe muda.

-- 8 letras sem as que se confundem (0/O, 1/I/L), do gerador aleatório do
-- Postgres (gen_random_uuid é criptográfico)
create function public.novo_codigo_de_turma() returns text
language plpgsql volatile set search_path = '' as $$
declare
  letras constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  h text := replace(gen_random_uuid()::text, '-', '');
  saida text := '';
  i int;
begin
  for i in 0..7 loop
    saida := saida || substr(letras, 1 + (('x' || substr(h, 1 + i * 2, 2))::bit(8)::int % 31), 1);
  end loop;
  return saida;
end $$;
revoke all on function public.novo_codigo_de_turma() from public, anon;

create table public.turmas (
  id uuid primary key default gen_random_uuid(),
  dono_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome text not null check (char_length(trim(nome)) between 1 and 80),
  codigo text not null unique default public.novo_codigo_de_turma()
    check (codigo ~ '^[A-Z2-9]{8}$'),
  -- null: o convite não vence
  convite_vence_em timestamptz,
  -- quem entra espera o professor aceitar
  aprovar boolean not null default true,
  ranking text not null default 'desligado' check (ranking in ('desligado', 'cinco', 'todos')),
  criada_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index on public.turmas (dono_id);
create trigger marcar_atualizado before update on public.turmas
  for each row execute function public.marcar_atualizado();

create table public.membros_da_turma (
  turma_id uuid not null references public.turmas (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- como a turma vê a pessoa (nome ou apelido)
  apelido text not null check (char_length(trim(apelido)) between 1 and 40),
  situacao text not null check (situacao in ('pedido', 'dentro')),
  entrou_em timestamptz not null default now(),
  primary key (turma_id, user_id)
);
create index on public.membros_da_turma (user_id);

create table public.atividades_da_turma (
  id uuid primary key default gen_random_uuid(),
  turma_id uuid not null references public.turmas (id) on delete cascade,
  nome text not null check (char_length(trim(nome)) between 1 and 120),
  -- as questões no formato do app (enunciado, alternativas A–E, gabarito,
  -- resolução, comentários por letra...)
  questoes jsonb not null check (
    jsonb_typeof(questoes) = 'array'
    and jsonb_array_length(questoes) between 1 and 60
    and pg_column_size(questoes) <= 600000
    and not jsonb_path_exists(questoes, '$[*] ? (!(@.gabarito like_regex "^[A-E]$"))')
  ),
  -- até quando (só aviso: entregar depois ainda vale)
  prazo date,
  criada_em timestamptz not null default now()
);
create index on public.atividades_da_turma (turma_id, criada_em);

create table public.respostas_da_atividade (
  atividade_id uuid not null references public.atividades_da_turma (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- a questão (0 = a primeira)
  n int not null check (n between 0 and 59),
  -- null: deixou em branco
  letra text check (letra ~ '^[A-E]$'),
  certa boolean not null,
  respondida_em timestamptz not null default now(),
  primary key (atividade_id, user_id, n)
);
create index on public.respostas_da_atividade (user_id);

create table public.grupos_de_cartoes (
  id uuid primary key default gen_random_uuid(),
  turma_id uuid not null references public.turmas (id) on delete cascade,
  autor_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- null: para a turma toda; senão, só para esse colega
  para_id uuid references auth.users (id) on delete cascade,
  nome text not null check (char_length(trim(nome)) between 1 and 80),
  -- [{ "frente": "...", "verso": "..." }]
  cartoes jsonb not null check (
    jsonb_typeof(cartoes) = 'array'
    and jsonb_array_length(cartoes) between 1 and 100
    and pg_column_size(cartoes) <= 200000
    and not jsonb_path_exists(cartoes, '$[*] ? (!(@.frente.type() == "string" && @.verso.type() == "string"))')
  ),
  criado_em timestamptz not null default now()
);
create index on public.grupos_de_cartoes (turma_id, criado_em);

-- ---------- quem é quem (sem passar pela RLS, para não dar laço) ----------
create function public.dono_da_turma(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.turmas where id = t and dono_id = auth.uid())
$$;
create function public.esta_na_turma(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.membros_da_turma
    where turma_id = t and user_id = auth.uid() and situacao = 'dentro'
  )
$$;
create function public.pediu_a_turma(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.membros_da_turma where turma_id = t and user_id = auth.uid())
$$;
revoke all on function public.dono_da_turma(uuid), public.esta_na_turma(uuid),
  public.pediu_a_turma(uuid) from public, anon;
grant execute on function public.dono_da_turma(uuid), public.esta_na_turma(uuid),
  public.pediu_a_turma(uuid) to authenticated;

-- ---------- RLS ----------
alter table public.turmas enable row level security;
-- o professor vê tudo; quem pediu para entrar vê o nome (o código ele já tem)
create policy "professor ou aluno le" on public.turmas for select to authenticated
  using (dono_id = (select auth.uid()) or public.pediu_a_turma(id));
create policy "professor cria" on public.turmas for insert to authenticated
  with check (dono_id = (select auth.uid()));
create policy "professor muda" on public.turmas for update to authenticated
  using (dono_id = (select auth.uid())) with check (dono_id = (select auth.uid()));
create policy "professor apaga" on public.turmas for delete to authenticated
  using (dono_id = (select auth.uid()));
-- o código muda só por trocar_convite (que gera outro)
revoke insert, update on public.turmas from authenticated;
grant insert (nome, aprovar, convite_vence_em, ranking) on public.turmas to authenticated;
grant update (nome, aprovar, convite_vence_em, ranking) on public.turmas to authenticated;

alter table public.membros_da_turma enable row level security;
-- o professor vê todos; o aluno vê a si e os colegas que já entraram
create policy "quem le" on public.membros_da_turma for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.dono_da_turma(turma_id)
    or (situacao = 'dentro' and public.esta_na_turma(turma_id))
  );
-- entrar é só por entrar_na_turma (confere o convite)
-- o professor aceita (pedido → dentro)
create policy "professor aceita" on public.membros_da_turma for update to authenticated
  using (public.dono_da_turma(turma_id)) with check (public.dono_da_turma(turma_id));
revoke insert, update on public.membros_da_turma from authenticated;
grant update (situacao) on public.membros_da_turma to authenticated;
-- o professor tira; o aluno sai
create policy "professor tira ou aluno sai" on public.membros_da_turma for delete to authenticated
  using (user_id = (select auth.uid()) or public.dono_da_turma(turma_id));

alter table public.atividades_da_turma enable row level security;
-- só o professor lê a tabela (tem o gabarito); o aluno usa as funções
create policy "professor le" on public.atividades_da_turma for select to authenticated
  using (public.dono_da_turma(turma_id));
create policy "professor cria" on public.atividades_da_turma for insert to authenticated
  with check (public.dono_da_turma(turma_id));
create policy "professor muda" on public.atividades_da_turma for update to authenticated
  using (public.dono_da_turma(turma_id)) with check (public.dono_da_turma(turma_id));
create policy "professor apaga" on public.atividades_da_turma for delete to authenticated
  using (public.dono_da_turma(turma_id));

alter table public.respostas_da_atividade enable row level security;
-- o aluno vê as dele; o professor, as da turma. Escrever é só por entregar_atividade.
create policy "aluno ou professor le" on public.respostas_da_atividade for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.atividades_da_turma a
      where a.id = atividade_id and public.dono_da_turma(a.turma_id)
    )
  );
revoke insert, update, delete on public.respostas_da_atividade from authenticated;

alter table public.grupos_de_cartoes enable row level security;
create policy "quem recebe le" on public.grupos_de_cartoes for select to authenticated
  using (
    autor_id = (select auth.uid())
    or public.dono_da_turma(turma_id)
    or (public.esta_na_turma(turma_id) and (para_id is null or para_id = (select auth.uid())))
  );
-- manda quem está na turma (ou o professor), para a turma ou para alguém dela
create policy "da turma manda" on public.grupos_de_cartoes for insert to authenticated
  with check (
    autor_id = (select auth.uid())
    and (public.esta_na_turma(turma_id) or public.dono_da_turma(turma_id))
    and (
      para_id is null
      or exists (
        select 1 from public.membros_da_turma m
        where m.turma_id = grupos_de_cartoes.turma_id and m.user_id = para_id and m.situacao = 'dentro'
      )
      or exists (select 1 from public.turmas t where t.id = grupos_de_cartoes.turma_id and t.dono_id = para_id)
    )
  );
-- quem fez apaga; o professor também (modera)
create policy "autor ou professor apaga" on public.grupos_de_cartoes for delete to authenticated
  using (autor_id = (select auth.uid()) or public.dono_da_turma(turma_id));
revoke update on public.grupos_de_cartoes from authenticated;

revoke all on public.turmas, public.membros_da_turma, public.atividades_da_turma,
  public.respostas_da_atividade, public.grupos_de_cartoes from anon;

-- ---------- funções da tela ----------

-- as turmas da pessoa, num pedido só (o cartão do Início)
create function public.minhas_turmas() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x ->> 'criada_em'), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', t.id, 'nome', t.nome, 'papel', 'professor', 'situacao', 'dentro',
      'codigo', t.codigo, 'convite_vence_em', t.convite_vence_em, 'aprovar', t.aprovar,
      'ranking', t.ranking, 'criada_em', t.criada_em,
      'alunos', (select count(*) from public.membros_da_turma m where m.turma_id = t.id and m.situacao = 'dentro'),
      'pedidos', (select count(*) from public.membros_da_turma m where m.turma_id = t.id and m.situacao = 'pedido'),
      'atividades', (select count(*) from public.atividades_da_turma a where a.turma_id = t.id)
    ) as x
    from public.turmas t where t.dono_id = auth.uid()
    union all
    select jsonb_build_object(
      'id', t.id, 'nome', t.nome, 'papel', 'aluno', 'situacao', m.situacao,
      'ranking', t.ranking, 'criada_em', m.entrou_em, 'apelido', m.apelido,
      'professor', coalesce(nullif(trim(p.nome), ''), 'o professor'),
      'para_fazer', case when m.situacao = 'dentro' then (
        select count(*) from public.atividades_da_turma a
        where a.turma_id = t.id and not exists (
          select 1 from public.respostas_da_atividade r
          where r.atividade_id = a.id and r.user_id = auth.uid()
        )) else 0 end
    )
    from public.membros_da_turma m
    join public.turmas t on t.id = m.turma_id
    left join public.perfis p on p.user_id = t.dono_id
    where m.user_id = auth.uid()
  ) s
$$;

-- o que o convite mostra antes de entrar (sem entrar ainda)
create function public.ver_convite(p_codigo text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  t public.turmas;
  eu uuid := auth.uid();
begin
  if eu is null then
    raise exception 'sem sessão' using errcode = '42501';
  end if;
  select * into t from public.turmas where codigo = upper(regexp_replace(p_codigo, '[^A-Za-z0-9]', '', 'g'));
  if not found then
    return null;
  end if;
  return jsonb_build_object(
    'turma_id', t.id,
    'nome', t.nome,
    'professor', coalesce((select nullif(trim(p.nome), '') from public.perfis p where p.user_id = t.dono_id), 'o professor'),
    'aprovar', t.aprovar,
    'vencido', t.convite_vence_em is not null and t.convite_vence_em < now(),
    'sou_o_professor', t.dono_id = eu,
    'situacao', (select m.situacao from public.membros_da_turma m where m.turma_id = t.id and m.user_id = eu)
  );
end $$;

-- entra (ou pede para entrar) pelo código
create function public.entrar_na_turma(p_codigo text, p_apelido text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  t public.turmas;
  eu uuid := auth.uid();
  s text;
begin
  if eu is null then
    raise exception 'sem sessão' using errcode = '42501';
  end if;
  select * into t from public.turmas where codigo = upper(regexp_replace(p_codigo, '[^A-Za-z0-9]', '', 'g'));
  if not found then
    raise exception 'convite não existe' using errcode = 'P0002';
  end if;
  if t.convite_vence_em is not null and t.convite_vence_em < now() then
    raise exception 'convite vencido' using errcode = 'P0001';
  end if;
  if t.dono_id = eu then
    raise exception 'você é o professor desta turma' using errcode = '22023';
  end if;
  if (select count(*) from public.membros_da_turma where turma_id = t.id) >= 500 then
    raise exception 'turma cheia' using errcode = 'P0001';
  end if;
  insert into public.membros_da_turma (turma_id, user_id, apelido, situacao)
    values (t.id, eu, left(trim(p_apelido), 40), case when t.aprovar then 'pedido' else 'dentro' end)
    on conflict (turma_id, user_id) do nothing;
  select situacao into s from public.membros_da_turma where turma_id = t.id and user_id = eu;
  return jsonb_build_object('turma_id', t.id, 'nome', t.nome, 'situacao', s);
end $$;

-- o professor gera outro código (o antigo para de valer)
create function public.trocar_convite(p_turma uuid, p_dias int) returns text
language plpgsql security definer set search_path = '' as $$
declare
  novo text;
begin
  if not public.dono_da_turma(p_turma) then
    raise exception 'só o professor' using errcode = '42501';
  end if;
  update public.turmas set
    codigo = public.novo_codigo_de_turma(),
    convite_vence_em = case when p_dias is null then null else now() + make_interval(days => greatest(1, least(p_dias, 90))) end
  where id = p_turma returning codigo into novo;
  return novo;
end $$;

-- as atividades para o aluno: sem o gabarito, com o que ele já fez
create function public.atividades_para_mim(p_turma uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when not public.esta_na_turma(p_turma) then '[]'::jsonb else coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id, 'nome', a.nome, 'prazo', a.prazo, 'criada_em', a.criada_em,
      'total', jsonb_array_length(a.questoes),
      'entregue', exists (select 1 from public.respostas_da_atividade r where r.atividade_id = a.id and r.user_id = auth.uid()),
      'acertos', (select count(*) from public.respostas_da_atividade r where r.atividade_id = a.id and r.user_id = auth.uid() and r.certa)
    ) order by a.criada_em desc)
    from public.atividades_da_turma a where a.turma_id = p_turma
  ), '[]'::jsonb) end
$$;

-- abre a atividade: antes de entregar, só enunciado e alternativas; depois,
-- tudo (gabarito, resolução, comentários) e as letras que ele marcou
create function public.abrir_atividade(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  a public.atividades_da_turma;
  feita boolean;
begin
  select * into a from public.atividades_da_turma where id = p_id;
  if not found or not (public.esta_na_turma(a.turma_id) or public.dono_da_turma(a.turma_id)) then
    return null;
  end if;
  feita := public.dono_da_turma(a.turma_id) or exists (
    select 1 from public.respostas_da_atividade r where r.atividade_id = p_id and r.user_id = auth.uid()
  );
  return jsonb_build_object(
    'id', a.id, 'turma_id', a.turma_id, 'nome', a.nome, 'prazo', a.prazo, 'entregue', feita,
    'questoes', case when feita then a.questoes else (
      select jsonb_agg(jsonb_build_object('enunciado', q -> 'enunciado', 'alternativas', q -> 'alternativas') order by i)
      from jsonb_array_elements(a.questoes) with ordinality as e(q, i)
    ) end,
    'minhas', coalesce((
      select jsonb_agg(jsonb_build_object('n', r.n, 'letra', r.letra, 'certa', r.certa) order by r.n)
      from public.respostas_da_atividade r where r.atividade_id = p_id and r.user_id = auth.uid()
    ), '[]'::jsonb)
  );
end $$;

-- entrega: corrige aqui e grava uma vez (entregar de novo não muda nada)
create function public.entregar_atividade(p_id uuid, p_letras jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a public.atividades_da_turma;
  eu uuid := auth.uid();
  total int;
  i int;
  letra text;
begin
  select * into a from public.atividades_da_turma where id = p_id;
  if not found or not public.esta_na_turma(a.turma_id) then
    raise exception 'atividade não é da sua turma' using errcode = '42501';
  end if;
  total := jsonb_array_length(a.questoes);
  if jsonb_typeof(p_letras) is distinct from 'array' or jsonb_array_length(p_letras) <> total then
    raise exception 'mande uma letra (ou null) por questão' using errcode = '22023';
  end if;
  if not exists (select 1 from public.respostas_da_atividade r where r.atividade_id = p_id and r.user_id = eu) then
    for i in 0..total - 1 loop
      letra := upper(nullif(trim(p_letras ->> i), ''));
      if letra is not null and letra !~ '^[A-E]$' then
        letra := null;
      end if;
      insert into public.respostas_da_atividade (atividade_id, user_id, n, letra, certa)
        values (p_id, eu, i, letra, coalesce(letra = a.questoes -> i ->> 'gabarito', false))
        on conflict do nothing;
    end loop;
  end if;
  return public.abrir_atividade(p_id);
end $$;

-- o ranking que o professor liberou (o professor vê sempre)
create function public.ranking_da_turma(p_turma uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  modo text;
  professor boolean := public.dono_da_turma(p_turma);
begin
  select ranking into modo from public.turmas where id = p_turma;
  if not found or not (professor or (public.esta_na_turma(p_turma) and modo <> 'desligado')) then
    return '[]'::jsonb;
  end if;
  return coalesce((
    with notas as (
      select m.user_id, m.apelido,
        (select round(100.0 * count(*) filter (where r.certa) / nullif(count(*), 0))
           from public.respostas_da_atividade r
           join public.atividades_da_turma a on a.id = r.atividade_id
           where a.turma_id = p_turma and r.user_id = m.user_id) as pct
      from public.membros_da_turma m
      where m.turma_id = p_turma and m.situacao = 'dentro'
    ), postos as (
      select *, case when pct is null then null else rank() over (order by pct desc nulls last) end as posicao,
        row_number() over (order by pct desc nulls last, apelido) as linha
      from notas
    )
    select jsonb_agg(jsonb_build_object(
      'posicao', posicao, 'apelido', apelido, 'pct', pct, 'eu', user_id = auth.uid()
    ) order by linha)
    from postos
    where professor or modo = 'todos' or linha <= 5 or user_id = auth.uid()
  ), '[]'::jsonb);
end $$;

revoke all on function public.minhas_turmas(), public.ver_convite(text),
  public.entrar_na_turma(text, text), public.trocar_convite(uuid, int),
  public.atividades_para_mim(uuid), public.abrir_atividade(uuid),
  public.entregar_atividade(uuid, jsonb), public.ranking_da_turma(uuid) from public, anon;
grant execute on function public.minhas_turmas(), public.ver_convite(text),
  public.entrar_na_turma(text, text), public.trocar_convite(uuid, int),
  public.atividades_para_mim(uuid), public.abrir_atividade(uuid),
  public.entregar_atividade(uuid, jsonb), public.ranking_da_turma(uuid) to authenticated;
