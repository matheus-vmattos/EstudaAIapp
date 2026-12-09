import { describe, expect, it } from 'vitest'
import {
  FILA_VAZIA,
  aposEnvio,
  contar,
  diasNaFila,
  enfileirar,
  espera,
  lerFila,
  lotes,
  respostasNaFila,
  resultado,
  revisoesNaFila,
  separar,
  tentarDeNovo,
  type Fila,
  type ItemDaFila
} from '../src/fila'

const resposta = (id: string, objetivo = 'o1'): ItemDaFila => ({
  tipo: 'resposta',
  id,
  objetivo_id: objetivo,
  questao_id: 'q' + id,
  materia: 'Português',
  topico: null,
  marcada: 'A',
  certa: true,
  segundos: 30,
  respondida_em: '2026-12-09T10:00:00.000Z'
})
const revisao = (cartao: string, quando: string): ItemDaFila => ({
  tipo: 'revisao',
  objetivo_id: 'o1',
  cartao_id: cartao,
  agenda: { due: quando },
  primeira_revisao: '2026-12-01T10:00:00.000Z',
  atualizado_em: quando
})
const dia = (d: string): ItemDaFila => ({ tipo: 'dia', dia: d })

const encher = (...itens: ItemDaFila[]): Fila => itens.reduce(enfileirar, FILA_VAZIA)

describe('fila de envio', () => {
  it('junta a mesma revisão e o mesmo dia; respostas ficam todas', () => {
    const f = encher(
      resposta('1'),
      dia('2026-12-09'),
      revisao('c1', 't1'),
      resposta('2'),
      dia('2026-12-09'),
      revisao('c1', 't2')
    )
    expect(f.pendentes).toHaveLength(4)
    expect(contar(f)).toEqual({
      respostas: 2,
      revisoes: 1,
      itens: 3,
      respostasRecusadas: 0,
      revisoesRecusadas: 0,
      recusados: 0
    })
    const rev = revisoesNaFila(f, 'o1')
    expect(rev).toHaveLength(1)
    expect(rev[0]!.atualizado_em).toBe('t2')
  })

  it('um pedido por tabela, sem o campo tipo', () => {
    const f = encher(resposta('1'), resposta('2'), revisao('c1', 't1'), dia('2026-12-09'))
    const ls = lotes(f)
    expect(ls.map((l) => [l.tabela, l.linhas.length, l.ignorar])).toEqual([
      ['respostas', 2, true],
      ['revisoes_de_cartao', 1, false],
      ['dias_de_estudo', 1, true]
    ])
    expect(ls[0]!.conflito).toBe('id')
    expect(ls[0]!.linhas[0]).not.toHaveProperty('tipo')
    expect(ls[0]!.linhas[0]).toMatchObject({ id: '1', respondida_em: '2026-12-09T10:00:00.000Z' })
  })

  it('lotes grandes são quebrados', () => {
    const f = encher(...Array.from({ length: 1201 }, (_, i) => resposta(String(i))))
    expect(lotes(f).map((l) => l.linhas.length)).toEqual([500, 500, 201])
  })

  it('ok tira da fila só a versão enviada', () => {
    let f = encher(revisao('c1', 't1'), resposta('1'))
    const [r, v] = lotes(f)
    // enquanto ia, a pessoa revisou o cartão de novo
    f = enfileirar(f, revisao('c1', 't2'))
    f = aposEnvio(f, r!.enviados, 'ok')
    f = aposEnvio(f, v!.enviados, 'ok')
    expect(f.pendentes.map((p) => p.item)).toEqual([revisao('c1', 't2')])
  })

  it('rede não conta tentativa; recusa conta e para na terceira', () => {
    let f = encher(resposta('1'))
    const env = lotes(f)[0]!.enviados
    f = aposEnvio(f, env, 'rede')
    expect(f.pendentes[0]!.tentativas).toBe(0)
    f = aposEnvio(f, env, 'recusado')
    f = aposEnvio(f, env, 'recusado')
    expect(f.pendentes[0]!.recusado).toBe(false)
    f = aposEnvio(f, env, 'recusado')
    expect(f.pendentes[0]!.recusado).toBe(true)
    expect(contar(f)).toMatchObject({ recusados: 1, respostasRecusadas: 1 })
    expect(lotes(f)).toEqual([])
    f = tentarDeNovo(f)
    expect(f.pendentes[0]).toMatchObject({ recusado: false, tentativas: 0 })
    expect(lotes(f)).toHaveLength(1)
  })

  it('separa um lote em pedidos de uma linha', () => {
    const f = encher(resposta('1'), resposta('2'))
    const partes = separar(lotes(f)[0]!)
    expect(partes.map((p) => [p.linhas.length, p.enviados.length])).toEqual([
      [1, 1],
      [1, 1]
    ])
    expect(aposEnvio(f, partes[0]!.enviados, 'ok').pendentes).toHaveLength(1)
  })

  it('classifica o que voltou da nuvem', () => {
    expect(resultado({ error: null, status: 201 })).toBe('ok')
    expect(resultado({ error: { message: 'TypeError: Network request failed' }, status: 0 })).toBe(
      'rede'
    )
    expect(resultado({ error: {}, status: 401 })).toBe('rede')
    expect(resultado({ error: {}, status: 429 })).toBe('rede')
    expect(resultado({ error: {}, status: 503 })).toBe('rede')
    expect(resultado({ error: {}, status: 403 })).toBe('recusado')
    expect(resultado({ error: {}, status: 400 })).toBe('recusado')
    expect(resultado({ error: {}, status: 409 })).toBe('recusado')
  })

  it('espera cresce até 5 minutos', () => {
    expect([0, 1, 2, 10].map(espera)).toEqual([5000, 10000, 20000, 300000])
  })

  it('lê o que guardou e ignora o que não entende', () => {
    const f = encher(resposta('1'), dia('2026-12-09'))
    expect(lerFila(JSON.stringify(f))).toEqual(f)
    expect(lerFila(null)).toEqual(FILA_VAZIA)
    expect(lerFila('{quebrado')).toEqual(FILA_VAZIA)
    expect(lerFila('{"pendentes":"x"}')).toEqual(FILA_VAZIA)
    const estranha = lerFila(
      JSON.stringify({ pendentes: [{ item: { tipo: 'outro' }, n: 1 }, f.pendentes[0]] })
    )
    expect(estranha.pendentes).toHaveLength(1)
    expect(estranha.proximo).toBe(2)
  })

  it('separa o que é de cada objetivo', () => {
    const f = encher(resposta('1', 'o1'), resposta('2', 'o2'), dia('2026-12-08'))
    expect(respostasNaFila(f, 'o2').map((r) => r.id)).toEqual(['2'])
    expect(diasNaFila(f)).toEqual(['2026-12-08'])
  })
})
