import { itemDoAssunto } from '../src/gerarComIa'
import { describe, expect, it } from 'vitest'
import { carregarBanco, juntarBanco, maisNovasPrimeiro, type QuestaoDoBanco } from '../src/banco'
import type { Resposta } from '../src/proximoPasso'
import {
  andamentoDoSet,
  assuntosDe,
  filtrarQuestoes,
  quaisErrou,
  quaisFaltam,
  quandoChegou,
  comParte,
  andamentoDaParte,
  proximasDaParte,
  parteDe,
  semParte,
  setsDoBanco,
  sortearDasPartes,
  type SetDeQuestoes
} from '../src/sets'

const q = (id: string, extra: Partial<QuestaoDoBanco> = {}): QuestaoDoBanco => ({
  id,
  materia: 'Conhecimentos Bancários',
  enunciado: `Enunciado ${id}`,
  alternativas: ['A', 'B', 'C', 'D', 'E'].map((letra) => ({ letra, texto: letra })),
  gabarito: 'A',
  resolucao: 'porque sim',
  ...extra
})
const r = (questaoId: string, certa: boolean, quando = '2026-12-18T10:00:00Z'): Resposta => ({
  questaoId,
  materia: 'Conhecimentos Bancários',
  topico: null,
  certa,
  quando
})

describe('carregarBanco e juntarBanco', () => {
  it('cada arquivo da caixa leva título e data, e a repetida conta nos dois sets', async () => {
    const arquivos: Record<string, unknown> = {
      'caixa.json': {
        itens: [
          { tipo: 'simulado', arquivo: 'treino.json', titulo: 'Treino de SFN', data: '2026-11-20' },
          {
            tipo: 'simulado',
            arquivo: 'prova.json',
            titulo: 'Simulado: Prova 1',
            data: '2026-11-26'
          },
          { tipo: 'cartoes', arquivo: 'cartoes.json', titulo: 'Cartões', data: '2026-11-26' }
        ]
      },
      'treino.json': {
        materia: 'Conhecimentos Bancários',
        questoes: [
          {
            enunciado: 'Quem regula o SFN?',
            alternativas: { A: '1', B: '2', C: '3', D: '4', E: '5' },
            gabarito: 'B'
          }
        ]
      },
      'prova.json': {
        materia: 'Conhecimentos Bancários',
        questoes: [
          {
            enunciado: 'Quem regula o SFN?',
            alternativas: { A: '1', B: '2', C: '3', D: '4', E: '5' },
            gabarito: 'B'
          },
          {
            enunciado: 'O que é o FGC?',
            alternativas: { A: '1', B: '2', C: '3', D: '4', E: '5' },
            gabarito: 'C'
          }
        ]
      }
    }
    const banco = await carregarBanco('x/', async (url) => arquivos[url.slice(2)])
    expect(banco).toHaveLength(2)
    expect(banco[0].chegouEm).toBe('2026-11-20')
    expect(banco[0].lotes?.map((l) => l.a)).toEqual(['treino', 'prova'])
    const sets = setsDoBanco(banco, () => false)
    expect(sets.map((s) => [s.id, s.titulo, s.ids.length])).toEqual([
      ['cx:prova', 'Prova 1', 2],
      ['cx:treino', 'Treino de SFN', 1]
    ])
  })

  it('juntar sem lotes continua como antes', () => {
    expect(juntarBanco([[q('a')], [q('b', { enunciado: 'Enunciado a' })]])).toHaveLength(1)
  })
})

describe('setsDoBanco', () => {
  it('as da sua IA viram um set por envio (mesmo instante), as mais novas primeiro', () => {
    const banco = [
      q('1', { chegouEm: '2026-12-18T16:51:00Z', topico: 'SFN' }),
      q('2', { chegouEm: '2026-12-18T16:51:00Z', topico: 'SFN' }),
      q('3', { chegouEm: '2026-12-12T09:00:00Z', materia: 'Português', topico: 'Crase' }),
      // de outra pessoa (não é sua): fica fora dos sets
      q('4', { chegouEm: '2026-12-17T09:00:00Z' }),
      q('5', { lotes: [{ a: 'prova', t: 'Prova', d: '2026-12-15' }], chegouEm: '2026-12-15' })
    ]
    const sets = setsDoBanco(banco, (id) => id !== '4')
    expect(sets.map((s) => [s.id, s.titulo, s.origem, s.ids])).toEqual([
      ['ia:2026-12-18T16:51:00Z', 'Conhecimentos Bancários · SFN', 'ia', ['1', '2']],
      ['cx:prova', 'Prova', 'estudaai', ['5']],
      ['ia:2026-12-12T09:00:00Z', 'Português · Crase', 'ia', ['3']]
    ])
  })

  it('a privada da sua IA entra mesmo sem o registro local (aparelho novo)', () => {
    const banco = [
      q('1', { chegouEm: '2026-12-18T10:00:00Z', origem: 'ia_do_aluno', situacao: 'privada' }),
      q('2', { chegouEm: '2026-12-18T10:00:00Z', origem: 'ia_do_aluno', situacao: 'publica' })
    ]
    expect(setsDoBanco(banco, () => false).map((s) => s.ids)).toEqual([['1']])
  })

  it('a matéria fica null quando o set mistura', () => {
    const l = [{ a: 'p', t: 'P', d: '2026-12-01' }]
    const sets = setsDoBanco(
      [q('1', { lotes: l }), q('2', { lotes: l, materia: 'Vendas' })],
      () => false
    )
    expect(sets[0].materia).toBeNull()
  })
})

describe('andamento, faltam e errou', () => {
  const set = {
    id: 's',
    titulo: 's',
    origem: 'ia' as const,
    materia: null,
    assunto: null,
    chegouEm: null,
    ids: ['1', '2', '3', '4']
  }
  const ult = new Map([
    ['1', r('1', true)],
    ['2', r('2', false)]
  ])
  it('conta pela última resposta', () => {
    expect(andamentoDoSet(set, ult)).toEqual({ total: 4, feitas: 2, certas: 1, erradas: 1 })
    expect(quaisFaltam(set, ult)).toEqual(['3', '4'])
    expect(quaisErrou(set, ult)).toEqual(['2'])
  })
})

describe('filtrarQuestoes', () => {
  const agora = new Date('2026-12-18T18:00:00Z')
  const banco = [
    q('velha', { chegouEm: '2026-11-01', topico: 'SFN' }),
    q('nova', { chegouEm: '2026-12-18T16:00:00Z', topico: 'SFN' }),
    q('ontem', { chegouEm: '2026-12-17T10:00:00Z', topico: 'FGC' }),
    q('pt', { chegouEm: '2026-12-18T16:00:00Z', materia: 'Português', topico: 'Crase' }),
    q('errada', { chegouEm: '2026-11-01', topico: 'SFN' })
  ]
  const resp = [r('errada', false), r('ontem', true)]
  it('novas: nunca respondidas e recentes, a mais nova primeiro', () => {
    const f = { materia: 'Conhecimentos Bancários', assunto: null, situacao: 'novas' as const }
    expect(filtrarQuestoes(banco, resp, f, agora).map((x) => x.id)).toEqual(['nova'])
  })
  it('nunca vi inclui as velhas; errei e o assunto', () => {
    const base = { materia: 'Conhecimentos Bancários', assunto: null }
    expect(
      filtrarQuestoes(banco, resp, { ...base, situacao: 'nunca' }, agora).map((x) => x.id)
    ).toEqual(['nova', 'velha'])
    expect(
      filtrarQuestoes(banco, resp, { ...base, situacao: 'errei' }, agora).map((x) => x.id)
    ).toEqual(['errada'])
    expect(
      filtrarQuestoes(banco, resp, { ...base, assunto: 'SFN', situacao: 'todas' }, agora).map(
        (x) => x.id
      )
    ).toEqual(['nova', 'velha', 'errada'])
  })
  it('assuntos da matéria, do maior para o menor', () => {
    expect(assuntosDe(banco, 'Conhecimentos Bancários')).toEqual(['SFN', 'FGC'])
  })
})

describe('maisNovasPrimeiro e quandoChegou', () => {
  it('ordena pela chegada, sem data no fim', () => {
    const xs = [
      { id: 'a' },
      { id: 'b', chegouEm: '2026-12-01' },
      { id: 'c', chegouEm: '2026-12-18T10:00:00Z' }
    ]
    expect(maisNovasPrimeiro(xs).map((x) => x.id)).toEqual(['c', 'b', 'a'])
  })
  it('hoje, ontem e a data', () => {
    const agora = new Date(2026, 11, 18, 15, 0)
    expect(quandoChegou(new Date(2026, 11, 18, 9, 0).toISOString(), agora)).toBe('hoje')
    expect(quandoChegou('2026-12-17', agora)).toBe('ontem')
    expect(quandoChegou('2026-12-12', agora)).toBe('12/12')
    expect(quandoChegou(null, agora)).toBe('')
  })
})

describe('itemDoAssunto', () => {
  const itens = [
    'Juros simples e juros compostos: capitalização',
    'Descontos simples e compostos',
    'Medidas de tendência central: média, mediana e moda'
  ]
  it('acha o item pelas palavras em comum', () => {
    expect(itemDoAssunto(itens, 'Juros compostos')).toBe(0)
    expect(itemDoAssunto(itens, 'Média e mediana')).toBe(2)
  })
  it('-1 quando nenhum item fala do assunto', () => {
    expect(itemDoAssunto(itens, 'SFN')).toBe(-1)
    expect(itemDoAssunto(itens, null)).toBe(-1)
  })
})

describe('sets seus', () => {
  const set = (id: string, ids: string[]): SetDeQuestoes => ({
    id,
    titulo: id,
    origem: 'estudaai',
    materia: null,
    assunto: null,
    chegouEm: null,
    ids
  })
  const r = (id: string, certa: boolean): Resposta => ({
    questaoId: id,
    materia: 'M',
    topico: null,
    certa,
    quando: '2026-12-18T10:00:00Z'
  })

  it('põe um set inteiro; pôr de novo só atualiza as questões', () => {
    let p = comParte([], set('cx:soma', ['1', '2']))
    p = comParte(p, set('cx:sub', ['3']))
    p = comParte(p, set('cx:soma', ['1', '2', '5']))
    expect(p.map((x) => [x.set, x.ids])).toEqual([
      ['cx:soma', ['1', '2', '5']],
      ['cx:sub', ['3']]
    ])
    expect(semParte(p, 'cx:soma').map((x) => x.set)).toEqual(['cx:sub'])
  })

  it('sorteia: nunca vistas, depois erradas, depois certas; sem repetir', () => {
    const partes = [parteDe(set('a', ['1', '2', '3'])), parteDe(set('b', ['3', '4', '5']))]
    const ult = new Map([
      ['1', r('1', true)],
      ['2', r('2', false)]
    ])
    const todas = sortearDasPartes(partes, null, ult, () => 0.5)
    expect(todas).toHaveLength(5)
    expect(new Set(todas.slice(0, 3))).toEqual(new Set(['3', '4', '5']))
    expect(todas.slice(3)).toEqual(['2', '1'])
    expect(sortearDasPartes(partes, 2, ult)).toHaveLength(2)
  })

  it('uma parte: continua com as que faltam; feita inteira, volta com todas', () => {
    const p = parteDe(set('a', ['1', '2', '3']))
    expect(proximasDaParte(p, new Map([['1', r('1', true)]]))).toEqual(['2', '3'])
    const tudo = new Map(['1', '2', '3'].map((id) => [id, r(id, id !== '2')]))
    expect(proximasDaParte(p, tudo)).toEqual(['1', '2', '3'])
    expect(andamentoDaParte(p.ids, tudo)).toEqual({ feitas: 3, total: 3, pct: 67 })
    expect(andamentoDaParte(p.ids, new Map())).toEqual({ feitas: 0, total: 3, pct: null })
  })
})
