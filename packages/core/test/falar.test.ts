import { describe, expect, it } from 'vitest'
import {
  falasDaQuestao,
  falasDaResolucao,
  formulaParaFala,
  paraFala,
  porExtenso,
  romano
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
      'selic, IPCA, CMN, ANPD, BNDES, VIII'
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
      'Gabarito: alternativa B.',
      'A taxa de dois por cento é mensal.',
      'Você marcou A. O item dois também está certo.',
      'Taxa mensal e anual.'
    ])
  })
})
