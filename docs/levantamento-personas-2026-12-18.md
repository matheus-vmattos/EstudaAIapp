# Levantamento de uso por pessoas — 18/12/2026

Seis pessoas simuladas usando o app (build do `main` em 7898370), com o celular
e a rede de quem elas são. Para cada uma: toques, tempo, telas, esperas, becos
e textos que confundem. As fotos estão em `docs/levantamento-personas/`.

- **Fricção**: atrapalha fazer o que a pessoa veio fazer.
- **Ruído**: ocupa atenção ou tela sem ajudar.
- **Melhoria**: funciona, mas dá para ficar mais prático.

## As pessoas

| | Quem | Celular / rede | O que fez | Resultado |
|---|---|---|---|---|
| A | Concurseiro do Banestes, já estuda | 393×851, CPU 4×, 4G | Início → IR → 7 questões (errou 3) → resultado; Evolução | 26 toques, 41 s, sem beco |
| B | Dona Elaine, 50+, "por conta própria" | 360×640, CPU 4×, 3G, tema claro | Conta nova → Informática do zero → plano; trilha de Inglês com a IA | trilha ponta a ponta: 16 toques, 31 s |
| C | Alice, aluna sem conta | 390×844 | Link do convite → login → convite | convite abre sozinho em 1,8 s, 4 toques |
| D | Com pressa (5 min no ônibus) | 360×640, CPU 4×, 3G, site real | Abre → IR → 3 questões → fecha → reabre | 15 s até o IR; a sessão não volta |
| E | Professor João | 390×844 | Cria turma, convida, passa 10 da IA, aprova questões de aluno | turma 3 toques; atividade 4 toques |
| F | Professora Fernanda (cartões + alunos criam) | 390×844 | Liga "alunos criam", aprova, aluno treina | tudo passou; nada gravado nas respostas pessoais |

## Achados, por prioridade

### 1. Reabrir no 3G leva ~15 s até o IR (fricção · D, web)

Medido no site real (com o JS já em cache): o Início só aparece aos 15,7 s.
É uma fila, uma coisa espera a outra:

1. JS (5–7 s com CPU lenta);
2. fontes (até 9,6 s, a tela espera por elas);
3. a tela de entrar carrega antes da sessão voltar (10,1 s);
4. dados do Supabase;
5. **a caixa inteira (38 arquivos) baixa de novo** a cada abertura (10,4–14,3 s), mesmo já guardada no aparelho, e disputa a rede com as telas.

Depois, IR → 1ª questão ainda leva 5,6 s. No APK o JS é local, então pesa menos,
mas a caixa e as fontes contam igual.

- **Saída (sem tela nova):** não esperar as fontes para desenhar; com a caixa guardada, abrir com ela e atualizar só depois que o Início apareceu (ou quando a versão da caixa mudar); não passar pela tela de entrar quando há sessão guardada.
- **Custo:** médio.

![reabriu](levantamento-personas/d-reabriu.jpg)

### 2. O botão IR fica atrás da barra de abas no celular pequeno (fricção · D)

Em 360×640 o IR vai de y=539 a 591 e a barra começa em 583. A borda de baixo do
botão fica coberta, e um toque ali abre a aba.

- **Saída:** espaço no fim do Início igual à altura da barra.
- **Custo:** baixo, sem tela nova.

![IR cortado](levantamento-personas/d-inicio-360.jpg)

### 3. Saiu no meio da sessão: ao voltar, ela sumiu (fricção · D)

Ele fez 3 de 10 em "Treinar Matemática", fechou e reabriu. O Início mostrou
outro passo ("Lacunas…", 11 questões) começando do 1. As respostas foram
gravadas e nada se perdeu, mas ele não acha "de onde parou".

- **Saída:** se a última sessão ficou pela metade há pouco tempo, o cartão do próximo passo oferece "Continuar · 4 de 10".
- **Custo:** baixo/médio. **Precisa de mockup** (muda o cartão do Início).

### 4. A escolha feita no Início "some" no cadastro (fricção · B)

Ela toca "Por conta própria" no Início e o cadastro abre no passo 1 com nada
marcado. A marcação chega ~1,5 s depois no celular lento e fica fora da tela,
porque é a 6ª de 7 opções em 360×640. Parece que precisa escolher de novo.

- **Saída:** quando a escolha veio do Início, ir direto ao passo 2 (ou rolar até a opção marcada).
- **Custo:** baixo. **Consultar** (muda o caminho do cadastro).

![sem marca](levantamento-personas/b-cadastro-sem-marca.jpg)

### 5. Início de quem está começando: metade é gráfico vazio (ruído · A novo, B)

- **Conta nova sem objetivo:** "Sua evolução" com barras de enfeite ocupa ~1/3 da tela antes de qualquer resposta.
- **Concurseiro novo:** o gráfico vazio ocupa metade e empurra o IR para baixo da barra.

Esse é o "Início enxuto", que já estava na fila do Muse. **Precisa de mockup.**

![p1 início](levantamento-personas/p1-inicio.jpg)

### 6. "Por conta própria" depende da IA antes da 1ª questão (fricção · B)

Para Dona Elaine responder a primeira questão, ela precisa:

1. copiar o pedido;
2. abrir o ChatGPT;
3. colar e enviar;
4. copiar a resposta inteira;
5. voltar e colar.

É o único caminho; Questões e Cartões também mandam para a IA. Depois disso, a
trilha funciona bem: 4 etapas no Início, "Acertou 8, a próxima abre" e a 1ª
questão a um toque.

- **Ideia para pensar:** 3 questões de "experimentar" sem IA, para ela sentir o app antes de sair dele. O banco tem Português, Matemática e Informática, mas no estilo de concurso, então não serve para tudo (Inglês não tem).
- **Precisa de mockup.** Proponho só discutir, sem programar agora.

![precisa da IA](levantamento-personas/b-precisa-da-ia.jpg) ![trilha](levantamento-personas/b-trilha.jpg)

### 7. Textos pequenos (ruído · custo baixo)

- **Resultado:** o cabeçalho "Lacunas: Interpretação de… · 1 min" quebra em 3 linhas no canto (A).
- **Por conta própria, Anotações:** diz "Matérias · na ordem do peso na nota", mas esse objetivo não tem nota (B).
- **Evolução:** mostra "—" em Bancários enquanto o Início diz "SFN · errou 2 de 2". O mínimo de respostas por janela esconde o número; "faltam 3 para medir" explicaria (A).
- **Trilha:** a 1ª etapa, nunca começada, tem o botão "Continuar"; "Começar" diria a verdade (B).

## O que está bom (manter)

- **Concurseiro:**
  - o caminho do dia (Início → IR → questões → resultado) não tem beco;
  - o resultado lista cada erro com "marcou X · era Y" e refazer por questão.
- **Próximo passo da conta nova:** conferido no núcleo com a caixa inteira: "Comece por Conhecimentos Bancários · vale 25%", igual ao plano ("Comece pelo que mais pesa"). Uma divergência antiga (Matemática) veio de um teste com a caixa incompleta. Risco que fica: se um arquivo da caixa falha, a matéria some calada do próximo passo.
- **Professor:**
  - criar turma em 3 toques;
  - convite grande com WhatsApp;
  - colar a resposta da IA mostra "Chegaram 10 questões · confira, corrija ou tire";
  - "Ver como o aluno" sem gravar;
  - "Esperando você" com Ver e corrigir / Aprovar;
  - apagar a turma pede dois toques.
- **Aluna:**
  - o link sem conta cai no login, e depois o convite abre sozinho;
  - a atividade roda na mesma tela do estudo, com tesoura e letra;
  - ela pode sair e voltar com as marcas;
  - a correção traz "Refazer a que você errou · é treino, não muda a nota".
- **Alunos criam questões:** só aparecem para a turma depois da aprovação. O Treino da turma não grava nas respostas pessoais.

![convite](levantamento-personas/e-convite.jpg) ![chegaram](levantamento-personas/e-chegaram.jpg) ![esperando você](levantamento-personas/f-esperando-voce.jpg) ![correção](levantamento-personas/c-correcao.jpg)

## Ordem sugerida

| # | O quê | Tipo | Tela nova? | Custo |
|---|---|---|---|---|
| 1 | Abrir mais rápido no 3G (fontes, caixa guardada primeiro, pular a tela de entrar) | fricção | não | médio |
| 2 | IR fora da barra de abas | fricção | não | baixo |
| 3 | Textos do item 7 | ruído | não | baixo |
| 4 | "Continuar de onde parou" no Início | fricção | mockup | baixo/médio |
| 5 | Escolha do Início já leva ao passo 2 | fricção | consultar | baixo |
| 6 | Início enxuto para quem começa | ruído | mockup | médio |
| 7 | Experimentar sem IA no "por conta própria" | fricção | mockup, discutir | médio |

## Como foi medido

- Playwright no Chromium com o toque de celular.
- CPU 4× mais lenta, rede 3G (750 kbit/s, 300 ms) ou 4G.
- Contas de teste. Dados de professor e turma vêm do simulador de turmas.
- A pessoa D rodou contra o site real (GitHub Pages, com gzip e cache), porque o servidor local não comprime e inflava o tempo.
- A falha do teste antigo pr12 (Fernanda fazendo a atividade) veio de textos de tela que mudaram na reforma das turmas, não defeito do app: os mesmos passos passam nos testes novos (q7, q8, q12).
