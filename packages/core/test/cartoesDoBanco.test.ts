import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  buscarCartoes,
  carregarCartoes,
  cartoesDoArquivo,
  falaDoCartao,
  filaDeCartoes,
  ladoDoCartao,
  novosPeloPeso,
  situacao,
  trechosParaTela,
  type CartaoDoBanco,
  type EstadoDoCartao
} from '../src/cartoesDoBanco'
import { CATALOGO } from '../src/catalogo'
import type { PacoteDeEdital } from '../src/edital'
import { agendaNova, responder } from '../src/flashcards'
import { latexParaTexto } from '../src/latexTexto'

const ler = (a: string): string =>
  readFileSync(new URL(`./fixtures/cartoes/${a}`, import.meta.url), 'utf8')
const buscar = async (url: string): Promise<string> => ler(url.replace('base/', ''))
const edital = CATALOGO.find((c) => c.id === 'banestes-tb-2026')!.edital as PacoteDeEdital

describe('cartões da caixa', async () => {
  const cartoes = await carregarCartoes('base/', buscar)

  it('lê todos os arquivos de cartões da caixa, sem repetir', () => {
    expect(cartoes.length).toBeGreaterThan(250)
    expect(new Set(cartoes.map((c) => c.id)).size).toBe(cartoes.length)
  })

  it('o id não muda quando o verso é corrigido', () => {
    const texto = (verso: string): string =>
      JSON.stringify({ materia: 'M', cartoes: [{ lugar: ['A'], frente: 'Pergunta?', verso }] })
    expect(cartoesDoArquivo('x.json', texto('um'))[0].id).toBe(
      cartoesDoArquivo('x.json', texto('dois'))[0].id
    )
  })

  it('toda matéria dos cartões existe no edital', () => {
    const nomes = new Set(edital.materias.map((m) => m.nome))
    for (const c of cartoes) expect(nomes.has(c.materia), c.materia).toBe(true)
  })

  it('na tela, nenhuma fórmula fica crua', () => {
    for (const c of cartoes)
      for (const lado of ['frente', 'verso'] as const) {
        const t = trechosParaTela(ladoDoCartao(c, lado))
          .map((x) => x.texto)
          .join('')
        expect(t, `${c.id} ${lado}: ${t}`).not.toMatch(/\\[a-zA-Z]|\{\{|\*\*/)
      }
  })

  it('na voz, nada de barra, chave, asterisco ou colchete', () => {
    for (const c of cartoes)
      for (const lado of ['frente', 'verso'] as const) {
        const f = falaDoCartao(c, lado)
        expect(f, `${c.id} ${lado}: ${f}`).not.toMatch(/[\\{}*[\]$]|==/)
        expect(f.trim().length).toBeGreaterThan(0)
      }
  })
})

describe('fórmula em texto', () => {
  it.each([
    ['\\dfrac{J}{C \\cdot t}', 'J/(C · t)'],
    ['M = C(1+i)^{n}', 'M = C(1+i)ⁿ'],
    ['1{,}10 \\cdot 1{,}20 = 1{,}32', '1,10 · 1,20 = 1,32'],
    ['\\neg (p \\wedge q) \\equiv \\neg p \\vee \\neg q', '~(p ∧ q) ≡ ~p ∨ ~q'],
    ['\\sqrt{2}', '√2'],
    ['\\bar{x}', 'x̄'],
    ['\\text{VP} = \\tfrac{PMT}{i}', 'VP = PMT/i'],
    ['x_{1} + x^{12}', 'x₁ + x¹²']
  ])('%s → %s', (latex, texto) => {
    expect(latexParaTexto(latex)).toBe(texto)
  })
})

describe('lacuna', () => {
  const c: CartaoDoBanco = {
    id: 'p#1',
    materia: 'Português',
    lugar: ['Crase'],
    tipo: 'lacuna',
    frente: 'Esta é a norma {{c1::à::a/à}} qual me referi.',
    verso: ''
  }
  it('a frente esconde e a voz diz a dica com a crase', () => {
    expect(ladoDoCartao(c, 'frente')).toBe('Esta é a norma [a/à] qual me referi.')
    expect(falaDoCartao(c, 'frente')).toContain('lacuna: a ou a, com crase')
  })
  it('o verso marca a resposta', () => {
    expect(trechosParaTela(ladoDoCartao(c, 'verso'))).toContainEqual({ texto: 'à', marcado: true })
    expect(falaDoCartao(c, 'verso')).toContain('norma a, com crase, qual')
  })
})

describe('fila do dia', () => {
  const cartao = (materia: string, n: number): CartaoDoBanco => ({
    id: `${materia}#${n}`,
    materia,
    lugar: [`t${n % 3}`],
    tipo: 'basico',
    frente: `${materia} ${n}`,
    verso: 'v'
  })
  const todos = edital.materias.flatMap((m) =>
    Array.from({ length: 30 }, (_, i) => cartao(m.nome, i))
  )

  it('os 20 novos vão pelo peso: Bancários leva mais', () => {
    const novos = novosPeloPeso(todos, edital, 20)
    expect(novos).toHaveLength(20)
    const conta = (m: string): number => novos.filter((c) => c.materia === m).length
    expect(conta('Conhecimentos Bancários')).toBe(5)
    expect(conta('Vendas, Negociação e Atendimento')).toBeGreaterThanOrEqual(3)
    expect(conta('Conhecimentos Bancários')).toBeGreaterThan(conta('Português'))
    // intercalado: os primeiros não são todos da mesma matéria
    expect(new Set(novos.slice(0, 4).map((c) => c.materia)).size).toBeGreaterThan(1)
  })

  it('o limite de novos conta o que já foi estudado hoje', () => {
    const agora = new Date(2026, 11, 5, 10)
    const estados = new Map<string, EstadoDoCartao>()
    for (const c of todos.slice(0, 8))
      estados.set(c.id, {
        agenda: responder(agendaNova(agora), 3, agora),
        primeiraRevisao: agora.getTime()
      })
    const f = filaDeCartoes(todos, estados, edital, agora)
    expect(f.novos).toHaveLength(12)
    expect(f.novos.every((c) => !estados.has(c.id))).toBe(true)
  })

  it('o que venceu volta para revisar, antes dos novos', () => {
    const ontem = new Date(2026, 11, 1, 10)
    const hoje = new Date(2026, 11, 9, 10)
    const estados = new Map<string, EstadoDoCartao>([
      [
        todos[0].id,
        { agenda: responder(agendaNova(ontem), 3, ontem), primeiraRevisao: ontem.getTime() }
      ]
    ])
    const f = filaDeCartoes(todos, estados, edital, hoje)
    expect(f.revisar.map((c) => c.id)).toEqual([todos[0].id])
    expect(situacao(estados.get(todos[0].id), hoje)).toBe('para revisar')
    expect(situacao(undefined, hoje)).toBe('novo')
  })

  it('só de uma matéria, quando pedido', () => {
    const f = filaDeCartoes(todos, new Map(), edital, new Date(), (c) => c.materia === 'Português')
    expect(f.novos.length).toBe(20)
    expect(f.novos.every((c) => c.materia === 'Português')).toBe(true)
  })
})

describe('busca', async () => {
  const cartoes = await carregarCartoes('base/', buscar)
  it('acha pelo texto, sem acento nem maiúscula', () => {
    expect(buscarCartoes(cartoes, 'PIX').cartoes.length).toBeGreaterThan(0)
    expect(
      buscarCartoes(cartoes, 'credito').cartoes.some((c) => /crédito/i.test(c.frente + c.verso))
    ).toBe(true)
  })
  it('acha a matéria pelo nome', () => {
    expect(buscarCartoes(cartoes, 'bancarios').materias).toEqual([
      { nome: 'Conhecimentos Bancários', total: expect.any(Number) }
    ])
  })
  it('vazia não acha nada', () => {
    expect(buscarCartoes(cartoes, '   ')).toEqual({ materias: [], cartoes: [] })
  })
})
