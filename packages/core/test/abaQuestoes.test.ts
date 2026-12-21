import { describe, expect, it } from 'vitest'
import {
  cotasDoSimulado,
  duracaoEscrita,
  materiasDaAba,
  porqueDoTreino,
  prontasDaMateria,
  proximoTreino,
  sessaoDaMateria,
  sessaoDeErros,
  simulado,
  treinosEmOrdem
} from '../src/abaQuestoes'
import type { QuestaoDoBanco } from '../src/banco'
import { CATALOGO } from '../src/catalogo'
import type { Resposta } from '../src/proximoPasso'

const edital = CATALOGO.find((c) => c.id === 'banestes-tb-2026')!.edital

// um banco de mentira: n questões por matéria, dois tópicos em cada
function bancoDe(porMateria: Record<string, number>): QuestaoDoBanco[] {
  return Object.entries(porMateria).flatMap(([materia, n]) =>
    Array.from({ length: n }, (_, k) => ({
      id: `${materia}#${k + 1}`,
      materia,
      topico: k % 2 ? 'Tópico B' : 'Tópico A',
      enunciado: `${materia} ${k + 1}`,
      alternativas: ['A', 'B', 'C', 'D', 'E'].map((letra) => ({ letra, texto: letra })),
      gabarito: 'A',
      resolucao: 'porque sim'
    }))
  )
}

let relogio = 0
const resp = (q: QuestaoDoBanco, certa: boolean): Resposta => ({
  questaoId: q.id,
  materia: q.materia,
  topico: q.topico ?? null,
  certa,
  quando: new Date(Date.UTC(2026, 11, 1, 0, relogio++)).toISOString()
})

const BANCO = bancoDe({
  'Conhecimentos Bancários': 30,
  Português: 20,
  'Matemática e Raciocínio Lógico': 20,
  'Matemática Financeira': 10,
  'Vendas, Negociação e Atendimento': 10
})
const de = (materia: string): QuestaoDoBanco[] => BANCO.filter((q) => q.materia === materia)

describe('materiasDaAba', () => {
  it('ordena pelo valor na nota e dá os pontos do Banestes', () => {
    const ms = materiasDaAba(BANCO, [], edital, true)
    expect(ms[0]).toMatchObject({ nome: 'Conhecimentos Bancários', pontos: 2.5, acerto: null })
    expect(ms.find((m) => m.nome === 'Vendas, Negociação e Atendimento')?.pontos).toBe(1.67)
    expect(ms.find((m) => m.nome === 'Português')?.pontos).toBe(1.11)
    expect(ms.find((m) => m.nome === 'Ética, Compliance e ESG')).toMatchObject({ noBanco: 0 })
    expect(materiasDaAba(BANCO, [], edital, false)[0].pontos).toBeNull()
  })

  it('acerto conta cada tentativa; erro refeito certo sai dos erros', () => {
    const [q1, q2, q3, q4] = de('Português')
    const rs = [resp(q1, false), resp(q2, false), resp(q3, true), resp(q4, true), resp(q1, true)]
    const pt = materiasDaAba(BANCO, rs, edital, true).find((m) => m.nome === 'Português')!
    // 3 certas em 5 tentativas: refazer q1 certo não apaga o erro do acerto
    expect(pt.acerto).toBe(0.6)
    expect(pt.feitas).toBe(4)
    expect(pt.erros.map((q) => q.id)).toEqual([q2.id])
    expect(pt.livres).toHaveLength(16)
  })

  it('menos de 3 respostas: ainda não medida', () => {
    const [q1, q2] = de('Português')
    const pt = materiasDaAba(BANCO, [resp(q1, true), resp(q2, true)], edital, true).find(
      (m) => m.nome === 'Português'
    )!
    expect(pt.acerto).toBeNull()
  })

  it('treina primeiro o tópico mais fraco', () => {
    const qs = de('Matemática Financeira')
    // tópico A: 3 certas; tópico B: 2 erradas
    const rs = [
      resp(qs[0], true),
      resp(qs[2], true),
      resp(qs[4], true),
      resp(qs[1], false),
      resp(qs[3], false)
    ]
    const mf = materiasDaAba(BANCO, rs, edital, true).find(
      (m) => m.nome === 'Matemática Financeira'
    )!
    expect(mf.livres[0].topico).toBe('Tópico B')
  })
})

describe('proximoTreino', () => {
  it('nunca medida vem primeiro, pela parte da nota', () => {
    const rs = de('Conhecimentos Bancários')
      .slice(0, 10)
      .map((q, k) => resp(q, k < 2))
    const m = proximoTreino(materiasDaAba(BANCO, rs, edital, true))
    // Bancários (20% de acerto) perde para Vendas, que vale 1,67 e nunca foi medida
    expect(m?.nome).toBe('Vendas, Negociação e Atendimento')
    expect(porqueDoTreino(m!)).toBe('Vale 1,67 pontos e você ainda não mediu. Comece por aqui.')
  })

  it('tudo medido: o que falta acertar × valor', () => {
    const rs = BANCO.filter((q) => Number(q.id.split('#')[1]) <= 5).map((q) =>
      // Bancários 40%, o resto 80%
      resp(
        q,
        q.materia === 'Conhecimentos Bancários'
          ? Number(q.id.split('#')[1]) <= 2
          : Number(q.id.split('#')[1]) <= 4
      )
    )
    const ms = materiasDaAba(BANCO, rs, edital, true)
    const m = proximoTreino(ms)
    expect(m?.nome).toBe('Conhecimentos Bancários')
    expect(porqueDoTreino(m!)).toBe('Vale 2,50 pontos e você acerta 40%.')
  })

  it('sem questão nova, não recomenda', () => {
    expect(proximoTreino(materiasDaAba([], [], edital, true))).toBeNull()
  })
})

describe('sessões', () => {
  it('matéria: novas primeiro, completa com os erros', () => {
    const qs = de('Matemática Financeira')
    const rs = qs.slice(0, 8).map((q, k) => resp(q, k % 2 === 0))
    const mf = materiasDaAba(BANCO, rs, edital, true).find(
      (m) => m.nome === 'Matemática Financeira'
    )!
    const s = sessaoDaMateria(mf, 5)
    expect(s.questoes).toHaveLength(5)
    expect(s.questoes.slice(0, 2)).toEqual(mf.livres.map((q) => q.id))
    expect(s.questoes.slice(2)).toEqual(mf.erros.slice(0, 3).map((q) => q.id))
  })

  it('erros de todas as matérias, revezando', () => {
    const rs = [
      resp(de('Português')[0], false),
      resp(de('Português')[1], false),
      resp(de('Conhecimentos Bancários')[0], false)
    ]
    const s = sessaoDeErros(materiasDaAba(BANCO, rs, edital, true))!
    expect(s.questoes).toHaveLength(3)
    expect(s.titulo).toBe('Refazer as que errei')
    expect(sessaoDeErros(materiasDaAba(BANCO, [], edital, true))).toBeNull()
  })
})

describe('simulado', () => {
  it('mini de 20 na proporção da prova do Banestes', () => {
    const cotas = cotasDoSimulado(edital, 20)
    const por = Object.fromEntries(edital.materias.map((m, i) => [m.nome, cotas[i]]))
    expect(cotas.reduce((a, b) => a + b, 0)).toBe(20)
    expect(por['Conhecimentos Bancários']).toBe(4)
    expect(por['Português']).toBe(3)
    expect(por['Vendas, Negociação e Atendimento']).toBe(3)
    // dos 5 de 5 questões, sobem 2: os de peso 2 primeiro, na ordem do edital
    expect(por['Matemática Financeira']).toBe(2)
    expect(por['Probabilidade e Estatística']).toBe(2)
    expect(por['Ética, Compliance e ESG']).toBe(1)
  })

  it('completo = a prova inteira; tempo proporcional', () => {
    expect(cotasDoSimulado(edital, 70)).toEqual(edital.materias.map((m) => m.questoes))
    const s = simulado(
      bancoDe(Object.fromEntries(edital.materias.map((m) => [m.nome, 20]))),
      [],
      edital,
      20
    )
    expect(s.questoes).toHaveLength(20)
    expect(s.minutos).toBe(69)
    expect(s.faltaram).toBe(0)
    expect(s.titulo).toBe('Mini-simulado')
  })

  it('na ordem do edital; sem banco, conta o que faltou', () => {
    const s = simulado(BANCO, [], edital, 70)
    expect(s.titulo).toBe('Simulado FCC')
    const materias = s.questoes.map((id) => id.split('#')[0])
    expect(materias[0]).toBe('Português')
    expect(materias.at(-1)).toBe('Vendas, Negociação e Atendimento')
    // faltam Atualidades 5, Ética 5, Prob 5, Informática 5
    expect(s.faltaram).toBe(20)
    expect(s.questoes).toHaveLength(50)
  })

  it('acabaram as novas: usa as vistas há mais tempo', () => {
    const qs = de('Matemática Financeira')
    const rs = qs.map((q) => resp(q, true))
    const s = simulado(BANCO, rs, edital, 70)
    const mf = s.questoes.filter((id) => id.startsWith('Matemática Financeira'))
    expect(mf).toEqual(qs.slice(0, 5).map((q) => q.id))
  })

  it('duração escrita', () => {
    expect(duracaoEscrita(69)).toBe('1h09')
    expect(duracaoEscrita(240)).toBe('4h')
    expect(duracaoEscrita(45)).toBe('45 min')
  })
})

describe('treinosEmOrdem e prontasDaMateria', () => {
  it('a ordem do trocar começa pelo próximo treino e só tem matéria com questão nova', () => {
    const ms = materiasDaAba(BANCO, [], edital, true)
    const ordem = treinosEmOrdem(ms)
    expect(ordem[0]).toBe(proximoTreino(ms))
    expect(ordem.every((m) => m.livres.length > 0)).toBe(true)
    // nunca medidas: pela parte da nota, da maior para a menor
    for (let i = 1; i < ordem.length; i++)
      expect(ordem[i - 1].fracao).toBeGreaterThanOrEqual(ordem[i].fracao)
  })

  it('conferidas só quando todas as prontas são do conteúdo curado', () => {
    const [m] = materiasDaAba(BANCO, [], edital, true)
    expect(prontasDaMateria(m)).toEqual({ n: m.livres.length, conferidas: true })
    const comIa = {
      ...m,
      livres: [...m.livres, { ...m.livres[0], id: 'x', origem: 'ia_do_aluno' as const }]
    }
    expect(prontasDaMateria(comIa)).toEqual({ n: m.livres.length + 1, conferidas: false })
  })
})

describe('faixa de matérias', () => {
  it('encurta os nomes do edital do Banestes', async () => {
    const { apelidoDaMateria } = await import('../src/abaQuestoes')
    expect(
      [
        'Português',
        'Matemática e Raciocínio Lógico',
        'Atualidades do Mercado Financeiro',
        'Ética, Compliance e ESG',
        'Conhecimentos Bancários',
        'Matemática Financeira',
        'Probabilidade e Estatística',
        'Informática e Comportamentos Digitais',
        'Vendas, Negociação e Atendimento',
        'Língua Portuguesa',
        'Noções de Direito Administrativo'
      ].map(apelidoDaMateria)
    ).toEqual([
      'Português',
      'Matemática',
      'Atualidades',
      'Ética',
      'Bancários',
      'Matemática Financeira',
      'Probabilidade',
      'Informática',
      'Vendas',
      'Português',
      'Direito Administrativo'
    ])
  })
  it('ordena pela parte da nota, empate na ordem do edital', async () => {
    const { materiasPorPeso } = await import('../src/abaQuestoes')
    const m = (nome: string, fracao: number) => ({ nome, fracao }) as never
    expect(
      materiasPorPeso([m('A', 0.1), m('B', 0.25), m('C', 0.1), m('D', 0.16)]).map(
        (x: { nome: string }) => x.nome
      )
    ).toEqual(['B', 'D', 'A', 'C'])
  })
})
