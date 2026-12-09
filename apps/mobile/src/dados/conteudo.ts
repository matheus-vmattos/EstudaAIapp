import {
  buscarComEtag,
  juntarPedidos,
  nomeDoGuardado,
  type Guardado,
  type Meios
} from '@estudaai/core/conteudoEmCache'
import { Directory, File, Paths } from 'expo-file-system'
import { Platform } from 'react-native'

/** Busca um arquivo da caixa do GitHub. No celular, guarda cada arquivo com a
 *  etiqueta (ETag) em arquivos do app e só baixa de novo quando mudou. Na
 *  web o próprio navegador já faz isso (cache HTTP). Os três leitores (banco,
 *  cartões, anotações) pedem o mesmo `caixa.json`: vira um pedido só. */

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

async function daWeb(url: string): Promise<string> {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${r.status} em ${url}`)
  return r.text()
}

export const buscarTexto = juntarPedidos(
  Platform.OS === 'web' ? daWeb : (url) => buscarComEtag(url, doCelular)
)

export const buscarJson = async (url: string): Promise<unknown> =>
  JSON.parse(await buscarTexto(url)) as unknown
