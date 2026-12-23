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

---

# Teste 2 — persona estudante de ensino médio (17/12/2026)

Segundo teste do dia, a pedido do Matheus, na mesma conta de teste e versão
web, agora como estudante de ensino médio ativo e exigente (16-17 anos,
celular, prova da escola chegando e ENEM no horizonte), incluindo a criação
de questões por IA. O Matheus avisou que ainda não tem recurso para API
nativa de IA — é intenção futura —, então o fluxo testado é o atual
"gerar com a sua IA" (copiar prompt, colar numa IA externa, importar a
resposta).

**Veredito em uma frase:** hoje o app não serve para o aluno de ensino
médio — não dá para trocar o objetivo de concurso para escola, e matérias,
pesos, nota e linguagem são de concurseiro adulto. A base de estudo
(questões curtas, explicação direta, cartões, "próximo passo") é boa e
rápida; falta o app saber que essa persona existe.

Dados criados neste teste: 3 respostas em questões, 1 cartão revisado e
1 link de vídeo-aula guardado. Nada de outros usuários foi alterado.

## Achados por gravidade

### Alta

18. **Sem troca/criação de objetivo Escola/ensino médio.** Numa conta que já
    tem objetivo de concurso, não há caminho para trocar ou criar objetivo
    de escola — procurado em tela inicial, perfil/configurações e nas
    6 abas. Pior: o card "MEU OBJETIVO" apareceu na primeira carga e sumiu
    depois de abrir o perfil, sem voltar nem após sair/entrar — nem o
    objetivo atual fica visível. Sem troca, não há onboarding de escola.
    Correção: objetivo "Escola" trocável no perfil e no card inicial,
    mantendo objetivos em paralelo (trocar não apaga o de concurso nem o
    progresso), com onboarding EM: ano/série (1º/2º/3º), escola pública ou
    particular, matérias em que vai mal, data da próxima prova da escola,
    se quer redação, minutos por dia e horário de estudo.
19. **Matérias, pesos e nota são de concurso.** Evolução com Conhecimentos
    Bancários 25%, Vendas, Atualidades, História do ES; nota "—/6,0" com
    linha "aprova 6,0" (régua de corte, não média escolar 0-10 nem TRI do
    ENEM). Nada de Biologia, Química, Física, História, Geografia,
    Filosofia/Sociologia, Artes, Espanhol ou Redação. O slogan de entrada
    ("ENEM, concursos, vestibular, OAB e faculdade") nem cita escola.
    Correção: mapa de matérias EM + ENEM por área, nota na régua da
    escola, plano do dia por tempo disponível (15/30/60 min) e pela prova
    mais próxima, vocabulário de escola quando o objetivo for Escola.
20. **Importação de questões por IA só por clipboard, sem colar manual —
    beco sem saída comprovado.** O fluxo é Questões → "Prontas para você" →
    matéria → "Peça à sua IA" → "Copiar pedido" → colar no Claude/ChatGPT
    → voltar → "Colar a resposta". Mas "Colar a resposta" lê apenas a área
    de transferência, sem nenhum campo de texto alternativo. No teste,
    retornou "A área de transferência está vazia" duas vezes e não houve
    como concluir a simulação (nem JSON válido, nem inválido). No celular
    real, permissão de clipboard negada, cópia parcial ou troca de app que
    limpe a área de transferência vira beco sem saída — e a mensagem não
    ensina a corrigir. Correção: campo manual para colar a resposta além
    do clipboard, erro que ensina o passo seguinte ("volte à IA, selecione
    tudo, copie de novo"), e validação com mensagem compreensível para
    leigo (inclusive gabarito fora das alternativas). Ficam pendentes de
    teste, por esse bloqueio: validação do JSON, selo de origem IA e
    entrada das questões no treino.
21. **Geração por IA no molde do edital.** Tópicos são a lista da FCC
    (frações, porcentagem, juros, lógica proposicional), níveis são
    "Nivelamento" e "Prova FCC" (mesmo em Nivelamento o texto fala em
    "estilo FCC, com pegadinhas"), sem campo livre para pedir "equação do
    1º grau, 2º ano" e sem nível ensino médio/ENEM. O prompt gerado é
    invisível — só copia; não dá para ver nem editar antes de colar na IA
    externa. São ~10+ toques e 2 trocas de app até a questão pronta; para
    quem tem 30 min no ônibus, consome o estudo gerando questão.
    Correção agora: tópico livre, nível EM/ENEM, prompt visível/editável,
    selo "gerado por IA, pode ter erro", botão "reportar questão" e
    compartilhamento com quem estuda "o mesmo edital" como opt-in claro
    (é menor de idade). Com API nativa no futuro, o fluxo encurta para
    escolher matéria/tópico → "Gerar 5 questões" → responder, sumindo
    sair do app, conta em IA externa, copiar/colar e JSON — manter selo e
    reportar mesmo com API, porque gabarito errado de IA ensina errado.

### Média

22. **Áudio tenta tocar sozinho e player cobre alternativas.** Depois de
    ativar, o áudio tenta tocar a cada questão e na resolução (constrange
    sem fone, no ônibus ou na sala) — deveria ser sempre opt-in por
    questão. O player flutuante cobre as alternativas D/E. Pode ficar
    "Pausado" sem explicação. Neste ambiente o som não foi audível, então
    a leitura de frações/fórmulas pela voz continua pendente de teste em
    celular real (ver item 17).
23. **Ranking da turma expõe o aluno fraco.** Nome + % de acerto em
    vermelho (ex.: 20%) na frente dos colegas desmotiva adolescente e pode
    virar zoação. A aba Turmas mostra "VOCÊ ENSINA" antes de "VOCÊ
    PARTICIPA" — enquadramento de professor primeiro. Correção:
    participação primeiro, convite por link/QR pensado para WhatsApp da
    sala, ranking por esforço/sequência com opção de privacidade/apelido,
    prazos visíveis nas atividades.
24. **Progresso opaco desmotiva.** Após responder 3 questões, seguiu
    "0 de 9 matérias medidas" e nota "—/6,0"; a régua de "matéria medida"
    não é explicada. Sequência de dias existe, sem meta diária clara.
25. **Sem cartão próprio fora de turma.** Criar cartão só dentro de turma
    (e já vem marcado "Para: turma toda", risco de enviar para todos sem
    querer). Buscar "biologia" retorna zero e a tela vazia não oferece
    criar. Os 315 cartões são de concurso. Correção: cartão pessoal na
    aba Cartões, grupos prontos de EM ("Biologia — citologia", "História —
    Brasil República"), busca vazia oferecendo "criar cartão de biologia".
26. **Nível e formato das questões não são de EM.** Matemática com
    2/3 + 1/4 e 15% de 240 (ensino fundamental, sem contexto); Português
    com só 38 questões contra 655 de Matemática, texto de atendimento
    bancário, nada de literatura/interpretação ENEM. Feedback de erro é
    vermelho seco, sem dica nem "refazer parecida agora". Cronômetro
    correndo sem modo treino sem tempo. Simulado de 70 questões/4h30 em
    destaque é formato de concurso adulto; falta "simulado da prova da
    escola" (1 matéria, 10-20 questões) e treino ENEM por área.
27. **Carregamento e sobreposição.** Toda troca de aba mostra tela em
    branco por segundos, sem indicador. Folhas/modais sobrepõem a barra de
    abas e cortam conteúdo no rodapé. Textos secundários pequenos em
    caixa-alta espaçada, difíceis de ler rápido.

### Baixa

28. Erros de texto ("Atividades do o professor", "1 cartões"), filtro
    "Leis" em Links, "trocar matéria" girando uma por vez sem lista,
    gestos escondidos em Notas ("segure para editar · arraste para
    mover") com legenda minúscula, link guardado sem reconhecer título do
    vídeo nem ligar a tópico/prova ou marcar "já assisti".

## O que funcionou para a persona (manter)

- Card "PRÓXIMO PASSO" com tempo estimado e botão gigante: em 3 segundos
  o aluno sabe o que fazer; funciona para 30 min no ônibus.
- Questões de 2 toques com explicação curta que nomeia o erro clássico
  ("somar numerador com numerador") e atalho de conta.
- Cartões rápidos com exemplo do dia a dia e avaliação em 4 níveis.
- Guardar link de vídeo-aula simples e rápido.
- Criar turma em 1 campo, com placeholder escolar ("Matemática 8ºB").
- Instruções de copiar/colar da IA bem escritas; botões principais
  grandes.

## Sugestões em ordem de impacto (teste 2)

1. Objetivo "Escola" trocável e em paralelo, com onboarding EM completo
   (item 18).
2. Mapa de matérias EM/ENEM, nota 0-10 e plano do dia por tempo e prova
   mais próxima (item 19).
3. Geração por IA: colar manual além do clipboard, tópico livre, nível
   EM/ENEM, prompt visível, erro que ensina, selo e reportar; API nativa
   no futuro encurtando o fluxo (itens 20-21).
4. Áudio opt-in por questão, player sem cobrir alternativas, validar voz
   em celular real (item 22).
5. Cartão pessoal + grupos EM; busca vazia oferece criar (item 25).
6. Turma centrada no aluno: participação primeiro, convite WhatsApp/QR,
   ranking por esforço com privacidade (item 23).
7. Loading em toda troca de aba, modais sem sobrepor abas, corrigir
   textos e vocabulário por objetivo (itens 27-28).

---

# Proposta — responder por voz com interrupção (barge-in)

Ideia do Matheus (17/12), para o Claude avaliar viabilidade e desenho.
Combina com o ponto nº 1 do MVP: estudar em qualquer lugar, ouvindo no
fone e resolvendo questões com poucos cliques — aqui, com zero cliques.

## Fluxo proposto

1. A voz lê o enunciado (microfone fechado ou só para comando de pausa).
2. Ao começar a leitura das alternativas, o microfone **abre** e fica
   ouvindo apenas o vocabulário de resposta (letras A-E e números).
3. Se o aluno falar uma letra com confiança — mesmo com a leitura ainda
   na alternativa B e a resposta sendo A — a leitura **para na hora**, a
   resposta é registrada e entra o feedback falado ("Isso aí. Porque..." /
   "Quase. O certo é C, porque..."). Quem já sabe a resposta não espera
   ouvir as 5 alternativas: ganha tempo e mantém o ritmo.
4. Próxima questão automaticamente, com pausa configurável; um toque
   grande na tela pausa tudo. Toque nas alternativas continua existindo
   em paralelo — voz é atalho, não obrigação.

## Por que parece viável sem API paga

- Reconhecimento de voz nativo do aparelho (Android SpeechRecognizer,
  iOS Speech) é gratuito, rápido e entende pt-BR bem para respostas
  curtas; no Expo há módulo para isso.
- O app já conhece as alternativas, então não precisa transcrever texto
  livre: só decidir **qual alternativa** foi falada. Letra e número são
  fáceis; conteúdo da alternativa entra por comparação aproximada.
  Vocabulário fechado é muito mais confiável que ditado aberto.
- Meta de ritmo: resposta reconhecida em menos de 1 segundo após o aluno
  parar de falar. Se cada questão ganhar segundos de espera, o aluno
  volta para o toque.

## Problema principal a resolver: eco

O microfone pode ouvir a própria voz do app dizendo "alternativa B" e
marcar B sozinho. Defesas combinadas:

1. Fone de ouvido resolve quase tudo — e é o caso de uso principal.
2. Ignorar o que o app está falando: o reconhecedor sabe qual alternativa
   está sendo lida naquele instante; texto reconhecido igual a essa letra
   é descartado. Resposta válida difere do que está tocando ou vem após
   pausa.
3. Cortar/abaixar a leitura ao detectar voz do usuário, evitando
   sobreposição que confunde o reconhecimento.

## Cuidados de experiência

- **Nunca registrar resposta não dada.** Conversa ambiente (ônibus, rua)
  pode disparar letra falsa: vocabulário fechado + limiar de confiança;
  na dúvida, não marca nada, segue lendo, e o aluno repete ou toca.
- **Confirmação só quando há dúvida** (ex.: ficou entre B e D, pergunta
  "B ou D?"). Confirmar toda resposta mata o ritmo.
- **Sem escuta contínua fora da questão**: microfone abre nas alternativas
  e fecha no feedback — bateria, privacidade e previsibilidade.
  Permissão de microfone pedida no contexto ("para responder falando"),
  não na abertura do app.
- Resposta de matemática falada por extenso é o caso difícil; incentivar
  falar a letra resolve a maioria.
- Depende da leitura normalizada do item 17: alternativa lida de forma
  incompreensível não adianta poder interromper.

## Escopo de MVP sugerido

Modo "ouvir e responder" nas questões do plano: leitura normalizada,
microfone aberto durante as alternativas, resposta por letra/número,
interrupção imediata da leitura, confirmação só em dúvida, feedback
falado curto, pausa com um toque. Sem API e sem custo por uso.

Evolução futura (com API nativa de IA): aluno explica o raciocínio
falando e a IA aponta onde errou — tutor oral de verdade.

## Perguntas para o Claude avaliar

- Módulo de reconhecimento no Expo atual cobre Android/iOS com resultado
  parcial (streaming) rápido o bastante para o barge-in?
- Dá para restringir o vocabulário ou pós-filtrar com confiança
  suficiente para nunca marcar resposta falsa?
- Como detectar voz do usuário vs. eco do TTS sem fone (cancelamento de
  eco da plataforma ajuda)?
- Impacto em bateria e em permissão de microfone nas lojas.

---

# Teste 3 — regressão após PRs #37 a #42 (17/12, fim da tarde)

Teste na versão web atualizada, mesma conta de teste, aluno na turma
"Teste" e professor na turma própria. Objetivo: verificar as correções
dos testes anteriores e caçar regressões. APK novo (build 118, gerado
automaticamente no merge para a main) já publicado em Releases
"android-teste"; o teste de voz real fica para o aparelho.

## Corrigido

- **Convite antes do login (item 1)**: deslogado, o link mostra "Convite
  para uma turma (2RYY-8AEP). Entre ou crie a conta: a turma abre logo
  depois." e, após logar, cai sozinho na tela do convite com o código
  preenchido, sem reabrir o link nem digitar. Ressalva: antes do login
  aparece o código, mas não o nome da turma nem quem convidou.
- **Esqueci minha senha (item 11)**: visível no formulário e responde
  ("Escreva o e-mail da conta acima"). Envio do e-mail de recuperação não
  foi concluído no teste.
- **Ranking soma todas as atividades (item 5)**: 83% em 6 questões
  (1/1 + 4/5), não mais 100% parcial.
- **Formulário de e-mail abre em "Entrar"** (item 11), não mais em
  "Criar conta".
- **Turmas reforma e ordem nova**: selos Professor/Aluno, pendências,
  atividade guardada como rascunho funcionando (sair e reabrir mantém,
  com selo "Guardada"), convite com Copiar/WhatsApp, questões em ordem
  nova a cada sessão e sessão abandonada restaurada ao voltar.

## Parcial / não corrigido

- **Gabarito/explicação nas certas da turma (item 4): NÃO corrigido.**
  Certa continua só com "certa" e enunciado, sem gabarito nem explicação,
  e tocar no cartão não expande. Só a errada mostra marcação, certa e
  explicação. No estudo comum, a certa mostra explicação completa.
- **Listas atualizando na hora (item 2): não comprovável na entrega**,
  porque não há refazer atividade já feita nem prévia do professor como
  aluno — o cartão da atividade do professor só oferece "Apagar", sem
  detalhe/prévia. Isso por si é problema de uso e de testabilidade:
  professor não enxerga a atividade como o aluno vê. Fora da turma, o
  percentual de matéria subiu sem recarregar (67% → 88%).
- **Avanço por alternativa na turma (item 3): não testável**, pelo mesmo
  motivo (sem atividade para fazer/refazer).
- **Responder falando na web**: existe em Perfil → Voz com comandos
  anunciados ("repetir", letra, "conferir", "próxima", "pausar"),
  subopção "Conferir sozinho após 2 s" e aviso de privacidade. Na
  questão, só aparece após ativar "Ouvir a questão", mostra "Sem o
  microfone · libere nas configurações do celular", não pede permissão
  do navegador e nenhum comando é anunciado na própria questão. A
  leitura em voz alta não tocou neste navegador e "Continuar" não
  retomou. Voz real só no APK, em aparelho.
- **Carregamento (item 10/27)**: recarregar a página mostra spinner com
  logo, mas trocar de aba ainda mostra área principal em branco sem
  indicador (Turmas, Questões, Cartões, resultado, revisar).
- **Textos antigos (item 13/28)**: dentro da turma já é "do professor" e
  "1 cartão", mas a lista de turmas ainda diz "do o professor" e Cartões
  ainda mostra "1 cartões" no baralho Charada.
- **Home reflete progresso parcialmente**: "Próximo passo" mudou após
  estudar; nota segue "—/6,0" com explicação da régua.

## Problemas novos

- **Alta: deep link/refresh de turma perde a tela.** Abrir ou recarregar
  direto `/turmas/<id>` cai na home em vez de manter a turma. O link de
  convite funciona; o endereço da turma, não.
- **Média**: sem refazer atividade e sem prévia do professor como aluno;
  "Voltar" de dentro da turma cai na home, não na lista de turmas;
  durante o carregamento da turma do professor, "Apagar a turma"/"Apagar"
  já ficam visíveis junto do spinner; nome do aluno aparece na
  turma/ranking, mas não na sessão de estudo nem na revisão de cartões.
- **Baixa**: convite deslogado sem nome da turma; textos antigos
  persistentes em telas específicas (acima).

## Regressões

Nenhuma quebra nova nas correções principais (convite e esqueci-senha).
Persistem branco sem indicador entre abas e textos antigos pontuais.
Prioridade sugerida: deep link da turma, refazer/pré-visualizar
atividade (destrava validar listas e avanço por alternativa) e gabarito
com explicação nas certas da turma.

---

# Proposta — trilha guiada de fundamentos (Matemática e Português) com teste de posicionamento

Ideia do Matheus (17/12), para o Claude avaliar viabilidade, desenho e
ordem de construção. Conversa de origem: trilha estilo Duolingo, mas
para matérias de base de concurso/escola, dentro do EstudaAI — não outro
app.

## O problema

O edital pressupõe uma escada que muita gente nunca subiu inteira. Na
questão de juros compostos, quem não converte 2,5% em 0,025 sem pensar
trava na primeira linha, conclui que "não nasceu para matemática
financeira" e abandona a matéria. O erro de concurso, na maioria das
vezes, é lacuna de base antiga — não falta de estudo do edital. Isso é
o ponto nº 2 do MVP (direcionamento à causa raiz) em forma de produto.

## A ideia

Trilha guiada por matéria de base — **Matemática e Português**, as duas
que aparecem em praticamente todo concurso, ENEM e escola — com nós em
ordem de pré-requisito, critério claro de "passei" por nó e progresso
visível no mapa.

Escada de matemática (exemplo):
números e operações → frações → decimais → porcentagem (o que é,
converter, aumentar/descontar) → razão e proporção → equação do 1º grau
→ potenciação → juros simples → juros compostos → desconto/amortização.

Português não é escada pura: a gramática tem ordem (classes de palavras
→ termos da oração → concordância → regência → crase → pontuação), mas
interpretação de texto — metade da prova — é prática contínua. Desenho
sugerido: nós de gramática em sequência + texto curto diário
atravessando a trilha, em dificuldade crescente.

Dado que reforça: no teste de hoje, o banco tinha 655 questões de
Matemática e só 38 de Português — justamente a matéria de 10 questões e
primeiro desempate no Banestes. A trilha de português força a produção
desse conteúdo, que serve aos dois lados (fundamentos e concurso).

## Por que dentro do EstudaAI, e não outro app

Quase tudo que a trilha precisa já existe: questões com explicação,
cartões FSRS, áudio normalizado, responder falando, turmas, conta e
progresso. O que a trilha adiciona é uma camada — o grafo de
pré-requisitos e a tela do mapa —, não um produto novo. App separado
duplicaria motor, lojas e cadastro, e quebraria o funil: a trilha de
fundamentos é a porta de entrada gratuita (escola, adulto querendo
base) e parte desse público vira concurseiro dentro do mesmo app, com
histórico preservado. Separar a vitrine só faria sentido com sucesso
escolar grande (marca, tom, LGPD de menor) — problema para depois.

## Três portas de entrada

1. **Reforço dentro do objetivo atual** (começar por aqui): aluno de
   concurso erra juros repetidamente pelo mesmo motivo, o app desvia
   para o nó de porcentagem ("5 questões, 4 minutos") e volta. A trilha
   aparece quando o diagnóstico chama, sem aba própria.
2. **Objetivo "Fundamentos"**: quem quer base do zero (ou aluno de
   ensino médio) escolhe no cadastro, como ENEM/concurso, e a home dele
   é o mapa. Mesmo app, home por objetivo.
3. **Tarefa do professor**: turma recebe "trilha de frações até sexta"
   como mais um tipo de atividade.

## Teste de posicionamento (aptidão) — peça central

Sem ele, ou a pessoa começa do "o que são números" e abandona por
tédio, ou entra no meio no chute e trava na primeira lacuna. Desenho
sugerido:

- **Curto e adaptativo**: 15–25 questões, ~5 minutos. Não testar tudo,
  achar a fronteira: acertou porcentagem, sobe para juros; errou fração,
  desce para operações. Busca binária na escada.
- **Resultado por nó, não nota única**: o mapa nasce com o que a pessoa
  sabe aceso e o próximo passo indicado. Nota desanima e não orienta.
- **Errar é bem-vindo**, dito na tela: é assim que se acha o ponto de
  partida. Se parecer prova, adulto com trauma de matemática fecha.
- **Chute se corrige sozinho**: avançou demais, as primeiras questões da
  trilha denunciam e o desvio de reforço desce um degrau, sem drama.
- **Reavaliação silenciosa** pelo desempenho real; nunca refazer teste.

Bônus: o mesmo posicionamento serve ao objetivo concurso, que hoje
mostra "0 de 9 matérias medidas" e nota "—" por não saber onde o aluno
está. Posicionamento rápido por matéria no cadastro entrega plano do
dia e nota estimada desde o primeiro dia.

## Cuidados

- **Concurso não é linear**: com prova e data, a trilha é por matéria e
  o plano do dia mistura próximos passos conforme peso e fraqueza — não
  fila única que atrasa a matéria que vale 25% da nota.
- **Conteúdo é o gargalo, não a interface**: nós, pré-requisitos e
  questões por nó precisam de mapeamento pedagógico. Trilha sem conteúdo
  mapeado é enfeite vazio.
- **Tom por objetivo**: ofensiva/XP/coração funcionam para adolescente;
  para concurseiro adulto, sequência e mapa bastam. Não infantilizar.
- **Escopo**: várias matérias de uma vez vira segundo produto e trava o
  MVP. Ordem sugerida: posicionamento → escada de matemática como
  reforço (porta 1) → objetivo Fundamentos (porta 2) → português com
  produção de conteúdo → tarefa do professor (porta 3).

## Perguntas para o Claude avaliar

- O modelo de dados atual (questões por matéria/tópico) comporta nó +
  pré-requisito, ou precisa de tabela nova de trilha?
- Dá para reaproveitar o banco atual etiquetando questões por nó, ou o
  conteúdo de fundamentos precisa nascer separado (nível e linguagem)?
- Posicionamento adaptativo: regra simples (sobe/desce) basta no MVP?
- Onde o mapa mora na navegação sem virar a sétima aba?

### Adendo — régua de domínio do posicionamento (crítica do Matheus ao protótipo)

Um protótipo jogável do teste de posicionamento foi montado para o
Matheus sentir a ideia (Matemática 9 degraus, Português 8, uma pergunta
por degrau, botão "Não sei", mapa final sem nota). Resultado dele em
Matemática: 8/9 degraus "dominados", potenciação em "revisar", ponto de
partida em potenciação. A crítica dele, que muda a régua:

> "Mas acertar uma questão simples não quer dizer dominar. Mais justo é
> 1 questão simples teórica quase 'quanto é 2+2', 2 questões aplicadas
> 'João tem 2 maçãs e Pedro também, quantas maçãs têm ambos', 2 questões
> nível só quem conhece mesmo."

Régua por degrau, então: **1 teórica + 2 aplicadas + 2 especialista**.
Ela separa diagnósticos diferentes: acertou a teórica e errou as
aplicadas = sabe o conceito, falta prática (remédio: treino, não aula);
acertou aplicadas e errou especialista = pode avançar, mas o degrau não
fecha como dominado. Para o teste não virar 45 perguntas, parada
adaptativa dentro do degrau: errou a teórica, lacuna confirmada e desce
sem gastar as outras; acertou teórica e aplicadas, vai às de
especialista. Quem tem mais lacuna responde menos. Complementos
discutidos: tempo de resposta e chute declarado contam (acerto lento ou
chutado não fecha degrau); posicionamento é hipótese e a trilha valida —
nó "dominado" que falha na prática reabre; domínio ao longo do tempo é
medido pela revisão espaçada (FSRS), não pelo teste de entrada.

---

# Relato de uso real no celular — Matheus, 18/12 de manhã (APK novo)

Teste do Matheus no aparelho dele, após o APK com os PRs #37–#42.
Relato curto dele, registrado fielmente; detalhes ainda a confirmar
estão marcados como pendentes — não inventar causa.

1. **Colocar questão compartilhando com a IA: não funcionou.** Ele
   compartilhou a questão com a IA, chegou a aparecer "gerando questão",
   mas não foi — o fluxo começou, mostrou estado de geração e não
   concluiu (sem questão gerada ao final). Pendente confirmar: em qual
   tela começou, quanto tempo esperou, se houve mensagem de erro ou
   silêncio, e se a questão apareceu depois em algum lugar. Relacionar
   com o item 23 (importação só pela área de transferência, sem colar
   manual) e com o achado do PR #29 (prompt de saída na área de
   transferência consumindo o pedido): pode ser a mesma família de
   defeito no caminho de ida/volta com a IA externa.
2. **Responder falando: não funcionou no aparelho.** É o primeiro teste
   real do PR #38 fora do navegador — justamente o que faltava validar
   (foco de áudio, bipe do microfone, reconhecimento). Pendente
   confirmar: ligou em Perfil → Voz, permissão de microfone pedida ou
   não, houve bipe/sinal, falou a letra e nada aconteceu ou reconheceu
   errado, estava de fone ou no alto-falante.
3. **Quadro de contas: o toque precisa de apoio/melhoria.** Relato dele:
   "o touch screen do quadro precisa de apoio". Pendente detalhar:
   atraso do traço em relação ao dedo, linha tremendo/quebrando,
   borracha difícil, palma marcando, ou área de desenho pequena.
   Relacionar com o achado do PR #31 (borracha com edição pendente
   deslocando índice).

Prioridade sugerida: os três são justamente os recursos que só existem
no celular (IA por compartilhamento, voz, desenho com o dedo) — ou
seja, o diferencial mobile do MVP. Reproduzir no aparelho antes de
qualquer outra coisa; a versão web não cobre nenhum dos três.

### Detalhes confirmados pelo Matheus (18/12, logo depois)

1. **Geração via IA: nenhum erro exibido.** Apareceu "gerando questão" e
   simplesmente não foi — falha silenciosa, sem mensagem, sem questão.
   Para o usuário, silêncio é pior que erro: ele não sabe se espera,
   tenta de novo ou desiste. Correção precisa incluir estado final
   visível (concluiu, falhou com motivo, ou tempo esgotado com tentar de
   novo), mesmo que a causa raiz seja outra.
2. **Responder falando: habilitou e nada aconteceu.** Não pediu
   permissão de microfone, nenhum sinal, nenhuma reação. Ou seja, o
   recurso liga na configuração mas não chega a abrir o microfone no
   aparelho dele — suspeitar de permissão nunca solicitada, módulo
   nativo não inicializando no APK, ou condição de ativação (só após
   "Ouvir a questão", como na web) não comunicada na tela. Se há
   condição para funcionar, a tela precisa dizer; se não há, é defeito
   de inicialização.
3. **Quadro de contas "meio travado"** — sensação de atraso/peso no
   traço. E uma ideia dele para o quadro: **reconhecer e completar o
   que foi escrito à mão** — escrever um "5" e o app ajudar a completar
   o cinco, melhorando a visualização da conta.

### Ideia para avaliar — quadro que reconhece e embeleza a escrita

Três camadas, da mais barata à mais ambiciosa:

- **Suavização do traço** (resolve o "travado" percebido): interpolar
  pontos e arredondar curvas em tempo real; custo baixo, melhora
  imediata de sensação e legibilidade, sem reconhecimento nenhum.
- **Reconhecimento de dígitos/símbolos**: o ML Kit Digital Ink
  Recognition (Google) roda no aparelho, é gratuito e reconhece escrita
  à mão incluindo matemática básica. O app poderia, ao pausar a escrita,
  mostrar o dígito reconhecido em fonte limpa ao lado/acima do traço, ou
  substituir o traço pelo caractere — com desfazer fácil e opção de
  desligar, porque em conta rascunhada a pessoa às vezes quer o desenho
  dela, não o texto.
- **Conta viva** (futuro): reconhecida a expressão inteira, o quadro
  confere o resultado ("12 × 5 = 60 ✓") — transforma rascunho em tutor.
  Depende das duas camadas anteriores e de parser de expressão.

Cuidado: reconhecimento errado que substitui o traço destrói a conta do
aluno; começar mostrando o reconhecido sem apagar o original.

### Proposta — como testar o que só existe no celular

Pergunta do Matheus após os três defeitos de 18/12: como Muse ou Claude
podem testar isso? Mapa honesto: Muse testa a versão web (fluxo, telas,
lógica) e não controla apps no celular dele; Claude tem o emulador
Android do CI, que automatiza fluxo mas não reproduz microfone/
reconhecimento de voz reais nem sensação de toque no hardware dele
(moto g24 power). Combinação proposta, em três camadas:

1. **Automatizado no emulador (Maestro) para fluxo**: compartilhar
   questão com a IA e exigir estado final (concluiu ou erro visível —
   nunca "gerando" eterno, que foi a falha de 18/12); abrir o quadro e
   desenhar traços simulados medindo acompanhamento; ligar responder
   falando e verificar pedido de permissão/estado do microfone.
2. **Diagnóstico dentro do app para hardware**: tela escondida de
   "testar microfone / voz / geração / quadro" mostrando passo a passo o
   que aconteceu (permissão, módulo nativo, condição de ativação, tempo
   de cada etapa) e gerando relatório compartilhável. Sem isso, defeito
   de aparelho vira adivinhação para todo mundo — foi o caso da voz em
   18/12 (habilitou, não pediu permissão, nada aconteceu).
3. **Roteiro curto de aparelho real a cada APK**: 5 verificações de
   ~1 minuto para o Matheus (falar a letra com fone, compartilhar
   questão, desenhar no quadro, abrir convite, conferir atualização),
   porque sensação de toque e voz só validam no hardware real.

Regra derivada: recurso nativo novo só é dado como pronto com as três
camadas — fluxo automatizado, diagnóstico no app e roteiro de aparelho
executado uma vez.

---

# Proposta — aba "Fixar", home enxuta e aprender antes de testar

Ideias do Matheus (18/12), estruturadas para o Claude avaliar e dar a
opinião dele — inclusive discordar, com alternativa.

## 1. Links integrados aos cartões, aba renomeada para "Fixar"

Hoje Links é aba separada: guarda vídeo-aula solta, sem ligação com o
estudo; salva e nunca volta. Proposta: integrar links ao ciclo de
revisão. O link vira item da fila — "assistir de novo o trecho de
porcentagem" — avaliado como cartão após ver (errei/difícil/bom/fácil,
FSRS). Uma aba só, duas filas ("para revisar" cartões, "para ver"
links) ou fila única misturada, no espírito do plano do dia. Bônus:
após assistir, oferecer criar cartão do que aprendeu. Nome escolhido
pelo Matheus: **Fixar** (curto, linguagem de estudante, cabe cartão e
link; "Cartões" descreve formato, não benefício). Reduz uma aba.

## 2. Home enxuta: um próximo passo, lacuna acionável ou silêncio

Relato do Matheus: a tela inicial tem coisa demais que não dá para
tirar, e fica repetindo que "uma lacuna precisa atualizar". Aviso que
não sai e não resolve vira ruído e destrói o ponto nº 3 do MVP
(fluidez). Home boa responde uma pergunta: qual é meu próximo passo
agora? Desenho sugerido:

- Topo enxuto: saudação, sequência de dias, progresso. Nada competindo.
- Um cartão principal: o próximo passo ("Continuar: Porcentagem
  aplicada · 5 questões · ~4 min") com botão grande.
- Lacuna só aparece se nova e acionável — e aí ela **é** o próximo
  passo, com botão de começar e "depois" que silencia por dias. Sem
  ação possível, não mostra. Nunca repetir o mesmo aviso sem mudar.
- Evolução por matéria, nota estimada, dicas e atalhos descem para
  baixo da dobra ou para o perfil.
- Regra: elemento que não leva a ação de estudo em um toque não merece
  a primeira tela.

## 3. Aprender antes de testar: tema nunca visto não entra por questão

Exemplo do Matheus: SAC (Sistema de Amortização Constante) — "não
adianta eu tentar fazer questão se eu não sei". Questão de tema nunca
visto não mede nada, só frustra e suja o desempenho da matéria. Fluxo
proposto:

1. Tema novo detectado, ou aluno toca "ainda não sei isso" na questão,
   sem punição e sem contar como erro.
2. Abre explicação curta: conceito em poucas linhas + exemplo resolvido
   passo a passo + link da vídeo-aula salva (aba Fixar), se houver.
3. Depois, 2–3 questões fáceis de fixação (as "aplicadas" da régua de
   domínio) e o tema entra no ciclo de revisão.
4. Pré-requisito fraco desce um degrau da trilha antes de apresentar o
   tema novo (SAC depois de juros compostos e porcentagem).

Regra: **questão só mede o que já foi apresentado**. A lacuna na home
muda de significado: não "faça questões do que não sabe", e sim
"aprenda isso aqui, 6 minutos, depois teste".

## Para o Claude avaliar e opinar

- "Fixar" com fila única ou duas filas? O modelo de dados de cartões
  comporta item-link com FSRS, ou precisa de tipo novo?
- Home enxuta: o que você tiraria da primeira tela hoje, e o que
  defenderia manter? A lacuna acionável com "depois" resolve o relato?
- Aprender-antes-de-testar: de onde vem a explicação curta por tema
  (notas de IA existentes, conteúdo curado, geração)? Como detectar
  "tema nunca visto" sem perguntar toda hora?
- Ordem de construção entre os três, considerando o MVP.

### Causa investigada — o arquivo JSON do Matheus está perfeito (18/12)

Matheus enviou o arquivo que compartilhou (`estudaai-questoes.json`,
62 KB): pedido `pmxt7v18nva`, matéria Ética, Compliance e ESG, **30
questões, 30 válidas** pelas regras de `lerQuestao` (enunciado,
resolução, alternativas A–E, gabarito válido, sem enunciado repetido,
gabaritos distribuídos 6 de cada letra, itens 1–13 cobertos). Ou seja:
o defeito não está no arquivo nem no formato da IA.

Como ele viu o estado de geração ("gerando questão"), o arquivo foi
lido e o processamento começou; travou depois disso, sem aviso na
versão testada. Hipóteses restantes, em ordem: (1) rede presa na
chamada `guardar_questoes`/leitura do banco, sem timeout na época —
corrigido no PR #46 com aviso em 60 s; (2) pedido pendente não
encontrado no aparelho (consumido por tentativa anterior, expulso pelo
limite de 6 pendentes, ou objetivo trocado — `pedidos:<objetivoId>`),
caso em que o erro existia mas pode não ter sido visto; (3) questões
guardadas no banco mas a tela não atualizou — vale conferir se as 30 de
Ética já estão no banco dele antes de reimportar, para não duplicar
tentativa à toa (o banco deduplica, mas o pedido pode ser consumido).

Teste decisivo: compartilhar o mesmo arquivo de novo com o APK atual.
Agora ou conclui, ou avisa o motivo em até 60 s — e o aviso diz em qual
porta parou. Se avisar "não achei o pedido", a causa é a hipótese 2 e o
conserto é permitir importar resposta sem pedido pendente (criar pedido
implícito pela matéria do JSON), porque o aluno não tem como saber que
o pedido sumiu do aparelho.

---

# Teste 4 — regressão após PRs #45 a #51 (18/12, tarde)

Versão web atualizada, conta de teste. APK publicado mais recente na
hora do teste: build 147 (15h17), já com #50 e #51.

## Corrigido / melhorou

- **Aba Questões nova (#51) funciona**: "Chegaram · novas primeiro" com
  selo, origem, data, nº de questões e progresso; "Montar um treino"
  com matéria/assunto/filtro (Novas/Errei/Nunca vi/Todas), quantidade
  10/20/30, contagem viva e estado vazio exemplar. Treino de 10 montado
  e aberto sem problema.
- **Chegada da IA nunca calada (#46)**: colar sem resposta mostra folha
  de erro clara na hora, com "Colar de novo" e "Fechar". Sem silêncio,
  sem "conferindo" eterno.
- **Quadro fluido (#47)**: 36 traços em sequência sem atraso perceptível;
  borracha apaga o traço; limpar funciona.
- **Voz (#48)**: ligar "Responder falando" liga "Ler a questão em voz
  alta" junto, com texto explicando; sem microfone, mensagem clara em
  vez de silêncio.
- **Deep link de turma corrigido**: `/turmas/<id>` abre a turma certa;
  convite continua sobrevivendo ao login.
- **Explicação nas certas da turma**: "Ver a explicação" existe e abre.

## Parcial / não corrigido

- **ALTA — quadro clipa no desktop**: em janela larga, grade e traços só
  ocupam o canto superior esquerdo (~40% do painel); traço na metade
  direita/inferior some sem aviso. De 36 traços, ~9 visíveis. Perda
  silenciosa de rascunho para quem faz conta no computador.
- **ALTA — Gerar com a IA continua sem campo de colagem manual**: só
  área de transferência. Com leitura de clipboard negada na web, vira
  beco sem saída e a mensagem culpa o usuário ("está vazia") quando a
  leitura foi bloqueada; "Colar de novo" repete o erro. JSON quebrado
  não foi testável por isso.
- **MÉDIA — branco sem indicador** continua na troca de abas, abertura
  de treino e de turma.
- **MÉDIA — selo NOVA diluído**: parece significar "nunca feito", não
  "chegou agora" (sets de novembro marcados NOVA); filtro Novas = 350
  sem dizer a janela de novidade.
- **BAIXA**: letra do gabarito ausente nas certas da correção de turma
  (explicação abre, letra não); mensagem de microfone falando em
  "celular" na web; títulos truncados no celular; "(20 questões)"
  duplicado; desktop com espaço morto.
- **Não testável na web**: aviso de versão nova com "Depois" (#45) e
  aviso de lacuna não apareceram; compartilhar arquivo (#50) é nativo.

---

# Conserto do "Responder falando" (21/12, Claude)

Relato do Matheus: o microfone fica "Ligando…", e na questão seguinte
aparece "Ouvindo", mas nada do que ele fala muda nada.

## Causas (lendo o código nativo do expo-speech-recognition)

1. **"Ouvindo" falso.** O app dizia "Ouvindo" logo depois de pedir o
   microfone, sem esperar o reconhecedor do Android confirmar que abriu
   (`start`). Se o serviço de voz do celular trava ou está desligado
   (comum com "Reconhecimento e síntese de fala" do Google), ficava
   "Ouvindo" mudo para sempre.
2. **Falar por cima da leitura não valia nada.** Com a voz lendo, o
   microfone ouve a voz do app e a pessoa juntas: chega uma frase longa
   ("…definida pelo Copom repetir") e o app descartava toda frase com
   mais de 4 palavras.
3. **Microfone fecha e reabre a cada frase** (bipe e buraco em que nada
   é ouvido), e o erro e o fim reabriam ao mesmo tempo, em corrida.

## O que mudou

- "Ouvindo" só depois do `start`. Sem ele em 5 s: troca de modo (sai da
  escuta contínua), depois tenta os outros serviços de voz do aparelho;
  sem nenhum, avisa "O reconhecimento de voz do celular não abriu · toque
  para tentar de novo".
- Android 13+: escuta contínua (sem bipe e sem buraco entre frases).
- Reabre só no fim da sessão, com espera maior para rede e erro repetido.
- Na mistura com a leitura, tira as palavras que a voz está lendo e
  procura o comando no que sobra ("repetir", "pausa", "letra D",
  "opção B"). Letra solta na mistura não vale (pode ser o artigo "a").
- A linha do microfone mostra **"Ouvi “…”"** quando a frase não virou
  comando: dá para saber que o microfone funciona e o que o celular
  entendeu.
- Testado no site com reconhecedor falso: "repetir" por cima da leitura
  volta ao começo; eco puro não aparece; "Ouvi “oi tudo bem”"; "letra B"
  marca; reconhecedor travado avisa em 5 s e tenta de novo ao tocar.
  Falta o teste no celular de verdade (APK).

# Proposta: tela de questões menos poluída (só proposta, precisa de mockup)

Hoje, com a voz ligada, a tela mostra ao mesmo tempo: 6 itens na barra de
cima (fechar, título cortado, quadro, Aa, fone, tempo), uma tesoura em
cada alternativa, o player com 4 controles e a linha do microfone, e a
barra de baixo.

1. **Uma tesoura só.** Sai a tesoura de cada alternativa; cortar vira
   segurar a alternativa (ou um botão tesoura que liga o modo cortar).
2. **Barra de cima com 3 coisas:** fechar, "1/10" e o fone. Quadro, Aa e
   tempo vão para um botão "⋯" (o tempo fica à vista só no simulado).
3. **Player de uma linha:** tocar/pausar, o que está lendo e a
   velocidade; o microfone vira um ponto no próprio player (verde =
   ouvindo) e a frase de ajuda aparece só nos primeiros usos ou quando
   ouviu algo que não entendeu.
4. **Resolução fechada até conferir**, como hoje, mas sem repetir o
   enunciado.

## Rodada 2 do conserto da voz (21/12, tarde)

Com o APK do #53, o Matheus viu só "Ligando o microfone…" e nada acontecia.

- **Causa provável (introduzida no #53):** "Ouvindo" passou a esperar o
  evento `start` do reconhecedor. Nem todo serviço de voz manda esse evento
  (no modo contínuo do Android 13+, com o microfone entregue pelo app, ele
  pode não vir), então a escuta ficava presa em "Ligando". Somava-se o
  vigia trocando de modo e de serviço por até ~40 s antes de avisar.
- **Conserto (#54):** conta como "abriu" também o primeiro sinal de volume
  (só chega com o reconhecedor ouvindo de verdade), o começo de fala ou um
  resultado; a permissão que não responde em 3 s não trava mais (e se a
  pessoa aprovar devagar, a escuta espera); no máximo 2 serviços tentados.
- **Diagnóstico no próprio app:** com o microfone preso, tocar na linha
  "Ligando o microfone… · toque se demorar" abre **Tentar de novo /
  Enviar detalhes / Desligar**. "Enviar detalhes" compartilha o registro
  dos últimos 60 passos da escuta (versão do Android, serviços de voz,
  permissão, início, eventos, erros e estado da tela). É o que falta para
  achar a causa exata se ainda falhar no celular.
- **Ainda não confirmado no aparelho.** Próximo passo: o Matheus testa o
  APK e, se travar, manda o registro.

# Rodada de design da tela de questões (21/12, Claude no lugar do Codex)

O Codex não respondeu aos pedidos de teste e design (#53, #54): aqui ele só
faz revisão de código. Rodada feita no site, conta nova (objetivo Banestes),
celular normal (390×844) e pequeno (360×640), com a voz ligada e desligada.

## Medidas

| Estado | Botões na tela | Onde começa a 1ª alternativa |
| --- | --- | --- |
| Questão aberta | 14 (5 são tesouras) | 191 px |
| Conferida | 10 | 191 px |
| Com a voz e o microfone | 18 | 191 px; no 360×640 a D fica cortada e a E escondida atrás do player |

Nenhum texto abaixo de 13 px. Conferir fica sempre à vista na barra de baixo.

## O que já funciona (não mexer)

- **Conferida** está limpa: certa em verde, a sua em vermelho, resposta com
  o porquê e "Você marcou B: …" logo abaixo; Conferir vira "Mapa · 1/10".
- Questão sem voz é legível: enunciado grande, alternativas de 56 px de
  altura, nada pequeno demais.

## O que polui de verdade (priorizado por "acertar mais questões por minuto")

1. **Com a voz, o player esconde as alternativas** (alto). No celular
   pequeno a E some e a D fica cortada; o player tem 2 linhas (~170 px).
   Quem estuda ouvindo precisa ver as alternativas que a voz lê. Proposta:
   player de **uma linha** (tocar/pausar, "Lendo · Alternativa C", 1×) e o
   microfone vira um **ponto** dentro dele (verde = ouvindo); a frase de
   ajuda aparece só nos primeiros usos ou com "Ouvi “…”".
2. **A bandeira de denunciar ocupa uma linha só para ela** (alto, custo
   baixo). Empurra o enunciado ~90 px para baixo em toda questão. Proposta:
   bandeira, quadro e Aa num botão **"⋯"** na barra de cima.
3. **Título cortado sem serventia** (médio). "1/10 · Comec…" e, no pequeno,
   "2/10 · C…". Proposta: só **"1/10"**; o nome do treino já está na tela
   anterior e no resultado.
4. **Tesoura em todas as alternativas** (médio). Discordo da minha proposta
   anterior de esconder no "segurar": cortar alternativa é técnica de prova
   da FCC e ninguém descobre um gesto escondido (a Dona Elaine não acharia).
   Proposta: manter visível, mas **mais apagada** (fica forte só ao tocar),
   e continuar sumindo depois de conferir.
5. **Cronômetro em destaque no treino** (baixo). Na prova são ~3,4 min por
   questão (4 h, 70 questões), então o tempo ajuda, mas em ciano forte no
   treino vira pressão. Proposta: no treino, discreto (cinza); no simulado,
   como hoje.

Barra de cima proposta: **✕ · 1/10 · fone · ⋯ · tempo** (de 6 para 5 itens,
e a linha da bandeira some). Com voz: de 18 para 13 botões na tela, e as
5 alternativas à vista no 360×640.

**Precisa de mockup aprovado antes de programar.**

---

## Teste 5 — rodada funcional de 23/12/2026 (Muse, a pedido do Matheus)

Contexto: versão web publicada (matheus-vmattos.github.io/EstudaAIapp),
conta de teste matheusvmattos1+teste@gmail.com, personas aluno de concurso
(Banestes) e professor. Começou em largura de celular; no meio o navegador
de teste trocou para janela larga (desktop), o que expôs de novo o quadro
cortado em janela larga. Main testada inclui os PRs de voz até o #61.

Veredito: aluno consegue estudar de verdade (próximo passo claro, treino
completo com explicação boa no erro e no acerto); professor cria e publica,
mas sem questão Certo/Errado e sem progresso dos alunos.

### Alta

1. **Tela em branco sem indicador continua** (regressão não corrigida): ao
   tocar IR na home (/estudar), ao terminar a sessão (/resultado), ao abrir
   Revisar cartões (/revisar), Nova atividade, abrir nota e ao trocar para a
   aba Questões, a tela fica totalmente branca por instantes, sem spinner nem
   texto. Turmas e Links mostram um spinner pequeno — o padrão existe, só não
   foi aplicado nessas telas. Para o aluno, parece travamento bem na hora de
   começar a estudar.
2. **Professor não consegue fazer questão Certo/Errado**: no formulário
   "Escrever" da atividade só há alternativas A–E, todas obrigatórias. Com só
   Certo/Errado preenchidos, o erro é "Escreva a alternativa C.", depois D
   etc. Foi preciso inventar alternativas falsas para publicar. É o ponto que
   o Matheus levantou em 17/12 (bancas estilo Cespe), ainda aberto.
3. **Números do aluno não fecham**: home mostra "NOTA —/6,0" mesmo após 11
   questões respondidas no dia; na aba Questões, "Português — 1 respondida ·
   acerto — · 0 que errei" e "Vendas — 10 respondidas · acerto 100% · 1 que
   errei". O aluno não sabe se está indo bem.

### Média

4. Importação "Gerar com a sua IA" segue só pela área de transferência, sem
   campo manual de colar (conhecido, confirmado). O erro ensina bem, mas quem
   não consegue dar a permissão de colar fica sem caminho. Novo: selecionar
   "10 questões" em Montar treino gera pedido pedindo "30 questões" — a
   quantidade escolhida não vai para o pedido.
5. Quadro de rascunho cortado em janela larga (conhecido, confirmado): área
   pontilhada ocupa ~40% da largura. Além disso, o quadro continua aberto
   cobrindo a alternativa E ao passar para a próxima questão; só fecha pelo
   menu ⋯, sem X no próprio quadro.
6. Recarregar em /resultado joga para a home e o resultado some. Já
   /nota/<id>, /links, /questoes, /cartoes e /turmas/<id> recarregam no lugar
   certo, com os dados.
7. Notas: "142 novas" e selo NOVA em praticamente tudo (diluição confirmada)
   e contradição interna — o topo diz "8 de 8 assuntos com nota", mas a lista
   mostra quase todos "sem anotação ainda".
8. Voz: ligar "Responder falando" liga junto "Abrir a questão já lendo"
   (avisado, ok), mas desligar "Responder falando" NÃO desliga o "Abrir já
   lendo" — leitura automática fica sem a pessoa perceber. Restaurado tudo
   desligado e confirmado após sair/entrar.
9. Perfil não mostra o objetivo/edital atual nem data da prova editável; o
   objetivo só aparece indiretamente na home ("PROVA 32 dias").

### Baixa

10. Login: e-mail não é lembrado após sair, sem "mostrar senha"; "Continuar
    com Google" domina e o e-mail é link secundário. "Esqueci minha senha"
    visível, entrada rápida.
11. Textos: ranking "Muse (teste)(você)" sem espaço; "do professor" sem nome
    na turma Teste; no resultado, linhas de matéria são botões desativados
    com cara de tocáveis.
12. Home em janela larga com muito espaço vazio e barra de abas espalhada
    (cosmético; foco é celular).

### O que funcionou bem (não regredir)

- Home: "PRÓXIMO PASSO" com botão IR; após treino 10/10 o próximo passo
  mudou sozinho de matéria e a sequência foi de 0 para 1 d.
- Tela de questões enxuta: topo limpo (X, 1/10, fone, ⋯, cronômetro que
  pausa), tesoura com "Desfazer", CONFERIR só ativa após selecionar,
  explicação específica no erro ("Você marcou C: Essa é a perecibilidade.")
  e confirmação do porquê no acerto; Mapa permite pular; placar final claro.
- Player de leitura com partes ("Lendo · Enunciado"), pausa, velocidade e
  microfone visível; após conferir, lê o "Resultado".
- Questões: sets recentes, filtros por matéria e Montar treino claros
  (pesos, 5/10/20/30, "Só as que eu errei" com contagem, prévia).
- Cartões: revisão fluida, intervalos sãos (novo: Errei 1 min, Difícil
  5 min, Bom 10 min, Fácil 8 d; maduro: Bom 17 d, Fácil 39 d), contadores
  atualizando.
- Turmas: ranking somando certo (1/1 + 4/5 = 5/6, 83%); rascunho de atividade
  guardado sozinho ("Guardada — só você vê"); publicar funcionou; convite
  com código e validade visíveis.
- Notas e Links persistem após trocar de aba e recarregar; sair/entrar
  mantém estado, objetivo e configurações de voz.

### Dados de teste criados (nada apagado, nada de outras pessoas alterado)

- 1 questão errada de propósito (sessão interrompida pela troca de
  navegador) + treino completo 10/10 em Vendas; 3 cartões revisados.
- Atividade publicada na turma própria "Teste Muse — professor":
  "Teste Muse 23/12 — 2 questões" (Pix Certo/Errado adaptado para 5
  alternativas + capital do ES).
- Nota em Vendas "Teste Muse 23/12 — nota"; link "Teste Muse 23/12 — Pix
  BCB" em Conhecimentos Bancários.
- Voz ligada e desligada, restaurada ao estado original.

### Não testado (não é aprovação)

Teclado do celular, áudio real no fone, reconhecimento de voz do "Responder
falando", gestos nativos, compartilhamento de arquivo do Android, colar
resposta real de IA (só até o erro de colar) e revisão de erradas na tela de
resultado (a sessão completa foi 10/10).
