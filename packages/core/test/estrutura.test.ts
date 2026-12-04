import { describe, expect, it } from 'vitest'
import {
  importarEstrutura,
  lerEstrutura,
  recolherAbaixoDosAssuntos,
  sobAMateria,
  type NoDoTexto
} from '../src/estrutura'
import { nosDaMateria } from '../src/arvore'
import { DADOS_VAZIOS, type Dados } from '../src/tipos'

const resumo = (nos: NoDoTexto[], nivel = 0): string[] =>
  nos.flatMap((n) => [`${'  '.repeat(nivel)}${n.nome}`, ...resumo(n.filhos, nivel + 1)])

const ARVORE = `PORTUGUÊS
├─ Fonologia
│  ├─ Fonema e letra
│  └─ Acentuação gráfica e ortografia
├─ Morfologia
│  ├─ Estrutura das palavras
│  │  └─ Radical · Afixos · Desinências · Vogal temática
│  └─ Classes de palavras
└─ Sintaxe
   └─ Crase`

describe('ler estrutura', () => {
  it('desenho de árvore, com "·" virando irmãos', () => {
    expect(resumo(lerEstrutura(ARVORE))).toEqual([
      'PORTUGUÊS',
      '  Fonologia',
      '    Fonema e letra',
      '    Acentuação gráfica e ortografia',
      '  Morfologia',
      '    Estrutura das palavras',
      '      Radical',
      '      Afixos',
      '      Desinências',
      '      Vogal temática',
      '    Classes de palavras',
      '  Sintaxe',
      '    Crase'
    ])
  })
  it('recuo com espaços, tab, traços e números', () => {
    const texto =
      '```\nDireito Constitucional\n  - Direitos fundamentais\n\t1. Art. 5º\n  - Organização do Estado\n```'
    expect(resumo(lerEstrutura(texto))).toEqual([
      'Direito Constitucional',
      '  Direitos fundamentais',
      '    Art. 5º',
      '  Organização do Estado'
    ])
  })
})

describe('importar estrutura', () => {
  const existente = (): Dados => ({
    ...DADOS_VAZIOS,
    materias: [
      {
        id: 'm',
        nome: 'Portugues',
        aberta: true,
        assuntos: [{ id: 'a1', nome: 'Morfologia', nota: 'minha nota', atualizadoEm: 0 }]
      }
    ],
    topicos: [{ id: 't1', assuntoId: 'a1', paiId: null, nome: 'Estrutura das palavras', nota: '' }]
  })
  it('aproveita o que já existe (sem ligar para acento) e cria só o que falta', () => {
    const d = existente()
    let n = 0
    const r = importarEstrutura(d, lerEstrutura(ARVORE), () => `n${n++}`, 1)
    expect(r.aproveitados).toBe(3) // Português, Morfologia, Estrutura das palavras
    expect(r.criados).toBe(10)
    expect(d.materias).toHaveLength(1)
    expect(d.materias[0].assuntos.map((a) => a.nome)).toEqual([
      'Morfologia',
      'Fonologia',
      'Sintaxe'
    ])
    expect(d.materias[0].assuntos[0].nota).toBe('minha nota')
    const caminhos = nosDaMateria(d, d.materias[0]).map((x) => x.caminho.join(' › '))
    expect(caminhos).toContain('Morfologia › Estrutura das palavras › Radical')
    expect(caminhos).toContain('Sintaxe › Crase')
  })
  it('importar duas vezes não duplica', () => {
    const d = existente()
    let n = 0
    importarEstrutura(d, lerEstrutura(ARVORE), () => `n${n++}`, 1)
    const r = importarEstrutura(d, lerEstrutura(ARVORE), () => `x${n++}`, 1)
    expect(r.criados).toBe(0)
  })
  it('colado com a matéria escolhida: o texto sem a matéria vira assuntos dela', () => {
    expect(resumo(sobAMateria(lerEstrutura('Pontuação\n  Vírgula'), 'Português'))).toEqual([
      'Português',
      '  Pontuação',
      '    Vírgula'
    ])
    expect(sobAMateria(lerEstrutura(ARVORE), 'Português')[0].nome).toBe('PORTUGUÊS')
  })
})

describe('nível pelo recuo, não pelo marcador', () => {
  it('"10." não fica mais fundo que "9."', () => {
    expect(resumo(lerEstrutura('Português\n  9. Sintaxe\n  10. Pontuação'))).toEqual([
      'Português',
      '  Sintaxe',
      '  Pontuação'
    ])
  })
  it('linha com traço e linha sem traço no recuo maior: é filho', () => {
    expect(resumo(lerEstrutura('Português\n  - Sintaxe\n    Crase'))).toEqual([
      'Português',
      '  Sintaxe',
      '    Crase'
    ])
  })
  it('árvore em ASCII (|--)', () => {
    expect(resumo(lerEstrutura('Português\n|-- Sintaxe\n|   |-- Crase\n|-- Pontuação'))).toEqual([
      'Português',
      '  Sintaxe',
      '    Crase',
      '  Pontuação'
    ])
  })
})

describe('matérias com o mesmo nome', () => {
  it('colar no mapa aberto entra na matéria escolhida pelo id', () => {
    const d: Dados = {
      ...DADOS_VAZIOS,
      materias: [
        { id: 'm1', nome: 'Português', aberta: true, assuntos: [] },
        { id: 'm2', nome: 'Português', aberta: true, assuntos: [] }
      ]
    }
    let n = 0
    importarEstrutura(d, sobAMateria(lerEstrutura('Crase'), 'Português'), () => `n${n++}`, 1, 'm2')
    expect(d.materias.map((m) => m.assuntos.length)).toEqual([0, 1])
  })
})

describe('mapa enxuto depois de importar', () => {
  it('recolhe assuntos e tópicos com filhos; matéria fica aberta', () => {
    const d: Dados = { ...DADOS_VAZIOS }
    let n = 0
    const r = importarEstrutura(d, lerEstrutura(ARVORE), () => `n${n++}`, 1)
    recolherAbaixoDosAssuntos(d, r.materias)
    const nome = (id: string): string =>
      d.materias[0].assuntos.find((a) => a.id === id)?.nome ??
      d.topicos.find((t) => t.id === id)!.nome
    expect(d.mapaRecolhidos.map(nome).sort()).toEqual(
      ['Estrutura das palavras', 'Fonologia', 'Morfologia', 'Sintaxe'].sort()
    )
    expect(d.mapaRecolhidos).not.toContain(d.materias[0].id)
  })
})
