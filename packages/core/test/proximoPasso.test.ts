import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { carregarBanco, juntarBanco, questoesDoArquivo, type QuestaoDoBanco } from '../src/banco'
import { CATALOGO } from '../src/catalogo'
import {
  nomeCurto,
  notaEstimada,
  passoDaCausa,
  proximoPasso,
  sequencia,
  type Resposta
} from '../src/proximoPasso'

const ler = (a: string): unknown =>
  JSON.parse(readFileSync(new URL(`./fixtures/caixa/${a}`, import.meta.url), 'utf8'))
const mf = questoesDoArquivo('banestes-mf-treino1.json', ler('banestes-mf-treino1.json'))
const base = questoesDoArquivo('banestes-base-treino1.json', ler('banestes-base-treino1.json'))
const porcentagem = questoesDoArquivo(
  'banestes-missao3-base.json',
  ler('banestes-missao3-base.json')
)
const banco = juntarBanco([mf, base, porcentagem])
const edital = CATALOGO.find((c) => c.id === 'banestes-tb-2026')!.edital

let relogio = 0
const responder = (q: QuestaoDoBanco, certa: boolean): Resposta => ({
  questaoId: q.id,
  materia: q.materia,
  topico: q.topico ?? null,
  certa,
  quando: new Date(Date.UTC(2026, 11, 1, 0, relogio++)).toISOString()
})

describe('banco de questões', () => {
  it('lê o simulado da caixa: id estável, 5 alternativas, matéria do arquivo', () => {
    expect(mf).toHaveLength(40)
    expect(mf[0].id).toBe('banestes-mf-treino1#1')
    expect(mf[0].materia).toBe('Matemática Financeira')
    expect(mf[0].alternativas.map((a) => a.letra).join('')).toBe('ABCDE')
    expect(mf[0].topico).toBe('Sistemas de amortização')
  })

  it('descarta questão sem gabarito válido e não repete enunciado', () => {
    const q = {
      enunciado: 'X',
      gabarito: 'F',
      alternativas: { A: 'a', B: 'b', C: 'c', D: 'd', E: 'e' }
    }
    expect(questoesDoArquivo('x.json', { materia: 'M', questoes: [q] })).toEqual([])
    expect(juntarBanco([mf, mf])).toHaveLength(40)
  })

  it('carrega só os simulados da caixa e ignora o arquivo que falhou', async () => {
    const arquivos: Record<string, unknown> = {
      'caixa.json': {
        itens: [
          { tipo: 'cartoes', arquivo: 'c.json' },
          { tipo: 'simulado', arquivo: 'banestes-mf-treino1.json' },
          { tipo: 'simulado', arquivo: 'sumiu.json' },
          { tipo: 'simulado', arquivo: '../fora.json' }
        ]
      },
      'banestes-mf-treino1.json': ler('banestes-mf-treino1.json')
    }
    const pedidos: string[] = []
    const r = await carregarBanco('B/', async (url) => {
      pedidos.push(url)
      const a = url.slice(2)
      if (!(a in arquivos)) throw new Error('404')
      return arquivos[a]
    })
    expect(r).toHaveLength(40)
    expect(pedidos).toEqual(['B/caixa.json', 'B/banestes-mf-treino1.json', 'B/sumiu.json'])
  })
})

describe('próximo passo', () => {
  it('sem respostas: começa pela matéria que mais vale e tem questões', () => {
    const { agora, depois } = proximoPasso(banco, [], edital)
    // MF (5 questões de Específicos) vale 8,3%; Matemática e RL (10 de Gerais) 11,1%
    expect(agora?.titulo).toBe('Comece por Matemática e Raciocínio Lógico')
    expect(agora?.questoes).toHaveLength(10)
    expect(agora?.detalhe).toBe('10 questões · ~20 min · ainda não medida · vale 11% da nota')
    expect(depois.map((d) => d.titulo)).toEqual(['Treinar Matemática Financeira'])
  })

  it('revezando os tópicos da matéria', () => {
    const { agora } = proximoPasso(banco, [], edital)
    const topicos = agora!.questoes.map((id) => banco.find((q) => q.id === id)!.topico)
    // o treino de base tem dois tópicos: os dois entram
    expect(new Set(topicos).size).toBeGreaterThanOrEqual(2)
  })

  it('com 5+ erros por refazer, o passo é refazê-los, com os tópicos no título', () => {
    const juros = mf.filter((q) => q.topico === 'Juros compostos').slice(0, 3)
    const sac = mf.filter((q) => q.topico === 'Sistemas de amortização').slice(0, 2)
    const respostas = [...juros, ...sac].map((q) => responder(q, false))
    const { agora } = proximoPasso(banco, respostas, edital)
    expect(agora?.motivo).toBe('lacunas')
    expect(agora?.titulo).toBe('Lacunas: Juros compostos e Sistemas de amortização')
    expect(agora?.questoes.slice(0, 5).sort()).toEqual(respostas.map((r) => r.questaoId).sort())
    expect(agora?.detalhe).toMatch(
      /^\d+ questões, 5 dos seus erros · ~\d+ min · Matemática Financeira vale 8% da nota$/
    )
  })

  it('refazer certo tira o erro da fila', () => {
    const q = mf[0]
    const r = proximoPasso(banco, [responder(q, false), responder(q, true)], edital)
    expect(r.depois.some((d) => d.motivo === 'lacunas')).toBe(false)
  })

  it('poucos erros: ficam em "depois"', () => {
    const r = proximoPasso(banco, [responder(mf[0], false), responder(mf[1], true)], edital)
    expect(r.agora?.motivo).toBe('materia')
    expect(r.depois[0].titulo).toBe('Refazer 1 erro')
  })

  it('nomes curtos dos tópicos', () => {
    expect(nomeCurto('Taxas: proporcional, equivalente')).toBe('Taxas')
    expect(nomeCurto('Banco Central')).toBe('Banco Central')
    expect(nomeCurto('Arranjo (a ordem importa)')).toBe('Arranjo')
  })
})

describe('causa raiz no Início', () => {
  it('errou juros compostos: sugere a base com questões dela no banco', () => {
    const juros = mf.filter((q) => q.topico === 'Juros compostos')
    expect(juros.length).toBeGreaterThanOrEqual(4)
    const respostas = juros.slice(0, 4).map((q, i) => responder(q, i === 0))
    const r = passoDaCausa(banco, respostas)
    expect(r).not.toBeNull()
    expect(r!.passo.questoes.length).toBeGreaterThanOrEqual(3)
    const causa = r!.sugestao.causa.id
    // juros compostos dependem de porcentagem e potenciação; só porcentagem tem questões aqui
    expect(causa).toBe('porcentagem')
    expect(r!.sugestao.naCausa).toBeNull()
    // dispensada não volta
    expect(passoDaCausa(banco, respostas, [causa])?.sugestao.causa.id).not.toBe(causa)
  })

  it('sem erros suficientes, nada', () => {
    expect(passoDaCausa(banco, [responder(mf[0], false)])).toBeNull()
  })
})

describe('nota e sequência', () => {
  it('nota estimada só quando as matérias medidas somam metade da nota', () => {
    const bancarios = (certa: boolean, n: number): Resposta[] =>
      Array.from({ length: n }, (_, k) => ({
        questaoId: `b#${k}`,
        materia: 'Conhecimentos Bancários',
        topico: null,
        certa,
        quando: new Date(Date.UTC(2026, 11, 2, 0, k)).toISOString()
      }))
    // só MF (8%): cedo demais
    expect(
      notaEstimada(
        edital,
        mf.slice(0, 10).map((q) => responder(q, true))
      )
    ).toBeNull()
    // Bancários (25%) + Vendas (17%) + MF (8%) = 50%
    const vendas = bancarios(true, 3).map((r, k) => ({
      ...r,
      questaoId: `v#${k}`,
      materia: 'Vendas, Negociação e Atendimento'
    }))
    const tudoCerto = [
      ...bancarios(true, 3),
      ...vendas,
      ...mf.slice(0, 3).map((q) => responder(q, true))
    ]
    expect(notaEstimada(edital, tudoCerto)).toBe(10)
    const metade = [
      ...bancarios(false, 3),
      ...vendas,
      ...mf.slice(0, 3).map((q) => responder(q, true))
    ]
    // erra tudo em Bancários (25%), acerta Vendas (17%) e MF (8%): só as
    // medidas contam (25 de 50 pontos medidos), as outras não herdam o acerto
    expect(notaEstimada(edital, metade)).toBe(5)
    // refazer certo depois de ver o gabarito não apaga o erro da nota
    const refeitas = bancarios(true, 3).map((r) => ({
      ...r,
      quando: r.quando.replace('2026-12-02', '2026-12-03')
    }))
    expect(notaEstimada(edital, [...metade, ...refeitas])).toBe(7.5)
  })

  it('sequência conta até hoje, ou até ontem se hoje ainda não estudou', () => {
    const hoje = new Date(2026, 11, 4, 15)
    expect(sequencia(['2026-12-02', '2026-12-03', '2026-12-04'], hoje)).toBe(3)
    expect(sequencia(['2026-12-02', '2026-12-03'], hoje)).toBe(2)
    expect(sequencia(['2026-12-01', '2026-12-03'], hoje)).toBe(1)
    expect(sequencia([], hoje)).toBe(0)
  })
})
