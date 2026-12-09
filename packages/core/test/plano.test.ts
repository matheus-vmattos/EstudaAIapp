import { describe, expect, it } from 'vitest'
import { CATALOGO, buscarNoCatalogo } from '../src/catalogo'
import {
  dataBrParaIso,
  fracaoDaNota,
  isoParaDataBr,
  lerNota,
  mascararData,
  planoInicial
} from '../src/plano'

const banestes = CATALOGO.find((i) => i.id === 'banestes-tb-2026')!.edital
const enem = CATALOGO.find((i) => i.id === 'enem')!.edital
const semanaUtil = { minutosPorDia: 90, dias: [true, true, true, true, true, true, false] }

describe('catálogo', () => {
  it('lê os editais e cada item tem fonte', () => {
    for (const i of CATALOGO) {
      expect(i.edital.materias.length).toBeGreaterThan(0)
      expect(i.fontes.length).toBeGreaterThan(0)
    }
    expect(banestes.materias.reduce((a, m) => a + m.questoes, 0)).toBe(70)
    expect(enem.materias.reduce((a, m) => a + m.questoes, 0)).toBe(180)
  })

  it('busca sem acento, sem caixa e por pedaços', () => {
    expect(buscarNoCatalogo('tecnico banc').map((i) => i.id)).toEqual(['banestes-tb-2026'])
    expect(buscarNoCatalogo('FCC', 'concurso')).toHaveLength(1)
    expect(buscarNoCatalogo('banestes', 'enem')).toHaveLength(0)
    // pelo nome por extenso, sem acento e com "do"
    expect(buscarNoCatalogo('banco do estado', 'concurso').map((i) => i.id)).toEqual([
      'banestes-tb-2026'
    ])
    expect(buscarNoCatalogo('espirito santo').map((i) => i.id)).toEqual(['banestes-tb-2026'])
    expect(buscarNoCatalogo('exame nacional').map((i) => i.id)).toEqual(['enem'])
  })
})

describe('plano inicial', () => {
  it('as frações da nota somam 1 e seguem o edital do Banestes', () => {
    const f = fracaoDaNota(banestes)
    expect(f.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10)
  })

  it('prioriza pelo que mais vale (Bancários 2,50; Vendas 1,67; Português 1,11)', () => {
    const p = planoInicial(banestes, semanaUtil, { notaDe0a10: true }, new Date(2026, 11, 3))
    expect(p.prioridades.slice(0, 2).map((x) => [x.nome, x.pontos])).toEqual([
      ['Conhecimentos Bancários', 2.5],
      ['Vendas, Negociação e Atendimento', 1.67]
    ])
    expect(p.prioridades.find((x) => x.nome === 'Português')?.pontos).toBe(1.11)
    expect(p.materias).toBe(9)
  })

  it('conta só os dias escolhidos até a véspera', () => {
    // 03/12/2026 (quinta) até 24/01/2027 (domingo): 52 dias, 7 domingos fora (06/12 a 17/01)
    const p = planoInicial(banestes, semanaUtil, { notaDe0a10: true }, new Date(2026, 11, 3))
    expect(p.diasAteAProva).toBe(52)
    expect(p.horasAteAProva).toBe(Math.round((52 - 7) * 1.5))
    expect(p.horasPorSemana).toBe(9)
  })

  it('sem data não inventa horas; sem nota 0–10 não mostra pontos', () => {
    const p = planoInicial(enem, semanaUtil, { notaDe0a10: false }, new Date(2026, 11, 3))
    expect(p.diasAteAProva).toBeNull()
    expect(p.horasAteAProva).toBeNull()
    expect(p.prioridades.every((x) => x.pontos === null)).toBe(true)
    expect(p.prioridades[0].fracao).toBeCloseTo(0.25, 10)
  })
})

describe('datas do cadastro', () => {
  it('converte e recusa data que não existe', () => {
    expect(dataBrParaIso('24/01/2027')).toBe('2027-01-24')
    expect(dataBrParaIso('31/02/2027')).toBeNull()
    expect(dataBrParaIso('2027-01-24')).toBeNull()
    expect(isoParaDataBr('2027-01-24')).toBe('24/01/2027')
    expect(isoParaDataBr('')).toBe('')
  })
  it('mascara enquanto digita', () => {
    expect(mascararData('24')).toBe('24')
    expect(mascararData('2401')).toBe('24/01')
    expect(mascararData('24a01b2027999')).toBe('24/01/2027')
  })
})

it('lê a nota mínima com vírgula', () => {
  expect(lerNota('6,00')).toBe(6)
  expect(lerNota('650.5')).toBe(650.5)
  expect(lerNota('')).toBeNull()
  expect(lerNota('seis')).toBeNull()
})
