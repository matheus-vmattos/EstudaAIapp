import { describe, expect, it } from 'vitest'
import type { QuestaoDoBanco } from '../src/banco'
import { itensDaMateria, lerChegada, textoDoPedido } from '../src/gerarComIa'
import {
  acertoGeral,
  editalLivre,
  etapaDaChegada,
  limparTrilha,
  passoLivre,
  pedidoLivre,
  perfilDoEdital,
  semPedirTrilha,
  situacaoDaTrilha,
  type PerfilLivre
} from '../src/livre'
import type { Resposta } from '../src/proximoPasso'

const TRILHA = ['Cumprimentar e se apresentar', 'Números, preços e horas', 'Pedir informação']
const perfil = (p: Partial<PerfilLivre> = {}): PerfilLivre => ({
  assunto: 'Inglês',
  paraQue: 'Atender cliente na loja',
  nivel: 1,
  ouvir: true,
  trilha: TRILHA,
  ...p
})

const questao = (id: string, topico: string): QuestaoDoBanco => ({
  id,
  materia: 'Inglês',
  topico,
  enunciado: `Pergunta ${id}`,
  alternativas: ['A', 'B', 'C', 'D', 'E'].map((letra) => ({ letra, texto: letra })),
  gabarito: 'A',
  resolucao: 'porque sim'
})

let minuto = 0
const resposta = (questaoId: string, topico: string, certa: boolean): Resposta => ({
  questaoId,
  materia: 'Inglês',
  topico,
  certa,
  quando: new Date(Date.UTC(2026, 11, 9, 8, minuto++)).toISOString()
})

describe('limparTrilha', () => {
  it('tira número e ponto, põe maiúscula, sem repetidas, até 8', () => {
    expect(
      limparTrilha(['1. cumprimentar.', 'Etapa 2: Números. Preços', 'cumprimentar', 3, ' '])
    ).toEqual(['Cumprimentar', 'Números, Preços'])
    expect(limparTrilha(Array.from({ length: 12 }, (_, i) => `Etapa nome ${i}`))).toHaveLength(8)
  })

  it('uma etapa só não é trilha', () => {
    expect(limparTrilha(['Só uma'])).toEqual([])
  })
})

describe('editalLivre e perfilDoEdital', () => {
  it('uma matéria, o assunto, com as etapas como conteúdo; volta igual', () => {
    const e = editalLivre(perfil({ assunto: '  Inglês ' }))
    expect(e.nome).toBe('Inglês')
    expect(e.dataProva).toBe('')
    expect(e.materias).toHaveLength(1)
    expect(itensDaMateria(e.materias[0].texto)).toEqual(TRILHA)
    expect(perfilDoEdital(e)).toEqual(perfil())
  })

  it('edital de concurso não tem perfil', () => {
    expect(perfilDoEdital({ nome: 'Banestes', materias: [] })).toBeNull()
    expect(perfilDoEdital(null)).toBeNull()
  })
})

describe('situacaoDaTrilha e passoLivre', () => {
  const banco = [
    ...Array.from({ length: 10 }, (_, i) => questao(`a${i}`, TRILHA[0])),
    questao('b0', TRILHA[1]),
    questao('b1', 'números, preços e horas'),
    questao('x0', 'Outro assunto')
  ]

  it('sem trilha: o passo é pedir a trilha', () => {
    expect(passoLivre(perfil({ trilha: [] }), banco, [])).toEqual({ tipo: 'trilha' })
  })

  it('começa pela etapa 1, só com as questões dela', () => {
    const p = passoLivre(perfil(), banco, [])
    expect(p.tipo).toBe('questoes')
    if (p.tipo !== 'questoes') return
    expect(p.indice).toBe(0)
    expect(p.passo.questoes).toHaveLength(10)
    expect(p.passo.titulo).toBe('Inglês: cumprimentar e se apresentar')
    expect(p.passo.detalhe).toBe('10 questões · ~20 min · dá para fazer ouvindo')
  })

  it('7 certas não avança: refaz as erradas; 8 certas avança', () => {
    const r = banco.slice(0, 10).map((q, i) => resposta(q.id, TRILHA[0], i < 7))
    expect(situacaoDaTrilha(TRILHA, r)[0]).toEqual({
      nome: TRILHA[0],
      certas: 7,
      total: 10,
      feita: false
    })
    const p = passoLivre(perfil(), banco, r)
    expect(p.tipo === 'questoes' && p.passo.questoes).toEqual(['a7', 'a8', 'a9'])

    // refez uma errada e acertou: a última resposta vale
    const r2 = [...r, resposta('a7', TRILHA[0], true)]
    const p2 = passoLivre(perfil(), banco, r2)
    expect(p2.tipo === 'questoes' && p2.indice).toBe(1)
    // o tópico confere sem acento e sem caixa; a corrigida (há mais de 2 dias)
    // volta no fim, para confirmar
    expect(p2.tipo === 'questoes' && p2.passo.questoes).toEqual(['b0', 'b1', 'a7'])
  })

  it('etapa sem questões: pedir mais; tudo feito: fim', () => {
    expect(passoLivre(perfil(), [], [])).toEqual({ tipo: 'pedir', indice: 0, etapa: TRILHA[0] })
    const todas = TRILHA.flatMap((t) =>
      Array.from({ length: 8 }, (_, i) => resposta(`${t}${i}`, t, true))
    )
    expect(passoLivre(perfil(), banco, todas)).toEqual({ tipo: 'fim' })
  })

  it('acerto geral pela última resposta de cada questão', () => {
    expect(acertoGeral([])).toBeNull()
    expect(
      acertoGeral([resposta('a', 't', false), resposta('b', 't', true), resposta('a', 't', true)])
    ).toBe(1)
  })
})

describe('pedido de objetivo livre', () => {
  it('sem trilha: pede a trilha e 10 da etapa 1, no nível da pessoa', () => {
    const p = pedidoLivre({ id: 'p1', perfil: perfil({ trilha: [] }) })
    expect(p.livre).toEqual({ paraQue: 'Atender cliente na loja', nivel: 1, pedirTrilha: true })
    expect(p.nivel).toBe('nivelamento')
    expect(p.formato).toBe('multipla')
    const texto = textoDoPedido(p)
    expect(texto).toContain('professor paciente de Inglês')
    expect(texto).toContain('Para quê: Atender cliente na loja.')
    expect(texto).toContain('"trilha": [')
    expect(texto).toContain('crie 10 questões inéditas sobre a etapa 1')
    expect(texto).not.toMatch(/banca|concurso/i)
  })

  it('com trilha: 10 da etapa, com o tópico exato', () => {
    const p = pedidoLivre({ id: 'p2', perfil: perfil(), etapa: 1 })
    expect(p.itens).toEqual([{ n: 2, texto: TRILHA[1], quantas: 10 }])
    const texto = textoDoPedido(p)
    expect(texto).toContain(`topico: "${TRILHA[1]}", exatamente assim`)
    expect(texto).not.toContain('"trilha"')
  })

  it('fim da trilha: nova trilha um nível acima, continuando da anterior', () => {
    const p = pedidoLivre({ id: 'p3', perfil: perfil({ nivel: 1 }) })
    expect(p.livre?.nivel).toBe(2)
    expect(p.nivel).toBe('prova')
    expect(textoDoPedido(p)).toContain(TRILHA.join('; '))
    expect(pedidoLivre({ id: 'p4', perfil: perfil({ nivel: 2 }) }).livre?.nivel).toBe(2)
  })
})

describe('a volta com a trilha', () => {
  const resposta = `\`\`\`json
{
  "pedido": "p1",
  "materia": "Inglês",
  "trilha": ["Cumprimentar e se apresentar", "Números, preços e horas", "Pedir \\"informação\\""],
  "questoes": [
    { "item": 1, "topico": "Cumprimentar", "enunciado": "Como se diz 'bom dia' em inglês?",
      "alternativas": { "A": "Good morning", "B": "Good night", "C": "Goodbye", "D": "Hello", "E": "Thanks" },
      "gabarito": "A", "resolucao": "Good morning é bom dia." }
  ]
}
\`\`\``

  it('lerChegada traz a trilha limpa', () => {
    const r = lerChegada(resposta)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.chegada.trilha).toEqual([TRILHA[0], TRILHA[1], 'Pedir "informação"'])
    expect(r.chegada.prontas).toHaveLength(1)
  })

  it('sem trilha na resposta: null', () => {
    const r = lerChegada(resposta.replace(/"trilha": \[.*\],\n/, ''))
    expect(r.ok && r.chegada.trilha).toBeNull()
  })

  it('a etapa da questão: a 1ª da trilha nova, ou a do pedido', () => {
    const comTrilha = pedidoLivre({ id: 'p1', perfil: perfil({ trilha: [] }) })
    expect(etapaDaChegada(comTrilha, TRILHA)).toBe(TRILHA[0])
    expect(etapaDaChegada(comTrilha, null)).toBeNull()
    const daEtapa = pedidoLivre({ id: 'p2', perfil: perfil(), etapa: 2 })
    expect(etapaDaChegada(daEtapa, null)).toBe(TRILHA[2])
  })

  it('as que faltaram depois da trilha: da etapa 1, sem pedir a trilha', () => {
    const p = pedidoLivre({ id: 'p1', perfil: perfil({ trilha: [] }) })
    const sem = semPedirTrilha(p, TRILHA)
    expect(sem.livre?.pedirTrilha).toBe(false)
    expect(sem.itens[0].texto).toBe(TRILHA[0])
    expect(textoDoPedido(sem)).not.toContain('"trilha"')
  })
})
