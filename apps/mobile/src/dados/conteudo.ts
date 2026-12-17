import {
  criarBuscadorDaCaixa,
  juntarPedidos,
  nomeDoGuardado,
  type Guardado,
  type Meios
} from '@estudaai/core/conteudoEmCache'
import { Directory, File, Paths } from 'expo-file-system'
import { Platform } from 'react-native'

/** Busca um arquivo da caixa do GitHub. Um pedido só (a lista de versões da
 *  pasta, no máximo a cada 10 min) diz o que mudou; só isso é baixado, o
 *  resto vem do guardado: no celular, arquivos do app; na web, o Cache
 *  Storage do navegador. Os três leitores (banco, cartões, anotações) pedem
 *  o mesmo `caixa.json`: vira um pedido só. */

const pasta = (): Directory => new Directory(Paths.document, 'conteudo')

const doCelular: Meios = {
  pedir: async (url, cabecalhos) => {
    const r = await fetch(url, { headers: cabecalhos })
    return { status: r.status, ok: r.ok, etag: r.headers.get('etag'), texto: () => r.text() }
  },
  ler: async (url) => {
    const f = new File(pasta(), nomeDoGuardado(url))
    if (!f.exists) return null
    const g = JSON.parse(await f.text()) as Guardado
    return typeof g?.texto === 'string' ? g : null
  },
  guardar: async (url, g) => {
    const p = pasta()
    if (!p.exists) p.create({ intermediates: true, idempotent: true })
    const f = new File(p, nomeDoGuardado(url))
    if (!f.exists) f.create()
    await f.write(JSON.stringify(g))
  }
}

const temGaveta = typeof caches !== 'undefined'
let gaveta: Promise<Cache> | null = null
const abrirGaveta = (): Promise<Cache> => (gaveta ??= caches.open('estudaai-conteudo'))

const daWeb: Meios = {
  // sem If-None-Match (pré-voo do CORS); quando a lista disse que mudou,
  // no-cache faz o navegador conferir em vez de devolver a cópia de até 5 min
  pedir: async (url, _c, o) => {
    const r = await fetch(url, o?.fresco ? { cache: 'no-cache' } : {})
    return { status: r.status, ok: r.ok, etag: r.headers.get('etag'), texto: () => r.text() }
  },
  // o texto vai puro; etiqueta, versão e hora vão nos cabeçalhos
  ler: async (url) => {
    if (!temGaveta) return null
    const r = await (await abrirGaveta()).match(url)
    if (!r) return null
    const h = r.headers
    const em = Number(h.get('x-em'))
    return {
      etag: h.get('x-etag'),
      texto: await r.text(),
      ...(h.get('x-versao') ? { versao: h.get('x-versao') as string } : {}),
      ...(em ? { em } : {})
    }
  },
  guardar: async (url, g) => {
    if (!temGaveta) return
    const h: Record<string, string> = { 'Content-Type': 'text/plain; charset=utf-8' }
    if (g.etag) h['x-etag'] = g.etag
    if (g.versao) h['x-versao'] = g.versao
    if (g.em) h['x-em'] = String(g.em)
    await (await abrirGaveta()).put(url, new Response(g.texto, { headers: h }))
  }
}

export const buscarTexto = juntarPedidos(
  Platform.OS === 'web'
    ? criarBuscadorDaCaixa({ meios: daWeb, semEtiqueta: true })
    : criarBuscadorDaCaixa({ meios: doCelular })
)

export const buscarJson = async (url: string): Promise<unknown> =>
  JSON.parse(await buscarTexto(url)) as unknown
