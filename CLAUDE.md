# EstudaAI (produto)

App de estudo para outras pessoas: celular (Android/iOS) e web, a partir do
mesmo código. Nasceu do app de PC do Matheus (repo `matheus-vmattos/EstudaAI`),
que continua separado e intocado.

## Produto

- Cadastro com objetivo: ENEM, concurso, vestibular, OAB/residência, faculdade.
  O plano inicial sai das regras do app (estrutura da prova, pesos, data),
  sem depender de IA.
- Free com anúncios (AdMob, só em pontos neutros: fim de simulado, nunca no
  meio de questão). Premium (depois de validar): sem anúncios e IA integrada
  pela API, sempre por um servidor nosso (Edge Function), nunca chave no app.
- No free, a IA é por prompt: o app abre o ChatGPT/Claude com o pedido pronto
  e lê a resposta (JSON) colada de volta.
- Abas: Início (contagem, nota estimada, plano do dia, dicas), Notas
  (anotações com áudio), Questões, Cartões (flashcards com áudio), Links.
  Mapa mental saiu. Bloco de notas (rascunho rápido) só na web, separado das
  anotações, com "mover para anotação".

## Visual

- Aprovado no canvas https://claude.ai/artifact/3qcYju9FUrFE2zZ7iiMuV2.
  Tela nova ou redesenho: mockup lá, aprovado pelo dono antes de programar.
- Escuro = espaço (estrelas, nebulosa, ciano). Claro = metálico (dourado).
  Toda cor vem de `apps/mobile/src/tema/tokens.ts`; nada de hex solto.
- Fontes: Barlow (texto), Barlow Condensed (títulos/rótulos em maiúsculas),
  JetBrains Mono (números). Alvos de toque ≥ 44 px.
- Web: conteúdo em coluna com largura máxima, sem vazio lateral.

## Código

- Monorepo npm: `apps/mobile` (Expo SDK 58 + Expo Router, gera celular e web)
  e `packages/core` (regras em TypeScript puro, vindas do `src/shared` do app
  de PC: revisão espaçada FSRS, questões, edital, nota estimada).
- Importe o core por arquivo: `@estudaai/core/flashcards`.
- Expo muda a cada SDK: leia `apps/mobile/AGENTS.md` e a doc versionada antes
  de usar API do Expo. Pacote novo: `npx expo install`, dentro de `apps/mobile`.
- Antes de PR: `npm test` e `npm run typecheck` na raiz.
  Web: `npm run web`; build estático: `npx expo export --platform web` em `apps/mobile`.

## Dados

- Supabase do produto: projeto `lfczclhgkntraakcsifn` (EstudaAI, sa-east-1).
  Esquema só por migração em `supabase/migrations/` (nunca à mão no painel).
  RLS em toda tabela: cada usuário só as próprias linhas. `perfis.plano` só o
  servidor muda. Áudios no Storage, bucket `audios/<user_id>/...`.
- Exceção: `public.questoes`, o banco compartilhado. Todos leem as em teste e
  as públicas; escrever, só por `guardar_questoes()`; as regras de qualidade
  (privada → em teste → pública, ou retirada) moram no banco. Quem gerou
  (`autor_id`) nunca sai na API. O conteúdo curado (conteudo/ do app de PC)
  continua no GitHub e não passa por essa tabela.
- Migração nova: teste em `supabase/testes/` e `supabase/testes/rodar.sh`
  (Postgres local; roda no CI). Antes de aplicar, ensaie no banco real numa
  transação desfeita (`begin; <migração>; <teste>; rollback;`).
- O projeto `jkmgrwtsdusrwbkuvovm` (painelfin) guarda os dados do app pessoal
  do Matheus: nunca alterar nem apagar. Importar de lá só como cópia.
- Chave publicável pode ir no app; chave secreta/service_role nunca.

## Como trabalhar

- Branch próprio → PR (rascunho, depois pronto para revisão) → CI → merge.
- Respostas ao dono: curtas e práticas, em português.
