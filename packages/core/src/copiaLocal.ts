/** A cópia do estudo guardada no aparelho (respostas, dias, causas
 *  dispensadas), para o app abrir na hora e sem internet. Compacta: questão,
 *  matéria e tópico viram índice, o id perde os traços e a data vira número,
 *  porque no Android uma entrada grande demais do armazenamento não volta
 *  (passa de 2 MB). Com isso, 20 mil respostas ficam perto de 1,3 MB; passou
 *  do limite, o app não guarda a cópia (`LIMITE_DA_COPIA`). */

import type { Resposta } from './proximoPasso'

export interface RespostaComId extends Resposta {
  id: string
}

export interface CopiaDoEstudo {
  respostas: RespostaComId[]
  dias: string[]
  dispensadas: string[]
}

type Linha = [
  id: string,
  questao: number,
  materia: number,
  topico: number,
  certa: 0 | 1,
  ms: number
]

interface Guardado {
  v: 2
  q: string[]
  m: string[]
  t: string[]
  r: Linha[]
  d: string[]
  x: string[]
}

/** tamanho máximo do texto guardado (abaixo dos 2 MB do Android) */
export const LIMITE_DA_COPIA = 1_900_000

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const HEX32 = /^[0-9a-f]{32}$/
const semTracos = (id: string): string => (UUID.test(id) ? id.replace(/-/g, '') : id)
const comTracos = (id: string): string =>
  HEX32.test(id)
    ? `${id.slice(0, 8)}-${id.slice(8, 12)}-${id.slice(12, 16)}-${id.slice(16, 20)}-${id.slice(20)}`
    : id

export function guardarEstudo(c: CopiaDoEstudo): string {
  const q: string[] = []
  const m: string[] = []
  const t: string[] = []
  const iq = new Map<string, number>()
  const im = new Map<string, number>()
  const it = new Map<string, number>()
  const indice = (lista: string[], mapa: Map<string, number>, s: string): number => {
    let i = mapa.get(s)
    if (i === undefined) {
      i = lista.push(s) - 1
      mapa.set(s, i)
    }
    return i
  }
  const r: Linha[] = c.respostas.map((x) => [
    semTracos(x.id),
    indice(q, iq, x.questaoId),
    indice(m, im, x.materia),
    x.topico === null ? -1 : indice(t, it, x.topico),
    x.certa ? 1 : 0,
    Date.parse(x.quando)
  ])
  const g: Guardado = { v: 2, q, m, t, r, d: c.dias, x: c.dispensadas }
  return JSON.stringify(g)
}

/** null: não tem cópia, ou ela não serve */
export function lerEstudo(texto: string | null): CopiaDoEstudo | null {
  if (!texto) return null
  try {
    const g = JSON.parse(texto) as Partial<Guardado>
    if (g.v !== 2 || ![g.r, g.q, g.m, g.t].every(Array.isArray)) return null
    const { q, m, t, r } = g as Guardado
    const respostas: RespostaComId[] = []
    for (const l of r) {
      if (!Array.isArray(l) || l.length !== 6) continue
      const [id, qi, mi, ti, certa, ms] = l
      const questaoId = q[qi]
      const materia = m[mi]
      if (typeof id !== 'string' || typeof questaoId !== 'string' || materia === undefined) continue
      if (!Number.isFinite(ms)) continue
      respostas.push({
        id: comTracos(id),
        questaoId,
        materia,
        topico: ti >= 0 ? (t[ti] ?? null) : null,
        certa: certa === 1,
        quando: new Date(ms).toISOString()
      })
    }
    const textos = (a: unknown): string[] =>
      Array.isArray(a) ? a.filter((s): s is string => typeof s === 'string') : []
    return { respostas, dias: textos(g.d), dispensadas: textos(g.x) }
  } catch {
    return null
  }
}

/** Junta listas de respostas sem repetir o id (a primeira vence), em ordem
 *  de quando foi respondida. */
export function juntarRespostas(...listas: readonly RespostaComId[][]): RespostaComId[] {
  const vistos = new Set<string>()
  const out: RespostaComId[] = []
  for (const l of listas)
    for (const r of l) {
      if (vistos.has(r.id)) continue
      vistos.add(r.id)
      out.push(r)
    }
  // estável: as do mesmo instante ficam na ordem em que vieram
  return out
    .map((r, i) => [Date.parse(r.quando), i, r] as const)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .map((x) => x[2])
}

/** Dias sem repetir, do mais novo ao mais velho. */
export function juntarDias(...listas: readonly string[][]): string[] {
  return [...new Set(listas.flat())].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
}
