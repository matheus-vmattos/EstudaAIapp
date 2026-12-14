/**
 * O quadro de contas de uma questão: traços à mão e linhas digitadas, com
 * borracha e desfazer. Só existe durante a sessão; nada vai para o banco.
 */

export type CorDoQuadro = 'tinta' | 'destaque' | 'vermelho'

/** pontos em sequência: x0, y0, x1, y1, ... */
export interface Traco {
  pontos: number[]
  cor: CorDoQuadro
}

export interface LinhaDeConta {
  texto: string
  cor: CorDoQuadro
}

type Passo =
  | { tipo: 'traco' }
  | { tipo: 'apagouTracos'; antes: Traco[] }
  | { tipo: 'linha' }
  | { tipo: 'apagouLinha'; linha: LinhaDeConta; onde: number }
  | { tipo: 'trocouLinha'; antes: LinhaDeConta; onde: number }
  | { tipo: 'limpou'; tracos: Traco[]; linhas: LinhaDeConta[] }

export interface Quadro {
  tracos: Traco[]
  linhas: LinhaDeConta[]
  passos: Passo[]
}

export const QUADRO_VAZIO: Quadro = { tracos: [], linhas: [], passos: [] }

export const quadroVazio = (q: Quadro): boolean => !q.tracos.length && !q.linhas.length

export function comTraco(q: Quadro, t: Traco): Quadro {
  if (t.pontos.length < 2) return q
  return { ...q, tracos: [...q.tracos, t], passos: [...q.passos, { tipo: 'traco' }] }
}

const distancia2 = (ax: number, ay: number, bx: number, by: number): number =>
  (ax - bx) ** 2 + (ay - by) ** 2

/** distância² do ponto ao segmento a–b */
function distanciaAoSegmento2(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax
  const dy = by - ay
  const l2 = dx * dx + dy * dy
  if (!l2) return distancia2(px, py, ax, ay)
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2))
  return distancia2(px, py, ax + t * dx, ay + t * dy)
}

export function tocaNoTraco(t: Traco, x: number, y: number, raio: number): boolean {
  const r2 = raio * raio
  const p = t.pontos
  if (p.length === 2) return distancia2(x, y, p[0], p[1]) <= r2
  for (let k = 0; k + 3 < p.length; k += 2)
    if (distanciaAoSegmento2(x, y, p[k], p[k + 1], p[k + 2], p[k + 3]) <= r2) return true
  return false
}

/** a borracha passa por (x, y): sai o traço inteiro que ela tocar */
export function apagarPerto(q: Quadro, x: number, y: number, raio = 14): Quadro {
  const ficam = q.tracos.filter((t) => !tocaNoTraco(t, x, y, raio))
  if (ficam.length === q.tracos.length) return q
  return { ...q, tracos: ficam, passos: [...q.passos, { tipo: 'apagouTracos', antes: q.tracos }] }
}

export function comLinha(q: Quadro, l: LinhaDeConta): Quadro {
  if (!l.texto.trim()) return q
  return { ...q, linhas: [...q.linhas, l], passos: [...q.passos, { tipo: 'linha' }] }
}

export function semLinha(q: Quadro, onde: number): Quadro {
  const linha = q.linhas[onde]
  if (!linha) return q
  return {
    ...q,
    linhas: q.linhas.filter((_, k) => k !== onde),
    passos: [...q.passos, { tipo: 'apagouLinha', linha, onde }]
  }
}

/** corrige uma linha já escrita; texto vazio apaga a linha */
export function trocarLinha(q: Quadro, onde: number, texto: string): Quadro {
  const antes = q.linhas[onde]
  if (!antes) return q
  const novo = texto.trim()
  if (!novo) return semLinha(q, onde)
  if (novo === antes.texto) return q
  return {
    ...q,
    linhas: q.linhas.map((l, k) => (k === onde ? { ...l, texto: novo } : l)),
    passos: [...q.passos, { tipo: 'trocouLinha', antes, onde }]
  }
}

export function limpar(q: Quadro): Quadro {
  if (quadroVazio(q)) return q
  return {
    tracos: [],
    linhas: [],
    passos: [...q.passos, { tipo: 'limpou', tracos: q.tracos, linhas: q.linhas }]
  }
}

export const podeDesfazer = (q: Quadro): boolean => q.passos.length > 0

/** volta o último passo, qualquer que seja (traço, linha, borracha, limpar) */
export function desfazer(q: Quadro): Quadro {
  const passo = q.passos.at(-1)
  if (!passo) return q
  const passos = q.passos.slice(0, -1)
  switch (passo.tipo) {
    case 'traco':
      return { ...q, tracos: q.tracos.slice(0, -1), passos }
    case 'apagouTracos':
      return { ...q, tracos: passo.antes, passos }
    case 'linha':
      return { ...q, linhas: q.linhas.slice(0, -1), passos }
    case 'apagouLinha': {
      const linhas = [...q.linhas]
      linhas.splice(passo.onde, 0, passo.linha)
      return { ...q, linhas, passos }
    }
    case 'trocouLinha':
      return { ...q, linhas: q.linhas.map((l, k) => (k === passo.onde ? passo.antes : l)), passos }
    case 'limpou':
      return { tracos: passo.tracos, linhas: passo.linhas, passos }
  }
}

/* ---- tamanho do quadro na tela ----
 * O quadro divide com a questão o espaço entre o topo e a barra de baixo
 * (a "área"). O tamanho é guardado como fração da área: assim ele segue
 * certo quando o teclado do celular abre e a área encolhe. */

/** onde a alça encaixa ao ser solta perto: baixo, meio, alto */
export const ENCAIXES = [0.25, 0.5, 0.75] as const
/** a alça, as ferramentas, duas linhas e as teclas ainda cabem */
export const QUADRO_MINIMO = 190
/** a questão nunca some: sobra ao menos a primeira linha dela */
export const QUESTAO_MINIMA = 72
/** a fração de quem abre o quadro pela primeira vez */
export const FRACAO_INICIAL = 0.5

/** a altura do quadro, em px, para a fração pedida e a área que há */
export function alturaDoQuadro(fracao: number, area: number): number {
  const maximo = Math.max(QUADRO_MINIMO, area - QUESTAO_MINIMA)
  return Math.round(Math.min(maximo, Math.max(QUADRO_MINIMO, fracao * area)))
}

/** a alça foi solta com o quadro nesta altura: a fração que fica.
 *  Perto de um encaixe (até 6% da área), encaixa; senão fica onde soltou. */
export function soltarQuadro(altura: number, area: number): number {
  if (!(area > 0)) return FRACAO_INICIAL
  const f = Math.min(1, Math.max(0, altura / area))
  return ENCAIXES.find((e) => Math.abs(e - f) <= 0.06) ?? f
}

/** o próximo encaixe para cima (+1) ou para baixo (-1), para leitor de tela */
export function proximoEncaixe(fracao: number, sentido: 1 | -1): number {
  const lista = sentido > 0 ? ENCAIXES : [...ENCAIXES].reverse()
  return lista.find((e) => (sentido > 0 ? e > fracao + 0.01 : e < fracao - 0.01)) ?? fracao
}

/** o traço como caminho SVG, suavizado pelos pontos médios */
export function caminhoDoTraco(pontos: number[]): string {
  const n = pontos.length / 2
  if (n < 1) return ''
  const f = (v: number): string => String(Math.round(v * 10) / 10)
  const [x0, y0] = pontos
  if (n === 1) return `M${f(x0)} ${f(y0)}L${f(x0 + 0.1)} ${f(y0 + 0.1)}`
  if (n === 2) return `M${f(x0)} ${f(y0)}L${f(pontos[2])} ${f(pontos[3])}`
  let d = `M${f(x0)} ${f(y0)}`
  for (let k = 1; k < n - 1; k++) {
    const x = pontos[2 * k]
    const y = pontos[2 * k + 1]
    const mx = (x + pontos[2 * k + 2]) / 2
    const my = (y + pontos[2 * k + 3]) / 2
    d += `Q${f(x)} ${f(y)} ${f(mx)} ${f(my)}`
  }
  d += `L${f(pontos[2 * n - 2])} ${f(pontos[2 * n - 1])}`
  return d
}
