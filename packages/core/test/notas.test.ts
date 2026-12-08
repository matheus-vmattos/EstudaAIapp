import { describe, expect, it } from 'vitest'
import {
  autoria,
  blocosDaNota,
  buscarNotas,
  caminhoDe,
  carregarConteudoDoClaude,
  comDescendentes,
  formulasDoTexto,
  linhasDaArvore,
  planoDeImportacao,
  previa,
  resumoDaMateria,
  type Bloco,
  type ConteudoDoClaude,
  type NoDeNota
} from '../src/notas'

const no = (
  id: string,
  paiId: string | null,
  nome: string,
  extra: Partial<NoDeNota> = {}
): NoDeNota => ({
  id,
  materiaId: 'mf',
  paiId,
  nome,
  nota: '',
  notaDoClaude: null,
  ordem: 0,
  abertaEm: null,
  ...extra
})

const ARVORE: NoDeNota[] = [
  no('a1', null, 'Juros compostos', { ordem: 1 }),
  no('t1', 'a1', 'Montante', { nota: 'M = C(1+i)^n', notaDoClaude: 'M = C(1+i)^n' }),
  no('s1', 't1', 'Fator', { nota: 'minha' }),
  no('a0', null, 'Fundamentos', { ordem: 0 }),
  no('x', null, 'Outra matéria', { materiaId: 'pt' })
]

describe('árvore', () => {
  it('autoria: sua, do Claude ou vazia', () => {
    expect(autoria({ nota: '  ', notaDoClaude: 'x' })).toBe('vazia')
    expect(autoria({ nota: 'x ', notaDoClaude: 'x' })).toBe('claude')
    expect(autoria({ nota: 'x editado', notaDoClaude: 'x' })).toBe('sua')
    expect(autoria({ nota: 'x', notaDoClaude: null })).toBe('sua')
  })

  it('linhas descem só nos abertos, na ordem', () => {
    const fechado = linhasDaArvore(ARVORE, 'mf', new Set())
    expect(fechado.map((l) => l.no.id)).toEqual(['a0', 'a1'])
    expect(fechado[1].filhos).toBe(1)
    const aberto = linhasDaArvore(ARVORE, 'mf', new Set(['a1', 't1']))
    expect(aberto.map((l) => [l.no.id, l.nivel])).toEqual([
      ['a0', 0],
      ['a1', 0],
      ['t1', 1],
      ['s1', 2]
    ])
  })

  it('descendentes, caminho e resumo', () => {
    expect([...comDescendentes(ARVORE, 'a1')].sort()).toEqual(['a1', 's1', 't1'])
    expect(caminhoDe(ARVORE, 's1').map((n) => n.nome)).toEqual([
      'Juros compostos',
      'Montante',
      'Fator'
    ])
    expect(resumoDaMateria(ARVORE, 'mf')).toEqual({ nos: 4, comNota: 2, doClaude: 1, novas: 1 })
  })

  it('busca sem acento, nome antes do texto', () => {
    expect(buscarNotas(ARVORE, 'montante').map((n) => n.id)).toEqual(['t1'])
    expect(buscarNotas(ARVORE, 'MINHA').map((n) => n.id)).toEqual(['s1'])
    expect(buscarNotas(ARVORE, 'm')).toEqual([])
  })
})

describe('importação do Claude', () => {
  const materias = [
    { id: 'mf', nome: 'Matemática Financeira' },
    { id: 'pt', nome: 'Português' }
  ]
  let n = 0
  const novoId = (): string => `novo${++n}`

  it('cria o mapa e as anotações, sem duplicar o que já existe', () => {
    n = 0
    const conteudo: ConteudoDoClaude = {
      estrutura: [
        {
          nome: 'matematica financeira',
          filhos: [
            { nome: 'JUROS COMPOSTOS', filhos: [{ nome: 'Montante', filhos: [] }] },
            { nome: 'Taxas', filhos: [{ nome: 'Nominal e efetiva', filhos: [] }] }
          ]
        },
        { nome: 'Matéria que não é sua', filhos: [{ nome: 'X', filhos: [] }] }
      ],
      notas: [
        { materia: 'Matemática Financeira', lugar: ['Taxas', 'Nominal e efetiva'], texto: 'v1' },
        { materia: 'Matemática Financeira', lugar: ['Taxas', 'Nominal e efetiva'], texto: 'v2' },
        { materia: 'Matemática Financeira', lugar: ['Descontos', 'Simples'], texto: 'desconto' }
      ]
    }
    const p = planoDeImportacao(ARVORE, materias, conteudo, novoId)
    expect(p.criar.map((c) => [c.nome, c.paiId, c.nota])).toEqual([
      ['Taxas', null, ''],
      ['Nominal e efetiva', 'novo1', 'v2'],
      ['Descontos', null, ''],
      ['Simples', 'novo3', 'desconto']
    ])
    expect(p.criar[1].notaDoClaude).toBe('v2')
    // ordem depois dos irmãos que já existem
    expect(p.criar[0].ordem).toBe(2)
    expect(p.atualizar).toEqual([])
  })

  it('corrige a do Claude que você não editou; a sua fica', () => {
    n = 0
    const conteudo: ConteudoDoClaude = {
      estrutura: [],
      notas: [
        {
          materia: 'Matemática Financeira',
          lugar: ['Juros compostos', 'Montante'],
          texto: 'corrigida'
        },
        {
          materia: 'Matemática Financeira',
          lugar: ['Juros compostos', 'Montante', 'Fator'],
          texto: 'do Claude'
        },
        { materia: 'Matemática Financeira', lugar: ['Fundamentos'], texto: 'base' }
      ]
    }
    const p = planoDeImportacao(ARVORE, materias, conteudo, novoId)
    expect(p.criar).toEqual([])
    expect(p.atualizar).toEqual([
      { id: 't1', nota: 'corrigida', notaDoClaude: 'corrigida' },
      { id: 'a0', nota: 'base', notaDoClaude: 'base' }
    ])
    // já igual: nada a fazer
    const depois = ARVORE.map((x) =>
      x.id === 't1' ? { ...x, nota: 'corrigida', notaDoClaude: 'corrigida' } : x
    )
    expect(
      planoDeImportacao(
        depois,
        materias,
        { estrutura: [], notas: conteudo.notas.slice(0, 1) },
        novoId
      )
    ).toEqual({
      criar: [],
      atualizar: []
    })
  })

  it('carrega mapas e anotações da caixa; arquivo quebrado fica de fora', async () => {
    const arquivos: Record<string, string> = {
      'caixa.json': JSON.stringify({
        itens: [
          { tipo: 'estrutura', arquivo: 'mapa.txt' },
          { tipo: 'anotacoes', arquivo: 'mf.json' },
          { tipo: 'anotacoes', arquivo: 'mf.json' },
          { tipo: 'anotacoes', arquivo: 'quebrado.json' },
          { tipo: 'anotacoes', arquivo: 'sumiu.json' },
          { tipo: 'cartoes', arquivo: 'c.json' },
          { tipo: 'anotacoes', arquivo: '../fora.json' }
        ]
      }),
      'mapa.txt': 'Matemática Financeira\n├─ Taxas\n│  └─ Nominal e efetiva · Taxa real',
      'mf.json': JSON.stringify({
        materia: 'Matemática Financeira',
        notas: [{ lugar: ['Taxas', 'Taxa real'], texto: 'Fisher' }]
      }),
      'quebrado.json': '{'
    }
    const lidos: string[] = []
    const c = await carregarConteudoDoClaude('base/', async (url) => {
      const nome = url.replace('base/', '')
      lidos.push(nome)
      if (!(nome in arquivos)) throw new Error('404')
      return arquivos[nome]
    })
    expect(c.estrutura[0].filhos[0].filhos.map((f) => f.nome)).toEqual([
      'Nominal e efetiva',
      'Taxa real'
    ])
    expect(c.notas).toEqual([
      { materia: 'Matemática Financeira', lugar: ['Taxas', 'Taxa real'], texto: 'Fisher' }
    ])
    expect(lidos.filter((l) => l === 'mf.json')).toHaveLength(1)
    expect(lidos).not.toContain('c.json')
    expect(lidos).not.toContain('../fora.json')
  })
})

describe('texto da anotação', () => {
  it('tabela com cabeçalho, sem cabeçalho, e lista numerada', () => {
    const b = blocosDaNota(
      [
        'Antes.',
        '| Prazo | IR |',
        '|---|:---:|',
        '| até 180 dias | 22,5% |',
        '| acima de 720 dias | 15% |',
        '1. Monte a tabela',
        '2) Marque as pistas',
        '| a | b |'
      ].join('\n')
    )
    expect(b.map((x) => x.tipo)).toEqual(['paragrafo', 'tabela', 'item', 'item', 'tabela'])
    expect(b[1]).toEqual({
      tipo: 'tabela',
      cabecalho: ['Prazo', 'IR'],
      linhas: [
        ['até 180 dias', '22,5%'],
        ['acima de 720 dias', '15%']
      ]
    })
    expect(b[2]).toMatchObject({ marca: '1.', texto: 'Monte a tabela' })
    expect(b[3]).toMatchObject({ marca: '2.', texto: 'Marque as pistas' })
    expect(b[4]).toEqual({ tipo: 'tabela', cabecalho: [], linhas: [['a', 'b']] })
    expect(previa('| Prazo | IR |\n|---|---|\n| 180 | 22,5% |')).toBe('Prazo IR · 180 22,5%')
  })

  it('blocos: título, itens, fórmula, pegadinha e parágrafo', () => {
    const b = blocosDaNota(
      [
        '## Juros compostos: juro sobre juro',
        '',
        '**M = C · (1 + i)^n**. Cada mês multiplica',
        'pelo mesmo fator.',
        '',
        '- Taxa e prazo na mesma unidade',
        '* Exemplo: $1{,}02^2$',
        '$$i_{ef} = \\left(1 + \\frac{i}{k}\\right)^k - 1$$',
        '> **PEGADINHA** Fazer C · (1 + i · n)',
        '> é juros simples.',
        'Depois.'
      ].join('\n')
    )
    expect(b.map((x) => x.tipo)).toEqual([
      'titulo',
      'paragrafo',
      'item',
      'item',
      'formula',
      'pegadinha',
      'paragrafo'
    ])
    const texto = (x: Bloco): string => ('texto' in x ? x.texto : '')
    // um fato por linha: a quebra fica
    expect(texto(b[1])).toBe('**M = C · (1 + i)^n**. Cada mês multiplica\npelo mesmo fator.')
    expect(texto(b[3])).toBe('Exemplo: 1,02²')
    expect(texto(b[4])).toContain('/')
    expect(texto(b[5])).toBe('**PEGADINHA** Fazer C · (1 + i · n) é juros simples.')
  })

  it('dinheiro não vira fórmula; prévia sem Markdown', () => {
    expect(formulasDoTexto('R$ 50.000 e R$ 2.000')).toEqual([])
    expect(formulasDoTexto('$x^2$ e $$a$$')).toHaveLength(2)
    expect(previa('## Título\n\n**Negrito** e *itálico*', 40)).toBe('Título · Negrito e itálico')
    expect(previa('a'.repeat(200), 10)).toHaveLength(10)
  })
})
