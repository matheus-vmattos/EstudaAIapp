import { describe, expect, it } from 'vitest'
import type { QuestaoDoBanco } from '../src/banco'
import { CATALOGO } from '../src/catalogo'
import {
  evolucaoPorMateria,
  lacunas,
  notaPorSemana,
  quantoFalta,
  semanaEmNumeros,
  valorDaQuestao
} from '../src/evolucao'
import type { Resposta } from '../src/proximoPasso'

const edital = CATALOGO.find((c) => c.id === 'banestes-tb-2026')!.edital
const AGORA = new Date('2026-12-15T12:00:00Z')
const DIA = 24 * 60 * 60 * 1000
const atras = (dias: number): string => new Date(AGORA.getTime() - dias * DIA).toISOString()

let n = 0
const r = (
  materia: string,
  certa: boolean,
  dias: number,
  topico: string | null = null
): Resposta => ({
  questaoId: `q${++n}`,
  materia,
  topico,
  certa,
  quando: atras(dias)
})
const varias = (materia: string, certas: number, erradas: number, dias: number): Resposta[] => [
  ...Array.from({ length: certas }, () => r(materia, true, dias)),
  ...Array.from({ length: erradas }, () => r(materia, false, dias))
]

describe('valor de cada questão (Banestes: Específicos 1,5× Gerais)', () => {
  it('bate com o edital: 0,167 e 0,111 ponto', () => {
    const v = valorDaQuestao(edital)
    const de = (nome: string): number => v[edital.materias.findIndex((m) => m.nome === nome)]
    expect(de('Conhecimentos Bancários')).toBeCloseTo((10 / 40) * (2 / 3), 6)
    expect(de('Português')).toBeCloseTo((10 / 30) * (1 / 3), 6)
  })
})

describe('quanto falta para a mínima', () => {
  it('5,9 → 0,1 ponto, 1 acerto a mais em Conhecimentos Bancários', () => {
    expect(quantoFalta(edital, 5.9, 6)).toEqual({
      pontos: 0.1,
      acertos: 1,
      materias: [{ nome: 'Conhecimentos Bancários', acertos: 1 }]
    })
  })
  it('0,5 ponto pede 3 acertos de 0,167', () => {
    expect(quantoFalta(edital, 5.5, 6)?.acertos).toBe(3)
  })
  it('não pede numa matéria mais acertos do que ela tem para ganhar', () => {
    // 3,0 → 6,0: Bancários tem 15 questões e, errando 70%, só 10 para ganhar
    const rs = varias('Conhecimentos Bancários', 3, 7, 1)
    const f = quantoFalta(edital, 3, 6, rs)!
    expect(f.materias[0]).toEqual({ nome: 'Conhecimentos Bancários', acertos: 10 })
    expect(f.materias.length).toBeGreaterThan(1)
    const valor = valorDaQuestao(edital)
    const ganho = f.materias.reduce(
      (a, m) => a + m.acertos * valor[edital.materias.findIndex((x) => x.nome === m.nome)],
      0
    )
    expect(ganho).toBeGreaterThanOrEqual(3 - 1e-9)
    for (const m of f.materias) {
      const q = edital.materias.find((x) => x.nome === m.nome)!.questoes
      expect(m.acertos).toBeLessThanOrEqual(q)
    }
  })
  it('já passou da mínima: nada falta', () => {
    expect(quantoFalta(edital, 6, 6)).toBeNull()
    expect(quantoFalta(edital, 7.2, 6)).toBeNull()
  })
})

describe('nota semana a semana', () => {
  it('só estima depois de medir metade da nota, e acompanha a melhora', () => {
    const rs = [
      // 5 semanas atrás: só Português (11% da nota) → sem estimativa
      ...varias('Português', 2, 2, 36),
      // 3 semanas atrás: Específicos medidos, 50% de acerto
      ...[
        'Conhecimentos Bancários',
        'Vendas, Negociação e Atendimento',
        'Matemática Financeira',
        'Probabilidade e Estatística',
        'Informática e Comportamentos Digitais'
      ].flatMap((m) => varias(m, 2, 2, 22)),
      // esta semana: Bancários sobe
      ...varias('Conhecimentos Bancários', 10, 0, 1)
    ]
    const s = notaPorSemana(edital, rs, AGORA)
    expect(s).toHaveLength(6)
    expect(s[0]).toBeNull()
    expect(s[1]).toBeNull()
    expect(s[3]).not.toBeNull()
    expect(s[5]!).toBeGreaterThan(s[3]!)
  })
})

describe('evolução por matéria', () => {
  it('4 semanas contra as 4 anteriores, da que mais vale para a que menos vale', () => {
    const rs = [
      ...varias('Conhecimentos Bancários', 3, 1, 40), // 75% antes
      ...varias('Conhecimentos Bancários', 4, 1, 5), // 80% agora
      ...varias('Português', 1, 1, 3) // só 2: não mede
    ]
    const m = evolucaoPorMateria(edital, rs, AGORA)
    expect(m[0].nome).toBe('Conhecimentos Bancários')
    expect(m[0]).toMatchObject({ acerto: 0.8, mudanca: 5, respostas: 5 })
    const pt = m.find((x) => x.nome === 'Português')!
    expect(pt).toMatchObject({ acerto: null, mudanca: null, respostas: 2 })
    expect(m.map((x) => x.fracao)).toEqual([...m.map((x) => x.fracao)].sort((a, b) => b - a))
  })
})

describe('a semana em números', () => {
  it('questões desta semana e da anterior, dias estudados', () => {
    const rs = [...varias('Português', 3, 0, 2), ...varias('Português', 1, 0, 9)]
    const s = semanaEmNumeros(rs, ['2026-12-15', '2026-12-13', '2026-12-01'], AGORA)
    expect(s).toEqual({ questoes: 3, antes: 1, dias: 2 })
  })
})

describe('lacunas', () => {
  const q = (id: string, materia: string, topico: string): QuestaoDoBanco =>
    ({
      id,
      materia,
      topico,
      enunciado: '',
      alternativas: {},
      gabarito: 'A'
    }) as unknown as QuestaoDoBanco
  const banco = [
    q('c1', 'Português', 'Crase: antes de palavra feminina'),
    q('c2', 'Português', 'Crase: antes de palavra feminina'),
    q('c3', 'Português', 'Crase: antes de palavra feminina'),
    q('b1', 'Conhecimentos Bancários', 'Sistema Financeiro Nacional'),
    q('b2', 'Conhecimentos Bancários', 'Sistema Financeiro Nacional'),
    q('b3', 'Conhecimentos Bancários', 'Sistema Financeiro Nacional')
  ]
  const resp = (
    id: string,
    materia: string,
    topico: string,
    certa: boolean,
    dias: number
  ): Resposta => ({
    questaoId: id,
    materia,
    topico,
    certa,
    quando: atras(dias)
  })
  const crase = 'Crase: antes de palavra feminina'
  const sfn = 'Sistema Financeiro Nacional'

  it('o mesmo número de erros pesa mais na matéria que vale mais por questão', () => {
    const rs = [
      resp('c1', 'Português', crase, false, 3),
      resp('c2', 'Português', crase, false, 3),
      resp('b1', 'Conhecimentos Bancários', sfn, false, 3),
      resp('b2', 'Conhecimentos Bancários', sfn, false, 3)
    ]
    const l = lacunas(banco, rs, edital)
    expect(l.map((x) => x.nome)).toEqual(['Sistema Financeiro Nacional', 'Crase'])
    expect(l[0]).toMatchObject({ erros: 2, total: 2, materia: 'Conhecimentos Bancários' })
    // treina primeiro as erradas, depois as nunca feitas
    expect(l[0].passo.questoes).toEqual(['b1', 'b2', 'b3'])
  })

  it('um erro só, ou acerto bom, não é lacuna', () => {
    const rs = [
      resp('c1', 'Português', crase, false, 3),
      resp('b1', 'Conhecimentos Bancários', sfn, false, 3),
      resp('b2', 'Conhecimentos Bancários', sfn, false, 3),
      resp('b3', 'Conhecimentos Bancários', sfn, true, 2),
      resp('b1', 'Conhecimentos Bancários', sfn, true, 1),
      resp('b2', 'Conhecimentos Bancários', sfn, true, 1)
    ]
    expect(lacunas(banco, rs, edital)).toEqual([])
  })
})
