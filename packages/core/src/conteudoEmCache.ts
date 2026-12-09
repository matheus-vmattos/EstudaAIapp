/** O conteúdo da caixa (questões, cartões, anotações do Claude) vem do
 *  GitHub. Antes, cada abertura do app baixava tudo de novo (perto de 1 MB)
 *  e o `caixa.json` três vezes. Aqui cada arquivo fica guardado com a sua
 *  etiqueta (ETag): o app pergunta "mudou?" (If-None-Match) e, se não mudou
 *  (304), usa o guardado, sem baixar. Pedidos iguais ao mesmo tempo viram um
 *  só. Sem internet, vale o guardado. */

export interface Guardado {
  etag: string | null
  texto: string
}

export interface RespostaHttp {
  status: number
  ok: boolean
  etag: string | null
  texto: () => Promise<string>
}

export interface Meios {
  pedir: (url: string, cabecalhos: Record<string, string>) => Promise<RespostaHttp>
  ler: (url: string) => Promise<Guardado | null>
  guardar: (url: string, g: Guardado) => Promise<void>
}

export async function buscarComEtag(url: string, m: Meios): Promise<string> {
  let antigo: Guardado | null = null
  try {
    antigo = await m.ler(url)
  } catch {
    // sem guardado
  }
  let r: RespostaHttp
  try {
    r = await m.pedir(url, antigo?.etag ? { 'If-None-Match': antigo.etag } : {})
  } catch (e) {
    // sem internet: vale o que já tinha
    if (antigo) return antigo.texto
    throw e
  }
  if (r.status === 304 && antigo) return antigo.texto
  // o servidor falhou (5xx): vale o guardado; arquivo que sumiu (404) não
  if (!r.ok) {
    if (antigo && r.status >= 500) return antigo.texto
    throw new Error(`${r.status} em ${url}`)
  }
  const texto = await r.texto()
  try {
    await m.guardar(url, { etag: r.etag, texto })
  } catch {
    // não deu para guardar: só baixa inteiro de novo na próxima
  }
  return texto
}

/** O mesmo endereço pedido por mais de um lugar ao mesmo tempo (banco,
 *  cartões e anotações leem o mesmo `caixa.json`) vira um pedido só; vale
 *  por `ms` depois de chegar. */
export function juntarPedidos(
  buscar: (url: string) => Promise<string>,
  { ms = 60_000, agora = () => Date.now() }: { ms?: number; agora?: () => number } = {}
): (url: string) => Promise<string> {
  const vivos = new Map<string, { ate: number; p: Promise<string> }>()
  return (url) => {
    const v = vivos.get(url)
    if (v && v.ate > agora()) return v.p
    const p = buscar(url)
    const item = { ate: Infinity, p }
    vivos.set(url, item)
    p.then(
      () => {
        item.ate = agora() + ms
      },
      () => {
        if (vivos.get(url) === item) vivos.delete(url)
      }
    )
    return p
  }
}

/** nome de arquivo estável para um endereço */
export function nomeDoGuardado(url: string): string {
  let h = 5381
  for (let i = 0; i < url.length; i++) h = ((h * 33) ^ url.charCodeAt(i)) >>> 0
  const fim = (url.split('/').pop() ?? 'x').replace(/[^a-z0-9.-]/gi, '_').slice(-60)
  return `${h.toString(36)}-${fim}`
}
