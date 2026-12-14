import { describe, expect, it } from 'vitest'
import banestes from '../catalogo/banestes-tb.json'
import {
  conferirChegada,
  distribuir,
  itensDaMateria,
  lerChegada,
  motivosAgrupados,
  novoPedido,
  pareceChegada,
  pedidoDaChegada,
  pedidoDasQueFaltam,
  rotuloDoItem,
  sessoesDe,
  textoDoPedido,
  totalDoPedido,
  pedidoDoTexto,
  type PedidoParaIa
} from '../src/gerarComIa'

const etica = (banestes as { materias: { nome: string; texto: string }[] }).materias.find((m) =>
  m.nome.startsWith('Ética')
)!

const pacote = (): PedidoParaIa =>
  novoPedido({
    id: 'p1',
    materia: etica,
    banca: 'FCC',
    modo: 'pacote',
    nivel: 'prova',
    agora: new Date('2026-12-08T12:00:00Z')
  })

const questao = (n: number, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  item: 1,
  topico: 'Conflito de interesses',
  enunciado: `Enunciado ${n}`,
  alternativas: { A: 'um', B: 'dois', C: 'três', D: 'quatro', E: 'cinco' },
  gabarito: 'C',
  resolucao: 'Porque sim.',
  enganos: { A: 'achou que A', C: 'não vale: é o gabarito', Z: 'letra que não existe' },
  ...extra
})

const resposta = (
  qs: unknown[],
  cabeca = '"pedido": "p1", "materia": "Ética, Compliance e ESG",'
): string => '```json\n{' + cabeca + ' "questoes": ' + JSON.stringify(qs, null, 2) + '}\n```'

describe('o pedido', () => {
  it('pacote: 30 questões por todos os itens do edital, os primeiros com a sobra', () => {
    const p = pacote()
    const itens = itensDaMateria(etica.texto)
    expect(p.itens.map((i) => i.n)).toEqual(itens.map((_, i) => i + 1))
    expect(totalDoPedido(p)).toBe(30)
    expect(distribuir(30, 13)).toEqual([3, 3, 3, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2])
    expect(p.formato).toBe('multipla')
  })

  it('um tópico: só o item escolhido, com quantas', () => {
    const p = novoPedido({
      id: 'p2',
      materia: etica,
      banca: 'FCC',
      modo: 'topico',
      item: 2,
      quantas: 20,
      nivel: 'nivelamento'
    })
    expect(p.itens).toHaveLength(1)
    expect(p.itens[0]).toMatchObject({ n: 3, quantas: 20 })
    expect(textoDoPedido(p)).toContain('Todas sobre este item do edital (item 3)')
    expect(textoDoPedido(p)).toContain('nivelamento')
  })

  it('o texto leva o id, a lista de itens, o estilo FCC e pede texto sem LaTeX', () => {
    const t = textoDoPedido(pacote())
    expect(t).toContain('"pedido": "p1"')
    expect(t).toContain('Crie 30 questões inéditas de Ética, Compliance e ESG, da banca FCC.')
    expect(t).toMatch(/^1\. Ética e moral.* — 3 questões$/m)
    expect(t).toContain('Estilo FCC')
    expect(t).toContain('sem LaTeX')
    expect(t).toContain('"enganos"')
  })

  it('pede a resposta como arquivo; sem arquivo, o bloco numa linha só', () => {
    const t = textoDoPedido(pacote())
    expect(t).toContain('ARQUIVO para baixar, chamado estudaai-questoes.json')
    expect(t).toContain('numa linha só (sem quebras de linha)')
    expect(t).toContain('não escreva as questões nem o gabarito.')
  })

  it('o rótulo curto do item', () => {
    expect(rotuloDoItem('Ética e moral: conceitos, princípios e aplicação')).toBe('Ética e moral')
  })
})

describe('a volta', () => {
  it('aproveita as boas e diz por que cada uma ficou de fora', () => {
    const r = lerChegada(
      resposta([
        questao(1),
        questao(2, { gabarito: 'F' }),
        questao(3, { enunciado: '' }),
        questao(4)
      ])
    )
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.chegada.pedidoId).toBe('p1')
    expect(r.chegada.prontas.map((p) => p.n)).toEqual([1, 4])
    expect(r.chegada.fora).toEqual([
      { n: 2, motivo: 'sem o gabarito entre as letras' },
      { n: 3, motivo: 'sem enunciado' }
    ])
    // engano só nas letras erradas
    expect(r.chegada.prontas[0].questao.enganos).toEqual({ A: 'achou que A' })
    expect(r.chegada.prontas[0].questao.item).toBe(1)
    expect(r.chegada.cortada).toBe(false)
  })

  it('resposta cortada no meio: valem as que fecharam', () => {
    const inteira = resposta([questao(1), questao(2), questao(3)])
    const cortada = inteira.slice(0, inteira.indexOf('Enunciado 3') + 5)
    const r = lerChegada(cortada)
    expect(r.ok && r.chegada.prontas.length).toBe(2)
    expect(r.ok && r.chegada.cortada).toBe(true)
  })

  it('sem questões: erro claro', () => {
    expect(lerChegada('Claro! Aqui estão suas questões.')).toEqual({
      ok: false,
      erro: 'Não achei as questões na resposta. Copie a resposta inteira da IA.'
    })
  })

  it('reconhece a resposta no Compartilhar', () => {
    expect(pareceChegada(resposta([questao(1)]))).toBe(true)
    expect(pareceChegada('https://youtube.com/watch?v=1')).toBe(false)
  })
})

describe('a conferência', () => {
  it('tira repetidas e formato errado; diz quantas e quais itens faltam', () => {
    const p = pacote()
    const r = lerChegada(
      resposta([
        questao(1, { item: 1 }),
        questao(1, { item: 1, enunciado: '  ENUNCIADO   1 ' }),
        questao(2, { item: 2, alternativas: { C: 'Certo', E: 'Errado' }, gabarito: 'E' }),
        questao(3, { item: 2 }),
        questao(9, { item: 3 })
      ])
    )
    if (!r.ok) throw new Error(r.erro)
    const ja = [
      {
        enunciado: 'Enunciado 9',
        alternativas: [
          { letra: 'A', texto: 'um' },
          { letra: 'B', texto: 'dois' },
          { letra: 'C', texto: 'três' },
          { letra: 'D', texto: 'quatro' },
          { letra: 'E', texto: 'cinco' }
        ]
      }
    ]
    const c = conferirChegada(r.chegada, p, ja)
    expect(c.prontas.map((q) => q.enunciado)).toEqual(['Enunciado 1', 'Enunciado 3'])
    expect(c.fora).toEqual([
      { n: 2, motivo: 'repetida na resposta' },
      { n: 3, motivo: 'veio certo/errado, e a prova é de A a E' },
      { n: 5, motivo: 'igual a uma que você já tem' }
    ])
    expect(motivosAgrupados([...c.fora, { motivo: 'repetida na resposta' }])).toEqual([
      '2 ficaram de fora: repetida na resposta',
      '1 ficou de fora: veio certo/errado, e a prova é de A a E',
      '1 ficou de fora: igual a uma que você já tem'
    ])
    expect(c.faltam).toBe(28)
    expect(c.itensQueFaltam.reduce((s, i) => s + i.quantas, 0)).toBe(28)
    expect(c.itensQueFaltam.slice(0, 3).map((i) => [i.n, i.quantas])).toEqual([
      [1, 2],
      [2, 2],
      [3, 3]
    ])
    const outro = pedidoDasQueFaltam(p, c, 'p2')!
    expect(totalDoPedido(outro)).toBe(28)
    expect(textoDoPedido(outro)).toContain('"pedido": "p2"')
  })

  it('a sem número de item tira dos últimos itens, para o total fechar', () => {
    const p = novoPedido({ id: 'p', materia: etica, banca: 'FCC', modo: 'pacote', nivel: 'prova' })
    const qs = Array.from({ length: 5 }, (_, i) => questao(i, { item: undefined }))
    const r = lerChegada(resposta(qs))
    if (!r.ok) throw new Error(r.erro)
    const c = conferirChegada(r.chegada, p)
    expect(c.faltam).toBe(25)
    expect(c.itensQueFaltam.reduce((s, i) => s + i.quantas, 0)).toBe(25)
    expect(c.itensQueFaltam[0]).toMatchObject({ n: 1, quantas: 3 })
  })

  it('acha o pedido pelo id, pela matéria ou o mais novo', () => {
    const a = { ...pacote(), id: 'a', criadoEm: '2026-12-01T00:00:00Z' }
    const b = { ...pacote(), id: 'b', materia: 'Português', criadoEm: '2026-12-02T00:00:00Z' }
    const base = { prontas: [], fora: [], cortada: false }
    expect(pedidoDaChegada({ ...base, pedidoId: 'a', materia: null }, [a, b])?.id).toBe('a')
    expect(
      pedidoDaChegada({ ...base, pedidoId: 'x', materia: 'ÉTICA, COMPLIANCE E ESG' }, [a, b])?.id
    ).toBe('a')
    expect(pedidoDaChegada({ ...base, pedidoId: null, materia: null }, [a, b])?.id).toBe('b')
    expect(pedidoDaChegada({ ...base, pedidoId: null, materia: null }, [])).toBeNull()
  })

  it('sessões', () => {
    expect(sessoesDe(28)).toBe('dá para 2 sessões de 10')
    expect(sessoesDe(7)).toBe('dá para 1 sessão de 7')
  })
})

describe('pedidoDoTexto', () => {
  it('acha o id do pedido na resposta, com aspas curvas ou numa linha só', () => {
    expect(pedidoDoTexto('{"pedido": "pmj3k9x0a1", "materia": "Português", "questoes": []}')).toBe(
      'pmj3k9x0a1'
    )
    expect(pedidoDoTexto('{“pedido”:“p1”,“questoes”:[]}')).toBe('p1')
    expect(pedidoDoTexto('Olá, tudo bem?')).toBeNull()
    expect(pedidoDoTexto('{"pedido": "outra coisa"}')).toBeNull()
  })
})
