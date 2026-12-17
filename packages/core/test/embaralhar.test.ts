import { describe, expect, it } from 'vitest'
import type { QuestaoDoBanco } from '../src/banco'
import { embaralharAlternativas, embaralharSessao, letraOriginal } from '../src/embaralhar'

/** sorteio fixo, para o teste dar sempre o mesmo */
const sorteio = (valores: number[]) => {
  let i = 0
  return () => valores[i++ % valores.length]
}

const base = (alts: string[], extra: Partial<QuestaoDoBanco> = {}): QuestaoDoBanco => ({
  id: 'x#1',
  materia: 'Bancários',
  enunciado: 'Qual?',
  alternativas: alts.map((texto, i) => ({ letra: 'ABCDE'[i], texto })),
  gabarito: 'B',
  resolucao: 'A letra B está certa porque sim.',
  ...extra
})

const TEXTOS = ['Banco Central', 'CMN', 'CVM', 'Susep', 'Previc']

describe('alternativas embaralhadas', () => {
  it('troca a ordem, o gabarito, os comentários e os enganos; guarda a letra original', () => {
    const q = base(TEXTOS, {
      resolucao: 'O CMN é o órgão normativo do SFN.',
      comentarios: { A: 'O BC executa.', B: 'Certa: o CMN normatiza.' },
      enganos: { A: 'troca normativo por executor' }
    })
    const e = embaralharAlternativas(q, sorteio([0]))
    expect(e.alternativas.map((a) => a.texto)).not.toEqual(TEXTOS)
    expect(e.alternativas.map((a) => a.letra)).toEqual(['A', 'B', 'C', 'D', 'E'])
    const letraDe = (t: string) => e.alternativas.find((a) => a.texto === t)!.letra
    expect(e.gabarito).toBe(letraDe('CMN'))
    expect(e.resolucao).toBe(q.resolucao)
    expect(e.comentarios).toEqual({
      [letraDe('Banco Central')]: 'O BC executa.',
      [letraDe('CMN')]: 'Certa: o CMN normatiza.'
    })
    expect(e.enganos).toEqual({ [letraDe('Banco Central')]: 'troca normativo por executor' })
    expect(letraOriginal(e, e.gabarito)).toBe('B')
    expect(letraOriginal(e, letraDe('Previc'))).toBe('E')
  })

  it('texto que cita letra (ou letra da palavra) deixa a ordem como está', () => {
    for (const resolucao of [
      'Gabarito: B.',
      'A alternativa (A) erra o órgão.',
      'Diferente do que diz D, o CMN normatiza.',
      '100 = 8 × 12 + 4 → 4ª letra: E.',
      'PROCV procura na coluna do intervalo (D).'
    ]) {
      const q = base(TEXTOS, { resolucao })
      expect(embaralharAlternativas(q, sorteio([0]))).toBe(q)
    }
    const q = base(TEXTOS, { comentarios: { A: 'Como na C, erra o órgão.' } })
    expect(embaralharAlternativas(q, sorteio([0]))).toBe(q)
  })

  it('não mexe quando uma alternativa cita outra', () => {
    for (const t of [
      'Todas as anteriores.',
      'Nenhuma das alternativas.',
      'A e B estão corretas.'
    ]) {
      const q = base([...TEXTOS.slice(0, 4), t])
      expect(embaralharAlternativas(q, sorteio([0]))).toBe(q)
    }
  })

  it('não mexe em alternativas numéricas (a FCC põe em ordem crescente)', () => {
    const q = base(['R$ 1.000,00', 'R$ 1.050,00', 'R$ 1.102,50', 'R$ 1.157,63', 'R$ 1.215,51'])
    expect(embaralharAlternativas(q, sorteio([0]))).toBe(q)
  })

  it('Certo/Errado (2 alternativas) fica como está', () => {
    const q: QuestaoDoBanco = { ...base(['Certo', 'Errado']), gabarito: 'A' }
    expect(embaralharAlternativas(q, sorteio([0]))).toBe(q)
  })
})

describe('ordem da sessão', () => {
  const qs = (materias: string[]) =>
    materias.map((materia, i) => ({ ...base(TEXTOS), id: `q${i}`, materia }))

  it('simulado: cada matéria fica no seu bloco', () => {
    const s = embaralharSessao(qs(['P', 'P', 'P', 'M', 'M', 'B', 'B', 'B']), {
      emBlocos: true,
      aleatorio: sorteio([0.1, 0.7, 0.3])
    })
    expect(s.map((q) => q.materia)).toEqual(['P', 'P', 'P', 'M', 'M', 'B', 'B', 'B'])
    expect(new Set(s.map((q) => q.id)).size).toBe(8)
  })

  it('treino: mistura tudo e não perde nenhuma', () => {
    const entrada = qs(['P', 'M', 'B', 'P', 'M'])
    const s = embaralharSessao(entrada, { aleatorio: sorteio([0.1, 0.7, 0.3]) })
    expect(s.map((q) => q.id).sort()).toEqual(entrada.map((q) => q.id).sort())
    expect(s.map((q) => q.id)).not.toEqual(entrada.map((q) => q.id))
  })
})
