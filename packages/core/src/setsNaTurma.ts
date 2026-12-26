/** Sets na turma: o professor manda um set seu (com as partes) e cada aluno
 *  treina no ritmo dele. As questões vão junto no envio: as da IA do professor
 *  são privadas, o aluno não as leria no banco. */

import type { QuestaoDoBanco } from './banco'
import type { Fila } from './fila'
import type { Resposta } from './proximoPasso'
import { questoesDasPartes, type ParteDoSet, type SetSeu } from './sets'
import type { Questao } from './tipos'

/** uma questão do set enviado: o id é o do banco do professor */
export type QuestaoEnviada = Questao & { id: string }

/** a última resposta do aluno a uma questão do set */
export interface MinhaNoSet {
  q: string
  certa: boolean
  em: string
}

/** uma linha de sets_para_mim(): sem as questões (elas vêm ao abrir) */
export interface SetDaTurma {
  id: string
  turma_id: string
  turma: string
  professor: string
  titulo: string
  partes: ParteDoSet[]
  enviado_em: string
  atualizado_em: string
  minhas: MinhaNoSet[]
}

/** uma linha de andamento_dos_sets(): o que o professor vê */
export interface AndamentoDoSet {
  id: string
  origem: string
  titulo: string
  enviado_em: string
  questoes: number
  partes: {
    titulo: string
    total: number
    comecaram: number
    terminaram: number
    pct: number | null
  }[]
}

/** o banco aceita até 300 questões e 1,5 MB por set */
export const MAX_NO_ENVIO = 300
const MAX_BYTES_DO_ENVIO = 1_400_000
/** e até 60 questões e 600 KB por atividade */
export const MAX_NA_ATIVIDADE = 60
const MAX_BYTES_DA_ATIVIDADE = 560_000

/** o id de rota de um set da turma */
export const idDoSetDaTurma = (id: string): string => `turma:${id}`
/** e o da prévia do professor (o set seu, como o aluno vê) */
export const idDaPrevia = (id: string): string => `previa:${id}`

const bytes = (x: unknown): number => new TextEncoder().encode(JSON.stringify(x)).length

/** só o que o aluno usa: nada de quem criou, situação ou estatística. O
 *  engano de cada letra (banco compartilhado) vai como comentário */
export function questaoParaATurma(q: QuestaoDoBanco): QuestaoEnviada {
  const comentarios = q.comentarios ?? q.enganos
  return {
    id: q.id,
    enunciado: q.enunciado,
    alternativas: q.alternativas.map((a) => ({ letra: a.letra, texto: a.texto })),
    gabarito: q.gabarito,
    resolucao: q.resolucao ?? '',
    ...(comentarios ? { comentarios } : {}),
    ...(q.conceito ? { conceito: q.conceito } : {}),
    ...(q.topico ? { topico: q.topico } : {}),
    ...(q.habilidade ? { habilidade: q.habilidade } : {}),
    ...(q.materia ? { materia: q.materia } : {})
  }
}

export interface Envio {
  partes: ParteDoSet[]
  questoes: QuestaoEnviada[]
}

/** o set pronto para mandar: só as questões que ainda estão no banco, cada
 *  uma uma vez; a parte que ficou sem nenhuma sai */
export function montarEnvio(set: SetSeu, banco: QuestaoDoBanco[]): Envio {
  const porId = new Map(banco.map((q) => [q.id, q]))
  const vale = (id: string): boolean => /^[A-E]$/.test(porId.get(id)?.gabarito ?? '')
  const partes = set.partes
    .map((p) => ({ set: p.set, titulo: p.titulo, ids: [...new Set(p.ids.filter(vale))] }))
    .filter((p) => p.ids.length)
  return {
    partes,
    questoes: questoesDasPartes(partes).map((id) => questaoParaATurma(porId.get(id)!))
  }
}

/** por que o set não pode ir assim (null: pode) */
export function problemaDoEnvio(e: Envio): string | null {
  if (!e.questoes.length) return 'O set está vazio. Ponha um set dentro dele antes.'
  if (e.questoes.length > MAX_NO_ENVIO)
    return `São ${e.questoes.length} questões e o limite é ${MAX_NO_ENVIO}. Tire uma parte ou divida em dois sets.`
  if (bytes(e.questoes) > MAX_BYTES_DO_ENVIO)
    return 'O set ficou grande demais para mandar. Tire uma parte ou divida em dois sets.'
  return null
}

function embaralhar<T>(xs: readonly T[], aleatorio: () => number): T[] {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}

/** as questões da atividade com nota: `quantas` (null: todas, até o limite),
 *  uma de cada parte por vez para nenhuma ficar de fora. Saem na ordem das
 *  partes, e sem o id (na atividade a questão é a posição dela) */
export function questoesDaAtividade(
  e: Envio,
  quantas: number | null,
  aleatorio: () => number = Math.random
): Questao[] {
  const teto = Math.min(quantas ?? MAX_NA_ATIVIDADE, MAX_NA_ATIVIDADE)
  const porId = new Map(e.questoes.map((q) => [q.id, q]))
  const montes = e.partes.map((p) => embaralhar(p.ids, aleatorio))
  const escolhidas = new Set<string>()
  let peso = 0
  let andou = true
  while (andou && escolhidas.size < teto) {
    andou = false
    for (const m of montes) {
      if (escolhidas.size >= teto) break
      let id = m.shift()
      while (id !== undefined && escolhidas.has(id)) id = m.shift()
      if (id === undefined) continue
      andou = true
      const b = bytes(porId.get(id))
      if (peso + b > MAX_BYTES_DA_ATIVIDADE) continue
      peso += b
      escolhidas.add(id)
    }
  }
  return e.questoes.filter((q) => escolhidas.has(q.id)).map(({ id: _id, ...q }) => q)
}

/** as respostas do aluno ao set, no formato das contas de sets */
export function ultimasDoSet(minhas: readonly MinhaNoSet[]): Map<string, Resposta> {
  return new Map(
    minhas.map((m) => [
      m.q,
      { questaoId: m.q, materia: '', topico: null, certa: m.certa, quando: m.em }
    ])
  )
}

/** junta as da nuvem com as do aparelho: de cada questão, a mais nova (os
 *  dois escrevem a hora em formatos diferentes) */
export function juntarMinhas(...listas: (readonly MinhaNoSet[])[]): MinhaNoSet[] {
  const por = new Map<string, MinhaNoSet>()
  for (const l of listas)
    for (const m of l) {
      const ja = por.get(m.q)
      if (!ja || Date.parse(m.em) > Date.parse(ja.em)) por.set(m.q, m)
    }
  return [...por.values()]
}

/** as que ainda estão na fila deste aparelho, por set */
export function doSetNaFila(fila: Fila, setId: string): MinhaNoSet[] {
  return fila.pendentes.flatMap((p) =>
    p.item.tipo === 'do_set' && p.item.set_id === setId
      ? [{ q: p.item.questao_id, certa: p.item.certa, em: p.item.respondida_em }]
      : []
  )
}

// ---------- na tela do estudo ----------

const PREFIXO = 'treino-set:'

/** o id da questão na sessão: diz de qual set ela é, e refazer no Resultado
 *  também conta no set */
export const idNaSessao = (setId: string, questaoId: string): string =>
  `${PREFIXO}${setId}#${questaoId}`

/** de qual set e questão é o id da sessão; null: não é de um set da turma */
export function doSetDaTurma(id: string): { set: string; questao: string } | null {
  if (!id.startsWith(PREFIXO)) return null
  const resto = id.slice(PREFIXO.length)
  const i = resto.indexOf('#')
  if (i <= 0 || i === resto.length - 1) return null
  return { set: resto.slice(0, i), questao: resto.slice(i + 1) }
}
