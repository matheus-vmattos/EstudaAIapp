import { describe, expect, it } from 'vitest'
import {
  buscarComEtag,
  juntarPedidos,
  nomeDoGuardado,
  type Guardado,
  type Meios,
  type RespostaHttp
} from '../src/conteudoEmCache'

const resposta = (status: number, texto = '', etag: string | null = null): RespostaHttp => ({
  status,
  ok: status >= 200 && status < 300,
  etag,
  texto: async () => texto
})

function meios(servidor: (h: Record<string, string>) => RespostaHttp | Error) {
  const disco = new Map<string, Guardado>()
  const pedidos: Record<string, string>[] = []
  const m: Meios = {
    pedir: async (_u, h) => {
      pedidos.push(h)
      const r = servidor(h)
      if (r instanceof Error) throw r
      return r
    },
    ler: async (u) => disco.get(u) ?? null,
    guardar: async (u, g) => void disco.set(u, g)
  }
  return { m, disco, pedidos }
}

describe('conteúdo da caixa com etiqueta', () => {
  it('baixa a primeira vez e guarda; depois pergunta e usa o guardado', async () => {
    const { m, pedidos } = meios((h) =>
      h['If-None-Match'] === '"v1"' ? resposta(304) : resposta(200, '{"a":1}', '"v1"')
    )
    expect(await buscarComEtag('u', m)).toBe('{"a":1}')
    expect(await buscarComEtag('u', m)).toBe('{"a":1}')
    expect(pedidos).toEqual([{}, { 'If-None-Match': '"v1"' }])
  })

  it('mudou: baixa o novo e troca o guardado', async () => {
    let versao = 1
    const { m, disco } = meios((h) =>
      h['If-None-Match'] === `"v${versao}"`
        ? resposta(304)
        : resposta(200, `t${versao}`, `"v${versao}"`)
    )
    await buscarComEtag('u', m)
    versao = 2
    expect(await buscarComEtag('u', m)).toBe('t2')
    expect(disco.get('u')).toEqual({ etag: '"v2"', texto: 't2' })
  })

  it('sem internet ou servidor fora: vale o guardado; sem guardado, falha', async () => {
    let fora = false
    const { m } = meios(() =>
      fora ? new TypeError('Network request failed') : resposta(200, 'x', '"e"')
    )
    await expect(buscarComEtag('u', meios(() => new TypeError('sem rede')).m)).rejects.toThrow()
    await buscarComEtag('u', m)
    fora = true
    expect(await buscarComEtag('u', m)).toBe('x')
    const cinco = meios((h) => (h['If-None-Match'] ? resposta(503) : resposta(200, 'y', '"e"')))
    await buscarComEtag('u', cinco.m)
    expect(await buscarComEtag('u', cinco.m)).toBe('y')
  })

  it('arquivo que sumiu (404) não volta do guardado', async () => {
    let some = false
    const { m } = meios(() => (some ? resposta(404) : resposta(200, 'x', '"e"')))
    await buscarComEtag('u', m)
    some = true
    await expect(buscarComEtag('u', m)).rejects.toThrow('404')
  })

  it('pedidos iguais ao mesmo tempo viram um', async () => {
    let n = 0
    let t = 0
    const buscar = juntarPedidos(
      async (u) => {
        n++
        return u + n
      },
      { ms: 1000, agora: () => t }
    )
    const [a, b] = await Promise.all([buscar('caixa'), buscar('caixa')])
    expect([a, b, n]).toEqual(['caixa1', 'caixa1', 1])
    t = 500
    expect(await buscar('caixa')).toBe('caixa1')
    t = 2000
    expect(await buscar('caixa')).toBe('caixa2')
  })

  it('pedido que falhou não fica guardado', async () => {
    let n = 0
    const buscar = juntarPedidos(async () => {
      if (++n === 1) throw new Error('x')
      return 'ok'
    })
    await expect(buscar('u')).rejects.toThrow()
    expect(await buscar('u')).toBe('ok')
  })

  it('nome de arquivo estável e seguro', () => {
    const a = nomeDoGuardado('https://raw.githubusercontent.com/o/r/main/conteudo/caixa.json')
    expect(a).toBe(nomeDoGuardado('https://raw.githubusercontent.com/o/r/main/conteudo/caixa.json'))
    expect(a).toMatch(/^[a-z0-9]+-caixa\.json$/)
    expect(nomeDoGuardado('https://x/a/caixa.json')).not.toBe(a)
  })
})
