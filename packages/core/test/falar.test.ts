import { describe, expect, it } from 'vitest'
import {
  falasDaQuestao,
  falasDasErradas,
  falasAoVoltar,
  marcaDita,
  alternativasFaladas,
  PAUSAS,
  ritmo,
  falasCurtasDaResolucao,
  falasDaResolucao,
  primeiraFrase,
  formulaParaFala,
  paraFala,
  porExtenso,
  romano,
  pausaNaVelocidade,
  taxaDaVoz,
  velocidadeGuardada,
  VELOCIDADES_DA_VOZ
} from '../src/falar'

describe('porExtenso (conferido com num2words em 3.015 números)', () => {
  it.each([
    [0, 'zero'],
    [100, 'cem'],
    [101, 'cento e um'],
    [1000, 'mil'],
    [1200, 'mil e duzentos'],
    [1234, 'mil duzentos e trinta e quatro'],
    [4552, 'quatro mil quinhentos e cinquenta e dois'],
    [1001234, 'um milhão e mil duzentos e trinta e quatro'],
    [1200300, 'um milhão duzentos mil e trezentos'],
    [2000500, 'dois milhões e quinhentos']
  ])('%i', (n, texto) => expect(porExtenso(n)).toBe(texto))
})

describe('paraFala', () => {
  it('dinheiro, datas e porcentagem', () => {
    expect(paraFala('R$ 4.552,43')).toBe(
      'quatro mil quinhentos e cinquenta e dois reais e quarenta e três centavos'
    )
    expect(paraFala('R$ 1,00; R$ 0,50; R$ 1.000.000,00')).toBe(
      'um real; cinquenta centavos; um milhão de reais'
    )
    expect(paraFala('R$ 2 mil e R$ 1,5 milhão')).toBe(
      'dois mil reais e um vírgula cinco milhão de reais'
    )
    expect(paraFala('em 24/01/2027')).toBe(
      'em vinte e quatro de janeiro de dois mil e vinte e sete'
    )
    expect(paraFala('12,5% e 0,05 e 5%')).toBe(
      'doze vírgula cinco por cento e zero vírgula zero cinco e cinco por cento'
    )
  })

  it('lei, artigo (ordinal até o nono), parágrafo e inciso', () => {
    expect(paraFala('art. 3º da Lei nº 9.613/1998')).toBe(
      'artigo terceiro da Lei número nove mil seiscentos e treze, de mil novecentos e noventa e oito'
    )
    expect(paraFala('art. 10 e § 2º, inc. XXXV; § único')).toBe(
      'artigo dez e parágrafo segundo, inciso trinta e cinco; parágrafo único'
    )
    expect(paraFala('no 2º trimestre, a 1ª parcela')).toBe(
      'no segundo trimestre, a primeira parcela'
    )
  })

  it('CAIXA ALTA de comando vira minúscula; sigla continua sigla', () => {
    expect(paraFala('Assinale a INCORRETA, NÃO a EXCETO.')).toBe(
      'Assinale a incorreta, não a exceto.'
    )
    expect(paraFala('SELIC, IPCA, CMN, ANPD, BNDES, VIII')).toBe(
      'selic, IPCA, CMN, ANPD, BNDES, oito'
    )
  })

  it('tira a marcação do enunciado', () => {
    expect(paraFala('o <u>trecho</u> em **negrito**')).toBe('o trecho em negrito')
  })
})

describe('formulaParaFala', () => {
  it('juros compostos, fração, raiz e símbolos', () => {
    expect(formulaParaFala('M = C(1+i)^n')).toBe(
      'M igual a C abre parênteses um mais i fecha parênteses elevado a n'
    )
    expect(formulaParaFala('\\frac{1}{(1{,}05)^2}')).toBe(
      'um sobre abre parênteses um vírgula zero cinco fecha parênteses ao quadrado'
    )
    expect(formulaParaFala('\\sqrt{x} \\times 3 - 2')).toBe(
      'raiz quadrada de x vezes três menos dois'
    )
    expect(formulaParaFala('-x^3 \\leq 10')).toBe('menos x ao cubo menor ou igual a dez')
  })
  it('dentro do texto, entre cifrões', () => {
    expect(paraFala('Use $i_a \\approx 0{,}1$.')).toBe(
      'Use i a aproximadamente igual a zero vírgula um.'
    )
  })
})

describe('romano', () => {
  it('lê e recusa grafia errada', () => {
    expect([romano('IV'), romano('XXXV'), romano('XC'), romano('IIII'), romano('VX')]).toEqual([
      4,
      35,
      90,
      null,
      null
    ])
  })
})

describe('romanos na fala (a voz lê "I" e "IV" em inglês)', () => {
  it.each([
    [
      'I – Os bancos captam.\nII) O BC fiscaliza.',
      'Item um. Os bancos captam.\nItem dois. O BC fiscaliza.'
    ],
    ['I e III, apenas.', 'um e três, apenas.'],
    ['Considere as afirmativas I, II e III.', 'Considere as afirmativas um, dois e três.'],
    ['As afirmações I e IV estão corretas.', 'As afirmações um e quatro estão corretas.'],
    ['Somente a afirmativa I está correta.', 'Somente a afirmativa um está correta.'],
    ['Item IV: ok', 'Item quatro: ok'],
    ['art. 37, I, da CF', 'artigo trinta e sete, inciso um, da CF'],
    ['art. 5º, XXXV', 'artigo quinto, inciso trinta e cinco'],
    ['século XXI', 'século vinte e um']
  ])('%s', (texto, fala) => {
    expect(paraFala(texto)).toBe(fala)
  })
  it('verdadeiro e falso continuam letras', () => {
    expect([
      paraFala('V – F – V – F'),
      paraFala('V –  F – V – F'),
      paraFala('V, V, F e F'),
      paraFala('V e V')
    ]).toEqual(['V – F – V – F', 'V – F – V – F', 'V, V, F e F', 'V e V'])
  })
  it('itens com travessão: as alternativas falam os números', () => {
    const q = {
      enunciado:
        'Considere:\nI – A taxa é mensal.\nII – A taxa é anual.\nEstá correto o que se afirma em',
      alternativas: [
        { letra: 'A', texto: 'I, apenas.' },
        { letra: 'B', texto: 'I e II.' }
      ],
      gabarito: 'B',
      resolucao: 'As afirmativas I e II estão certas.'
    }
    expect(falasDaQuestao(q).slice(-2)).toEqual([
      'Alternativa A. um, apenas.',
      'Alternativa B. um e dois.'
    ])
    expect(falasDaResolucao(q)[1]).toBe('As afirmativas um e dois estão certas.')
  })
})

describe('falas da questão', () => {
  const q = {
    enunciado:
      'Leia o texto:\n\nO banco cobra 2% ao mês.\n\nSobre o texto, considere:\nI. A taxa é mensal.\nII. A taxa NÃO é anual.\nEstá correto o que se afirma em',
    alternativas: [
      { letra: 'A', texto: 'I, apenas.' },
      { letra: 'B', texto: 'I e II.' }
    ],
    gabarito: 'B',
    resolucao: 'A taxa de 2% é mensal.',
    comentarios: { A: 'O item II também está certo.' },
    conceito: 'Taxa mensal e anual.'
  }
  it('apoio, comando, itens e alternativas com os números dos itens', () => {
    expect(falasDaQuestao(q)).toEqual([
      'Texto de apoio. O banco cobra dois por cento ao mês.',
      'Sobre o texto, considere:',
      'Item um. A taxa é mensal.',
      'Item dois. A taxa não é anual.',
      'Está correto o que se afirma em',
      'Alternativa A. um, apenas.',
      'Alternativa B. um e dois.'
    ])
  })
  it('resolução com o engano de quem errou', () => {
    expect(falasDaResolucao(q, 'A')).toEqual([
      'Errou. Resposta certa: letra Bê. um e dois.',
      'A taxa de dois por cento é mensal.',
      'Você marcou Á. O item dois também está certo.',
      'Taxa mensal e anual.'
    ])
  })
  it('resolução começa pelo resultado', () => {
    expect(falasDaResolucao(q, 'B')[0]).toBe('Acertou!')
    expect(falasDaResolucao(q, null)[0]).toBe('Resposta certa: letra Bê. um e dois.')
  })
  it('respondendo falando: resultado e a primeira frase; a dica só quando pedida', () => {
    expect(falasCurtasDaResolucao(q, 'B')).toEqual([
      'Acertou!',
      'A taxa de dois por cento é mensal.'
    ])
    expect(falasCurtasDaResolucao(q, 'A', true).at(-1)).toMatch(/explicar/)
    // a dica não diz comandos que a pessoa usaria logo depois (viraria eco)
    expect(falasCurtasDaResolucao(q, 'A', true).at(-1)).not.toMatch(/próxima|repetir/)
  })

  const ce = {
    enunciado: 'O Copom define a meta da taxa Selic.',
    alternativas: [
      { letra: 'C', texto: 'Certo' },
      { letra: 'E', texto: 'Errado' }
    ],
    gabarito: 'C',
    resolucao: 'O Copom define a meta. Ela vale até a reunião seguinte.'
  }
  it('certo ou errado: pergunta uma vez, sem "Alternativa C. Certo."', () => {
    expect(falasDaQuestao(ce)).toEqual(['O Copom define a meta da taxa Selic.', 'Certo ou errado?'])
    expect(alternativasFaladas(ce)).toBe(0)
    expect(alternativasFaladas(q)).toBe(2)
  })
  it('certo ou errado: o resultado diz se a afirmação está certa', () => {
    expect(falasCurtasDaResolucao(ce, 'C')[0]).toBe('Acertou!')
    expect(falasCurtasDaResolucao(ce, 'E')[0]).toBe('Errou. A afirmação está certa.')
    expect(falasCurtasDaResolucao({ ...ce, gabarito: 'E' }, 'C')[0]).toBe(
      'Errou. A afirmação está errada.'
    )
  })

  it('voltou a uma conferida: o número, o que marcou e o resultado', () => {
    expect(falasAoVoltar(q, 'A', 3)).toEqual([
      'Questão 3.',
      'Você marcou letra Á. Errou. Resposta certa: letra Bê. um e dois.'
    ])
    expect(falasAoVoltar(q, 'B', 1)[1]).toBe('Você marcou letra Bê. Acertou!')
    expect(falasAoVoltar(ce, 'E', 2)[1]).toBe('Você marcou errado. Errou. A afirmação está certa.')
    expect(marcaDita(q, 'C')).toBe('Você marcou letra Cê.')
  })

  it('no fim: só as erradas, com o que marcou, a certa e a explicação', () => {
    const r = falasDasErradas([q, q, ce, ce], ['B', 'A', 'E', null])
    expect(r.inicios).toEqual([0, 4])
    expect(r.falas).toEqual([
      'Questão 2. Sobre o texto, considere:',
      'Você marcou letra Á. Resposta certa: letra Bê. um e dois.',
      'A taxa de dois por cento é mensal.',
      'O item dois também está certo.',
      'Questão 3. O Copom define a meta da taxa Selic.',
      'Você marcou errado. A afirmação está certa.',
      'O Copom define a meta. Ela vale até a reunião seguinte.'
    ])
    // em branco só conta no simulado
    expect(falasDasErradas([ce], [null], true).falas[1]).toBe(
      'Ficou em branco. A afirmação está certa.'
    )
    expect(falasDasErradas([q], ['B']).falas).toEqual([])
  })
})

describe('primeira frase', () => {
  it('corta no primeiro ponto final', () => {
    expect(
      primeiraFrase(
        'O Copom define a meta da taxa Selic em reuniões periódicas do colegiado. Ela serve de referência. Outra coisa.'
      )
    ).toBe('O Copom define a meta da taxa Selic em reuniões periódicas do colegiado.')
  })
  it('primeira curta: leva a segunda junto', () => {
    expect(primeiraFrase('Correta a B. O resto está errado. Fim.')).toBe(
      'Correta a B. O resto está errado.'
    )
  })
  it('abreviação não corta a frase', () => {
    expect(
      primeiraFrase('Conforme o art. Quinto da lei, o prazo é de trinta dias corridos. Depois.')
    ).toBe('Conforme o art. Quinto da lei, o prazo é de trinta dias corridos.')
  })
  it('texto sem ponto volta inteiro', () => {
    expect(primeiraFrase('sem ponto')).toBe('sem ponto')
  })
})

describe('ritmo da leitura', () => {
  const falas = [
    'Sobre o texto, considere:',
    'Está correto o que se afirma em',
    'Alternativa A. um, apenas.',
    'Alternativa B. um e dois.'
  ]
  it('pausa longa antes das alternativas, média entre elas, curta no enunciado', () => {
    const r = ritmo(falas)
    expect(r[0]).toEqual([{ texto: 'Sobre o texto, considere:', pausaDepois: PAUSAS.dentro }])
    expect(r[1].at(-1)!.pausaDepois).toBe(PAUSAS.antesDasAlternativas)
    expect(r[2].at(-1)!.pausaDepois).toBe(PAUSAS.entreAlternativas)
    expect(r[3].at(-1)!.pausaDepois).toBe(PAUSAS.dentro)
  })
  it('a letra sai sozinha, num tom acima, antes do texto', () => {
    expect(ritmo(falas)[2]).toEqual([
      { texto: 'Á.', pausaDepois: PAUSAS.depoisDaLetra, tom: 1.12 },
      { texto: 'um, apenas.', pausaDepois: PAUSAS.entreAlternativas }
    ])
  })
  it('uma fala por fala: a tela continua contando igual', () => {
    expect(ritmo(falas)).toHaveLength(falas.length)
    expect(ritmo([])).toEqual([])
  })
  it('a resolução não vira letra solta', () => {
    expect(ritmo(['Errou. Resposta certa: Bê.', 'Porque sim.']).map((t) => t.length)).toEqual([
      1, 1
    ])
  })
})

describe('contas escritas sem fórmula', () => {
  it('lê potência, divisão, vezes, igual, mais e menos', () => {
    expect(paraFala('(Use (1 + 0,1)^2 = 1,21.)')).toBe(
      '(Use (um mais zero vírgula um) elevado a dois igual a um vírgula vinte e um.)'
    )
    expect(paraFala('24.000 ÷ 12 = R$ 2.000,00.')).toBe(
      'vinte e quatro mil dividido por doze igual a dois mil reais.'
    )
    expect(paraFala('2 × 2.000 − 500 ✔')).toBe('dois vezes dois mil menos quinhentos')
  })

  it('não mexe em hífen de palavra nem em faixa', () => {
    expect(paraFala('pós-fixado')).toBe('pós-fixado')
  })
})

describe('símbolos do banco de questões', () => {
  it('potências, raiz e comparações', () => {
    expect(paraFala('11² = 121')).toBe('onze ao quadrado igual a cento e vinte e um')
    expect(paraFala('7²⁰²⁶')).toBe('sete elevado a dois mil e vinte e seis')
    expect(paraFala('√9 = 3')).toBe('raiz de nove igual a três')
    expect(paraFala('(≈ 2,24)')).toBe('(aproximadamente dois vírgula vinte e quatro)')
    expect(paraFala('n − 1 = 3')).toBe('n menos um igual a três')
    expect(paraFala('média ± 2 desvios')).toBe('média mais ou menos dois desvios')
    expect(paraFala('o resultado é ≤ os números')).toBe('o resultado é menor ou igual a os números')
  })

  it('probabilidade e lógica', () => {
    expect(paraFala('P(A ∪ B) = P(A) + P(B) − P(A ∩ B)')).toBe(
      'P(A união B) igual a P(A) mais P(B) menos P(A interseção B)'
    )
    expect(paraFala('P(A | B)')).toBe('P(A dado B)')
    expect(paraFala('~(p ∧ q) ≡ ~p ∨ ~q')).toBe('não (p e q) equivale a não p ou não q')
    expect(paraFala('p → q, ~q ⊢ ~p')).toBe('p implica q, não q, logo, não p')
    expect(paraFala('p ↔ q')).toBe('p se e somente se q')
  })

  it('horas, graus, frações e índices', () => {
    expect(paraFala('às 8h00 e às 8h50')).toBe('às oito horas e às oito e cinquenta')
    expect(paraFala('gira 180°')).toBe('gira cento e oitenta graus')
    expect(paraFala('(1/2)³ = 1/8')).toBe('(um sobre dois) ao cubo igual a um sobre oito')
    expect(paraFala('(1 − d₁)(1 − d₂)')).toBe('(um menos d um)(um menos d dois)')
    expect(paraFala('p% de um valor')).toBe('p por cento de um valor')
  })
})

describe('sinais e horas cheias', () => {
  it('lê negativos, módulo e horas sem minutos', () => {
    expect(paraFala('Desvios: −2, 0, +2.')).toBe('Desvios: menos dois, zero, mais dois.')
    expect(paraFala('o desvio por |k|')).toBe('o desvio por módulo de k')
    expect(paraFala('das 6h às 22h')).toBe('das seis horas às vinte e duas horas')
    expect(paraFala('Variação % = 3')).toBe('Variação por cento igual a três')
    expect(paraFala('pós-fixado e 10-12')).toBe('pós-fixado e dez-doze')
  })
})

describe('velocidade da voz', () => {
  it('1× é a taxa 0,9 e as outras na mesma proporção', () => {
    expect(VELOCIDADES_DA_VOZ.map(taxaDaVoz)).toEqual([0.675, 0.9, 1.125, 1.35, 1.575])
  })
  it('as pausas acompanham a velocidade', () => {
    expect([
      pausaNaVelocidade(700, 1),
      pausaNaVelocidade(700, 1.75),
      pausaNaVelocidade(600, 0.75)
    ]).toEqual([700, 400, 800])
  })
  it('a velocidade guardada antes vai para a opção mais próxima', () => {
    expect(['0.9', '1', '1.15', '1.3', '0.75'].map((a) => velocidadeGuardada(null, a))).toEqual([
      1, 1, 1.25, 1.5, 0.75
    ])
    expect([
      velocidadeGuardada('1.5', '0.9'),
      velocidadeGuardada(null, null),
      velocidadeGuardada('7', 'x')
    ]).toEqual([1.5, 1, 1])
  })
})
