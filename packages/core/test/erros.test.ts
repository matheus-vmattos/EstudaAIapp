import { describe, expect, it } from 'vitest'
import type { QuestaoDoBanco } from '../src/banco'
import { diaEscrito, errosAntigosNaSessao, estadosDosErros, paraConfirmar } from '../src/erros'
import { materiasDaAba, sessaoDaMateria } from '../src/abaQuestoes'
import type { PacoteDeEdital } from '../src/edital'
import { lacunas } from '../src/evolucao'
import { faltaParaANota, proximoPasso, type Resposta } from '../src/proximoPasso'

const q = (n: number, materia = 'Vendas'): QuestaoDoBanco => ({
  id: `q${n}`,
  materia,
  topico: `${materia} T`,
  enunciado: `E${n}`,
  alternativas: ['A', 'B', 'C', 'D', 'E'].map((letra) => ({ letra, texto: `t${letra}` })),
  gabarito: 'A',
  resolucao: ''
})
// 26/12/2026 é sábado
const em = (dia: number, hora = 10): string => new Date(2026, 11, dia, hora).toISOString()
const r = (id: string, certa: boolean, dia: number, hora = 10, materia = 'Vendas'): Resposta => ({
  questaoId: id,
  materia,
  topico: `${materia} T`,
  certa,
  quando: em(dia, hora)
})
const edital = {
  titulo: 'X',
  banca: 'FCC',
  materias: [
    { nome: 'Vendas', peso: 2, questoes: 20, topicos: [] },
    { nome: 'Português', peso: 1, questoes: 20, topicos: [] }
  ]
} as unknown as PacoteDeEdital

describe('erro: acertar em dois dias', () => {
  it('nunca errou: não entra', () => {
    expect(estadosDosErros([r('q1', true, 1)]).size).toBe(0)
  })
  it('errou, acertou no mesmo dia, acertou noutro dia', () => {
    const a = [r('q1', false, 1, 9)]
    expect(estadosDosErros(a).get('q1')).toEqual({ tipo: 'errado' })
    a.push(r('q1', true, 1, 10), r('q1', true, 1, 11))
    expect(estadosDosErros(a).get('q1')).toEqual({ tipo: 'confirmar', volta: '2026-12-03' })
    a.push(r('q1', true, 3))
    expect(estadosDosErros(a).get('q1')).toEqual({ tipo: 'resolvido' })
  })
  it('errar de novo recomeça a conta, em qualquer ordem de chegada', () => {
    const a = [r('q1', true, 3), r('q1', false, 1), r('q1', false, 4), r('q1', true, 2)]
    expect(estadosDosErros(a).get('q1')).toEqual({ tipo: 'errado' })
  })
  it('prova em cima: volta no dia seguinte; na véspera, não volta', () => {
    const a = [r('q1', false, 1, 9), r('q1', true, 1)]
    const volta = (prova: string): unknown => estadosDosErros(a, prova).get('q1')
    expect(volta('2026-12-04')).toMatchObject({ volta: '2026-12-03' })
    expect(volta('2026-12-03')).toMatchObject({ volta: '2026-12-02' })
    expect(volta('2026-12-02')).toMatchObject({ volta: null })
  })
  it('para confirmar: só no dia certo, a mais antiga primeiro', () => {
    const banco = [q(1), q(2), q(3)]
    const a = [
      r('q1', false, 5, 8),
      r('q1', true, 5),
      r('q2', false, 1, 8),
      r('q2', true, 1),
      r('q3', false, 6)
    ]
    const ids = (dia: number): string[] =>
      paraConfirmar(banco, a, { agora: new Date(em(dia)) }).map((x) => x.id)
    expect(ids(2)).toEqual([])
    expect(ids(3)).toEqual(['q2'])
    expect(ids(7)).toEqual(['q2', 'q1'])
  })
  it('o dia por extenso', () => {
    const hoje = new Date(2026, 11, 26, 20)
    expect(diaEscrito('2026-12-26', hoje)).toBe('hoje')
    expect(diaEscrito('2026-12-27', hoje)).toBe('amanhã')
    expect(diaEscrito('2026-12-28', hoje)).toBe('na segunda')
    expect(diaEscrito('2027-01-04', hoje)).toBe('em 04/01')
  })
})

describe('as confirmações nos treinos', () => {
  const banco = [...Array(30)]
    .map((_, k) => q(k))
    .concat([...Array(9)].map((_, k) => q(100 + k, 'Português')))
  const corrigidas = (n: number, de = 0, materia = 'Vendas'): Resposta[] =>
    [...Array(n)].flatMap((_, k) => [
      r(`q${de + k}`, false, 1, 8, materia),
      r(`q${de + k}`, true, 1, 9, materia)
    ])
  const agora = new Date(em(10))

  it('no treino da matéria: no máximo 3 de 10, sem passar de 10', () => {
    const p = proximoPasso(banco, corrigidas(6), edital, { agora }).agora!
    expect(p.motivo).toBe('materia')
    expect(p.questoes).toHaveLength(10)
    expect(p.detalhe).toMatch(/^10 questões, 3 para confirmar · /)
    // antes do dia, nada volta
    const antes = proximoPasso(banco, corrigidas(6), edital, { agora: new Date(em(2)) }).agora!
    expect(antes.detalhe).not.toContain('confirmar')
  })
  it('no treino de erros: no máximo 5, junto com os errados', () => {
    const rs = [...corrigidas(8), ...[10, 11, 12, 13, 14].map((k) => r(`q${k}`, false, 9))]
    const p = proximoPasso(banco, rs, edital, { agora }).agora!
    expect(p.motivo).toBe('lacunas')
    expect(p.detalhe).toContain('5 dos seus erros, 5 para confirmar')
    expect(new Set(p.questoes).size).toBe(p.questoes.length)
  })
  it('sem questão nova: ainda há o que confirmar', () => {
    const pouco = banco.slice(0, 2)
    const p = proximoPasso(pouco, corrigidas(2), edital, { agora })
    expect(p.agora).toMatchObject({ titulo: 'Confirmar o que você corrigiu' })
    expect(p.agora!.questoes).toHaveLength(2)
  })
  it('a lacuna e a aba Questões também trazem', () => {
    const l = lacunas(banco, corrigidas(4), edital, 3, { agora })
    expect(l[0].passo.questoes.slice(0, 3)).toEqual(['q0', 'q1', 'q2'])
    const m = materiasDaAba(banco, corrigidas(4), edital, true, { agora })[0]
    expect(m.confirmar).toHaveLength(4)
    const s = sessaoDaMateria(m, 10)
    expect(s.questoes).toHaveLength(10)
    expect(s.questoes.filter((id) => ['q0', 'q1', 'q2', 'q3'].includes(id))).toHaveLength(3)
  })
})

describe('o resultado conta os erros antigos', () => {
  it('resolvidos, voltam e ainda errados', () => {
    const rs = [
      r('q1', false, 1),
      r('q1', true, 2),
      r('q2', false, 1),
      r('q3', false, 1),
      // a sessão de hoje
      r('q1', true, 26),
      r('q2', true, 26),
      r('q3', false, 26),
      r('q4', false, 26)
    ]
    expect(errosAntigosNaSessao(['q1', 'q2', 'q3', 'q4'], rs)).toEqual({
      resolvidos: 1,
      voltam: 1,
      voltaEm: '2026-12-28',
      errados: 1
    })
    // só erro novo: não há o que contar
    expect(errosAntigosNaSessao(['q4'], rs)).toBeNull()
  })
})

describe('o que falta para a nota aparecer', () => {
  it('as que mais valem primeiro, até metade da prova', () => {
    // Vendas vale 2/3
    expect(faltaParaANota(edital, []).faltam).toEqual([{ nome: 'Vendas', questoes: 3 }])
    const pt = [1, 2, 3].map((n) => r(`q10${n}`, true, n, 10, 'Português'))
    const f = faltaParaANota(edital, [...pt, r('q1', true, 1)])
    expect(f.medida).toBeCloseTo(1 / 3)
    expect(f.faltam).toEqual([{ nome: 'Vendas', questoes: 2 }])
  })
})
