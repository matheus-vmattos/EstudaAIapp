/** Banco de questões prontas de um objetivo do catálogo. Hoje, a caixa
 *  pública do app de PC (conteudo/ do EstudaAI, no main do GitHub): o mesmo
 *  conteúdo, conferido nas fontes, que o chat de conteúdo publica. Só lê. */

import { semAcento } from './texto'
import type { Questao } from './tipos'

export interface QuestaoDoBanco extends Questao {
  /** estável entre aberturas: "<arquivo sem .json>#<n>" (n a partir de 1) no
   *  conteúdo curado; o uuid de public.questoes no banco compartilhado */
  id: string
  materia: string
  /** o engano que cada letra errada testa (banco compartilhado) */
  enganos?: Record<string, string>
  /** só no banco compartilhado; sem isso, é o conteúdo curado do GitHub */
  origem?: 'curada' | 'prova_oficial' | 'ia_do_aluno'
  situacao?: 'privada' | 'em_teste' | 'publica' | 'retirada'
  /** quantas pessoas já responderam e quantas acertaram (primeira resposta) */
  respondidaPor?: number
  acertosDeTodos?: number
  /** quando chegou (ISO): a data do arquivo da caixa ou de quando foi guardada
   *  no banco compartilhado. É por ela que as novas vêm primeiro */
  chegouEm?: string
  /** os arquivos da caixa em que ela está (um simulado e um treino podem ter
   *  a mesma): cada arquivo é um set */
  lotes?: LoteDaCaixa[]
}

/** um arquivo de questões da caixa: `a` sem .json, o título e a data */
export interface LoteDaCaixa {
  a: string
  t: string
  d: string
}

export const CAIXA_DO_BANESTES =
  'https://raw.githubusercontent.com/matheus-vmattos/EstudaAI/main/conteudo/'

const LETRAS = ['A', 'B', 'C', 'D', 'E']

/** as questões de um arquivo `tipo: "simulado"` da caixa; descarta o que não
 *  tem enunciado, 5 alternativas A–E e gabarito entre elas */
export function questoesDoArquivo(arquivo: string, json: unknown): QuestaoDoBanco[] {
  const d = json as { materia?: unknown; questoes?: unknown }
  if (!d || !Array.isArray(d.questoes)) return []
  const nome = arquivo.replace(/\.json$/, '')
  const saida: QuestaoDoBanco[] = []
  d.questoes.forEach((bruta: Record<string, unknown>, i) => {
    const alts = bruta?.alternativas as Record<string, unknown> | undefined
    const materia = typeof bruta?.materia === 'string' ? bruta.materia : d.materia
    if (
      typeof bruta?.enunciado !== 'string' ||
      !bruta.enunciado.trim() ||
      typeof bruta.gabarito !== 'string' ||
      !LETRAS.includes(bruta.gabarito) ||
      typeof materia !== 'string' ||
      !alts ||
      !LETRAS.every((l) => typeof alts[l] === 'string')
    )
      return
    const texto = (k: string): string | undefined =>
      typeof bruta[k] === 'string' ? (bruta[k] as string) : undefined
    saida.push({
      id: `${nome}#${i + 1}`,
      materia,
      enunciado: bruta.enunciado,
      alternativas: LETRAS.map((letra) => ({ letra, texto: alts[letra] as string })),
      gabarito: bruta.gabarito,
      resolucao: texto('resolucao') ?? '',
      comentarios: (bruta.comentarios as Record<string, string> | undefined) ?? undefined,
      conceito: texto('conceito'),
      topico: texto('topico'),
      habilidade: texto('habilidade'),
      enganos: enganosDoArquivo(bruta.enganos, bruta.gabarito)
    })
  })
  return saida
}

/** o propósito de cada letra errada, quando o conteúdo traz (`enganos`) */
function enganosDoArquivo(e: unknown, gabarito: string): Record<string, string> | undefined {
  if (!e || typeof e !== 'object' || Array.isArray(e)) return undefined
  const saida: Record<string, string> = {}
  for (const [l, t] of Object.entries(e as Record<string, unknown>))
    if (LETRAS.includes(l) && l !== gabarito && typeof t === 'string' && t.trim())
      saida[l] = t.trim()
  return Object.keys(saida).length ? saida : undefined
}

/** junta os arquivos; a mesma questão em dois arquivos (ex.: a prova e um
 *  treino) fica só uma vez, a primeira */
export function juntarBanco(partes: QuestaoDoBanco[][]): QuestaoDoBanco[] {
  const vistas = new Map<string, number>()
  const saida: QuestaoDoBanco[] = []
  for (const q of partes.flat()) {
    const chave = semAcento(q.enunciado).replace(/\s+/g, ' ').trim()
    const i = vistas.get(chave)
    if (i !== undefined) {
      // a repetida some, mas o arquivo dela continua contando como set
      const ja = saida[i]
      if (q.lotes?.length) {
        const nomes = new Set((ja.lotes ?? []).map((l) => l.a))
        const novos = q.lotes.filter((l) => !nomes.has(l.a))
        if (novos.length) saida[i] = { ...ja, lotes: [...(ja.lotes ?? []), ...novos] }
      }
      continue
    }
    vistas.set(chave, saida.length)
    saida.push(q)
  }
  return saida
}

/** as que chegaram por último primeiro; sem data, no fim (na ordem que vieram) */
export function maisNovasPrimeiro<T extends { chegouEm?: string }>(qs: T[]): T[] {
  return qs
    .map((q, i) => ({ q, i }))
    .sort((a, b) => (b.q.chegouEm ?? '').localeCompare(a.q.chegouEm ?? '') || a.i - b.i)
    .map((x) => x.q)
}

/** baixa a caixa e todos os simulados dela */
export async function carregarBanco(
  base: string,
  buscar: (url: string) => Promise<unknown> = async (url) => {
    const r = await fetch(url)
    if (!r.ok) throw new Error(`${r.status} em ${url}`)
    return r.json()
  }
): Promise<QuestaoDoBanco[]> {
  const caixa = (await buscar(base + 'caixa.json')) as {
    itens?: { tipo?: string; arquivo?: string; titulo?: string; data?: string }[]
  }
  const itens = (caixa.itens ?? []).filter(
    (i): i is { tipo: string; arquivo: string; titulo?: string; data?: string } =>
      i.tipo === 'simulado' && typeof i.arquivo === 'string' && /^[a-z0-9-]+\.json$/.test(i.arquivo)
  )
  // um arquivo que falhou fica de fora; só desiste se todos falharem
  const lidos = await Promise.allSettled(
    itens.map(async (i) =>
      questoesDoArquivo(i.arquivo, await buscar(base + i.arquivo)).map((q) => ({
        ...q,
        ...(typeof i.data === 'string' ? { chegouEm: i.data } : {}),
        lotes: [
          {
            a: i.arquivo.replace(/\.json$/, ''),
            t: typeof i.titulo === 'string' ? i.titulo : i.arquivo,
            d: typeof i.data === 'string' ? i.data : ''
          }
        ]
      }))
    )
  )
  const partes = lidos.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
  if (itens.length && !partes.length) throw new Error('nenhum simulado da caixa abriu')
  return juntarBanco(partes)
}
