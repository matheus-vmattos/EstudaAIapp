# Teste funcional do EstudaAI — 17/12/2026

Teste feito pelo Muse (assistente do projeto), a pedido do Matheus, na versão
web publicada (matheus-vmattos.github.io/EstudaAIapp), como usuário ativo e
exigente em duas personalidades: **aluno** e **professor**.

- Conta de teste criada para o teste: `matheusvmattos1+teste@gmail.com`
  (cadastro por e-mail, confirmação por link do Supabase).
- Como aluno: entrou na turma **"Teste"** (convite `2RYY-8AEP`), fez as duas
  atividades até o fim (1/1 e Raciocínio lógico 4/5, com 1 erro de propósito),
  revisou o cartão "Charada" e usou o estudo individual com objetivo de
  concurso (Banestes).
- Como professor: criou a turma **"Teste Muse — professor"** (convite
  `HY7F-WDTH`), publicou a atividade "Revisão rápida (teste)" com 2 questões
  e enviou o grupo de cartões "Frações (teste)" com 2 cartões.
- Nenhum dado de outros usuários foi alterado. Os dados da conta de teste
  (participação na turma, objetivo, turma de professor) ficaram criados.

## Achados por gravidade

### Alta

1. **Convite deslogado perde o código.** Abrir `/turmas/entrar?codigo=...`
   sem conta cai em `/entrar` sem mencionar a turma, o `?codigo=` some da URL
   e, depois de cadastrar/logar, o convite **não é retomado** — a pessoa
   precisa reabrir o link ou digitar o código manualmente
   (Início › Turmas › Entrar com convite). Já logado, o mesmo link funciona
   muito bem: abre "Entrar na turma Teste", código preenchido, entrada em
   2 toques. Correção: guardar o código pendente e, após login/cadastro,
   cair direto em "Entrar na turma X". É a maior perda de aquisição do app.
2. **Listas e ranking desatualizados logo após agir.** Ao entregar as
   atividades, a turma seguiu mostrando "PARA FAZER/COMEÇAR" e ranking
   "ainda não fez" por alguns segundos (depois virou "JÁ FEITAS" /
   "Você está em dia"). Como professor, ao publicar a atividade a lista
   mostrou "Nenhuma atividade ainda" por alguns segundos, e os cartões
   enviados também demoraram a aparecer. Parece que não salvou: aluno refaz,
   professor republica. Correção: atualizar na hora ou mostrar estado
   "salvando…".
3. **Atividade da turma responde no toque, sem confirmar.** Tocar numa
   alternativa avança/responde na hora, sem voltar — toque errado vira
   resposta. O botão "REVISAR E ENTREGAR" já aparece ativo antes de
   responder. Correção: reutilizar o fluxo do estudo individual
   (selecionar + CONFERIR), que está ótimo.

### Média

4. **Correção da atividade da turma sem gabarito nas certas.** Só mostra
   certa/errada e placar; a questão errada trouxe explicação excelente, mas
   as certas não mostram gabarito nem explicação, e tocar no cartão do
   resultado não abre nada. Correção: gabarito + explicação em todas, igual
   ao estudo individual.
5. **Ranking parcial.** Marcou 100% contando só a atividade de 1 questão,
   ignorando os 4/5 da outra. Correção: somar todas as atividades
   (% e nº de questões).
6. **Home não reflete o progresso.** Após 8 questões respondidas
   (turma + plano), "Sua evolução" seguiu vazia — e as barras decorativas
   parecem dados reais, o que é enganoso. Correção: alimentar com o
   progresso real ou remover o gráfico decorativo.
7. **Catálogo de concursos com 1 item.** Só há Banestes, mas a busca
   "Concurso, órgão ou cargo" sugere um catálogo maior. Correção: ajustar a
   expectativa ou esconder a busca enquanto houver um concurso só.
8. **Professor sem edição e sem acompanhamento.** Não dá para editar
   atividade publicada (só apagar) e a criação exige as 5 alternativas
   preenchidas. Falta: quem fez/não fez por atividade, desempenho por
   aluno, quem está atrasado, botão de lembrete/cobrança e reaproveitar
   questões/cartões entre turmas.
9. **Contagens divergentes.** O banco de questões aparece como 122 num
   lugar e 124 em outro. "Seu nível" seguiu "Vamos medir" mesmo após
   responder questões do plano.

### Baixa

10. **Carregamento inicial em branco.** Tela cinza sem spinner/logo por
    alguns segundos (raiz e link de convite) — em rede lenta parece
    travamento.
11. **Formulário de e-mail** abre em "Criar conta" em vez de "Entrar"
    (usuário existente dá um toque extra) e não há "esqueci minha senha"
    visível no modo Entrar.
12. **Intervalos do cartão** com salto estranho: Bom = 10 min,
    Fácil = 9 dias.
13. **Texto** com erro: "do o professor".
14. **Layout desktop** com coluna estreita centralizada e muito espaço
    vazio lateral. No celular (largura estreita) ficou bom, sem texto
    cortado ou sobreposto.

## O que está ótimo (não mexer sem cuidado)

- Criar turma: 1 toque + nome, convite com código e aprovação de entrada
  já ligada, botões WhatsApp/Copiar link.
- Aviso "Laura mandou 1 cartão" com ESTUDAR AGORA/Depois — ótimo gatilho
  de retorno.
- Plano gerado no onboarding de concurso: 38 dias, ~33h, pesos por matéria
  e "Próximo passo" claro.
- Fluxo de questões do estudo individual: selecionar + CONFERIR, feedback
  imediato ("Isso aí!"/"Quase!"), explicação nas certas e nas erradas,
  "Ouvir a explicação" e placar contínuo. É o melhor fluxo do app — a
  atividade de turma deveria reutilizá-lo.
- Notas já vêm com anotações de IA por matéria.

## Sugestões concretas, em ordem

1. Guardar o código do convite e retomar após login/cadastro, caindo em
   "Entrar na turma X".
2. Atualizar listas/ranking imediatamente após entregar/publicar/enviar
   (ou mostrar "salvando…").
3. Atividade da turma com selecionar + conferir/entregar, revisão das
   respostas, gabarito e explicação em todas.
4. Ranking somando todas as atividades, com % e nº de questões.
5. Professor: lista de quem fez/falta, desempenho por aluno, lembrete e
   edição de atividade publicada.
6. Home alimentada pelo progresso real, sem gráfico decorativo.
7. Spinner/logo no carregamento, "esqueci minha senha" e formulário de
   e-mail abrindo em "Entrar".
8. Criação de questão no celular: rolar até o campo focado com o teclado
   aberto e salvar visível acima do teclado (item 15).
9. Alternativas de 2 a 5 e modelo pronto para tipo Certo/Errado
   (item 16).
10. Áudio: normalização para fala com testes e texto falado nas
    resoluções de conta (item 17).

## Adendo do Matheus (uso real no celular, 17/12)

Pontos levantados pelo Matheus usando o app, além do teste acima:

### Alta

15. **Teclado cobre o campo ao criar questão da turma (app nativo).** Ao
    digitar enunciado/alternativas na parte de baixo da tela, o teclado
    virtual fica por cima do que está sendo digitado — digita-se às cegas.
    No teste web isso não aparece (não há teclado virtual); é comportamento
    do app no celular. Correção: a tela precisa rolar para acompanhar o
    campo focado (dimensões/altura útil com o teclado aberto) e manter o
    botão de salvar visível acima do teclado. Atinge justamente o professor
    montando atividade no celular, uso principal do fluxo.

### Média

16. **Questões com menos de 5 alternativas e tipo Certo/Errado.** A criação
    manual exige as 5 alternativas preenchidas (confirmado no teste).
    Bancas como a CEBRASPE cobram item de **Certo/Errado** (2 opções), e
    prova de escola/interna costuma ter 4. Exigir 5 obriga o professor a
    inventar alternativa lixo para publicar. Correção: permitir de 2 a 5
    alternativas (adicionar/remover) e desenhar o modelo já pensando em
    Certo/Errado como tipo próprio — enunciado é afirmação para julgar e,
    no formato CEBRASPE clássico, um erro anula um acerto, então a
    pontuação de simulado precisa conhecer o tipo. A penalidade pode vir
    depois; o campo, não, para não migrar dado depois.
17. **Áudio de matemática incompreensível.** No modo de áudio, a voz lendo
    conteúdo matemático (fórmula, taxa, valor) não dá para entender — e
    Matemática Financeira/Raciocínio Lógico são matérias de peso, com o
    fone sendo o ponto nº 1 do MVP. É resolvível sem trocar o motor de
    voz; o problema é o texto que a voz recebe:
    - **Normalização para fala** antes do TTS: "×" → "vezes", "÷" →
      "dividido por", "% a.m." → "por cento ao mês", valor em reais por
      extenso, expoente como "ao quadrado", "art. 3º" e "Lei nº" lidos
      corretamente. Regra determinística, com casos de teste junto aos
      testes de conteúdo. Cuidado para não normalizar demais: sigla que
      deve ser soletrada (BCB, CMN, CVM) não pode virar palavra inventada.
    - **Texto falado separado do texto de tela** nas resoluções de conta:
      narrar o raciocínio ("o juro é o capital vezes a taxa vezes o tempo")
      em vez de soletrar a fórmula. Pode ser campo gerado junto com a
      questão, só nas matérias de conta; fórmula muito complexa continua
      visual, o áudio narra o caminho.
    - **Efeito nas questões "normais": nenhum na tela** (enunciado,
      alternativas, gabarito e explicação escrita não mudam; a conversão é
      só na camada de áudio). Questão de texto corrido já lê bem; a
      normalização só dispara em símbolo/número/abreviação e melhora também
      esses trechos (valor, percentual, artigo de lei). Demonstração de
      áudio antes/depois aprovada pelo Matheus em 17/12.

## Não testado

- Aprovação de aluno entrando na turma do professor e relatórios com
  alunos reais.
- IA de criar questões/cartões e "Ouvir a explicação" (não acionados).
- Objetivos ENEM, Escola e Por conta própria.
- Planos/pagamento.
- App nativo (Android/iOS) — o teste foi na versão web, em largura de
  celular.
