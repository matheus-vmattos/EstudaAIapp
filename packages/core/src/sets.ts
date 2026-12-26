import type { QuestaoDoBanco } from './banco'
import { ultimas, type Resposta } from './proximoPasso'
import { semAcento } from './texto'

/** Um set: um conjunto de questões que chegou junto. Cada arquivo da caixa
 *  do EstudaAI é um; cada resposta da sua IA também (o banco guarda as do
 *  mesmo envio no mesmo instante). */
export type OrigemDoSet = 'ia' | 'estudaai'

export interface SetDeQuestoes {
  /** "cx:<arquivo>" ou "ia:<instante>" */
  id: string
  titulo: string
  origem: OrigemDoSet
  /** a matéria de todas, ou null quando mistura (a prova modelo) */
  materia: string | null
  /** o assunto mais comum (para pedir mais do mesmo à IA) */
  assunto: string | null
  /** quando chegou (ISO ou AAAA-MM-DD) */
  chegouEm: string | null
  ids: string[]
}

export interface Andamento {
  total: number
  /** questões diferentes já respondidas */
  feitas: number
  /** pela última resposta de cada uma */
  certas: number
  erradas: number
}

const mesmo = (a: string, b: string): boolean => semAcento(a).trim() === semAcento(b).trim()

function maisComum(xs: (string | undefined)[]): string | null {
  const n = new Map<string, number>()
  for (const x of xs) if (x) n.set(x, (n.get(x) ?? 0) + 1)
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

function materiaUnica(qs: QuestaoDoBanco[]): string | null {
  const m = qs[0]?.materia
  return m && qs.every((q) => mesmo(q.materia, m)) ? m : null
}

/** "Simulado: Bancários (SFN…)" vira "Bancários (SFN…)" */
const tituloDoLote = (t: string): string => t.replace(/^\s*simulado:\s*/i, '').trim() || t

/** os sets do banco, os que chegaram por último primeiro. `eMinha`: a questão
 *  foi a sua IA que trouxe (as suas privadas). */
export function setsDoBanco(
  banco: QuestaoDoBanco[],
  eMinha: (id: string) => boolean
): SetDeQuestoes[] {
  const daCaixa = new Map<string, { t: string; d: string; qs: QuestaoDoBanco[] }>()
  const daIa = new Map<string, QuestaoDoBanco[]>()
  for (const q of banco) {
    for (const l of q.lotes ?? []) {
      const s = daCaixa.get(l.a) ?? { t: l.t, d: l.d, qs: [] }
      s.qs.push(q)
      daCaixa.set(l.a, s)
    }
    // privada da sua IA: só o autor a vê, então é sua mesmo num aparelho novo
    const sua = eMinha(q.id) || (q.origem === 'ia_do_aluno' && q.situacao === 'privada')
    if (!q.lotes?.length && q.chegouEm && sua) {
      daIa.set(q.chegouEm, [...(daIa.get(q.chegouEm) ?? []), q])
    }
  }
  const sets: SetDeQuestoes[] = []
  for (const [a, s] of daCaixa)
    sets.push({
      id: `cx:${a}`,
      titulo: tituloDoLote(s.t),
      origem: 'estudaai',
      materia: materiaUnica(s.qs),
      assunto: maisComum(s.qs.map((q) => q.topico)),
      chegouEm: s.d || null,
      ids: s.qs.map((q) => q.id)
    })
  for (const [quando, qs] of daIa) {
    const materia = materiaUnica(qs)
    const assunto = maisComum(qs.map((q) => q.topico))
    sets.push({
      id: `ia:${quando}`,
      titulo: [materia ?? qs[0].materia, assunto].filter(Boolean).join(' · '),
      origem: 'ia',
      materia,
      assunto,
      chegouEm: quando,
      ids: qs.map((q) => q.id)
    })
  }
  return sets.sort(
    (a, b) => (b.chegouEm ?? '').localeCompare(a.chegouEm ?? '') || a.titulo.localeCompare(b.titulo)
  )
}

export function andamentoDoSet(set: SetDeQuestoes, ult: Map<string, Resposta>): Andamento {
  let feitas = 0
  let certas = 0
  for (const id of set.ids) {
    const r = ult.get(id)
    if (!r) continue
    feitas += 1
    if (r.certa) certas += 1
  }
  return { total: set.ids.length, feitas, certas, erradas: feitas - certas }
}

/** continuar: as que faltam, na ordem do set */
export const quaisFaltam = (set: SetDeQuestoes, ult: Map<string, Resposta>): string[] =>
  set.ids.filter((id) => !ult.has(id))

/** as que a última resposta errou */
export const quaisErrou = (set: SetDeQuestoes, ult: Map<string, Resposta>): string[] =>
  set.ids.filter((id) => ult.get(id)?.certa === false)

/** "hoje", "ontem", "12/12" */
export function quandoChegou(chegouEm: string | null, agora = new Date()): string {
  if (!chegouEm) return ''
  const so = /^\d{4}-\d{2}-\d{2}$/.test(chegouEm)
  const d = so ? new Date(`${chegouEm}T12:00:00`) : new Date(chegouEm)
  if (Number.isNaN(d.getTime())) return ''
  const dia = (x: Date): string =>
    `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
  const ontem = new Date(agora)
  ontem.setDate(ontem.getDate() - 1)
  if (dia(d) === dia(agora)) return 'hoje'
  if (dia(d) === dia(ontem)) return 'ontem'
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** ---------- montar um treino: o filtro da aba ---------- */

export type Situacao = 'novas' | 'errei' | 'nunca' | 'todas'

/** "Novas": nunca respondidas que chegaram nestes dias */
export const DIAS_DE_NOVA = 14

export interface Filtro {
  materia: string | null
  assunto: string | null
  situacao: Situacao
}

function eNova(q: QuestaoDoBanco, agora: Date): boolean {
  if (!q.chegouEm) return false
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(q.chegouEm) ? `${q.chegouEm}T12:00:00` : q.chegouEm)
  return agora.getTime() - d.getTime() <= DIAS_DE_NOVA * 86_400_000
}

/** as questões que batem com o filtro, as que chegaram por último primeiro
 *  (as erradas: a mais recente resposta primeiro) */
export function filtrarQuestoes(
  banco: QuestaoDoBanco[],
  respostas: Resposta[],
  f: Filtro,
  agora = new Date()
): QuestaoDoBanco[] {
  const ult = ultimas(respostas)
  const daqui = banco.filter(
    (q) =>
      (!f.materia || mesmo(q.materia, f.materia)) &&
      (!f.assunto || (q.topico ? mesmo(q.topico, f.assunto) : false))
  )
  const porChegada = (qs: QuestaoDoBanco[]): QuestaoDoBanco[] =>
    qs
      .map((q, i) => ({ q, i }))
      .sort((a, b) => (b.q.chegouEm ?? '').localeCompare(a.q.chegouEm ?? '') || a.i - b.i)
      .map((x) => x.q)
  switch (f.situacao) {
    case 'novas':
      return porChegada(daqui.filter((q) => !ult.has(q.id) && eNova(q, agora)))
    case 'nunca':
      return porChegada(daqui.filter((q) => !ult.has(q.id)))
    case 'errei':
      return daqui
        .filter((q) => ult.get(q.id)?.certa === false)
        .sort((a, b) => ult.get(b.id)!.quando.localeCompare(ult.get(a.id)!.quando))
    case 'todas':
      return porChegada(daqui)
  }
}

/** os assuntos de uma matéria (ou de todas), do que tem mais questões para o
 *  que tem menos */
export function assuntosDe(banco: QuestaoDoBanco[], materia: string | null): string[] {
  const n = new Map<string, number>()
  for (const q of banco)
    if (q.topico && (!materia || mesmo(q.materia, materia)))
      n.set(q.topico, (n.get(q.topico) ?? 0) + 1)
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t)
}

/** ---------- sets seus: juntam sets inteiros, nunca questões soltas ---------- */

/** uma parte de um set seu: um set inteiro, com as questões que tinha quando
 *  entrou */
export interface ParteDoSet {
  /** o id do set de onde veio ("cx:..." ou "ia:...") */
  set: string
  titulo: string
  ids: string[]
}

export interface SetSeu {
  id: string
  titulo: string
  partes: ParteDoSet[]
  criadoEm: string
}

export const MAX_PARTES = 40
export const MAX_TITULO_DO_SET = 80

/** o id de rota de um set seu */
export const idDoSetSeu = (id: string): string => `seu:${id}`

export const parteDe = (s: SetDeQuestoes): ParteDoSet => ({
  set: s.id,
  titulo: s.titulo.slice(0, 200),
  ids: s.ids.slice(0, 200)
})

/** põe o set (ou atualiza as questões dele, se já estava) */
export function comParte(partes: ParteDoSet[], s: SetDeQuestoes): ParteDoSet[] {
  const nova = parteDe(s)
  return partes.some((p) => p.set === s.id)
    ? partes.map((p) => (p.set === s.id ? nova : p))
    : [...partes, nova]
}

export const semParte = (partes: ParteDoSet[], set: string): ParteDoSet[] =>
  partes.filter((p) => p.set !== set)

/** as questões das partes, sem repetir */
export function questoesDasPartes(partes: ParteDoSet[]): string[] {
  return [...new Set(partes.flatMap((p) => p.ids))]
}

function embaralhar<T>(xs: T[], aleatorio: () => number): T[] {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** sorteia das partes: as nunca respondidas primeiro, depois as que errou,
 *  depois as que acertou (cada grupo embaralhado); `quantas` null = todas */
export function sortearDasPartes(
  partes: ParteDoSet[],
  quantas: number | null,
  ult: Map<string, Resposta>,
  aleatorio: () => number = Math.random
): string[] {
  const ids = questoesDasPartes(partes)
  const nunca = ids.filter((id) => !ult.has(id))
  const errou = ids.filter((id) => ult.get(id)?.certa === false)
  const acertou = ids.filter((id) => ult.get(id)?.certa === true)
  const todas = [
    ...embaralhar(nunca, aleatorio),
    ...embaralhar(errou, aleatorio),
    ...embaralhar(acertou, aleatorio)
  ]
  return quantas === null ? todas : todas.slice(0, quantas)
}

/** treinar uma parte: continua de onde parou (só as que faltam); feita
 *  inteira, começa de novo com todas */
export function proximasDaParte(p: ParteDoSet, ult: Map<string, Resposta>): string[] {
  const faltam = p.ids.filter((id) => !ult.has(id))
  return faltam.length ? faltam : [...p.ids]
}

export interface AndamentoDaParte {
  feitas: number
  total: number
  /** acerto (0–100) pela última resposta de cada uma; null: nenhuma feita */
  pct: number | null
}

export function andamentoDaParte(ids: string[], ult: Map<string, Resposta>): AndamentoDaParte {
  const feitas = ids.filter((id) => ult.has(id))
  const certas = feitas.filter((id) => ult.get(id)!.certa).length
  return {
    feitas: feitas.length,
    total: ids.length,
    pct: feitas.length ? Math.round((100 * certas) / feitas.length) : null
  }
}
