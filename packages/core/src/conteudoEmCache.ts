/** O conteúdo da caixa (questões, cartões, anotações do Claude) vem do
 *  GitHub. Antes, cada abertura do app baixava tudo de novo (perto de 1 MB)
 *  e o `caixa.json` três vezes. Aqui cada arquivo fica guardado com a sua
 *  etiqueta (ETag): o app pergunta "mudou?" (If-None-Match) e, se não mudou
 *  (304), usa o guardado, sem baixar. Pedidos iguais ao mesmo tempo viram um
 *  só. Sem internet, vale o guardado. */

export interface Guardado {
  etag: string | null
  texto: string
  /** a versão do arquivo na lista da pasta (sha do Git), quando se sabe */
  versao?: string
  /** quando foi conferido (a lista de versões) */
  em?: number
}

export interface RespostaHttp {
  status: number
  ok: boolean
  etag: string | null
  texto: () => Promise<string>
}

export interface Meios {
  /** `fresco`: a lista disse que mudou; o navegador não pode responder com a
   *  cópia do cache HTTP dele sem conferir */
  pedir: (
    url: string,
    cabecalhos: Record<string, string>,
    o?: { fresco?: boolean }
  ) => Promise<RespostaHttp>
  ler: (url: string) => Promise<Guardado | null>
  guardar: (url: string, g: Guardado) => Promise<void>
}

export async function buscarComEtag(
  url: string,
  m: Meios,
  { versao, semEtiqueta = false }: { versao?: string; semEtiqueta?: boolean } = {}
): Promise<string> {
  let antigo: Guardado | null = null
  try {
    antigo = await m.ler(url)
  } catch {
    // sem guardado
  }
  let r: RespostaHttp
  try {
    r = await m.pedir(url, antigo?.etag && !semEtiqueta ? { 'If-None-Match': antigo.etag } : {}, {
      fresco: versao !== undefined
    })
  } catch (e) {
    // sem internet: vale o que já tinha
    if (antigo) return antigo.texto
    throw e
  }
  if (r.status === 304 && antigo) {
    if (versao && antigo.versao !== versao && shaDoGit(antigo.texto) === versao)
      await m.guardar(url, { ...antigo, versao }).catch(() => undefined)
    return antigo.texto
  }
  // o servidor falhou (5xx): vale o guardado; arquivo que sumiu (404) não
  if (!r.ok) {
    if (antigo && r.status >= 500) return antigo.texto
    throw new Error(`${r.status} em ${url}`)
  }
  const texto = await r.texto()
  try {
    // a cópia do raw pode estar uns minutos atrás da lista: só marca a
    // versão se o texto é mesmo dela
    const confere = versao !== undefined && shaDoGit(texto) === versao
    await m.guardar(url, confere ? { etag: r.etag, texto, versao } : { etag: r.etag, texto })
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

/** A lista de versões de uma pasta do GitHub (a árvore do Git: nome → sha)
 *  vem num pedido só. Arquivo com a mesma versão do guardado nem é pedido:
 *  antes, cada abertura perguntava "mudou?" arquivo por arquivo (perto de 80
 *  pedidos). A lista é conferida no máximo a cada `intervaloMs`; sem ela
 *  (GitHub fora, limite de pedidos), volta ao "mudou?" por arquivo. */

/** https://raw.githubusercontent.com/{dono}/{repo}/{ref}/{pasta}/ → a árvore */
export function enderecoDaArvore(base: string): string | null {
  const m = /^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+?)\/?$/.exec(
    base
  )
  return m ? `https://api.github.com/repos/${m[1]}/${m[2]}/git/trees/${m[3]}:${m[4]}` : null
}

/** nome do arquivo → versão; null se a resposta não é uma árvore inteira */
export function versoesDaArvore(texto: string): Map<string, string> | null {
  let d: { tree?: unknown; truncated?: unknown }
  try {
    d = JSON.parse(texto) as typeof d
  } catch {
    return null
  }
  if (!d || !Array.isArray(d.tree) || d.truncated === true) return null
  const v = new Map<string, string>()
  for (const e of d.tree as { path?: unknown; type?: unknown; sha?: unknown }[])
    if (e?.type === 'blob' && typeof e.path === 'string' && typeof e.sha === 'string')
      v.set(e.path, e.sha)
  return v
}

export interface OpcoesDaCaixa {
  meios: Meios
  /** navegador: sem If-None-Match (pediria pré-voo de CORS); o cache do
   *  próprio navegador e a lista de versões fazem o papel */
  semEtiqueta?: boolean
  /** de quanto em quanto tempo confere a lista (padrão 10 min) */
  intervaloMs?: number
  agora?: () => number
}

export function criarBuscadorDaCaixa({
  meios: m,
  semEtiqueta = false,
  intervaloMs = 10 * 60_000,
  agora = () => Date.now()
}: OpcoesDaCaixa): (url: string) => Promise<string> {
  const listas = new Map<string, { ate: number; p: Promise<Map<string, string> | null> }>()

  async function conferirLista(endereco: string): Promise<Map<string, string> | null> {
    let antiga: Guardado | null = null
    try {
      antiga = await m.ler(endereco)
    } catch {
      // sem guardada
    }
    if (antiga?.em !== undefined && agora() - antiga.em < intervaloMs) {
      const v = versoesDaArvore(antiga.texto)
      if (v) return v
    }
    try {
      const r = await m.pedir(
        endereco,
        antiga?.etag && !semEtiqueta ? { 'If-None-Match': antiga.etag } : {},
        { fresco: true }
      )
      const texto = r.status === 304 && antiga ? antiga.texto : r.ok ? await r.texto() : null
      const v = texto === null ? null : versoesDaArvore(texto)
      if (!v || texto === null) return null
      await m
        .guardar(endereco, {
          etag: r.status === 304 ? (antiga?.etag ?? null) : r.etag,
          texto,
          em: agora()
        })
        .catch(() => undefined)
      return v
    } catch {
      return null
    }
  }

  function lista(base: string): Promise<Map<string, string> | null> {
    const endereco = enderecoDaArvore(base)
    if (!endereco) return Promise.resolve(null)
    const viva = listas.get(endereco)
    if (viva && viva.ate > agora()) return viva.p
    const p = conferirLista(endereco)
    const item = { ate: Infinity, p }
    listas.set(endereco, item)
    // sem lista (GitHub fora, limite de pedidos): nem tenta de novo antes do
    // intervalo; vale o "mudou?" arquivo por arquivo
    void p.then(() => (item.ate = agora() + intervaloMs))
    return p
  }

  return async (url) => {
    const corte = url.lastIndexOf('/') + 1
    const versoes = await lista(url.slice(0, corte))
    const versao = versoes?.get(decodeURIComponent(url.slice(corte)))
    if (versao) {
      try {
        const g = await m.ler(url)
        if (g?.versao === versao) return g.texto
      } catch {
        // sem guardado: baixa
      }
    }
    return buscarComEtag(url, m, { versao, semEtiqueta })
  }
}

/** O sha que o Git dá a um arquivo: sha1("blob <bytes>\0" + conteúdo). */
export function shaDoGit(texto: string): string {
  const corpo = utf8(texto)
  const cab = utf8(`blob ${corpo.length}\0`)
  const tudo = new Uint8Array(cab.length + corpo.length)
  tudo.set(cab)
  tudo.set(corpo, cab.length)
  return sha1(tudo)
}

function utf8(s: string): Uint8Array {
  const Codificador = (globalThis as { TextEncoder?: new () => { encode(t: string): Uint8Array } })
    .TextEncoder
  if (Codificador) return new Codificador().encode(s)
  const b: number[] = []
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i)
    if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) {
      const d = s.charCodeAt(i + 1)
      if (d >= 0xdc00 && d < 0xe000) {
        c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00)
        i++
      }
    }
    if (c < 0x80) b.push(c)
    else if (c < 0x800) b.push(0xc0 | (c >> 6), 0x80 | (c & 63))
    else if (c < 0x10000) b.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63))
    else b.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63))
  }
  return Uint8Array.from(b)
}

function sha1(dados: Uint8Array): string {
  const n = dados.length
  const blocos = ((n + 8) >> 6) + 1
  const w32 = new Uint32Array(blocos * 16)
  for (let i = 0; i < n; i++) w32[i >> 2] |= dados[i] << (24 - (i & 3) * 8)
  w32[n >> 2] |= 0x80 << (24 - (n & 3) * 8)
  w32[blocos * 16 - 1] = n * 8
  w32[blocos * 16 - 2] = Math.floor(n / 0x20000000)
  let h0 = 0x67452301,
    h1 = 0xefcdab89,
    h2 = 0x98badcfe,
    h3 = 0x10325476,
    h4 = 0xc3d2e1f0
  const w = new Uint32Array(80)
  const rot = (x: number, k: number): number => (x << k) | (x >>> (32 - k))
  for (let b = 0; b < blocos; b++) {
    for (let t = 0; t < 16; t++) w[t] = w32[b * 16 + t]
    for (let t = 16; t < 80; t++) w[t] = rot(w[t - 3] ^ w[t - 8] ^ w[t - 14] ^ w[t - 16], 1)
    let a = h0,
      bb = h1,
      c = h2,
      d = h3,
      e = h4
    for (let t = 0; t < 80; t++) {
      const f =
        t < 20
          ? ((bb & c) | (~bb & d)) + 0x5a827999
          : t < 40
            ? (bb ^ c ^ d) + 0x6ed9eba1
            : t < 60
              ? ((bb & c) | (bb & d) | (c & d)) + 0x8f1bbcdc
              : (bb ^ c ^ d) + 0xca62c1d6
      const tmp = (rot(a, 5) + f + e + w[t]) >>> 0
      e = d
      d = c
      c = rot(bb, 30) >>> 0
      bb = a
      a = tmp
    }
    h0 = (h0 + a) >>> 0
    h1 = (h1 + bb) >>> 0
    h2 = (h2 + c) >>> 0
    h3 = (h3 + d) >>> 0
    h4 = (h4 + e) >>> 0
  }
  return [h0, h1, h2, h3, h4].map((h) => h.toString(16).padStart(8, '0')).join('')
}
