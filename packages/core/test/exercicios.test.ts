import { describe, expect, it } from 'vitest'
import {
  cabecalhoDaLista,
  comoNumero,
  conferir,
  digitar,
  editalEscola,
  ehCrianca,
  lerExercicios,
  nomePadrao,
  notaDaLista,
  ordenarListas,
  pareceExercicios,
  pedidoDeExercicios,
  perfilEscola,
  situacaoDaLista,
  tecladoDe,
  teclasDe,
  tituloDaEscola,
  validarExercicio,
  type ListaDeExercicios,
  type Tentativa
} from '../src/exercicios'
import {
  FILA_VAZIA,
  contar,
  enfileirar,
  lerFila,
  lotes,
  semTentativasDe,
  tentativasNaFila,
  type ItemDaFila
} from '../src/fila'
import { pareceChegada } from '../src/gerarComIa'

const ex = (resposta: string, unidade: string | null = null) => ({ resposta, unidade })

describe('conferir a resposta', () => {
  it('número vale pelo valor, do jeito brasileiro', () => {
    expect(conferir('63', ex('63'))).toBe(true)
    expect(conferir(' 63 ', ex('63'))).toBe(true)
    expect(conferir('63,0', ex('63'))).toBe(true)
    expect(conferir('53', ex('63'))).toBe(false)
    expect(conferir('2,5', ex('2,5'))).toBe(true)
    expect(conferir('2.5', ex('2,5'))).toBe(true)
    expect(conferir('1.000', ex('1000'))).toBe(true)
    expect(conferir('1000', ex('1.000'))).toBe(true)
    expect(conferir('', ex('0'))).toBe(false)
  })
  it('aceita a unidade e um número só no meio de palavras', () => {
    expect(conferir('63 figurinhas', ex('63', 'figurinhas'))).toBe(true)
    expect(conferir('63 Figurínhas', ex('63', 'figurinhas'))).toBe(true)
    expect(conferir('R$ 5,00', ex('5'))).toBe(true)
    expect(conferir('6 e 3', ex('63'))).toBe(false)
  })
  it('palavra sem ligar para acento, maiúscula e ponto; várias aceitas', () => {
    expect(conferir('Sessenta e tres.', ex('63|sessenta e três'))).toBe(true)
    expect(conferir('63', ex('63|sessenta e três'))).toBe(true)
    expect(conferir('Brasília', ex('brasilia'))).toBe(true)
    expect(conferir('Brasil', ex('brasilia'))).toBe(false)
  })
  it('lê números', () => {
    expect(comoNumero('-3')).toBe(-3)
    expect(comoNumero('1.234,5')).toBe(1234.5)
    expect(comoNumero('3/4')).toBeNull()
    expect(comoNumero('abc')).toBeNull()
  })
  it('teclado de números (com vírgula só quando precisa) ou de letras', () => {
    const n = { tipo: 'numeros', virgula: false, menos: false }
    expect(tecladoDe({ resposta: '63' })).toEqual(n)
    expect(tecladoDe({ resposta: '2,5' })).toEqual({ ...n, virgula: true })
    expect(tecladoDe({ resposta: '-3' })).toEqual({ ...n, menos: true })
    expect(tecladoDe({ resposta: '63|sessenta e três' })).toEqual(n)
    expect(tecladoDe({ resposta: 'azul' })).toEqual({
      tipo: 'letras',
      virgula: false,
      menos: false
    })
  })
  it('as teclas, de 3 em 3, com vírgula e menos só quando precisa', () => {
    expect(teclasDe({ virgula: false, menos: false })).toHaveLength(12)
    expect(teclasDe({ virgula: false, menos: false }).at(-1)).toBe('')
    expect(teclasDe({ virgula: true, menos: false }).at(-1)).toBe(',')
    expect(teclasDe({ virgula: false, menos: true }).at(-1)).toBe('menos')
    const duas = teclasDe({ virgula: true, menos: true })
    expect(duas).toHaveLength(15)
    expect(duas).toContain(',')
    expect(duas).toContain('menos')
  })
  it('digitar: o menos troca o sinal, a vírgula entra uma vez', () => {
    expect(digitar('3', 'menos')).toBe('-3')
    expect(digitar('-3', 'menos')).toBe('3')
    expect(digitar('', 'menos')).toBe('-')
    expect(digitar('2,5', ',')).toBe('2,5')
    expect(digitar('2', ',')).toBe('2,')
    expect(digitar('63', 'apagar')).toBe('6')
    expect(conferir(digitar(digitar('', '3'), 'menos'), ex('-3'))).toBe(true)
  })
})

const lista = (id: string, criadaEm: string, n = 3): ListaDeExercicios => ({
  id,
  nome: 'Matemática · tarefa',
  criadaEm,
  exercicios: Array.from({ length: n }, (_, i) => ({
    id: `${id}-${i + 1}`,
    listaId: id,
    n: i + 1,
    enunciado: `Quanto é ${i} + 1?`,
    resposta: String(i + 1),
    unidade: null,
    dica: null,
    deQuem: 'professor' as const,
    conferido: true
  }))
})
const t = (exercicioId: string, certa: boolean, quando: string): Tentativa => ({
  id: `${exercicioId}@${quando}`,
  exercicioId,
  digitada: 'x',
  certa,
  quando
})

describe('andamento da lista', () => {
  it('conta de primeira, feitos e o próximo', () => {
    const l = lista('a', '2026-12-09')
    const ts = [
      t('a-1', true, '1'),
      t('a-2', false, '2'),
      t('a-2', true, '3') // acertou na segunda: feito, não de primeira
    ]
    const s = situacaoDaLista(l, ts)
    expect(s).toMatchObject({
      total: 3,
      feitos: 2,
      dePrimeira: 1,
      comecada: true,
      terminada: false,
      proximo: 2
    })
    expect(notaDaLista(s)).toBe('1/3')
    const fim = situacaoDaLista(l, [...ts, t('a-3', true, '4')])
    expect(fim.terminada).toBe(true)
    expect(fim.proximo).toBeNull()
  })
  it('a primeira tentativa é a mais antiga, venha em que ordem vier', () => {
    const l = lista('a', '2026-12-09', 1)
    expect(situacaoDaLista(l, [t('a-1', true, '2'), t('a-1', false, '1')]).dePrimeira).toBe(0)
  })
  it('por fazer primeiro (a mais nova antes), depois as feitas', () => {
    const velha = lista('v', '2026-12-01', 1)
    const nova = lista('n', '2026-12-09', 1)
    const feita = lista('f', '2026-12-05', 1)
    const r = ordenarListas([velha, feita, nova], [t('f-1', true, '1')])
    expect(r.porFazer.map((l) => l.id)).toEqual(['n', 'v'])
    expect(r.feitas.map((l) => l.id)).toEqual(['f'])
  })
  it('nome e cabeçalho', () => {
    expect(nomePadrao(new Date(2026, 11, 9))).toBe('Tarefa de 9/12')
    expect(cabecalhoDaLista('Matemática · tarefa de 9/12')).toBe('MATEMÁTICA')
  })
})

describe('o objetivo escola', () => {
  it('guarda só nome, ano e quando autorizou', () => {
    const e = editalEscola({
      crianca: { nome: ' Gabriel ', ano: '4º ano', autorizadoEm: '2026-12-09T20:00:00Z' }
    })
    expect(e.nome).toBe('Gabriel · 4º ano')
    expect(e.materias).toEqual([])
    expect(perfilEscola(e)?.crianca).toEqual({
      nome: 'Gabriel',
      ano: '4º ano',
      autorizadoEm: '2026-12-09T20:00:00Z'
    })
    expect(ehCrianca(e)).toBe(true)
  })
  it('sem criança é a própria pessoa; outro objetivo não é escola', () => {
    expect(perfilEscola(editalEscola({ crianca: null }))).toEqual({ crianca: null })
    expect(tituloDaEscola(null)).toBe('Tarefa da escola')
    expect(perfilEscola({ nome: 'Banestes', materias: [] })).toBeNull()
    expect(ehCrianca({ escola: { crianca: { nome: 'Gabriel' } } })).toBe(false)
  })
})

describe('exercício digitado ou da IA', () => {
  it('confere o que falta', () => {
    expect(validarExercicio({ enunciado: 'oi', resposta: '1' })).toEqual({
      ok: false,
      motivo: 'sem a pergunta'
    })
    expect(validarExercicio({ enunciado: 'Quanto é 2 + 2?', resposta: ' | ' })).toEqual({
      ok: false,
      motivo: 'sem a resposta'
    })
    const v = validarExercicio({
      enunciado: ' Quanto é 2 + 2? ',
      resposta: ' 4 | quatro ',
      dica: ' '
    })
    expect(v).toEqual({
      ok: true,
      exercicio: {
        enunciado: 'Quanto é 2 + 2?',
        resposta: '4|quatro',
        unidade: null,
        dica: null,
        deQuem: 'professor',
        conferido: true
      }
    })
  })
  it('a da IA fica por conferir', () => {
    const v = validarExercicio({ enunciado: 'Quanto é 2 + 2?', resposta: '4', deQuem: 'ia' })
    expect(v.ok && v.exercicio.conferido).toBe(false)
  })
})

describe('o pedido e a resposta da IA', () => {
  it('o pedido diz a fonte, o ano e o formato', () => {
    const p = pedidoDeExercicios({ fonte: 'foto', ano: '4º ano' })
    expect(p).toContain('foto da folha')
    expect(p).toContain('4º ano')
    expect(p).toContain('"da_folha": true')
    expect(pedidoDeExercicios({ fonte: 'texto', ano: null })).toContain('Logo abaixo')
  })
  it('lê os exercícios, um por um, e o que ficou de fora', () => {
    const resposta = [
      'Aqui está:',
      '```json',
      '{"exercicios": [',
      ' {"enunciado": "Quanto é 3 × 8?", "resposta": "24", "unidade": "", "dica": "Pense em 8 + 8 + 8.", "da_folha": true},',
      ' {"enunciado": "A Ana tinha 45 figurinhas e ganhou mais 18. Com quantas ficou?", "resposta": 63, "unidade": "figurinhas", "dica": "Some.", "da_folha": false},',
      ' {"enunciado": "Sem resposta?", "resposta": ""},',
      ' {"enunciado": "Metade de 5?", "resposta": 2.5}',
      '], "fora": ["3) desenhe um quadrado"]}',
      '```'
    ].join('\n')
    expect(pareceExercicios(resposta)).toBe(true)
    expect(pareceChegada(resposta)).toBe(false)
    const r = lerExercicios(resposta)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.chegada.prontos.map((e) => [e.resposta, e.deQuem, e.conferido])).toEqual([
      ['24', 'professor', true],
      ['63', 'ia', false],
      ['2,5', 'ia', false]
    ])
    expect(r.chegada.prontos[1]!.unidade).toBe('figurinhas')
    expect(r.chegada.fora).toEqual([{ n: 3, motivo: 'sem a resposta' }])
    expect(r.chegada.deixados).toEqual(['3) desenhe um quadrado'])
    expect(r.chegada.cortada).toBe(false)
  })
  it('resposta cortada: vale o que fechou', () => {
    const r = lerExercicios(
      '{"exercicios": [{"enunciado": "Quanto é 1 + 1?", "resposta": "2"}, {"enunciado": "Quanto'
    )
    expect(r.ok && r.chegada.prontos.length).toBe(1)
    expect(r.ok && r.chegada.cortada).toBe(true)
  })
  it('sem a lista, explica', () => {
    expect(lerExercicios('não sei')).toEqual({
      ok: false,
      erro: expect.stringContaining('Não achei')
    })
  })
})

describe('tentativas na fila', () => {
  const tentativa = (id: string, exercicio: string): ItemDaFila => ({
    tipo: 'tentativa',
    id,
    exercicio_id: exercicio,
    digitada: '63',
    certa: true,
    segundos: 12,
    respondida_em: '2026-12-09T10:00:00.000Z'
  })
  it('vão para a tabela delas, contam como respostas e sobrevivem à leitura', () => {
    const f = [tentativa('t1', 'e1'), tentativa('t2', 'e2')].reduce(enfileirar, FILA_VAZIA)
    const l = lotes(f)
    expect(l).toHaveLength(1)
    expect(l[0]).toMatchObject({ tabela: 'tentativas_de_exercicio', conflito: 'id', ignorar: true })
    expect(l[0]!.linhas[0]).not.toHaveProperty('tipo')
    expect(contar(f).respostas).toBe(2)
    expect(tentativasNaFila(lerFila(JSON.stringify(f))).map((x) => x.id)).toEqual(['t1', 't2'])
  })
  it('apagar a lista tira as tentativas dos exercícios dela', () => {
    const f = [tentativa('t1', 'e1'), tentativa('t2', 'e2')].reduce(enfileirar, FILA_VAZIA)
    expect(tentativasNaFila(semTentativasDe(f, ['e1'])).map((x) => x.id)).toEqual(['t2'])
    expect(semTentativasDe(f, ['zz'])).toBe(f)
  })
})

describe('no aparelho', () => {
  it('os exercícios saem do aparelho junto com a conta', async () => {
    const { chavesDaConta } = await import('../src/aparelho')
    expect(chavesDaConta(['exercicios:o1', 'tema'])).toEqual(['exercicios:o1'])
  })
})
