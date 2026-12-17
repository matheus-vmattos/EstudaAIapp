import { describe, expect, it } from 'vitest'
import { lerRespostaDaIa } from '../src/questoes'
import type { Questao } from '../src/tipos'
import {
  guardadaHa,
  juntarNaAtividade,
  QUESTOES_DO_ALUNO,
  questaoCorrigida,
  rascunhoAberto,
  resumoDaQuestao,
  RASCUNHO_VALE_MS,
  type RascunhoDeAtividade
} from '../src/turmas'

const q = (n: number, extra: Partial<Questao> = {}): Questao => ({
  enunciado: `Q${n}`,
  alternativas: ['A', 'B', 'C', 'D', 'E'].map((letra) => ({ letra, texto: letra })),
  gabarito: 'B',
  resolucao: '',
  ...extra
})

const rascunho = (o: Partial<RascunhoDeAtividade> = {}): RascunhoDeAtividade => ({
  turmaId: 't1',
  turmaNome: '8º B',
  nome: 'Frações',
  prazo: '7',
  questoes: [],
  em: 1_000,
  ...o
})

describe('rascunho da atividade', () => {
  it('aberto com nome ou questão, por 7 dias', () => {
    expect(rascunhoAberto(rascunho(), 2_000)).toBe(true)
    expect(rascunhoAberto(rascunho({ nome: ' ', questoes: [] }), 2_000)).toBe(false)
    expect(rascunhoAberto(rascunho({ nome: '', questoes: [q(1)] }), 2_000)).toBe(true)
    expect(rascunhoAberto(rascunho(), 1_000 + RASCUNHO_VALE_MS)).toBe(false)
    expect(rascunhoAberto(null)).toBe(false)
  })

  it('junta até 60 e conta o que sobrou', () => {
    const atual = Array.from({ length: 55 }, (_, i) => q(i))
    const r = juntarNaAtividade(
      atual,
      Array.from({ length: 10 }, (_, i) => q(100 + i))
    )
    expect(r.questoes).toHaveLength(60)
    expect(r.entraram).toBe(5)
    expect(r.sobraram).toBe(5)
    expect(juntarNaAtividade([], [q(1)])).toEqual({ questoes: [q(1)], entraram: 1, sobraram: 0 })
  })

  it('resume a questão na lista de conferir', () => {
    const cinco = Object.fromEntries(['A', 'B', 'C', 'D', 'E'].map((l) => [l, 'x']))
    expect(resumoDaQuestao(q(1, { comentarios: cinco }))).toBe('gabarito B · 5 comentários')
    expect(resumoDaQuestao(q(1, { comentarios: { A: 'x', B: ' ' } }))).toBe(
      'gabarito B · 1 comentário'
    )
    expect(resumoDaQuestao(q(1, { resolucao: 'porque sim' }))).toBe('gabarito B · com resolução')
    expect(resumoDaQuestao(q(1))).toBe('gabarito B')
  })

  it('diz há quanto tempo está guardada', () => {
    expect(guardadaHa(0, 30_000)).toBe('guardada agora')
    expect(guardadaHa(0, 3 * 60_000)).toBe('guardada há 3 min')
    expect(guardadaHa(0, 2 * 3_600_000)).toBe('guardada há 2 h')
    expect(guardadaHa(0, 26 * 3_600_000)).toBe('guardada há 1 dia')
    expect(guardadaHa(0, 4 * 86_400_000)).toBe('guardada há 4 dias')
  })

  it('a correção do professor troca o texto e mantém os comentários da IA', () => {
    const original = q(1, { comentarios: { A: 'engano' }, conceito: 'c' })
    const nova = q(2, { gabarito: 'C', resolucao: 'r' })
    expect(questaoCorrigida(original, nova)).toEqual({
      ...original,
      enunciado: 'Q2',
      gabarito: 'C',
      resolucao: 'r'
    })
  })
})

describe('colar a resposta inteira', () => {
  const json = JSON.stringify({
    tema: 'Frações',
    questoes: [
      {
        enunciado: 'Quanto é 2/3 de 12?',
        alternativas: { A: '6', B: '8', C: '9', D: '10', E: '12' },
        gabarito: 'B',
        resolucao: '12 ÷ 3 × 2 = 8'
      }
    ]
  })

  it('lê com texto antes e depois', () => {
    const r = lerRespostaDaIa(`Claro! Aqui está:\n\n\`\`\`json\n${json}\n\`\`\`\n\nBons estudos!`)
    expect(r.ok && r.questoes[0].gabarito).toBe('B')
  })

  it('lê mesmo com chaves no texto em volta', () => {
    const r = lerRespostaDaIa(
      `Troque {tema} pelo seu.\n\`\`\`json\n${json}\n\`\`\`\nSe quiser mais, peça {n} questões.`
    )
    expect(r.ok && r.tema).toBe('Frações')
  })
})

describe('juntarNaAtividade com limite (aluno manda até 30)', () => {
  it('corta no limite dado', () => {
    const q = (n: number) => ({
      enunciado: `q${n}`,
      alternativas: [],
      gabarito: 'A',
      resolucao: ''
    })
    const r = juntarNaAtividade(
      Array.from({ length: 28 }, (_, n) => q(n)),
      Array.from({ length: 5 }, (_, n) => q(100 + n)),
      QUESTOES_DO_ALUNO
    )
    expect(r.questoes).toHaveLength(30)
    expect(r.entraram).toBe(2)
    expect(r.sobraram).toBe(3)
  })
})
