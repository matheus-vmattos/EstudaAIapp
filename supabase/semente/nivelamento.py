#!/usr/bin/env python3
"""Nivelamento de Matemática básica e Raciocínio Lógico: questões curadas
para o banco compartilhado (public.questoes, origem 'curada').

Cada conta e cada tabela-verdade é conferida aqui (assert) antes de virar
questão. Gera nivelamento-matematica-logica.json, que semear.sh grava no
banco com public.semear_questoes(). Rodar:  python3 supabase/semente/nivelamento.py
"""
import itertools
import json
import math
from fractions import Fraction as F
from pathlib import Path

LETRAS = 'ABCDE'
FONTES_MAT = ['Contas conferidas em Python (supabase/semente/nivelamento.py)']
FONTES_LOG = ['Tabelas-verdade e contagens conferidas em Python (supabase/semente/nivelamento.py)']
QUESTOES = []


def br(x, casas=None):
    """número no jeito brasileiro: 1.234,5"""
    if isinstance(x, F):
        x = float(x)
    if casas is None:
        s = f'{x:,.10f}'.rstrip('0').rstrip('.')
    else:
        s = f'{x:,.{casas}f}'
    return s.replace(',', '_').replace('.', ',').replace('_', '.')


def reais(x):
    return 'R$ ' + br(x, 2)


def q(chave, area, assunto, habilidade, enunciado, alternativas, certa, letra, resolucao,
      conceito, comentarios, enganos, ordem=None):
    """alternativas: textos; ordem: valores numéricos (ordena crescente);
    certa: o texto certo; letra: onde ele tem que cair (confere)."""
    if ordem is not None:
        assert len(ordem) == 5 and len(set(ordem)) == 5, chave
        pares = sorted(zip(ordem, alternativas))
        alternativas = [t for _, t in pares]
    assert len(alternativas) == 5 and len(set(alternativas)) == 5, chave
    assert alternativas.index(certa) == LETRAS.index(letra), (chave, alternativas)
    por_letra = dict(zip(LETRAS, alternativas))
    texto_para_letra = {t: l for l, t in por_letra.items()}
    assert set(comentarios) == set(alternativas), (chave, set(alternativas) - set(comentarios))
    assert certa not in enganos and set(enganos) <= set(alternativas), chave
    QUESTOES.append({
        'chave': chave,
        'tipo': None,
        'formato': 'multipla',
        'materia': 'Matemática' if area == 'matematica' else 'Raciocínio Lógico',
        'areas': [area],
        'assunto': assunto,
        'nivel': 'facil',
        'enunciado': enunciado,
        'alternativas': por_letra,
        'gabarito': letra,
        'resolucao': resolucao,
        'comentarios': {texto_para_letra[t]: c for t, c in comentarios.items()},
        'enganos': {texto_para_letra[t]: e for t, e in enganos.items()},
        'conceito': conceito,
        'habilidade': habilidade,
        'fontes': FONTES_MAT if area == 'matematica' else FONTES_LOG,
    })


# =====================================================================
# MATEMÁTICA
# =====================================================================

# --- frações ---
assert F(2, 3) + F(1, 4) == F(11, 12)
assert F(2, 3) * F(1, 4) == F(1, 6)
assert F(2 + 1, 3 * 4) == F(1, 4)
q('nivelamento-mat-01', 'matematica', 'Operações com frações', 'aplicar regra',
  'O resultado de 2/3 + 1/4 é',
  ['1/6', '1/4', '3/7', '11/12', '11/7'], '11/12', 'D',
  'Para somar frações, primeiro deixe os denominadores iguais (mmc de 3 e 4 = 12).\n'
  '2/3 = 8/12 e 1/4 = 3/12.\n'
  '8/12 + 3/12 = 11/12.',
  'Só se somam numeradores quando os denominadores são iguais. Com denominadores '
  'diferentes, troque cada fração por uma equivalente com o mesmo denominador (o mmc).',
  {'1/6': 'É 2/3 × 1/4: multiplicou em vez de somar.',
   '1/4': 'É 3/12: somou os numeradores (2 + 1) e multiplicou os denominadores.',
   '3/7': 'Somou numerador com numerador e denominador com denominador, o que não vale.',
   '11/12': 'Certa: 8/12 + 3/12 = 11/12.',
   '11/7': 'Acertou o numerador (8 + 3) mas somou os denominadores (3 + 4).'},
  {'1/6': 'multiplicou as frações', '1/4': 'somou só os numeradores',
   '3/7': 'somou em cima e embaixo', '11/7': 'somou os denominadores'},
  ordem=[F(1, 6), F(1, 4), F(3, 7), F(11, 12), F(11, 7)])

resta = F(3, 5) * (1 - F(1, 3))
assert resta == F(2, 5)
assert F(3, 5) * F(1, 3) == F(1, 5) and F(3, 5) - F(1, 3) == F(4, 15)
q('nivelamento-mat-02', 'matematica', 'Operações com frações', 'interpretar texto',
  'Um tanque está com 3/5 da sua capacidade ocupados. Foi usado 1/3 da água que havia '
  'no tanque. A fração da capacidade total que continua ocupada é',
  ['1/5', '4/15', '2/5', '2/3', '4/5'], '2/5', 'C',
  'Usou 1/3 do que havia, então sobraram 2/3 do que havia.\n'
  '2/3 de 3/5 = 2/3 × 3/5 = 6/15 = 2/5.',
  '"Fração de uma fração" é multiplicação: 2/3 de 3/5 é 2/3 × 3/5. '
  'Leia com atenção se a fração é do total ou do que havia.',
  {'1/5': 'É a parte que foi usada (1/3 de 3/5), não a que sobrou.',
   '4/15': 'É 3/5 − 1/3: tirou 1/3 do tanque inteiro, mas o 1/3 é do que havia.',
   '2/5': 'Certa: sobraram 2/3 de 3/5, que é 2/5.',
   '2/3': 'É a parte do que havia que sobrou, não a parte da capacidade total.',
   '4/5': 'É 1 − 1/5: tratou o tanque como se estivesse cheio.'},
  {'1/5': 'deu a parte usada', '4/15': 'tirou 1/3 do total, não do que havia',
   '2/3': 'esqueceu de multiplicar por 3/5', '4/5': 'achou que o tanque estava cheio'},
  ordem=[F(1, 5), F(4, 15), F(2, 5), F(2, 3), F(4, 5)])

# --- decimais ---
assert round(0.3 * 0.2, 10) == 0.06
q('nivelamento-mat-03', 'matematica', 'Números decimais', 'aplicar regra',
  'O resultado de 0,3 × 0,2 é',
  ['0,006', '0,06', '0,5', '0,6', '6'], '0,06', 'B',
  'Multiplique sem as vírgulas: 3 × 2 = 6.\n'
  'Os fatores têm 1 + 1 = 2 casas decimais, então o resultado tem 2 casas: 0,06.',
  'Na multiplicação de decimais, o número de casas decimais do resultado é a soma das '
  'casas decimais dos fatores.',
  {'0,006': 'Colocou uma casa decimal a mais: são só 2.',
   '0,06': 'Certa: 6 com 2 casas decimais.',
   '0,5': 'É 0,3 + 0,2: somou em vez de multiplicar.',
   '0,6': 'Deixou só 1 casa decimal, mas são 2.',
   '6': 'Esqueceu as casas decimais.'},
  {'0,006': 'contou casas decimais a mais', '0,5': 'somou em vez de multiplicar',
   '0,6': 'contou só uma casa decimal', '6': 'esqueceu a vírgula'},
  ordem=[0.006, 0.06, 0.5, 0.6, 6])

assert 2.5 / 0.5 == 5
q('nivelamento-mat-04', 'matematica', 'Números decimais', 'aplicar regra',
  'O resultado de 2,5 ÷ 0,5 é',
  ['0,05', '0,5', '1,25', '5', '50'], '5', 'D',
  'Multiplique os dois números por 10 para tirar a vírgula do divisor: 25 ÷ 5.\n'
  '25 ÷ 5 = 5.',
  'Dividir por um número menor que 1 dá um resultado MAIOR que o dividendo. '
  'Para dividir decimais, multiplique dividendo e divisor pelo mesmo número até o '
  'divisor ficar inteiro.',
  {'0,05': 'Colocou a vírgula no lugar errado.',
   '0,5': 'Dividir por 0,5 aumenta o número: o resultado tem que ser maior que 2,5.',
   '1,25': 'É 2,5 × 0,5: multiplicou em vez de dividir.',
   '5': 'Certa: 25 ÷ 5 = 5.',
   '50': 'Multiplicou só o dividendo por 10 (25 ÷ 0,5), ou o divisor por 100.'},
  {'0,05': 'errou a posição da vírgula', '0,5': 'achou que dividir sempre diminui',
   '1,25': 'multiplicou em vez de dividir', '50': 'tirou a vírgula de um número só'},
  ordem=[0.05, 0.5, 1.25, 5, 50])

decimais = [0.5, 0.45, 0.405, 0.54, 0.504]
assert max(decimais) == 0.54
q('nivelamento-mat-05', 'matematica', 'Números decimais', 'aplicar regra',
  'Entre os números 0,5; 0,45; 0,405; 0,54 e 0,504, o MAIOR é',
  ['0,405', '0,45', '0,5', '0,504', '0,54'], '0,54', 'E',
  'Complete todos com o mesmo número de casas: 0,500; 0,450; 0,405; 0,540; 0,504.\n'
  'Agora compare como inteiros: 540 é o maior. Logo, 0,54.',
  'Para comparar decimais, iguale o número de casas com zeros à direita. '
  'Ter mais algarismos depois da vírgula não faz o número ser maior.',
  {'0,405': 'É o menor dos cinco (0,405 < 0,450).',
   '0,45': 'É 0,450, menor que 0,500.',
   '0,5': 'É 0,500, menor que 0,504 e 0,540.',
   '0,504': 'Tem mais algarismos, mas 0,504 < 0,540.',
   '0,54': 'Certa: 0,540 é o maior.'},
  {'0,405': 'leu 405 como maior que 54', '0,45': 'leu 45 como maior que 5',
   '0,5': 'achou que menos casas é maior', '0,504': 'achou que mais casas é maior'},
  ordem=[0.405, 0.45, 0.5, 0.504, 0.54])

# --- porcentagem ---
assert round(80 * 1.15, 2) == 92.00
q('nivelamento-mat-06', 'matematica', 'Porcentagem', 'aplicar regra',
  'Um produto custava R$ 80,00 e teve um aumento de 15%. O novo preço é',
  [reais(68), reais(80.15), reais(92), reais(95), reais(120)], reais(92), 'C',
  '15% de 80 = 0,15 × 80 = 12.\n'
  'Novo preço: 80 + 12 = R$ 92,00 (ou direto: 80 × 1,15 = 92).',
  'Aumentar p% é multiplicar por (1 + p/100); descontar p% é multiplicar por (1 − p/100).',
  {reais(68): 'É 80 − 12: aplicou desconto em vez de aumento.',
   reais(80.15): 'Somou 15 centavos: 15% não é R$ 0,15.',
   reais(92): 'Certa: 80 × 1,15 = 92.',
   reais(95): 'Somou R$ 15,00: 15% de 80 é 12, não 15.',
   reais(120): 'É 80 × 1,5: confundiu 15% com 50%.'},
  {reais(68): 'fez desconto em vez de aumento', reais(80.15): 'somou 15 centavos',
   reais(95): 'somou 15 reais', reais(120): 'multiplicou por 1,5'},
  ordem=[68, 80.15, 92, 95, 120])

fator = 1.10 * 0.90
assert round(fator, 4) == 0.99
q('nivelamento-mat-07', 'matematica', 'Porcentagem', 'identificar exceção ou pegadinha',
  'O preço de um produto subiu 10% e, depois, o novo preço baixou 10%. Em relação ao '
  'preço inicial, o preço final ficou',
  ['2% menor', '1% menor', 'igual', '1% maior', '2% maior'], '1% menor', 'B',
  'Aumento de 10%: × 1,10. Desconto de 10%: × 0,90.\n'
  '1,10 × 0,90 = 0,99, ou seja, 99% do preço inicial: 1% menor.',
  'Porcentagens seguidas se multiplicam, não se somam. O desconto de 10% incide sobre '
  'um valor já aumentado, por isso não desfaz o aumento.',
  {'2% menor': 'Não há 2% a menos: 1,10 × 0,90 = 0,99.',
   '1% menor': 'Certa: 1,10 × 0,90 = 0,99.',
   'igual': 'Os 10% de desconto são sobre um valor maior, então tiram mais do que o aumento pôs.',
   '1% maior': 'O desconto foi maior que o aumento em reais, então o preço caiu.',
   '2% maior': 'Não há aumento no fim: o fator é 0,99.'},
  {'igual': 'somou +10% e −10%', '1% maior': 'trocou o sinal do resultado'},
  ordem=[-2, -1, 0, 1, 2])

# --- razão e proporção ---
assert F(12, 12 + 18) == F(2, 5)
q('nivelamento-mat-08', 'matematica', 'Razão e proporção', 'interpretar texto',
  'Em uma turma há 12 meninas e 18 meninos. A razão entre o número de meninas e o '
  'número total de alunos é',
  ['2/5', '3/5', '2/3', '3/2', '5/2'], '2/5', 'A',
  'Total: 12 + 18 = 30 alunos.\n'
  'Meninas / total = 12/30 = 2/5.',
  'Razão "entre A e B" é A/B, na ordem em que aparece. Confira se a comparação é '
  'com o total ou com a outra parte.',
  {'2/5': 'Certa: 12/30 = 2/5.',
   '3/5': 'É meninos/total (18/30).',
   '2/3': 'É meninas/meninos (12/18), mas a pergunta é sobre o total.',
   '3/2': 'É meninos/meninas (18/12).',
   '5/2': 'É total/meninas: a ordem ficou invertida.'},
  {'3/5': 'usou os meninos', '2/3': 'comparou com a outra parte, não com o total',
   '3/2': 'comparou meninos com meninas', '5/2': 'inverteu a razão'},
  ordem=[F(2, 5), F(3, 5), F(2, 3), F(3, 2), F(5, 2)])

assert 600 * F(2, 3) == 400 and 600 * F(1, 3) == 200
q('nivelamento-mat-09', 'matematica', 'Razão e proporção', 'aplicar regra',
  'R$ 600,00 serão divididos entre Ana e Bruno na razão de 1 para 2, nessa ordem. '
  'Bruno receberá',
  [reais(150), reais(200), reais(300), reais(360), reais(400)], reais(400), 'E',
  'A razão 1 para 2 divide o total em 1 + 2 = 3 partes iguais: 600 ÷ 3 = 200.\n'
  'Bruno fica com 2 partes: 2 × 200 = R$ 400,00.',
  'Dividir em partes proporcionais: some as partes da razão, ache quanto vale uma parte '
  'e multiplique pelas partes de cada um.',
  {reais(150): 'É 600 ÷ 4: não há 4 partes na razão 1 para 2.',
   reais(200): 'É a parte de Ana (1 parte de 200).',
   reais(300): 'É metade: dividiu igualmente, ignorando a razão.',
   reais(360): 'É 60% de 600; Bruno recebe 2/3 do total, não 60%.',
   reais(400): 'Certa: 2 partes de R$ 200,00.'},
  {reais(200): 'deu a parte da outra pessoa', reais(300): 'dividiu ao meio'},
  ordem=[150, 200, 300, 360, 400])

# --- regra de três ---
assert round(12.60 / 3 * 5, 2) == 21.00
q('nivelamento-mat-10', 'matematica', 'Regra de três simples', 'aplicar regra',
  'Se 3 kg de um produto custam R$ 12,60, então 5 kg do mesmo produto custam',
  [reais(7.56), reais(14.60), reais(17.60), reais(21), reais(63)], reais(21), 'D',
  'O preço do quilo é 12,60 ÷ 3 = 4,20.\n'
  '5 kg: 5 × 4,20 = R$ 21,00.',
  'Grandezas diretamente proporcionais: se uma aumenta, a outra aumenta na mesma razão. '
  'Ache o valor de 1 unidade e multiplique.',
  {reais(7.56): 'É 12,60 × 3 ÷ 5: montou a regra de três invertida.',
   reais(14.60): 'Somou R$ 2,00 porque são 2 kg a mais, sem calcular o preço do quilo.',
   reais(17.60): 'Somou 5 ao preço: misturou quilos com reais.',
   reais(21): 'Certa: 5 × 4,20 = 21.',
   reais(63): 'É 12,60 × 5: esqueceu de dividir por 3.'},
  {reais(7.56): 'tratou como inversamente proporcional', reais(14.60): 'somou em vez de multiplicar',
   reais(63): 'esqueceu de dividir pelo 3'},
  ordem=[7.56, 14.60, 17.60, 21, 63])

assert 4 * 15 / 6 == 10
q('nivelamento-mat-11', 'matematica', 'Regra de três simples', 'identificar exceção ou pegadinha',
  '4 máquinas iguais fazem um serviço em 15 horas. Trabalhando no mesmo ritmo, 6 dessas '
  'máquinas fariam o mesmo serviço em',
  ['9 horas', '10 horas', '13 horas', '17 horas', '22,5 horas'], '10 horas', 'B',
  'Mais máquinas, menos horas: as grandezas são inversamente proporcionais.\n'
  'O serviço vale 4 × 15 = 60 horas-máquina.\n'
  'Com 6 máquinas: 60 ÷ 6 = 10 horas.',
  'Em grandezas inversamente proporcionais, o produto fica constante. Antes de montar a '
  'regra de três, pergunte: se uma aumenta, a outra aumenta ou diminui?',
  {'9 horas': 'Tirou 6 horas: não existe essa relação de subtração.',
   '10 horas': 'Certa: 60 horas-máquina ÷ 6 máquinas.',
   '13 horas': 'Tirou 2 horas porque são 2 máquinas a mais.',
   '17 horas': 'Mais máquinas não podem levar mais tempo.',
   '22,5 horas': 'É 15 × 6 ÷ 4: tratou como diretamente proporcional.'},
  {'13 horas': 'subtraiu em vez de dividir', '17 horas': 'aumentou o tempo com mais máquinas',
   '22,5 horas': 'tratou como diretamente proporcional'},
  ordem=[9, 10, 13, 17, 22.5])

# --- potências e raízes ---
assert 2 ** 3 * 2 ** 2 == 32 == 2 ** 5
q('nivelamento-mat-12', 'matematica', 'Potenciação e radiciação', 'aplicar regra',
  'O valor de 2³ × 2² é',
  ['5', '12', '32', '64', '1.024'], '32', 'C',
  'Multiplicação de potências de mesma base: conserva a base e soma os expoentes.\n'
  '2³ × 2² = 2⁵ = 32 (ou 8 × 4 = 32).',
  'aᵐ × aⁿ = aᵐ⁺ⁿ. Os expoentes se somam na multiplicação e se multiplicam na potência de '
  'potência: (aᵐ)ⁿ = aᵐ·ⁿ.',
  {'5': 'É só a soma dos expoentes; falta calcular 2⁵.',
   '12': 'É 2³ + 2² = 8 + 4: somou em vez de multiplicar.',
   '32': 'Certa: 2⁵ = 32.',
   '64': 'É 2⁶: multiplicou os expoentes, regra da potência de potência.',
   '1.024': 'É 4⁵: multiplicou as bases e somou os expoentes.'},
  {'5': 'parou na soma dos expoentes', '12': 'somou as potências',
   '64': 'multiplicou os expoentes', '1.024': 'multiplicou as bases'},
  ordem=[5, 12, 32, 64, 1024])

assert math.isqrt(16 + 9) == 5 and 5 * 5 == 25
q('nivelamento-mat-13', 'matematica', 'Potenciação e radiciação', 'identificar exceção ou pegadinha',
  'O valor de √(16 + 9) é',
  ['3', '5', '7', '12,5', '25'], '5', 'B',
  'Resolva primeiro o que está dentro da raiz: 16 + 9 = 25.\n'
  '√25 = 5.',
  'A raiz de uma soma NÃO é a soma das raízes: √(a + b) ≠ √a + √b. '
  'Resolva primeiro o que está dentro do radical.',
  {'3': 'É só √9.',
   '5': 'Certa: √25 = 5.',
   '7': 'É √16 + √9 = 4 + 3: separou a raiz da soma, o que não vale.',
   '12,5': 'É 25 ÷ 2: raiz quadrada não é metade.',
   '25': 'Esqueceu de tirar a raiz.'},
  {'3': 'usou só uma das parcelas', '7': 'separou a raiz da soma',
   '12,5': 'confundiu raiz com metade', '25': 'esqueceu a raiz'},
  ordem=[3, 5, 7, 12.5, 25])

# --- equação do 1º grau ---
x = F(11 + 7, 2)
assert 2 * x - 7 == 11 and x == 9
q('nivelamento-mat-14', 'matematica', 'Equação do 1º grau', 'aplicar regra',
  'O valor de x que satisfaz a equação 2x − 7 = 11 é',
  ['2', '4', '5,5', '9', '18'], '9', 'D',
  'Passe o −7 para o outro lado somando: 2x = 11 + 7 = 18.\n'
  'Divida por 2: x = 9.\n'
  'Confira: 2 × 9 − 7 = 11.',
  'Para isolar x, faça a operação inversa dos dois lados: o que subtrai passa somando, o '
  'que multiplica passa dividindo. Sempre confira substituindo.',
  {'2': 'É (11 − 7) ÷ 2: o −7 passou subtraindo, mas deveria passar somando.',
   '4': 'É 11 − 7: trocou o sinal e não dividiu por 2.',
   '5,5': 'É 11 ÷ 2: ignorou o −7.',
   '9': 'Certa: 2x = 18, x = 9.',
   '18': 'É o valor de 2x; falta dividir por 2.'},
  {'2': 'não trocou o sinal ao passar', '4': 'não trocou o sinal ao passar',
   '5,5': 'ignorou um termo', '18': 'esqueceu de dividir pelo coeficiente'},
  ordem=[2, 4, 5.5, 9, 18])

n = F(45, 3)
assert n + 2 * n == 45 and n == 15
q('nivelamento-mat-15', 'matematica', 'Equação do 1º grau', 'interpretar texto',
  'A soma de um número com o seu dobro é 45. Esse número é',
  ['15', '22,5', '30', '43', '90'], '15', 'A',
  'Chame o número de x. O dobro é 2x.\n'
  'x + 2x = 45 → 3x = 45 → x = 15.\n'
  'Confira: 15 + 30 = 45.',
  'Transforme o texto em equação antes de calcular: "o dobro" é 2x, "a metade" é x/2, '
  '"o triplo" é 3x.',
  {'15': 'Certa: 15 + 30 = 45.',
   '22,5': 'É 45 ÷ 2: esqueceu que o número aparece mais uma vez na soma.',
   '30': 'É o dobro do número, não o número.',
   '43': 'É 45 − 2: tratou "dobro" como "mais 2".',
   '90': 'É o dobro de 45.'},
  {'22,5': 'dividiu por 2 em vez de 3', '30': 'deu o dobro em vez do número',
   '43': 'trocou "dobro" por "mais 2"', '90': 'dobrou o total'},
  ordem=[15, 22.5, 30, 43, 90])

# --- mmc e mdc ---
assert math.lcm(12, 18) == 36 and math.gcd(12, 18) == 6 and 12 * 18 == 216
q('nivelamento-mat-16', 'matematica', 'MMC e MDC', 'interpretar texto',
  'Dois ônibus partem juntos de um terminal às 8h. Um deles volta a partir a cada 12 '
  'minutos e o outro, a cada 18 minutos. Eles voltarão a partir juntos, pela primeira '
  'vez, às',
  ['8h06', '8h24', '8h30', '8h36', '11h36'], '8h36', 'D',
  'Os encontros acontecem em múltiplos comuns de 12 e 18; o primeiro é o mmc.\n'
  'mmc(12, 18) = 36 minutos.\n'
  '8h + 36 min = 8h36.',
  'Quando a pergunta é "quando voltam a coincidir", use o MMC. Quando é "dividir no '
  'maior pedaço igual possível", use o MDC.',
  {'8h06': 'Usou o mdc (6): o mdc serve para dividir, não para coincidir.',
   '8h24': 'Em 24 min só o primeiro ônibus parte (24 não é múltiplo de 18).',
   '8h30': 'Somou 12 + 18 = 30, mas 30 não é múltiplo de nenhum dos dois.',
   '8h36': 'Certa: mmc(12, 18) = 36.',
   '11h36': 'É 12 × 18 = 216 min: é um múltiplo comum, mas não o primeiro.'},
  {'8h06': 'usou o mdc no lugar do mmc', '8h24': 'pegou o múltiplo de um só',
   '8h30': 'somou os intervalos', '11h36': 'multiplicou em vez de achar o mmc'},
  ordem=[6, 24, 30, 36, 216])

assert math.gcd(24, 36) == 12 and math.lcm(24, 36) == 72
q('nivelamento-mat-17', 'matematica', 'MMC e MDC', 'interpretar texto',
  'Duas fitas, de 24 cm e de 36 cm, serão cortadas em pedaços todos do mesmo tamanho, '
  'o maior possível, sem sobrar nada. Cada pedaço terá',
  ['3 cm', '6 cm', '12 cm', '60 cm', '72 cm'], '12 cm', 'C',
  'O tamanho do pedaço tem que dividir 24 e 36 ao mesmo tempo, e ser o maior possível: '
  'é o mdc.\n'
  'mdc(24, 36) = 12 cm.',
  'MDC (maior divisor comum) resolve problemas de dividir em partes iguais do maior '
  'tamanho possível, sem sobra.',
  {'3 cm': 'Divide as duas, mas não é o maior possível.',
   '6 cm': 'Divide as duas, mas não é o maior possível (12 também divide).',
   '12 cm': 'Certa: mdc(24, 36) = 12.',
   '60 cm': 'É a soma das fitas; um pedaço não pode ser maior que a fita.',
   '72 cm': 'É o mmc: maior que as duas fitas.'},
  {'3 cm': 'achou um divisor comum, não o maior', '6 cm': 'achou um divisor comum, não o maior',
   '60 cm': 'somou as medidas', '72 cm': 'usou o mmc no lugar do mdc'},
  ordem=[3, 6, 12, 60, 72])

# --- médias ---
notas = [5, 6, 8, 9]
assert sum(notas) == 28 and F(sum(notas), 4) == 7
q('nivelamento-mat-18', 'matematica', 'Médias', 'aplicar regra',
  'Um aluno tirou as notas 5, 6, 8 e 9. A média aritmética dessas notas é',
  ['5,6', '7', '8', '14', '28'], '7', 'B',
  'Some as notas: 5 + 6 + 8 + 9 = 28.\n'
  'Divida pela quantidade de notas: 28 ÷ 4 = 7.',
  'Média aritmética = soma dos valores ÷ quantidade de valores. Ela fica sempre entre o '
  'menor e o maior valor.',
  {'5,6': 'Dividiu por 5, mas são 4 notas.',
   '7': 'Certa: 28 ÷ 4 = 7.',
   '8': 'Escolheu uma das notas; a média é calculada.',
   '14': 'Dividiu por 2, mas são 4 notas.',
   '28': 'É a soma; falta dividir por 4.'},
  {'5,6': 'dividiu pela quantidade errada', '14': 'dividiu pela quantidade errada',
   '28': 'esqueceu de dividir'},
  ordem=[5.6, 7, 8, 14, 28])

pond = F(9 * 1 + 6 * 2, 1 + 2)
assert pond == 7 and F(9 + 6, 2) == F(15, 2)
q('nivelamento-mat-19', 'matematica', 'Médias', 'aplicar regra',
  'Em um curso, a prova 1 tem peso 1 e a prova 2 tem peso 2. Um aluno tirou 9 na prova 1 '
  'e 6 na prova 2. A média ponderada dele é',
  ['7', '7,5', '10,5', '15', '21'], '7', 'A',
  'Multiplique cada nota pelo peso: 9 × 1 = 9 e 6 × 2 = 12.\n'
  'Some e divida pela soma dos pesos: (9 + 12) ÷ (1 + 2) = 21 ÷ 3 = 7.',
  'Na média ponderada, cada valor pesa conforme o seu peso: soma de (valor × peso) ÷ soma '
  'dos pesos. A nota de maior peso puxa a média para perto dela.',
  {'7': 'Certa: 21 ÷ 3 = 7.',
   '7,5': 'É a média simples (9 + 6) ÷ 2: ignorou os pesos.',
   '10,5': 'Dividiu 21 por 2 (o número de provas), e não pela soma dos pesos.',
   '15': 'É só 9 + 6.',
   '21': 'É a soma ponderada; falta dividir pela soma dos pesos.'},
  {'7,5': 'ignorou os pesos', '10,5': 'dividiu pelo número de provas',
   '15': 'só somou as notas', '21': 'esqueceu de dividir pela soma dos pesos'},
  ordem=[7, 7.5, 10.5, 15, 21])

# --- unidades de medida ---
assert 1.5 * 1000 == 1500
q('nivelamento-mat-20', 'matematica', 'Unidades de medida', 'lembrar conceito',
  'Uma distância de 1,5 km corresponde a',
  ['0,15 m', '15 m', '150 m', '1.500 m', '15.000 m'], '1.500 m', 'D',
  '1 km = 1.000 m.\n'
  '1,5 × 1.000 = 1.500 m.',
  'Para passar de km para m, multiplique por 1.000 (desloque a vírgula 3 casas para a '
  'direita). De m para km, divida por 1.000.',
  {'0,15 m': 'Dividiu por 10: de km para m o número aumenta.',
   '15 m': 'Multiplicou só por 10.',
   '150 m': 'Multiplicou só por 100.',
   '1.500 m': 'Certa: 1,5 × 1.000.',
   '15.000 m': 'Multiplicou por 10.000.'},
  {'0,15 m': 'dividiu em vez de multiplicar', '15 m': 'usou o fator 10',
   '150 m': 'usou o fator 100', '15.000 m': 'usou o fator 10.000'},
  ordem=[0.15, 15, 150, 1500, 15000])

assert 2.25 * 60 == 135
q('nivelamento-mat-21', 'matematica', 'Unidades de medida', 'identificar exceção ou pegadinha',
  'Uma viagem durou 2,25 horas. Em minutos, essa duração é',
  ['22,5 minutos', '125 minutos', '135 minutos', '150 minutos', '225 minutos'],
  '135 minutos', 'C',
  'Hora não é decimal como o metro: 1 h = 60 min.\n'
  '2,25 h = 2 h + 0,25 h = 120 min + 15 min = 135 min (ou 2,25 × 60 = 135).',
  'O tempo é contado de 60 em 60: 0,25 h é um quarto de hora (15 min), e não 25 min; '
  '0,5 h é meia hora (30 min).',
  {'22,5 minutos': 'Multiplicou por 10: 1 h tem 60 min.',
   '125 minutos': 'Leu 2,25 h como 2 h 25 min; 0,25 h é 15 min.',
   '135 minutos': 'Certa: 2,25 × 60 = 135.',
   '150 minutos': 'É 2,5 h, não 2,25 h.',
   '225 minutos': 'Multiplicou por 100, como se 1 h tivesse 100 min.'},
  {'22,5 minutos': 'usou o fator 10', '125 minutos': 'leu a parte decimal como minutos',
   '150 minutos': 'arredondou para 2,5 h', '225 minutos': 'tratou a hora como base 100'},
  ordem=[22.5, 125, 135, 150, 225])

# --- expressões numéricas ---
assert 10 - 2 * 3 + 4 == 8 and (10 - 2) * 3 + 4 == 28 and 10 - 2 * (3 + 4) == -4
assert 10 - (2 * 3 + 4) == 0 and (10 - 2) * (3 + 4) == 56
q('nivelamento-mat-22', 'matematica', 'Expressões numéricas', 'identificar exceção ou pegadinha',
  'O valor da expressão 10 − 2 × 3 + 4 é',
  ['−4', '0', '8', '28', '56'], '8', 'C',
  'A multiplicação vem antes: 2 × 3 = 6.\n'
  'Depois, soma e subtração da esquerda para a direita: 10 − 6 + 4 = 8.',
  'Ordem das operações: parênteses; potências e raízes; multiplicação e divisão; por '
  'último, soma e subtração, sempre da esquerda para a direita.',
  {'−4': 'É 10 − 2 × (3 + 4): colocou parênteses que não existem.',
   '0': 'É 10 − (6 + 4): fez a soma antes da subtração, mas é da esquerda para a direita.',
   '8': 'Certa: 10 − 6 + 4 = 8.',
   '28': 'É (10 − 2) × 3 + 4: fez a conta na ordem em que aparece.',
   '56': 'É (10 − 2) × (3 + 4).'},
  {'−4': 'inventou parênteses', '0': 'fez a soma antes da subtração',
   '28': 'fez da esquerda para a direita sem prioridade', '56': 'inventou parênteses'},
  ordem=[-4, 0, 8, 28, 56])

# --- problemas com duas incógnitas ---
for carros in range(21):
    motos = 20 - carros
    if 4 * carros + 2 * motos == 70:
        break
assert (carros, motos) == (15, 5)
q('nivelamento-mat-23', 'matematica', 'Sistema de equações do 1º grau', 'interpretar texto',
  'Em um estacionamento há 20 veículos, entre carros e motos, e um total de 70 rodas. '
  'O número de motos é',
  ['5', '10', '15', '17,5', '35'], '5', 'A',
  'Se todos fossem motos, seriam 20 × 2 = 40 rodas. Sobram 70 − 40 = 30 rodas.\n'
  'Cada carro tem 2 rodas a mais que uma moto: 30 ÷ 2 = 15 carros.\n'
  'Motos: 20 − 15 = 5. Confira: 15 × 4 + 5 × 2 = 70.',
  'Problemas com duas quantidades e dois totais viram um sistema: c + m = 20 e '
  '4c + 2m = 70. Confira a resposta nos dois totais.',
  {'5': 'Certa: 15 carros e 5 motos dão 70 rodas.',
   '10': 'Dividiu os veículos ao meio: 10 carros e 10 motos dariam 60 rodas.',
   '15': 'É o número de carros, não de motos.',
   '17,5': 'É 70 ÷ 4: supôs que todos eram carros.',
   '35': 'É 70 ÷ 2: supôs que todos eram motos.'},
  {'10': 'dividiu ao meio sem conferir', '15': 'respondeu a outra incógnita',
   '17,5': 'usou só um dos totais', '35': 'usou só um dos totais'},
  ordem=[5, 10, 15, 17.5, 35])

camiseta = 150 - 110
calca = 110 - camiseta
assert 2 * camiseta + calca == 150 and camiseta + calca == 110 and (camiseta, calca) == (40, 70)
q('nivelamento-mat-24', 'matematica', 'Sistema de equações do 1º grau', 'interpretar texto',
  'Duas camisetas e uma calça custam juntas R$ 150,00. Uma camiseta e uma calça custam '
  'juntas R$ 110,00. O preço de uma camiseta é',
  [reais(30), reais(40), reais(50), reais(70), reais(110)], reais(40), 'B',
  'A diferença entre as duas compras é exatamente uma camiseta: 150 − 110 = 40.\n'
  'Confira: a calça custa 110 − 40 = 70, e 2 × 40 + 70 = 150.',
  'Compare as duas situações: o que muda de uma para a outra explica a diferença de '
  'preço. Subtrair uma equação da outra elimina uma incógnita.',
  {reais(30): 'Não confere: com camiseta a 30, a calça seria 80, e 2 × 30 + 80 = 140.',
   reais(40): 'Certa: 150 − 110 = 40.',
   reais(50): 'É 150 ÷ 3: supôs que as três peças custam o mesmo.',
   reais(70): 'É o preço da calça.',
   reais(110): 'É o preço de uma camiseta mais uma calça.'},
  {reais(50): 'supôs preços iguais', reais(70): 'respondeu a outra incógnita',
   reais(110): 'confundiu o total com a peça'},
  ordem=[30, 40, 50, 70, 110])

# =====================================================================
# RACIOCÍNIO LÓGICO
# =====================================================================
IMPLICA = lambda p, q_: (not p) or q_


def equivalentes(f, g, n=2):
    return all(f(*v) == g(*v) for v in itertools.product([True, False], repeat=n))


# --- conectivos: valor lógico ---
frases = {
    '2 + 2 = 4 e 3 é um número par.': (2 + 2 == 4) and (3 % 2 == 0),
    'Se 5 é maior que 3, então 5 é um número par.': IMPLICA(5 > 3, 5 % 2 == 0),
    '7 é um número par e 7 é um número primo.': (7 % 2 == 0) and True,
    'Não é verdade que 10 é maior que 2.': not (10 > 2),
    '4 é um número ímpar ou 9 é múltiplo de 3.': (4 % 2 == 1) or (9 % 3 == 0),
}
assert [v for v in frases.values()].count(True) == 1 and frases['4 é um número ímpar ou 9 é múltiplo de 3.']
q('nivelamento-log-01', 'logica', 'Conectivos e valor lógico', 'aplicar regra',
  'Assinale a única proposição VERDADEIRA.',
  list(frases), '4 é um número ímpar ou 9 é múltiplo de 3.', 'E',
  'Uma proposição com "ou" é verdadeira se pelo menos uma parte for verdadeira.\n'
  '"4 é ímpar" é falsa, mas "9 é múltiplo de 3" é verdadeira; logo, a frase toda é verdadeira.',
  '"P e Q" só é verdadeira se as duas forem verdadeiras. "P ou Q" só é falsa se as duas '
  'forem falsas. "Se P, então Q" só é falsa quando P é verdadeira e Q é falsa.',
  {'2 + 2 = 4 e 3 é um número par.': 'Falsa: com "e", basta uma parte falsa (3 não é par).',
   'Se 5 é maior que 3, então 5 é um número par.': 'Falsa: a primeira parte é verdadeira e a segunda é falsa.',
   '7 é um número par e 7 é um número primo.': 'Falsa: 7 não é par, e com "e" basta uma parte falsa.',
   'Não é verdade que 10 é maior que 2.': 'Falsa: 10 > 2 é verdadeira, e a negação a torna falsa.',
   '4 é um número ímpar ou 9 é múltiplo de 3.': 'Certa: com "ou", basta uma parte verdadeira.'},
  {'2 + 2 = 4 e 3 é um número par.': 'achou que "e" precisa de uma parte só',
   'Se 5 é maior que 3, então 5 é um número par.': 'não sabe quando o "se... então" é falso',
   '7 é um número par e 7 é um número primo.': 'achou que "e" precisa de uma parte só',
   'Não é verdade que 10 é maior que 2.': 'ignorou a negação'})

P, Q = False, True
valores = {
    'P ou Q': P or Q,
    'não P': not P,
    'Se P, então Q': IMPLICA(P, Q),
    'não P e Q': (not P) and Q,
    'Se Q, então P': IMPLICA(Q, P),
}
assert [k for k, v in valores.items() if not v] == ['Se Q, então P']
q('nivelamento-log-02', 'logica', 'Conectivos e valor lógico', 'aplicar regra',
  'Sabe-se que a proposição P é falsa e a proposição Q é verdadeira. Entre as '
  'proposições abaixo, a única FALSA é',
  list(valores), 'Se Q, então P', 'E',
  'O condicional "Se A, então B" só é falso quando A é verdadeira e B é falsa.\n'
  'Em "Se Q, então P", Q é verdadeira e P é falsa: é o único caso falso.',
  'Tabela do condicional: V→V = V; V→F = F; F→V = V; F→F = V. Começar de algo falso '
  'nunca torna o "se... então" falso.',
  {'P ou Q': 'Verdadeira: Q é verdadeira, e com "ou" basta uma.',
   'não P': 'Verdadeira: P é falsa, então "não P" é verdadeira.',
   'Se P, então Q': 'Verdadeira: o antecedente P é falso, e assim o condicional é verdadeiro.',
   'não P e Q': 'Verdadeira: "não P" e Q são as duas verdadeiras.',
   'Se Q, então P': 'Certa: verdadeira levando a falsa, o único caso falso do condicional.'},
  {'P ou Q': 'achou que "ou" exige as duas', 'não P': 'esqueceu de inverter com o "não"',
   'Se P, então Q': 'achou que antecedente falso torna o condicional falso',
   'não P e Q': 'esqueceu de inverter com o "não"'})

# --- negação de "e" e de "ou" (De Morgan) ---
neg_e = lambda a, b: (not a) or (not b)
assert equivalentes(lambda a, b: not (a and b), neg_e)
assert not equivalentes(lambda a, b: not (a and b), lambda a, b: (not a) and (not b))
assert not equivalentes(lambda a, b: not (a and b), lambda a, b: (not a) and b)
assert not equivalentes(lambda a, b: not (a and b), IMPLICA)
assert not equivalentes(lambda a, b: not (a and b), lambda a, b: a or b)
q('nivelamento-log-03', 'logica', 'Negação de proposições compostas', 'aplicar regra',
  'A negação da proposição "Ana estuda e Bruno trabalha" é',
  ['Ana não estuda ou Bruno não trabalha.',
   'Ana não estuda e Bruno não trabalha.',
   'Ana estuda ou Bruno trabalha.',
   'Ana não estuda e Bruno trabalha.',
   'Se Ana estuda, então Bruno trabalha.'],
  'Ana não estuda ou Bruno não trabalha.', 'A',
  'Para negar "P e Q", basta que uma das partes falhe: "não P ou não Q".\n'
  'Logo: "Ana não estuda ou Bruno não trabalha".',
  'Leis de De Morgan: a negação de "P e Q" é "não P ou não Q"; a negação de "P ou Q" é '
  '"não P e não Q". Nega as partes e troca o conectivo.',
  {'Ana não estuda ou Bruno não trabalha.': 'Certa: nega as duas partes e troca "e" por "ou".',
   'Ana não estuda e Bruno não trabalha.': 'Negou as partes, mas esqueceu de trocar "e" por "ou".',
   'Ana estuda ou Bruno trabalha.': 'Trocou o conectivo, mas não negou as partes.',
   'Ana não estuda e Bruno trabalha.': 'É só um dos casos em que a frase original é falsa.',
   'Se Ana estuda, então Bruno trabalha.': 'Não é negação: é outra proposição, verdadeira inclusive quando a original é verdadeira.'},
  {'Ana não estuda e Bruno não trabalha.': 'não trocou o conectivo',
   'Ana estuda ou Bruno trabalha.': 'não negou as partes',
   'Ana não estuda e Bruno trabalha.': 'negou só uma parte',
   'Se Ana estuda, então Bruno trabalha.': 'trocou por condicional'})

neg_ou = lambda a, b: (not a) and (not b)
assert equivalentes(lambda a, b: not (a or b), neg_ou)
for errada in [lambda a, b: (not a) or (not b), lambda a, b: a and b,
               lambda a, b: (not a) or b, lambda a, b: IMPLICA(not a, not b)]:
    assert not equivalentes(lambda a, b: not (a or b), errada)
q('nivelamento-log-04', 'logica', 'Negação de proposições compostas', 'aplicar regra',
  'A negação da proposição "Chove ou faz frio" é',
  ['Não chove ou não faz frio.',
   'Chove e faz frio.',
   'Não chove ou faz frio.',
   'Se não chove, então não faz frio.',
   'Não chove e não faz frio.'],
  'Não chove e não faz frio.', 'E',
  '"Chove ou faz frio" só é falsa quando as duas partes são falsas.\n'
  'Então a negação é: "Não chove e não faz frio".',
  'Negação de "P ou Q" = "não P e não Q" (De Morgan). Nega cada parte e troca "ou" por "e".',
  {'Não chove ou não faz frio.': 'Negou as partes, mas manteve o "ou".',
   'Chove e faz frio.': 'Trocou o conectivo, mas não negou as partes.',
   'Não chove ou faz frio.': 'Negou só uma parte e manteve o "ou".',
   'Se não chove, então não faz frio.': 'Não é negação: é um condicional diferente.',
   'Não chove e não faz frio.': 'Certa: nega as partes e troca "ou" por "e".'},
  {'Não chove ou não faz frio.': 'não trocou o conectivo', 'Chove e faz frio.': 'não negou as partes',
   'Não chove ou faz frio.': 'negou só uma parte', 'Se não chove, então não faz frio.': 'trocou por condicional'})

# --- negação de "todo" e "algum" (conferida num universo pequeno) ---
universos = list(itertools.product([True, False], repeat=3))  # quem passou, entre 3 alunos
todos = lambda u: all(u)
algum_nao = lambda u: not all(u)
nenhum = lambda u: not any(u)
algum = lambda u: any(u)
assert all((not todos(u)) == algum_nao(u) for u in universos)
assert any((not todos(u)) != nenhum(u) for u in universos)
assert any((not todos(u)) != algum(u) for u in universos)
q('nivelamento-log-05', 'logica', 'Negação de quantificadores', 'identificar exceção ou pegadinha',
  'A negação da afirmação "Todos os alunos passaram na prova" é',
  ['Nenhum aluno passou na prova.',
   'Todos os alunos não passaram na prova.',
   'Algum aluno passou na prova.',
   'Pelo menos um aluno não passou na prova.',
   'A maioria dos alunos não passou na prova.'],
  'Pelo menos um aluno não passou na prova.', 'D',
  'Para "todos passaram" ser falsa, basta UM aluno que não passou.\n'
  'Por isso a negação é "pelo menos um (algum) aluno não passou".',
  'Negação de "Todo A é B" = "Algum A não é B". Negação de "Algum A é B" = "Nenhum A é B". '
  '"Nenhum" não é a negação de "todo": é o extremo oposto.',
  {'Nenhum aluno passou na prova.': 'É o extremo oposto, não a negação: basta um não ter passado.',
   'Todos os alunos não passaram na prova.': 'Diz o mesmo que "nenhum passou"; vai além da negação.',
   'Algum aluno passou na prova.': 'Pode ser verdadeira junto com a original; não a nega.',
   'Pelo menos um aluno não passou na prova.': 'Certa: um contraexemplo basta para negar o "todos".',
   'A maioria dos alunos não passou na prova.': 'Exige mais do que o necessário: um aluno já basta.'},
  {'Nenhum aluno passou na prova.': 'confundiu negação com o contrário',
   'Todos os alunos não passaram na prova.': 'confundiu negação com o contrário',
   'Algum aluno passou na prova.': 'trocou o quantificador sem negar',
   'A maioria dos alunos não passou na prova.': 'exigiu mais que um contraexemplo'})

algum_rec = lambda u: any(u)
assert all((not algum_rec(u)) == nenhum(u) for u in universos)
assert any((not algum_rec(u)) != algum_nao(u) for u in universos)
q('nivelamento-log-06', 'logica', 'Negação de quantificadores', 'identificar exceção ou pegadinha',
  'A negação da afirmação "Algum cliente reclamou do atendimento" é',
  ['Algum cliente não reclamou do atendimento.',
   'Todo cliente reclamou do atendimento.',
   'Nenhum cliente reclamou do atendimento.',
   'Pelo menos um cliente reclamou do atendimento.',
   'Nem todo cliente reclamou do atendimento.'],
  'Nenhum cliente reclamou do atendimento.', 'C',
  '"Algum cliente reclamou" quer dizer "pelo menos um reclamou".\n'
  'Para ser falsa, nenhum cliente pode ter reclamado: "Nenhum cliente reclamou".',
  'Negação de "Algum A é B" = "Nenhum A é B". Negação de "Todo A é B" = "Algum A não é B".',
  {'Algum cliente não reclamou do atendimento.': 'Pode ser verdadeira junto com a original (uns reclamaram, outros não).',
   'Todo cliente reclamou do atendimento.': 'Reforça a original em vez de negá-la.',
   'Nenhum cliente reclamou do atendimento.': 'Certa: é o único caso em que "algum reclamou" é falsa.',
   'Pelo menos um cliente reclamou do atendimento.': 'Diz o mesmo que a original.',
   'Nem todo cliente reclamou do atendimento.': 'Pode ser verdadeira junto com a original.'},
  {'Algum cliente não reclamou do atendimento.': 'negou o verbo e manteve o "algum"',
   'Todo cliente reclamou do atendimento.': 'trocou o quantificador sem negar',
   'Pelo menos um cliente reclamou do atendimento.': 'repetiu a original com outras palavras',
   'Nem todo cliente reclamou do atendimento.': 'usou a negação de "todo"'})

# --- condicional ---
casos = {
    'Não choveu e a rua ficou molhada.': IMPLICA(False, True),
    'Choveu e a rua ficou molhada.': IMPLICA(True, True),
    'Não choveu e a rua não ficou molhada.': IMPLICA(False, False),
    'Choveu e a rua não ficou molhada.': IMPLICA(True, False),
    'Em todas as situações acima a frase é verdadeira.': None,
}
assert [k for k, v in casos.items() if v is False] == ['Choveu e a rua não ficou molhada.']
alts = ['Não choveu e a rua ficou molhada.', 'Choveu e a rua não ficou molhada.',
        'Choveu e a rua ficou molhada.', 'Não choveu e a rua não ficou molhada.',
        'Em todas as situações acima a frase é verdadeira.']
q('nivelamento-log-07', 'logica', 'Condicional (se... então)', 'aplicar regra',
  'Considere a afirmação: "Se chover, então a rua fica molhada". Ela é FALSA na situação em que',
  alts, 'Choveu e a rua não ficou molhada.', 'B',
  'O "se... então" é uma promessa: se a condição acontecer, o resultado acontece.\n'
  'A promessa só é quebrada quando a condição acontece (choveu) e o resultado não (a rua não molhou).',
  'P → Q só é falsa com P verdadeira e Q falsa. Se P não acontece, a afirmação não é '
  'quebrada, aconteça Q ou não.',
  {'Não choveu e a rua ficou molhada.': 'Verdadeira: a rua pode molhar por outro motivo; a frase não falou disso.',
   'Choveu e a rua não ficou molhada.': 'Certa: a condição aconteceu e o resultado não.',
   'Choveu e a rua ficou molhada.': 'Verdadeira: a promessa foi cumprida.',
   'Não choveu e a rua não ficou molhada.': 'Verdadeira: sem chuva, a frase não é quebrada.',
   'Em todas as situações acima a frase é verdadeira.': 'Há uma situação falsa: chover e a rua não molhar.'},
  {'Não choveu e a rua ficou molhada.': 'leu o condicional como "só se"',
   'Não choveu e a rua não ficou molhada.': 'achou que condição falsa torna a frase falsa',
   'Em todas as situações acima a frase é verdadeira.': 'não conhece o caso falso do condicional'})

contrapositiva = lambda e, p: IMPLICA(not p, not e)
assert equivalentes(IMPLICA, contrapositiva)
assert not equivalentes(IMPLICA, lambda e, p: IMPLICA(p, e))           # recíproca
assert not equivalentes(IMPLICA, lambda e, p: IMPLICA(not e, not p))   # inversa
assert not equivalentes(IMPLICA, lambda e, p: e and not p)             # negação
assert not equivalentes(IMPLICA, lambda e, p: (not e) or (not p))
q('nivelamento-log-08', 'logica', 'Condicional (se... então)', 'identificar exceção ou pegadinha',
  'Uma proposição logicamente equivalente a "Se estudo, então passo" é',
  ['Se passo, então estudo.',
   'Se não estudo, então não passo.',
   'Estudo e não passo.',
   'Não estudo ou não passo.',
   'Se não passo, então não estudo.'],
  'Se não passo, então não estudo.', 'E',
  'A contrapositiva troca a ordem e nega as duas partes: "Se não Q, então não P".\n'
  'Ela tem sempre o mesmo valor lógico do condicional original.',
  '"Se P, então Q" equivale a "Se não Q, então não P" e a "não P ou Q". A recíproca '
  '(Se Q, então P) e a inversa (Se não P, então não Q) NÃO são equivalentes.',
  {'Se passo, então estudo.': 'É a recíproca: inverteu a ordem sem negar.',
   'Se não estudo, então não passo.': 'É a inversa: negou sem inverter a ordem.',
   'Estudo e não passo.': 'É a negação da frase, o oposto de equivalente.',
   'Não estudo ou não passo.': 'A equivalente com "ou" é "Não estudo ou passo".',
   'Se não passo, então não estudo.': 'Certa: é a contrapositiva.'},
  {'Se passo, então estudo.': 'usou a recíproca', 'Se não estudo, então não passo.': 'usou a inversa',
   'Estudo e não passo.': 'confundiu equivalência com negação',
   'Não estudo ou não passo.': 'negou o consequente por engano'})

# --- sequências ---
seq = [2]
for _ in range(5):
    seq.append(seq[-1] * 2 + 1)
assert seq[:5] == [2, 5, 11, 23, 47] and seq[5] == 95
q('nivelamento-log-09', 'logica', 'Sequências numéricas', 'aplicar regra',
  'Na sequência 2, 5, 11, 23, 47, ..., o próximo termo é',
  ['70', '71', '94', '95', '141'], '95', 'D',
  'Cada termo é o anterior vezes 2, mais 1: 2×2+1 = 5; 5×2+1 = 11; 11×2+1 = 23; 23×2+1 = 47.\n'
  'Próximo: 47 × 2 + 1 = 95.\n'
  '(As diferenças 3, 6, 12, 24 também dobram: a próxima é 48, e 47 + 48 = 95.)',
  'Em sequências, olhe as diferenças entre os termos e a razão entre eles. Se as '
  'diferenças crescem, veja se elas mesmas formam um padrão.',
  {'70': 'É 47 + 23: somou os dois últimos termos, regra que não vale aqui.',
   '71': 'É 47 + 24: repetiu a última diferença, mas as diferenças dobram.',
   '94': 'É 47 × 2: esqueceu o "+1".',
   '95': 'Certa: 47 × 2 + 1.',
   '141': 'É 47 × 3: a regra é dobrar e somar 1.'},
  {'70': 'aplicou uma regra que não confere', '71': 'repetiu a diferença',
   '94': 'pegou só parte da regra', '141': 'aplicou uma regra que não confere'},
  ordem=[70, 71, 94, 95, 141])

fib = [1, 1]
while len(fib) < 7:
    fib.append(fib[-1] + fib[-2])
assert fib == [1, 1, 2, 3, 5, 8, 13]
q('nivelamento-log-10', 'logica', 'Sequências numéricas', 'aplicar regra',
  'Na sequência 1, 1, 2, 3, 5, 8, ..., o próximo termo é',
  ['13', '16', '18', '21', '24'], '13', 'A',
  'A partir do terceiro, cada termo é a soma dos dois anteriores: 1+1 = 2; 1+2 = 3; 2+3 = 5; 3+5 = 8.\n'
  'Próximo: 5 + 8 = 13.',
  'Quando as diferenças não seguem um padrão simples, teste se cada termo depende dos '
  'dois anteriores (soma, diferença ou produto).',
  {'13': 'Certa: 5 + 8 = 13.',
   '16': 'É 8 × 2: a sequência não dobra (5 → 8 não é dobro).',
   '18': 'Não segue a regra: 5 + 8 = 13.',
   '21': 'É o termo depois do próximo (8 + 13).',
   '24': 'É 8 × 3.'},
  {'16': 'supôs que a sequência dobra', '21': 'pulou um termo', '24': 'supôs uma multiplicação'},
  ordem=[13, 16, 18, 21, 24])

letras = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
pos = [0]
for passo in [2, 3, 4, 5, 6]:
    pos.append(pos[-1] + passo)
assert ''.join(letras[p] for p in pos) == 'ACFJOU'
q('nivelamento-log-11', 'logica', 'Sequências de letras', 'aplicar regra',
  'Na sequência de letras A, C, F, J, O, ..., considerando o alfabeto de 26 letras, a '
  'próxima letra é',
  ['Q', 'R', 'S', 'T', 'U'], 'U', 'E',
  'Os saltos no alfabeto aumentam de 1 em 1: A→C (+2), C→F (+3), F→J (+4), J→O (+5).\n'
  'O próximo salto é +6: O→U.',
  'Em sequências de letras, troque cada letra pela posição no alfabeto (A = 1, B = 2...) e '
  'procure o padrão nos números.',
  {'Q': 'É O + 2: repetiu o primeiro salto.',
   'R': 'É O + 3.',
   'S': 'É O + 4.',
   'T': 'É O + 5: repetiu o último salto, mas os saltos crescem.',
   'U': 'Certa: O + 6.'},
  {'Q': 'não viu que os saltos crescem', 'T': 'repetiu o último salto'},
  ordem=[17, 18, 19, 20, 21])

dias = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira',
        'sexta-feira', 'sábado']
assert dias[(dias.index('terça-feira') + 100) % 7] == 'quinta-feira' and 100 % 7 == 2
q('nivelamento-log-12', 'logica', 'Calendário e restos', 'aplicar regra',
  'Hoje é terça-feira. Daqui a 100 dias será',
  ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira'],
  'quinta-feira', 'E',
  'A semana se repete a cada 7 dias: 100 ÷ 7 = 14 semanas e resto 2.\n'
  'As 14 semanas voltam a uma terça; os 2 dias que sobram levam a quinta-feira.',
  'Em problemas de dias da semana (e outros ciclos), só o resto da divisão pelo tamanho do '
  'ciclo importa.',
  {'domingo': 'Andou 2 dias para trás; o resto 2 manda andar 2 dias para a frente.',
   'segunda-feira': 'Andou 1 dia para trás; o certo é andar 2 dias para a frente.',
   'terça-feira': 'Achou que 100 é múltiplo de 7, mas sobra 2.',
   'quarta-feira': 'Andou só 1 dia: o resto é 2.',
   'quinta-feira': 'Certa: resto 2, terça + 2 = quinta.'},
  {'domingo': 'contou para trás', 'segunda-feira': 'contou para trás', 'terça-feira': 'ignorou o resto',
   'quarta-feira': 'errou o resto da divisão'},
  ordem=[0, 1, 2, 3, 4])

# --- contagem ---
assert len(list(itertools.product(range(3), range(4)))) == 12
q('nivelamento-log-13', 'logica', 'Princípio da contagem', 'aplicar regra',
  'Uma pessoa tem 3 camisas e 4 calças, todas diferentes. O número de trajes diferentes '
  '(uma camisa e uma calça) que ela pode montar é',
  ['7', '12', '14', '64', '81'], '12', 'B',
  'Para cada uma das 3 camisas há 4 calças possíveis.\n'
  'Total: 3 × 4 = 12 trajes.',
  'Princípio multiplicativo: escolhas feitas em sequência (uma E outra) se multiplicam. '
  'Escolhas que se excluem (uma OU outra) se somam.',
  {'7': 'É 3 + 4: somou, mas o traje junta uma camisa E uma calça.',
   '12': 'Certa: 3 × 4.',
   '14': 'É 2 × 7: não corresponde à escolha de camisa e calça.',
   '64': 'É 4³: não há três escolhas de calça.',
   '81': 'É 3⁴: não há quatro escolhas de camisa.'},
  {'7': 'somou em vez de multiplicar', '64': 'usou potência no lugar do produto',
   '81': 'usou potência no lugar do produto'},
  ordem=[7, 12, 14, 64, 81])

senhas = list(itertools.permutations(range(1, 6), 3))
assert len(senhas) == 60 and math.comb(5, 3) == 10 and 5 ** 3 == 125 and math.factorial(5) == 120
q('nivelamento-log-14', 'logica', 'Princípio da contagem', 'identificar exceção ou pegadinha',
  'Quantas senhas de 3 algarismos DISTINTOS podem ser formadas usando apenas os '
  'algarismos 1, 2, 3, 4 e 5?',
  ['10', '15', '60', '120', '125'], '60', 'C',
  'Primeiro algarismo: 5 opções. Segundo: 4 (não pode repetir). Terceiro: 3.\n'
  'Total: 5 × 4 × 3 = 60.',
  'Quando a ordem importa e não há repetição, cada posição tem uma opção a menos. Leia '
  'com atenção se pode repetir (aí seria 5 × 5 × 5) e se a ordem importa.',
  {'10': 'É o número de grupos de 3 algarismos sem contar a ordem; numa senha, 123 ≠ 321.',
   '15': 'É 5 × 3: não corresponde às escolhas.',
   '60': 'Certa: 5 × 4 × 3.',
   '120': 'É 5 × 4 × 3 × 2 × 1: a senha tem só 3 algarismos.',
   '125': 'É 5 × 5 × 5: permitiu repetir, mas os algarismos são distintos.'},
  {'10': 'ignorou a ordem', '120': 'usou todas as posições',
   '125': 'permitiu repetição'},
  ordem=[10, 15, 60, 120, 125])

# --- conjuntos ---
total, futebol, volei = 40, 25, 20
ambos = futebol + volei - total
assert ambos == 5
assert sum(1 for _ in range(futebol - ambos)) + (volei - ambos) + ambos == total
q('nivelamento-log-15', 'logica', 'Conjuntos', 'interpretar texto',
  'Em uma turma de 40 alunos, 25 gostam de futebol e 20 gostam de vôlei. Todos gostam de '
  'pelo menos um dos dois esportes. O número de alunos que gostam dos dois é',
  ['5', '15', '20', '45', '65'], '5', 'A',
  'Somando 25 + 20 = 45, quem gosta dos dois foi contado duas vezes.\n'
  'Como a turma tem 40, os contados duas vezes são 45 − 40 = 5.',
  'n(A ∪ B) = n(A) + n(B) − n(A ∩ B). Quem está nos dois grupos aparece duas vezes na soma, '
  'por isso se subtrai uma vez.',
  {'5': 'Certa: 25 + 20 − 40 = 5.',
   '15': 'É 40 − 25: são os que não gostam de futebol (que gostam só de vôlei).',
   '20': 'É o total de quem gosta de vôlei, incluindo quem gosta dos dois.',
   '45': 'É a soma; ela conta duas vezes quem gosta dos dois.',
   '65': 'É 25 + 40: não corresponde ao que se pede.'},
  {'15': 'achou só uma das partes', '20': 'usou o total de um grupo',
   '45': 'não descontou a interseção'},
  ordem=[5, 15, 20, 45, 65])

# --- ordenação ---
nomes = ['Pedro', 'João', 'Luís', 'Marcos']
for ordem_ in itertools.permutations(nomes):  # do mais alto ao mais baixo
    p = {n: i for i, n in enumerate(ordem_)}
    if p['Pedro'] < p['João'] < p['Luís'] < p['Marcos']:
        achada = ordem_
assert achada[-2] == 'Luís'
q('nivelamento-log-16', 'logica', 'Ordenação', 'interpretar texto',
  'Pedro é mais alto que João. João é mais alto que Luís. Marcos é mais baixo que Luís. '
  'O segundo mais baixo dos quatro é',
  ['Luís', 'João', 'Marcos', 'Pedro', 'Não é possível saber'], 'Luís', 'A',
  'Do mais alto ao mais baixo: Pedro > João > Luís > Marcos.\n'
  'O mais baixo é Marcos; o segundo mais baixo é Luís.',
  'Em problemas de ordenação, monte a fila com as informações, uma por vez, e confira '
  'todas no fim.',
  {'Luís': 'Certa: só Marcos é mais baixo que Luís.',
   'João': 'É o segundo mais ALTO.',
   'Marcos': 'É o mais baixo.',
   'Pedro': 'É o mais alto.',
   'Não é possível saber': 'As três frases bastam para montar a fila inteira.'},
  {'João': 'contou a partir do mais alto', 'Marcos': 'deu o mais baixo',
   'Não é possível saber': 'não montou a fila'})


# =====================================================================
if __name__ == '__main__':
    gabaritos = [x['gabarito'] for x in QUESTOES]
    contagem = {l: gabaritos.count(l) for l in LETRAS}
    assert max(contagem.values()) - min(contagem.values()) <= 1, contagem
    assert len({x['chave'] for x in QUESTOES}) == len(QUESTOES)
    saida = Path(__file__).with_name('nivelamento-matematica-logica.json')
    saida.write_text(json.dumps({
        'nome': 'Nivelamento: Matemática básica e Raciocínio Lógico',
        'fontes': FONTES_MAT + FONTES_LOG,
        'questoes': QUESTOES,
    }, ensure_ascii=False, indent=2) + '\n')
    print(len(QUESTOES), 'questões; gabaritos:', contagem)
