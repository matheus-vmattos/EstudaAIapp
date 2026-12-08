/** Links guardados pelo aluno (vídeos, PDFs, leis, sites), por matéria.
 *  Sem `URL` de propósito: no React Native ela não tem hostname/pathname. */
import { semAcento } from './texto'

export type TipoDoLink = 'video' | 'pdf' | 'lei' | 'site'

/** o que aparece no selo do link */
export const SIGLA_DO_TIPO: Record<TipoDoLink, string> = {
  video: 'VÍD',
  pdf: 'PDF',
  lei: 'LEI',
  site: 'SITE'
}

export const EXPLICACAO_DO_TIPO: Record<TipoDoLink, string> = {
  video: 'Vídeo · abre no app de vídeo',
  pdf: 'PDF · abre no leitor do celular',
  lei: 'Lei ou norma oficial',
  site: 'Site'
}

const PARTES = /^(https?):\/\/(?:[^@/?#]*@)?([^/?#:]+)(:\d+)?([^?#]*)([?#].*)?$/i

/** "youtube.com/x" → "https://youtube.com/x"; null se não for link de site */
export function linkCerto(bruto: string): string | null {
  const t = bruto.trim()
  if (!t || /\s/.test(t)) return null
  const com = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`
  const m = PARTES.exec(com)
  if (!m) return null
  const host = m[2].toLowerCase()
  if (
    !/^[a-z0-9.-]+$/.test(host) ||
    !host.includes('.') ||
    host.startsWith('.') ||
    host.endsWith('.')
  )
    return null
  return `${m[1].toLowerCase()}://${host}${m[3] ?? ''}${m[4] || '/'}${m[5] ?? ''}`
}

/** "https://www.planalto.gov.br/x" → "planalto.gov.br" */
export function siteDoLink(url: string): string {
  const m = PARTES.exec(url)
  return m ? m[2].toLowerCase().replace(/^www\./, '') : ''
}

const VIDEO = /(^|\.)youtube\.com$|^youtu\.be$|(^|\.)vimeo\.com$/
// fontes oficiais de lei e norma que o edital cobra
const LEI =
  /(^|\.)(planalto\.gov\.br|in\.gov\.br|bcb\.gov\.br|cvm\.gov\.br|susep\.gov\.br|lexml\.gov\.br|normas\.leg\.br)$/

export function tipoDoLink(url: string): TipoDoLink {
  const m = PARTES.exec(url)
  if (!m) return 'site'
  const host = m[2].toLowerCase().replace(/^www\./, '')
  if (VIDEO.test(host)) return 'video'
  if (m[4].toLowerCase().endsWith('.pdf')) return 'pdf'
  if (LEI.test(host)) return 'lei'
  return 'site'
}

export interface LinkGuardado {
  id: string
  url: string
  titulo: string
  tipo: TipoDoLink
  materiaId: string | null
  criadoEm: string
}

export interface MateriaDoLink {
  id: string
  nome: string
  /** fração da nota (0–1), para ordenar */
  peso: number
}

export interface GrupoDeLinks {
  /** null = sem matéria */
  materia: MateriaDoLink | null
  links: LinkGuardado[]
}

/** filtra por tipo e pela busca (nome, matéria ou site, sem acento) */
export function filtrarLinks(
  links: LinkGuardado[],
  materias: MateriaDoLink[],
  busca: string,
  tipo: TipoDoLink | null
): LinkGuardado[] {
  const palavras = semAcento(busca).split(/\s+/).filter(Boolean)
  const nome = new Map(materias.map((m) => [m.id, m.nome]))
  return links.filter((l) => {
    if (tipo && l.tipo !== tipo) return false
    if (!palavras.length) return true
    const onde = semAcento(
      `${l.titulo} ${(l.materiaId && nome.get(l.materiaId)) || 'sem materia'} ${siteDoLink(l.url)}`
    )
    return palavras.every((p) => onde.includes(p))
  })
}

/** por matéria, na ordem do peso na nota (empate: a do edital); sem matéria no fim.
 *  Dentro de cada uma, o mais novo primeiro. */
export function agruparLinks(links: LinkGuardado[], materias: MateriaDoLink[]): GrupoDeLinks[] {
  const ordem = materias.map((m, i) => ({ m, i })).sort((a, b) => b.m.peso - a.m.peso || a.i - b.i)
  const conhecidas = new Set(materias.map((m) => m.id))
  const recentes = (a: LinkGuardado, b: LinkGuardado): number =>
    b.criadoEm.localeCompare(a.criadoEm)
  const grupos: GrupoDeLinks[] = ordem.map(({ m }) => ({
    materia: m,
    links: links.filter((l) => l.materiaId === m.id).sort(recentes)
  }))
  grupos.push({
    materia: null,
    links: links.filter((l) => !l.materiaId || !conhecidas.has(l.materiaId)).sort(recentes)
  })
  return grupos.filter((g) => g.links.length > 0)
}

/** O que outro app compartilhou ("Assista a "Juros" no YouTube https://youtu.be/x")
 *  → o link e um nome sugerido. null se não veio link de site. */
export function linkDoCompartilhado(
  webUrl: string | null,
  texto: string | null,
  titulo: string | null
): { url: string; nome: string } | null {
  const bruto = webUrl ?? /https?:\/\/\S+/i.exec(texto ?? '')?.[0] ?? null
  const url = bruto ? linkCerto(bruto) : null
  if (!url) return null
  const resto = (texto ?? '').replace(bruto ?? '', ' ')
  const candidato = (titulo ?? '').trim() || resto.replace(/\s+/g, ' ').trim()
  // "Watch "X" on YouTube" / "Assista a "X" no YouTube" → X
  const nome = candidato
    .replace(
      /^(?:watch|assista(?: a| ao)?|assistir|veja)\s+["“](.+)["”]\s+(?:on|no)\s+youtube$/i,
      '$1'
    )
    .replace(/[\s:–-]+$/, '')
    .slice(0, 200)
  return { url, nome }
}
