import { describe, expect, it } from 'vitest'
import { lerEmLotes } from '../src/lotes'

/** um "servidor" que corta em 1.000 linhas, como a produção */
function servidor(total: number, maxRows = 1000) {
  const linhas = Array.from({ length: total }, (_, i) => i)
  const pedidos: [number, number][] = []
  const pedir = async (de: number, ate: number) => {
    pedidos.push([de, ate])
    return { data: linhas.slice(de, Math.min(ate + 1, de + maxRows)), error: null }
  }
  return { pedir, pedidos }
}

describe('lerEmLotes', () => {
  it('traz tudo quando passa de 1.000 (o corte da produção)', async () => {
    const s = servidor(2500)
    const r = await lerEmLotes(s.pedir)
    expect(r.data).toHaveLength(2500)
    expect(r.data?.[2499]).toBe(2499)
    expect(s.pedidos).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999]
    ])
  })

  it('um pedido só quando cabe num lote', async () => {
    const s = servidor(11)
    const r = await lerEmLotes(s.pedir)
    expect(r.data).toHaveLength(11)
    expect(s.pedidos).toHaveLength(1)
  })

  it('exatamente 1.000: confere o lote seguinte, vazio, e para', async () => {
    const s = servidor(1000)
    const r = await lerEmLotes(s.pedir)
    expect(r.data).toHaveLength(1000)
    expect(s.pedidos).toHaveLength(2)
  })

  it('vazio', async () => {
    expect((await lerEmLotes(servidor(0).pedir)).data).toEqual([])
  })

  it('erro em qualquer lote: devolve o erro, nunca metade calada', async () => {
    let n = 0
    const r = await lerEmLotes(async (de, ate) =>
      ++n === 2
        ? { data: null, error: { message: 'rede' } }
        : { data: Array.from({ length: ate - de + 1 }, () => 1), error: null }
    )
    expect(r).toEqual({ data: null, error: { message: 'rede' } })
  })

  it('respeita o máximo', async () => {
    const s = servidor(10_000)
    const r = await lerEmLotes(s.pedir, { maximo: 2500 })
    expect(r.data).toHaveLength(2500)
    expect(s.pedidos.at(-1)).toEqual([2000, 2499])
  })
})
