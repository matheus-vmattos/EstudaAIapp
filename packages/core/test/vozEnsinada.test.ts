import { describe, expect, it } from 'vitest'
import { chavesDaConta } from '../src/aparelho'
import { comandoNoParcial, entenderComando } from '../src/comandoDeVoz'
import {
  aprender,
  avaliarAmostra,
  confundiuCom,
  lerAmostras,
  resumoDaVoz,
  vezesNaFala,
  type AmostrasDaVoz
} from '../src/vozEnsinada'

const ctx = { letras: ['A', 'B', 'C', 'D', 'E'] }
const com = (a: AmostrasDaVoz) => ({ ...ctx, ensinada: aprender(a) })

describe('avaliar o que o celular escreveu', () => {
  it('o que o app já entende é certo', () => {
    for (const f of ['letra b', 'bê', 'a letra b', 'alternativa b'])
      expect(avaliarAmostra('B', [f])).toBe('certo')
    expect(avaliarAmostra('proxima', ['próxima'])).toBe('certo')
  })
  it('o som desconhecido e curto se aprende', () => {
    expect(avaliarAmostra('B', ['lebre'])).toBe('aprendeu')
    // "letra p" perguntaria "B ou D?": ensinada, vale a que a pessoa disse
    expect(avaliarAmostra('B', ['letra p'])).toBe('aprendeu')
    expect(avaliarAmostra('repetir', ['reptil'])).toBe('aprendeu')
  })
  it('conversa, palavra comum, começo de fala e outro comando não', () => {
    for (const f of ['', 'sim', 'não', 'bom dia', 'letra', 'não é a letra b', 'repetir'])
      expect(avaliarAmostra('B', [f])).toBe('nao')
    expect(avaliarAmostra('B', ['hoje vai chover muito'])).toBe('nao')
    expect(avaliarAmostra('repetir', ['letra b'])).toBe('nao')
  })
  it('saiu como outra letra: dúvida, e diz qual', () => {
    expect(avaliarAmostra('D', ['letra b'])).toBe('duvida')
    expect(confundiuCom('D', ['letra b'])).toBe('B')
    expect(avaliarAmostra('B', ['letra b', 'letra d'])).toBe('duvida')
    expect(confundiuCom('B', ['letra b', 'letra d'])).toBe('D')
  })
})

describe('ensinar', () => {
  it('"lebre" passa a ser o B; sem ensinar, não é nada', () => {
    expect(entenderComando(['lebre'], ctx)).toBeNull()
    expect(entenderComando(['Lebre'], com({ B: [['lebre']] }))).toEqual({
      tipo: 'letra',
      letra: 'B',
      ouvido: 'lebre'
    })
  })
  it('vale antes do palpite das outras transcrições', () => {
    expect(entenderComando(['lebre', 'letra d'], com({ B: [['lebre', 'letra d']] }))).toMatchObject(
      {
        letra: 'B'
      }
    )
  })
  it('a mesma frase para B e D: pergunta', () => {
    const e = com({ B: [['lebre']], D: [['lebre']] })
    expect(entenderComando(['lebre'], e)).toEqual({
      tipo: 'duvida',
      letras: ['B', 'D'],
      ouvido: 'lebre'
    })
    // "letra b" dita como D: a B continua podendo ser
    expect(entenderComando(['letra b'], com({ D: [['letra b']] }))).toMatchObject({
      tipo: 'duvida',
      letras: ['B', 'D']
    })
  })
  it('três letras, ou letra e comando: não aprende', () => {
    for (const a of [
      { B: [['lebre']], D: [['lebre']], E: [['lebre']] },
      { B: [['lebre']], repetir: [['lebre']] }
    ] as AmostrasDaVoz[])
      expect(entenderComando(['lebre'], com(a))).toBeNull()
  })
  it('nunca troca o sentido de um comando', () => {
    const e = com({ B: [['repetir'], ['letra c', 'letra c']], repetir: [['letra a']] })
    expect(entenderComando(['repetir'], e)).toEqual({ tipo: 'repetir' })
    expect(entenderComando(['letra a'], e)).toEqual({ tipo: 'letra', letra: 'A' })
  })
  it('só a frase inteira: dentro de conversa não marca', () => {
    const e = com({ B: [['lebre']] })
    for (const f of ['a lebre correu', 'vi uma lebre']) expect(entenderComando([f], e)).toBeNull()
  })
  it('nomes herdados de objeto não viram comando', () => {
    for (const f of ['constructor', 'tostring', 'valueof'])
      expect(entenderComando([f], com({ B: [['lebre']] }))).toBeNull()
  })
  it('letra que a questão não tem, ou certo e errado: não marca', () => {
    const e = aprender({ E: [['lebre']], B: [['nevasca']] })
    expect(entenderComando(['lebre'], { letras: ['A', 'B', 'C', 'D'], ensinada: e })).toBeNull()
    expect(entenderComando(['nevasca'], { letras: ['C', 'E'], ensinada: e })).toBeNull()
    expect(entenderComando(['lebre'], { letras: ['C', 'E'], ensinada: e })).toBeNull()
  })
  it('comando ensinado vale, também no Resultado (sem letras)', () => {
    const e = aprender({ repetir: [['reptil']] })
    expect(entenderComando(['reptil'], { letras: [], ensinada: e })).toEqual({ tipo: 'repetir' })
  })
})

describe('eco da voz do app', () => {
  it('o som que serve para duas letras, logo depois de a voz dizer uma delas, é eco', () => {
    const e = aprender({ B: [['lebre']], D: [['lebre']] })
    for (const eco of [
      { letrasLidas: ['B'], lendoAgora: 'Bê.' },
      { letrasLidas: ['D'], lendoAgora: 'Dê.' },
      { lendoAgora: 'Resposta certa: letra Bê.' }
    ]) {
      expect(entenderComando(['lebre'], { ...ctx, ensinada: e, ...eco })).toBeNull()
      expect(comandoNoParcial(['lebre'], { ...ctx, ensinada: e, ...eco })).toBeNull()
    }
    // a voz disse outra letra, ou nada: é a pessoa, e pergunta
    for (const c of [{}, { letrasLidas: ['A'], lendoAgora: 'Á.' }])
      expect(entenderComando(['lebre'], { ...ctx, ensinada: e, ...c })?.tipo).toBe('duvida')
    // "letra b" inteiro a voz não diz ao ler a alternativa: é a pessoa
    const l = aprender({ B: [['letra b']], D: [['letra b']] })
    expect(
      entenderComando(['letra b'], { ...ctx, ensinada: l, letrasLidas: ['B'], lendoAgora: 'Bê.' })
        ?.tipo
    ).toBe('duvida')
  })

  const e = aprender({ B: [['lebre']], D: [['letra b']] })
  it('o texto que ela lê, a letra que ela disse e "letra Bê" não marcam', () => {
    expect(
      entenderComando(['lebre'], { ...ctx, ensinada: e, lendoAgora: 'a lebre corre' })
    ).toBeNull()
    expect(entenderComando(['lebre'], { ...ctx, ensinada: e, letrasLidas: ['B'] })).toBeNull()
    expect(
      entenderComando(['lebre'], { ...ctx, ensinada: e, lendoAgora: 'Resposta certa: letra Bê.' })
    ).toBeNull()
  })
  it('lendo outra coisa, a pessoa pode responder por cima', () => {
    expect(
      entenderComando(['lebre'], { ...ctx, ensinada: e, lendoAgora: 'O Copom define a Selic' })
    ).toMatchObject({ letra: 'B' })
  })
})

describe('a pergunta "B ou D?"', () => {
  const duvida = ['B', 'D'] as const
  it('"primeira" e "segunda" respondem; sem pergunta, não são nada', () => {
    expect(entenderComando(['primeira'], { ...ctx, duvida })).toEqual({ tipo: 'letra', letra: 'B' })
    expect(entenderComando(['a segunda'], { ...ctx, duvida })).toEqual({
      tipo: 'letra',
      letra: 'D'
    })
    expect(entenderComando(['primeira'], ctx)).toBeNull()
  })
  it('com ela aberta, a letra vale o que o celular entendeu (não pergunta sem fim)', () => {
    const e = aprender({ D: [['letra b']] })
    expect(entenderComando(['letra b'], { ...ctx, ensinada: e, duvida })).toEqual({
      tipo: 'letra',
      letra: 'B'
    })
  })
  it('a própria pergunta da voz não responde', () => {
    const lendoAgora = 'Diga primeira, para Bê, ou segunda, para Dê.'
    expect(
      entenderComando([lendoAgora], { ...ctx, duvida, lendoAgora, letrasLidas: ['B', 'D'] })
    ).toBeNull()
  })
})

describe('no parcial', () => {
  it('o som ensinado espera o parcial parar', () => {
    expect(comandoNoParcial(['lebre'], com({ B: [['lebre']] }))).toEqual({
      comando: { tipo: 'letra', letra: 'B', ouvido: 'lebre' },
      esperar: true
    })
    // a dúvida ensinada também: "lebre" pode ser o começo de uma conversa
    expect(comandoNoParcial(['lebre'], com({ B: [['lebre']], D: [['lebre']] }))).toMatchObject({
      comando: { tipo: 'duvida' },
      esperar: true
    })
    expect(comandoNoParcial(['letra c'], com({ B: [['lebre']] }))).toEqual({
      comando: { tipo: 'letra', letra: 'C' },
      esperar: false
    })
  })
  it('"primeira" espera: pode ser a voz do app começando a pergunta', () => {
    expect(comandoNoParcial(['primeira'], { ...ctx, duvida: ['B', 'D'] })?.esperar).toBe(true)
  })
})

describe('juntas, resumo e guardar', () => {
  it('três vezes numa fala só', () => {
    expect(vezesNaFala(['letra b letra b letra b'])).toEqual({ frases: ['letra b'], vezes: 3 })
    expect(vezesNaFala(['Lebre lebre'])).toEqual({ frases: ['lebre'], vezes: 2 })
    expect(vezesNaFala(['letra b', 'letra d'])).toEqual({
      frases: ['letra b', 'letra d'],
      vezes: 1
    })
  })
  it('conta o que já entendia, o que aprendeu e o que ficou parecido', () => {
    const r = resumoDaVoz({
      B: [['letra b'], ['lebre'], ['bê']],
      D: [['letra d'], ['letra d'], ['letra t']],
      repetir: [['repetir'], ['repetir']]
    })
    expect(r.map((x) => [x.alvo, x.certas, x.aprendidas, x.confusas])).toEqual([
      ['B', 2, ['lebre'], 0],
      ['D', 2, ['letra t'], 0],
      ['repetir', 2, [], 0]
    ])
    const c = resumoDaVoz({ B: [['letra b']], D: [['letra b'], ['letra d']] })
    expect(c[0]).toMatchObject({ alvo: 'B', confusas: 1, comQuem: ['D'] })
    expect(c[1]).toMatchObject({ alvo: 'D', certas: 1, confusas: 1, comQuem: ['B'] })
  })
  it('o guardado estragado não derruba nada', () => {
    expect(lerAmostras(null)).toEqual({})
    expect(lerAmostras('{')).toEqual({})
    expect(lerAmostras('{"B":[["lebre"],[],[1],"x"],"Z":[["a"]],"D":3}')).toEqual({
      B: [['lebre']]
    })
  })
  it('sair da conta guarda; apagar a conta apaga só a dela', () => {
    const k = ['voz-ensinada:eu', 'voz-ensinada:outra']
    expect(chavesDaConta(k)).toEqual([])
    expect(chavesDaConta(k, { contaApagada: 'eu' })).toEqual(['voz-ensinada:eu'])
  })
})
