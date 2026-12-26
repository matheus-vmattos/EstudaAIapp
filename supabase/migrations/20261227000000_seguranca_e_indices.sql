-- Rodada de segurança de 26/12: tira o que sobra dos privilégios padrão do
-- Supabase (a RLS já protegia as linhas; isto é a segunda tranca) e cria os
-- índices que faltavam nas chaves estrangeiras. Não muda nenhum dado.

-- ---------- quem não entrou não toca em tabela nenhuma ----------
-- (o app só lê e escreve com conta)
revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;

-- TRUNCATE não passa pela RLS; TRIGGER e REFERENCES não servem ao app
revoke truncate, trigger, references on all tables in schema public from authenticated;
alter default privileges in schema public revoke truncate, trigger, references on tables from authenticated;

-- ---------- funções de gatilho: só o banco chama ----------
revoke all on function public.criar_perfil(), public.marcar_atualizado(),
  public.conferir_audio(), public.conferir_topico() from public, anon, authenticated;
alter function public.marcar_atualizado() set search_path = '';

-- ---------- limite de tamanho no que a pessoa escreve ----------
-- (bem acima do que o app manda; impede usar a conta como depósito)
alter table public.perfis add constraint perfis_nome_tamanho check (char_length(nome) <= 200);
alter table public.objetivos
  add constraint objetivos_titulo_tamanho check (char_length(titulo) <= 500),
  add constraint objetivos_banca_tamanho check (char_length(banca) <= 200),
  add constraint objetivos_edital_tamanho check (octet_length(edital::text) <= 1000000);
alter table public.materias add constraint materias_nome_tamanho check (char_length(nome) <= 300);
alter table public.links
  add constraint links_url_tamanho check (char_length(url) <= 4000),
  add constraint links_titulo_tamanho check (char_length(titulo) <= 1000);

-- ---------- índices das chaves estrangeiras ----------
-- sem eles, apagar uma conta, um objetivo ou uma questão varre a tabela toda
create index if not exists respostas_objetivo on public.respostas (objetivo_id);
create index if not exists revisoes_de_cartao_objetivo on public.revisoes_de_cartao (objetivo_id);
create index if not exists materias_objetivo on public.materias (objetivo_id);
create index if not exists simulados_objetivo on public.simulados (objetivo_id);
create index if not exists sets_seus_objetivo on public.sets_seus (objetivo_id);
create index if not exists listas_de_exercicios_objetivo on public.listas_de_exercicios (objetivo_id);
create index if not exists exercicios_user on public.exercicios (user_id);
create index if not exists tentativas_de_exercicio_exercicio on public.tentativas_de_exercicio (exercicio_id);
create index if not exists links_materia on public.links (materia_id);
create index if not exists grupos_de_cartoes_autor on public.grupos_de_cartoes (autor_id);
create index if not exists grupos_de_cartoes_para on public.grupos_de_cartoes (para_id);
create index if not exists questoes_da_turma_autor on public.questoes_da_turma (autor_id);
create index if not exists denuncias_de_questao_user on public.denuncias_de_questao (user_id);
create index if not exists votos_de_questao_user on public.votos_de_questao (user_id);
