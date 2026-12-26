import { describe, expect, it } from 'vitest'
import type { QuestaoDoBanco } from '../src/banco'
import { FILA_VAZIA, contar, enfileirar, lerFila, lotes, type ItemDaFila } from '../src/fila'
import type { SetSeu } from '../src/sets'
import {
  MAX_NA_ATIVIDADE,
  doSetDaTurma,
  doSetNaFila,
  idNaSessao,
  juntarMinhas,
  montarEnvio,
  problemaDoEnvio,
  questoesDaAtividade,
  ultimasDoSet
} from '../src/setsNaTurma'

const q = (id: string, o: Partial<QuestaoDoBanco> = {}): QuestaoDoBanco => ({
  id,
  enunciado: `Enunciado ${id}`,
  alternativas: ['A', 'B', 'C', 'D', 'E'].map((letra) => ({ letra, texto: `${letra} de ${id}` })),
  gabarito: 'B',
  resolucao: 'porque sim',
  materia: 'Matemática',
  ...o
})
const muitas = (p: string, n: number): string[] => Array.from({ length: n }, (_, i) => `${p}${i}`)
const set = (partes: Record<string, string[]>): SetSeu => ({
  id: 'x',
  titulo: 'Frações',
  criadoEm: '2026-12-20T10:00:00Z',
  partes: Object.entries(partes).map(([titulo, ids]) => ({ set: `cx:${titulo}`, titulo, ids }))
})

describe('montarEnvio', () => {
  it('leva as questões uma vez cada, sem os dados de quem criou', () => {
    const banco = [
      q('1', {
        origem: 'ia_do_aluno',
        situacao: 'privada',
        respondidaPor: 3,
        enganos: { A: 'somou os denominadores' }
      }),
      q('2'),
      q('3')
    ]
    const e = montarEnvio(set({ Soma: ['1', '2'], Prova: ['2', '3'] }), banco)
    expect(e.partes.map((p) => p.ids)).toEqual([
      ['1', '2'],
      ['2', '3']
    ])
    expect(e.questoes.map((x) => x.id)).toEqual(['1', '2', '3'])
    expect(e.questoes[0]).not.toHaveProperty('origem')
    expect(e.questoes[0]).not.toHaveProperty('situacao')
    expect(e.questoes[0]).not.toHaveProperty('respondidaPor')
    expect(e.questoes[0]!.comentarios).toEqual({ A: 'somou os denominadores' })
  })

  it('a questão que saiu do banco fica de fora, e a parte vazia também', () => {
    const e = montarEnvio(set({ Soma: ['1', 'sumiu'], Velha: ['sumiu'] }), [q('1')])
    expect(e.partes).toEqual([{ set: 'cx:Soma', titulo: 'Soma', ids: ['1'] }])
    expect(problemaDoEnvio(e)).toBeNull()
  })

  it('certo ou errado também vai', () => {
    const ce = q('ce', {
      alternativas: [
        { letra: 'C', texto: 'Certo' },
        { letra: 'E', texto: 'Errado' }
      ],
      gabarito: 'E'
    })
    expect(montarEnvio(set({ CE: ['ce'] }), [ce]).questoes).toHaveLength(1)
  })

  it('vazio, muitas questões ou pesado demais: diz por quê', () => {
    expect(problemaDoEnvio(montarEnvio(set({}), []))).toMatch(/vazio/)
    const ids = muitas('q', 301)
    const banco = ids.map((id) => q(id))
    expect(problemaDoEnvio(montarEnvio(set({ A: ids }), banco))).toMatch(/301 questões/)
    const pesado = muitas('q', 150).map((id) => q(id, { resolucao: 'á'.repeat(6000) }))
    expect(problemaDoEnvio(montarEnvio(set({ A: muitas('q', 150) }), pesado))).toMatch(/grande/)
  })
})

describe('questoesDaAtividade', () => {
  const ids = { Soma: muitas('s', 30), Div: muitas('d', 30), Sub: muitas('b', 30) }
  const banco = Object.values(ids)
    .flat()
    .map((id) => q(id))
  const e = montarEnvio(set(ids), banco)

  it('divide por igual entre as partes e tira o id', () => {
    const qs = questoesDaAtividade(e, 10)
    expect(qs).toHaveLength(10)
    const de = (p: string): number =>
      qs.filter((x) => x.enunciado.startsWith(`Enunciado ${p}`)).length
    expect([de('s'), de('d'), de('b')].sort()).toEqual([3, 3, 4])
    expect(qs[0]).not.toHaveProperty('id')
  })

  it('todas vai até o limite da atividade, sem repetir', () => {
    const qs = questoesDaAtividade(e, null)
    expect(qs).toHaveLength(MAX_NA_ATIVIDADE)
    expect(new Set(qs.map((x) => x.enunciado)).size).toBe(MAX_NA_ATIVIDADE)
  })

  it('a mesma questão em duas partes entra uma vez; pede mais do que há, vai o que há', () => {
    const r = montarEnvio(set({ A: ['1', '2'], B: ['1', '2'] }), [q('1'), q('2')])
    expect(questoesDaAtividade(r, 20)).toHaveLength(2)
  })

  it('não passa do peso que o banco aceita', () => {
    const pesadas = ids.Soma.map((id) => q(id, { resolucao: 'x'.repeat(40_000) }))
    const qs = questoesDaAtividade(montarEnvio(set({ Soma: ids.Soma }), pesadas), null)
    expect(qs.length).toBeGreaterThan(5)
    expect(JSON.stringify(qs).length).toBeLessThan(600_000)
  })
})

describe('as respostas do aluno', () => {
  it('de cada questão fica a mais nova, mesmo com a hora em outro formato', () => {
    const nuvem = [{ q: '1', certa: false, em: '2026-12-26T10:00:00.5+00:00' }]
    const aqui = [
      { q: '1', certa: true, em: '2026-12-26T10:00:01.000Z' },
      { q: '2', certa: false, em: '2026-12-26T09:00:00.000Z' }
    ]
    const m = ultimasDoSet(juntarMinhas(nuvem, aqui))
    expect(m.get('1')?.certa).toBe(true)
    expect(m.get('2')?.certa).toBe(false)
    expect(juntarMinhas(aqui, nuvem).find((x) => x.q === '1')?.certa).toBe(true)
  })

  it('o id da sessão leva de volta ao set e à questão (mesmo com # no id)', () => {
    const id = idNaSessao('uuid-1', 'arquivo#3')
    expect(id.startsWith('treino-')).toBe(true)
    expect(doSetDaTurma(id)).toEqual({ set: 'uuid-1', questao: 'arquivo#3' })
    expect(doSetDaTurma('treino-abc#1')).toBeNull()
    expect(doSetDaTurma('arquivo#3')).toBeNull()
  })

  it('na fila: a última resposta de cada questão, sem dizer se acertou', () => {
    const item = (letra: string, certa: boolean, em: string): ItemDaFila => ({
      tipo: 'do_set',
      set_id: 's1',
      questao_id: 'q1',
      letra,
      certa,
      respondida_em: em
    })
    let f = enfileirar(FILA_VAZIA, item('A', false, '2026-12-26T10:00:00Z'))
    f = enfileirar(f, item('B', true, '2026-12-26T10:05:00Z'))
    expect(lotes(f)).toEqual([
      expect.objectContaining({
        tabela: 'respostas_do_set',
        conflito: 'set_id,user_id,questao_id',
        ignorar: false,
        linhas: [
          { set_id: 's1', questao_id: 'q1', letra: 'B', respondida_em: '2026-12-26T10:05:00Z' }
        ]
      })
    ])
    expect(contar(f).respostas).toBe(1)
    expect(doSetNaFila(lerFila(JSON.stringify(f)), 's1')).toEqual([
      { q: 'q1', certa: true, em: '2026-12-26T10:05:00Z' }
    ])
    expect(doSetNaFila(f, 'outro')).toEqual([])
  })
})
