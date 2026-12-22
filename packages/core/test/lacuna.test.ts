import { describe, expect, it } from 'vitest'
import { chavesDaConta } from '../src/aparelho'
import type { QuestaoDoBanco } from '../src/banco'
import { questoesDoArquivo } from '../src/banco'
import { HABILIDADES } from '../src/questoes'
import { conferirChegada, lerChegada, pareceChegada, textoDoPedido } from '../src/gerarComIa'
import {
  chaveDoEngano,
  ANTES_DAS_ERRADAS,
  falasDoResultado,
  descricaoDaLacuna,
  enganosDoAssunto,
  fraseDoPadrao,
  lerAula,
  lerLacunaGuardada,
  linhaDoErro,
  novoPedidoDaLacuna,
  questoesDoEngano,
  resultadoDaSessao,
  textoDoPedidoDaLacuna
} from '../src/lacuna'

const LETRAS = ['A', 'B', 'C', 'D', 'E']
let seq = 0
function q(
  topico: string,
  gabarito: string,
  enganos?: Record<string, string>,
  extra: Partial<QuestaoDoBanco> = {}
): QuestaoDoBanco {
  seq++
  return {
    id: `q${seq}`,
    materia: 'Estatística',
    topico,
    enunciado: `Enunciado ${seq}`,
    alternativas: LETRAS.map((l) => ({ letra: l, texto: `${l}${seq}` })),
    gabarito,
    resolucao: 'porque sim',
    enganos,
    ...extra
  }
}

const VARIANCIA = 'parou na variância'

describe('resultado da sessão', () => {
  it('placar por assunto, na ordem em que aparecem; em branco não conta', () => {
    const qs = [q('Média', 'A'), q('Média', 'B'), q('Desvio padrão', 'C'), q('Mediana', 'D')]
    const r = resultadoDaSessao(qs, ['A', 'C', 'C', null])
    expect(r.total).toBe(3)
    expect(r.certas).toBe(2)
    expect(r.assuntos.map((a) => [a.nome, a.certas, a.total])).toEqual([
      ['Média', 1, 2],
      ['Desvio padrão', 1, 1]
    ])
    expect(r.assuntos[0].erros[0]).toMatchObject({ n: 2, marcada: 'C', gabarito: 'B' })
  })

  it('simulado entregue: em branco conta como erro, sem engano', () => {
    const qs = [
      q('Média', 'A', { B: VARIANCIA }),
      ...Array.from({ length: 9 }, () => q('Média', 'B', { C: VARIANCIA }))
    ]
    const marcadas = ['A', ...Array(9).fill(null)]
    const r = resultadoDaSessao(qs, marcadas, true)
    expect([r.certas, r.total]).toEqual([1, 10])
    expect(r.resumo).not.toBe('Acertou todas.')
    expect(r.padrao).toBeNull()
    expect(linhaDoErro(r.assuntos[0].erros[0])).toMatch(/^em branco · era B/)
    expect(resultadoDaSessao([q('Média', 'A')], [null], true).total).toBe(1)
  })

  it('sem tópico, o assunto é a matéria', () => {
    const r = resultadoDaSessao([q('', 'A')], ['B'])
    expect(r.assuntos[0].nome).toBe('Estatística')
  })

  it('o mesmo engano em 2 erros vira padrão, com a frase dele', () => {
    const qs = [
      q('Desvio padrão', 'A', { B: VARIANCIA, C: 'esqueceu de dividir' }),
      q('Desvio padrão', 'C', { D: 'Parou na variância.' }),
      q('Desvio padrão', 'E', { A: VARIANCIA }),
      q('Média', 'A')
    ]
    const r = resultadoDaSessao(qs, ['B', 'D', 'A', 'A'])
    expect(r.padrao?.engano).toBe(VARIANCIA)
    expect(r.padrao?.erros.map((e) => e.n)).toEqual([1, 2, 3])
    expect(r.padrao?.assunto).toBe('Desvio padrão')
    expect(fraseDoPadrao(r.padrao!)).toBe(
      'Nas 3 de Desvio padrão que você errou, o engano foi o mesmo: parou na variância.'
    )
  })

  it('sem falso positivo: enganos diferentes, sem engano, ou só um erro não viram padrão', () => {
    const diferentes = [
      q('Frações', 'A', { B: 'somou os denominadores' }),
      q('Frações', 'A', { B: 'somou em cima e embaixo' })
    ]
    expect(resultadoDaSessao(diferentes, ['B', 'B']).padrao).toBeNull()
    const semEngano = [q('Crase', 'A'), q('Crase', 'A'), q('Crase', 'A')]
    expect(resultadoDaSessao(semEngano, ['B', 'C', 'D']).padrao).toBeNull()
    const umSo = [q('Crase', 'A', { B: 'crase antes de verbo' }), q('Crase', 'A')]
    expect(resultadoDaSessao(umSo, ['B', 'C']).padrao).toBeNull()
    // a letra certa nunca conta como engano
    const certa = [q('X', 'A', { A: VARIANCIA }), q('X', 'A', { A: VARIANCIA })]
    expect(resultadoDaSessao(certa, ['A', 'A']).padrao).toBeNull()
  })

  it('o engano da letra marcada, não o de outra letra da mesma questão', () => {
    const qs = [q('X', 'A', { B: VARIANCIA, C: 'outro' }), q('X', 'A', { B: VARIANCIA })]
    expect(resultadoDaSessao(qs, ['C', 'B']).padrao).toBeNull()
  })

  it('quando nem todos os erros do assunto são o mesmo engano, a frase diz quantos', () => {
    const qs = [
      q('Desvio padrão', 'A', { B: VARIANCIA }),
      q('Desvio padrão', 'A', { C: VARIANCIA }),
      q('Desvio padrão', 'A', { D: 'dividiu por n-1' }),
      q('Média', 'A', { B: 'somou sem dividir' })
    ]
    const r = resultadoDaSessao(qs, ['B', 'C', 'D', 'B'])
    expect(r.padrao?.errosNoAssunto).toBe(3)
    expect(fraseDoPadrao(r.padrao!)).toBe(
      `Em 2 dos 3 erros de Desvio padrão, o engano foi o mesmo: ${VARIANCIA}.`
    )
  })

  it('o mais repetido ganha; de assuntos diferentes, o padrão é da matéria', () => {
    const qs = [
      q('Variância', 'A', { B: 'esqueceu de dividir' }),
      q('Desvio padrão', 'A', { B: VARIANCIA }),
      q('Variância', 'A', { B: 'esqueceu de dividir' }),
      q('Desvio padrão', 'A', { B: VARIANCIA }),
      q('Variância', 'A', { B: 'esqueceu de dividir' })
    ]
    const r = resultadoDaSessao(qs, ['B', 'B', 'B', 'B', 'B'])
    expect(r.padrao?.engano).toBe('esqueceu de dividir')
    const misturado = resultadoDaSessao(
      [q('Variância', 'A', { B: VARIANCIA }), q('Desvio padrão', 'A', { C: VARIANCIA })],
      ['B', 'C']
    )
    expect(misturado.padrao?.assunto).toBe('Estatística')
  })

  it('resumo: bons e o que puxou para baixo', () => {
    const qs = [
      q('Média', 'A'),
      q('Mediana', 'A'),
      q('Desvio padrão', 'A'),
      q('Desvio padrão', 'A')
    ]
    expect(resultadoDaSessao(qs, ['A', 'A', 'A', 'B']).resumo).toBe(
      'Bom em Média e Mediana. O que puxou para baixo: Desvio padrão.'
    )
    expect(resultadoDaSessao([q('Média', 'A')], ['A']).resumo).toBe('Acertou todas.')
    expect(resultadoDaSessao([q('Média', 'A')], ['B']).resumo).toBe(
      'O que puxou para baixo: Média.'
    )
  })

  it('a linha do erro: o que marcou (com o engano) e o que era', () => {
    const x = q('X', 'A', { B: VARIANCIA })
    const r = resultadoDaSessao([x], ['B'])
    expect(linhaDoErro(r.assuntos[0].erros[0])).toBe(`marcou B${seq} (${VARIANCIA}) · era A${seq}`)
  })

  it('chave do engano: sem acento, caixa e pontuação', () => {
    expect(chaveDoEngano('  Parou na Variância! ')).toBe(chaveDoEngano('parou na variancia'))
    expect(chaveDoEngano('somou os denominadores')).not.toBe(chaveDoEngano('somou embaixo'))
  })
})

describe('treino da lacuna', () => {
  const sessao = [
    q('Desvio padrão', 'A', { B: VARIANCIA }, { comentarios: { B: 'é a variância' } }),
    q('Desvio padrão', 'C', { D: VARIANCIA })
  ]
  const banco = [
    ...sessao,
    q('Desvio padrão', 'A', { E: VARIANCIA, B: 'dividiu por n-1' }),
    q('Desvio padrão', 'B', { B: VARIANCIA }), // na certa: não conta
    q('Desvio padrão', 'A', { C: 'elevou ao quadrado' }),
    q('Média', 'A', { B: 'somou sem dividir' })
  ]
  const r = resultadoDaSessao(sessao, ['B', 'D'])

  it('do banco: as que testam o mesmo engano, fora as da sessão', () => {
    expect(
      questoesDoEngano(
        banco,
        VARIANCIA,
        sessao.map((x) => x.id)
      )
    ).toEqual([banco[2].id])
  })

  it('os enganos que já existem no assunto, sem repetir', () => {
    expect(enganosDoAssunto(banco, 'desvio padrao')).toEqual([
      VARIANCIA,
      'dividiu por n-1',
      'elevou ao quadrado'
    ])
  })

  it('o pedido: completa até 6 com a IA, leva os erros e o engano exato', () => {
    const p = novoPedidoDaLacuna({
      id: 'p1',
      padrao: r.padrao!,
      banca: 'FCC',
      formato: 'multipla',
      banco,
      daSessao: sessao.map((x) => x.id)
    })
    expect(p.itens).toEqual([{ n: 1, texto: 'Desvio padrão', quantas: 5 }])
    expect(p.lacuna?.doBanco).toEqual([banco[2].id])
    expect(p.lacuna?.enganos).toEqual(['dividiu por n-1', 'elevou ao quadrado'])
    const t = textoDoPedido(p)
    expect(t).toBe(textoDoPedidoDaLacuna(p, HABILIDADES))
    expect(t).toContain('"pedido": "p1"')
    expect(t).toContain(`exatamente o texto "${VARIANCIA}"`)
    expect(t).toContain('Por que está errada: é a variância')
    expect(t).toContain('5 questões inéditas')
    expect(t).toContain('"dividiu por n-1"; "elevou ao quadrado"')
    expect(t).toContain('não invente')
    expect(descricaoDaLacuna(p)).toBe(
      `O pedido leva: aula curta + 5 questões de Desvio padrão · o seu engano: ${VARIANCIA}`
    )
  })

  it('com o banco cheio, o pedido é só a aula', () => {
    const cheio = [
      ...sessao,
      ...Array.from({ length: 7 }, () => q('Desvio padrão', 'A', { B: VARIANCIA }))
    ]
    const p = novoPedidoDaLacuna({
      id: 'p2',
      padrao: r.padrao!,
      banca: null,
      formato: 'multipla',
      banco: cheio,
      daSessao: sessao.map((x) => x.id)
    })
    expect(p.lacuna?.doBanco).toHaveLength(6)
    expect(p.itens[0].quantas).toBe(0)
    const t = textoDoPedido(p)
    expect(t).toContain('Faça uma coisa')
    expect(t).not.toContain('questões inéditas')
    expect(descricaoDaLacuna(p)).toBe(
      `O pedido leva: aula curta de Desvio padrão · o seu engano: ${VARIANCIA}`
    )
  })

  it('a pergunta do Gerar comum pede o propósito de cada errada, sem inventar', () => {
    const t = textoDoPedido({
      id: 'g',
      materia: 'Matemática',
      banca: 'FCC',
      formato: 'multipla',
      nivel: 'prova',
      itens: [{ n: 1, texto: 'Frações', quantas: 10 }],
      criadoEm: '2026-12-10T00:00:00Z'
    })
    expect(t).toContain('o mesmo engano, sempre com o mesmo texto')
    expect(t).toContain('não invente')
  })
})

const AULA = {
  titulo: 'Desvio padrão é a raiz da variância',
  exemplo: 'Dados: 2, 4, 4, 4, 5, 5, 7, 9',
  passos: [
    { titulo: 'Média', conta: '40 ÷ 8 = 5' },
    { titulo: 'Variância', conta: '32 ÷ 8 = 4' },
    { titulo: 'Desvio padrão: tire a raiz', conta: '√4 = 2' }
  ],
  engano: 'Você parou no passo 2.',
  teste: {
    pergunta: 'Se a variância é 9, o desvio padrão é',
    opcoes: ['3', '9', '81'],
    certa: '3',
    retornos: { '9': 'Essa é a própria variância.', '81': '81 é 9².', '7': 'fora' }
  }
}

describe('a volta da lacuna', () => {
  const questao = {
    topico: 'Desvio padrão',
    enunciado: 'Qual o desvio padrão de 1, 3?',
    alternativas: { A: '0,5', B: '1', C: '2', D: '3', E: '4' },
    gabarito: 'B',
    resolucao: 'Média 2; variância 1; raiz 1.',
    enganos: { A: 'dividiu por n-1', C: VARIANCIA, B: 'na certa não vale' }
  }
  const resposta = (questoes: unknown[]): string =>
    'Aqui está:\n```json\n' +
    JSON.stringify({ pedido: 'p1', materia: 'Estatística', aula: AULA, questoes }, null, 2) +
    '\n```'

  it('lê a aula; o teste só com a certa entre as opções; retorno só das erradas', () => {
    const a = lerAula(resposta([]))!
    expect(a.titulo).toBe(AULA.titulo)
    expect(a.passos).toHaveLength(3)
    expect(a.teste?.retornos).toEqual({ '9': 'Essa é a própria variância.', '81': '81 é 9².' })
    const semCerta = lerAula(
      JSON.stringify({ aula: { ...AULA, teste: { ...AULA.teste, certa: '4' } } })
    )!
    expect(semCerta.teste).toBeNull()
    expect(lerAula(JSON.stringify({ aula: { titulo: 'x', passos: [] } }))).toBeNull()
    expect(lerAula('nada aqui')).toBeNull()
  })

  it('a chegada: a aula junto com as questões; e só a aula também vale', () => {
    const t = resposta([questao])
    expect(pareceChegada(t)).toBe(true)
    const c = lerChegada(t)
    expect(c.ok && c.chegada.aula?.titulo).toBe(AULA.titulo)
    expect(c.ok && c.chegada.prontas[0].questao.enganos).toEqual({
      A: 'dividiu por n-1',
      C: VARIANCIA
    })
    const so = resposta([])
    expect(pareceChegada(so)).toBe(true)
    const s = lerChegada(so)
    expect(s.ok && s.chegada.prontas).toEqual([])
    expect(s.ok && s.chegada.aula?.passos).toHaveLength(3)
    // sem aula e sem questões continua erro
    expect(lerChegada('{"questoes": []}').ok).toBe(false)
  })

  it('o pedido só da aula fecha sem faltar nada', () => {
    const c = lerChegada(resposta([]))
    if (!c.ok) throw new Error('não leu')
    const conf = conferirChegada(c.chegada, {
      id: 'p1',
      materia: 'Estatística',
      banca: null,
      formato: 'multipla',
      nivel: 'prova',
      itens: [{ n: 1, texto: 'Desvio padrão', quantas: 0 }],
      criadoEm: ''
    })
    expect(conf.faltam).toBe(0)
  })

  it('a lacuna guardada: lê a boa, ignora a quebrada', () => {
    const l = {
      pedidoId: 'p1',
      materia: 'Estatística',
      assunto: 'Desvio padrão',
      engano: VARIANCIA,
      aula: null,
      questoes: ['a'],
      criadaEm: ''
    }
    expect(lerLacunaGuardada(JSON.stringify(l))).toEqual(l)
    expect(lerLacunaGuardada('{')).toBeNull()
    expect(lerLacunaGuardada(null)).toBeNull()
  })

  it('sai da conta junto com o resto', () => {
    expect(chavesDaConta(['lacuna:o1', 'tema'])).toEqual(['lacuna:o1'])
  })
})

describe('conteúdo curado com enganos', () => {
  it('lê o propósito das letras erradas; ignora o da certa e letra inválida', () => {
    const [x] = questoesDoArquivo('treino.json', {
      materia: 'Matemática',
      questoes: [
        {
          enunciado: 'Quanto é 1/2 + 1/3?',
          alternativas: { A: '2/5', B: '5/6', C: '1/6', D: '2/6', E: '1' },
          gabarito: 'B',
          resolucao: 'mmc 6',
          enganos: { A: 'somou em cima e embaixo', B: 'x', F: 'y', C: '' }
        }
      ]
    })
    expect(x.enganos).toEqual({ A: 'somou em cima e embaixo' })
    const [semNada] = questoesDoArquivo('t.json', {
      materia: 'M',
      questoes: [
        {
          enunciado: 'e',
          alternativas: { A: 'a', B: 'b', C: 'c', D: 'd', E: 'e' },
          gabarito: 'A',
          resolucao: 'r'
        }
      ]
    })
    expect(semNada.enganos).toBeUndefined()
  })
})

describe('Resultado em voz alta', () => {
  it('lê o placar, cada assunto e termina dizendo o que falar', () => {
    const falas = falasDoResultado({
      certas: 7,
      total: 10,
      resumo: 'O que puxou para baixo: Unidades de medida.',
      assuntos: [
        { nome: 'SFN', certas: 3, total: 3, erros: [] },
        { nome: 'Pix', certas: 3, total: 4, erros: [] }
      ],
      padrao: null
    } as unknown as Parameters<typeof falasDoResultado>[0])
    expect(falas[0]).toBe('Acertou sete de dez.')
    expect(falas.some((x) => x.startsWith('SFN') && x.includes('três de três'))).toBe(true)
    expect(falas[falas.length - 1]).toMatch(/repetir.*concluir/)
  })
  it('com as erradas: depois do placar, avisa e lê cada uma; os assuntos no fim', () => {
    const r = {
      certas: 1,
      total: 2,
      resumo: '',
      assuntos: [{ nome: 'SFN', certas: 1, total: 2, erros: [] }],
      padrao: null
    } as unknown as Parameters<typeof falasDoResultado>[0]
    const falas = falasDoResultado(r, ['Questão 2. X.', 'Você marcou letra Á.'])
    expect(falas.slice(0, 4)).toEqual([
      'Acertou um de dois.',
      ANTES_DAS_ERRADAS,
      'Questão 2. X.',
      'Você marcou letra Á.'
    ])
    expect(falas[4]).toMatch(/^SFN/)
    expect(falasDoResultado(r)).not.toContain(ANTES_DAS_ERRADAS)
    expect(falasDoResultado({ ...r, certas: 0 })[0]).toBe('Nenhuma certa de dois.')
  })
})
