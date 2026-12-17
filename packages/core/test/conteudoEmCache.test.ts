import { describe, expect, it } from 'vitest'
import {
  buscarComEtag,
  criarBuscadorDaCaixa,
  enderecoDaArvore,
  shaDoGit,
  versoesDaArvore,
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

const BASE = 'https://raw.githubusercontent.com/dono/repo/main/conteudo/'
const ARVORE = 'https://api.github.com/repos/dono/repo/git/trees/main:conteudo'

const arq = (texto: string) => ({ sha: shaDoGit(texto), texto })

describe('caixa pela lista de versões', () => {
  it('sha do Git igual ao do git hash-object', () => {
    expect(shaDoGit('')).toBe('e69de29bb2d1d6434b8b29ae775ad8c2e48c5391')
    expect(shaDoGit('ação ✓ 𝑥\n')).toBe('853ab573abdbdb17e2ff29c3b6afcc4112602dff')
  })

  it('monta o endereço da árvore e lê as versões', () => {
    expect(enderecoDaArvore(BASE)).toBe(ARVORE)
    expect(enderecoDaArvore('https://exemplo.com/x/')).toBeNull()
    const v = versoesDaArvore(
      JSON.stringify({
        tree: [
          { path: 'a.json', type: 'blob', sha: 's1' },
          { path: 'd', type: 'tree', sha: 'x' }
        ]
      })
    )
    expect([...(v ?? [])]).toEqual([['a.json', 's1']])
    expect(versoesDaArvore(JSON.stringify({ tree: [], truncated: true }))).toBeNull()
    expect(versoesDaArvore('<html>')).toBeNull()
  })

  function caixa(arquivos: Record<string, { sha: string; texto: string }>) {
    const disco = new Map<string, Guardado>()
    const pedidos: string[] = []
    let arvoreFora = false
    const m: Meios = {
      pedir: async (url) => {
        pedidos.push(url)
        if (url === ARVORE) {
          if (arvoreFora) return resposta(403, 'rate limit')
          const tree = Object.entries(arquivos).map(([path, a]) => ({
            path,
            type: 'blob',
            sha: a.sha
          }))
          return resposta(200, JSON.stringify({ tree }), '"arv"')
        }
        const a = arquivos[url.slice(BASE.length)]
        return a ? resposta(200, a.texto, `"${a.sha}"`) : resposta(404)
      },
      ler: async (u) => disco.get(u) ?? null,
      guardar: async (u, g) => void disco.set(u, g)
    }
    return { m, disco, pedidos, fora: (v: boolean) => (arvoreFora = v) }
  }

  it('só baixa o que mudou; a lista vale por 10 minutos', async () => {
    const arquivos = {
      'caixa.json': arq('[]'),
      'q.json': arq('Q1')
    }
    const { m, pedidos } = caixa(arquivos)
    let t = 0
    const abrir = () => criarBuscadorDaCaixa({ meios: m, agora: () => t })
    let buscar = abrir()
    expect(await buscar(BASE + 'caixa.json')).toBe('[]')
    expect(await buscar(BASE + 'q.json')).toBe('Q1')
    expect(pedidos).toEqual([ARVORE, BASE + 'caixa.json', BASE + 'q.json'])

    // abre de novo 5 min depois: nem a lista é pedida
    pedidos.length = 0
    t = 5 * 60_000
    buscar = abrir()
    expect(await buscar(BASE + 'q.json')).toBe('Q1')
    expect(await buscar(BASE + 'caixa.json')).toBe('[]')
    expect(pedidos).toEqual([])

    // 11 min depois, q.json mudou: lista (condicional) + só q.json
    pedidos.length = 0
    t = 11 * 60_000
    arquivos['q.json'] = arq('Q2')
    buscar = abrir()
    expect(await buscar(BASE + 'caixa.json')).toBe('[]')
    expect(await buscar(BASE + 'q.json')).toBe('Q2')
    expect(pedidos).toEqual([ARVORE, BASE + 'q.json'])
  })

  it('sem a lista (limite do GitHub): volta a perguntar arquivo por arquivo', async () => {
    const { m, pedidos, fora } = caixa({ 'q.json': arq('Q1') })
    fora(true)
    const buscar = criarBuscadorDaCaixa({ meios: m })
    expect(await buscar(BASE + 'q.json')).toBe('Q1')
    expect(await buscar(BASE + 'q.json')).toBe('Q1')
    // a lista que falhou não é pedida de novo a cada arquivo
    expect(pedidos).toEqual([ARVORE, BASE + 'q.json', BASE + 'q.json'])
  })

  it('na web não manda etiqueta (evita o pré-voo do CORS)', async () => {
    const vistos: Record<string, string>[] = []
    const disco = new Map<string, Guardado>([
      [BASE + 'q.json', { etag: '"x"', texto: 'velho', versao: 'q0' }]
    ])
    const m: Meios = {
      pedir: async (url, h) => {
        vistos.push(h)
        return url === ARVORE
          ? resposta(
              200,
              JSON.stringify({ tree: [{ path: 'q.json', type: 'blob', sha: shaDoGit('novo') }] }),
              '"a"'
            )
          : resposta(200, 'novo', '"y"')
      },
      ler: async (u) => disco.get(u) ?? null,
      guardar: async (u, g) => void disco.set(u, g)
    }
    const buscar = criarBuscadorDaCaixa({ meios: m, semEtiqueta: true })
    expect(await buscar(BASE + 'q.json')).toBe('novo')
    expect(vistos).toEqual([{}, {}])
    expect(disco.get(BASE + 'q.json')?.versao).toBe(shaDoGit('novo'))
  })

  it('cópia do raw atrasada em relação à lista: não marca a versão', async () => {
    const disco = new Map<string, Guardado>()
    const pedidos: string[] = []
    const m: Meios = {
      pedir: async (url) => {
        pedidos.push(url)
        return url === ARVORE
          ? resposta(
              200,
              JSON.stringify({ tree: [{ path: 'q.json', type: 'blob', sha: shaDoGit('novo') }] }),
              '"a"'
            )
          : resposta(200, 'velho', '"v"')
      },
      ler: async (u) => disco.get(u) ?? null,
      guardar: async (u, g) => void disco.set(u, g)
    }
    const buscar = criarBuscadorDaCaixa({ meios: m })
    expect(await buscar(BASE + 'q.json')).toBe('velho')
    expect(disco.get(BASE + 'q.json')?.versao).toBeUndefined()
    pedidos.length = 0
    await buscar(BASE + 'q.json')
    expect(pedidos).toEqual([BASE + 'q.json'])
  })
})
