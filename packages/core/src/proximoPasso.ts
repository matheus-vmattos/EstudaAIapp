/** O "próximo passo" do Início: uma ação óbvia, escolhida pelas regras
 *  (sem IA) a partir das respostas da pessoa e do peso de cada matéria na
 *  nota. Mais a sugestão leve de causa raiz, a nota estimada e a sequência. */

import { maisNovasPrimeiro, type QuestaoDoBanco } from './banco'
import { noDoTopico, sugerirCausaRaiz, type Desempenho, type SugestaoDeCausa } from './causaRaiz'
import type { PacoteDeEdital } from './edital'
import {
  MAX_CONFIRMAR,
  MAX_CONFIRMAR_NA_MATERIA,
  paraConfirmar,
  type OpcoesDosErros
} from './erros'
import { fracaoDaNota } from './plano'
import { maisAntigo, mesmoNome } from './texto'

/** uma linha de public.respostas */
export interface Resposta {
  questaoId: string
  materia: string
  topico: string | null
  certa: boolean
  /** ISO */
  quando: string
}

export type MotivoDoPasso = 'lacunas' | 'materia' | 'causa'

export interface Passo {
  motivo: MotivoDoPasso
  titulo: string
  /** a linha miúda: quantas questões, tempo, quanto vale */
  detalhe: string
  /** ids do banco, na ordem da sessão */
  questoes: string[]
}

export const MINUTOS_POR_QUESTAO = 2
/** a partir de tantos erros por refazer, o próximo passo é refazê-los */
const ERROS_PARA_LACUNAS = 5
const MAX_ERROS_NA_SESSAO = 15
const QUESTOES_NA_SESSAO = 20
const QUESTOES_POR_MATERIA = 10
const QUESTOES_DA_CAUSA = 5
/** matéria ainda não medida conta como acerto de 40%: entra cedo na fila */
const ACERTO_SEM_MEDIDA = 0.4
/** respostas para uma matéria contar como medida na nota */
const MIN_PARA_MEDIR = 3

const mesmo = mesmoNome
const pct = (x: number): string => `${Math.round(x * 100)}%`
const minutos = (n: number): string => `~${n * MINUTOS_POR_QUESTAO} min`
const questoes = (n: number): string => (n === 1 ? '1 questão' : `${n} questões`)

/** a última resposta de cada questão. Refazer certo tira do que está errado
 *  agora; sair de vez da lista pede acerto em dois dias (erros.ts) */
export function ultimas(respostas: Resposta[]): Map<string, Resposta> {
  const r = new Map<string, Resposta>()
  for (const x of [...respostas].sort((a, b) => maisAntigo(a.quando, b.quando)))
    r.set(x.questaoId, x)
  return r
}

function somar(
  linhas: Iterable<Resposta>,
  chave: (r: Resposta) => string | null
): Map<string, Desempenho> {
  const m = new Map<string, Desempenho>()
  for (const r of linhas) {
    const k = chave(r)
    if (!k) continue
    const d = m.get(k) ?? { certas: 0, total: 0 }
    m.set(k, { certas: d.certas + (r.certa ? 1 : 0), total: d.total + 1 })
  }
  return m
}

/** quantas respostas recentes de cada matéria contam no acerto (como no app
 *  do computador): o que você sabe hoje, não o do primeiro dia */
export const RECENTES = 40

/** As respostas recentes da matéria, contando cada tentativa: refazer certo
 *  depois de ver o gabarito não apaga o erro da conta do acerto (apaga só da
 *  lista do que refazer). */
export function recentesDaMateria(respostas: Resposta[], materia: string): Resposta[] {
  return respostas
    .filter((r) => mesmo(r.materia, materia))
    .sort((a, b) => maisAntigo(b.quando, a.quando))
    .slice(0, RECENTES)
}

export const desempenhoPorTopico = (respostas: Resposta[]): Record<string, Desempenho> =>
  Object.fromEntries(somar(ultimas(respostas).values(), (r) => r.topico))

/** "Taxas: proporcional, ..." → "Taxas"; a grafia fica (nomes próprios, siglas) */
export const nomeCurto = (topico: string): string => topico.split(/[:(]/)[0].trim()

const listar = (xs: string[]): string =>
  xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`

/** distribui pelos tópicos: um de cada, na ordem dada, até completar */
function revezar(grupos: QuestaoDoBanco[][], quantas: number): QuestaoDoBanco[] {
  const filas = grupos.map((g) => [...g])
  const saida: QuestaoDoBanco[] = []
  while (saida.length < quantas && filas.some((f) => f.length))
    for (const f of filas) {
      const q = f.shift()
      if (q && saida.length < quantas) saida.push(q)
    }
  return saida
}

function porTopico(qs: QuestaoDoBanco[]): Map<string, QuestaoDoBanco[]> {
  const m = new Map<string, QuestaoDoBanco[]>()
  for (const q of qs) {
    const t = q.topico ?? ''
    m.set(t, [...(m.get(t) ?? []), q])
  }
  return m
}

interface Candidata {
  nome: string
  fracao: number
  acerto: number | null
  nota: number
  livres: QuestaoDoBanco[]
}

function candidatas(
  banco: QuestaoDoBanco[],
  ult: Map<string, Resposta>,
  edital: PacoteDeEdital
): Candidata[] {
  const fracoes = fracaoDaNota(edital)
  const porMateria = somar(ult.values(), (r) => r.materia)
  return edital.materias
    .map((m, i) => {
      const d = [...porMateria.entries()].find(([k]) => mesmo(k, m.nome))?.[1]
      // poucas respostas puxam para o valor de quem não foi medido
      const suavizado = d ? (d.certas + ACERTO_SEM_MEDIDA * 2) / (d.total + 2) : ACERTO_SEM_MEDIDA
      return {
        nome: m.nome,
        fracao: fracoes[i],
        acerto: d ? d.certas / d.total : null,
        nota: fracoes[i] * (1 - suavizado),
        livres: banco.filter((q) => mesmo(q.materia, m.nome) && !ult.has(q.id))
      }
    })
    .filter((c) => c.livres.length > 0 && c.fracao > 0)
    .sort((a, b) => b.nota - a.nota)
}

/** as que já podem ser confirmadas: as da matéria primeiro */
const daMateriaPrimeiro = (qs: QuestaoDoBanco[], materia: string): QuestaoDoBanco[] => [
  ...qs.filter((q) => mesmo(q.materia, materia)),
  ...qs.filter((q) => !mesmo(q.materia, materia))
]

/** "3 para confirmar": erros que a pessoa refez certo e voltam noutro dia */
const aConfirmar = (n: number): string => (n ? `, ${n} para confirmar` : '')

function passoDaMateria(
  c: Candidata,
  ult: Map<string, Resposta>,
  comeco: boolean,
  confirmar: QuestaoDoBanco[]
): Passo {
  // tópicos com menos acerto primeiro; os nunca medidos contam como 40%
  const topicos = somar(ult.values(), (r) => (mesmo(r.materia, c.nome) ? r.topico : null))
  const acertoDo = (t: string): number => {
    const d = topicos.get(t)
    return d ? d.certas / d.total : ACERTO_SEM_MEDIDA
  }
  // dentro de cada tópico, as que chegaram por último primeiro
  const grupos = [...porTopico(maisNovasPrimeiro(c.livres)).entries()]
    .sort(([a], [b]) => acertoDo(a) - acertoDo(b))
    .map(([, g]) => g)
  const voltam = daMateriaPrimeiro(confirmar, c.nome).slice(0, MAX_CONFIRMAR_NA_MATERIA)
  const qs = [...revezar(grupos, QUESTOES_POR_MATERIA - voltam.length), ...voltam]
  const medida = c.acerto === null ? 'ainda não medida' : `acerto ${pct(c.acerto)}`
  return {
    motivo: 'materia',
    titulo: comeco ? `Comece por ${c.nome}` : `Treinar ${c.nome}`,
    detalhe: `${questoes(qs.length)}${aConfirmar(voltam.length)} · ${minutos(qs.length)} · ${medida} · vale ${pct(c.fracao)} da nota`,
    questoes: qs.map((q) => q.id)
  }
}

function passoDosErros(
  banco: QuestaoDoBanco[],
  ult: Map<string, Resposta>,
  edital: PacoteDeEdital,
  confirmar: QuestaoDoBanco[]
): Passo | null {
  const doBanco = new Map(banco.map((q) => [q.id, q]))
  const erradas = [...ult.values()]
    .filter((r) => !r.certa && doBanco.has(r.questaoId))
    .sort((a, b) => maisAntigo(b.quando, a.quando))
    .map((r) => doBanco.get(r.questaoId)!)
  const voltam = confirmar.slice(0, MAX_CONFIRMAR)
  if (!erradas.length) {
    if (!voltam.length) return null
    return {
      motivo: 'lacunas',
      titulo: 'Confirmar o que você corrigiu',
      detalhe: `${questoes(voltam.length)} · ${minutos(voltam.length)}`,
      questoes: voltam.map((q) => q.id)
    }
  }
  const contagem = new Map<string, number>()
  for (const q of erradas) if (q.topico) contagem.set(q.topico, (contagem.get(q.topico) ?? 0) + 1)
  const topicos = [...contagem.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t)
  const daSessao = erradas.slice(0, MAX_ERROS_NA_SESSAO)
  // completa com questões novas dos mesmos tópicos
  const novas = revezar(
    topicos.map((t) => banco.filter((q) => q.topico === t && !ult.has(q.id))),
    QUESTOES_NA_SESSAO - daSessao.length - voltam.length
  )
  const qs = [...daSessao, ...voltam, ...novas]
  const porMateria = new Map<string, number>()
  for (const q of daSessao) porMateria.set(q.materia, (porMateria.get(q.materia) ?? 0) + 1)
  const principal = [...porMateria.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
  const i = principal ? edital.materias.findIndex((m) => mesmo(m.nome, principal)) : -1
  const vale =
    i >= 0 ? ` · ${edital.materias[i].nome} vale ${pct(fracaoDaNota(edital)[i])} da nota` : ''
  const nomes = [...new Set(topicos.map(nomeCurto))].slice(0, 3)
  return {
    motivo: 'lacunas',
    titulo: nomes.length ? `Lacunas: ${listar(nomes)}` : 'Refazer seus erros',
    detalhe: `${questoes(qs.length)}, ${daSessao.length} dos seus erros${aConfirmar(voltam.length)} · ${minutos(qs.length)}${vale}`,
    questoes: qs.map((q) => q.id)
  }
}

/** a ação principal e até duas outras para depois */
export function proximoPasso(
  banco: QuestaoDoBanco[],
  respostas: Resposta[],
  edital: PacoteDeEdital,
  opcoes: OpcoesDosErros = {}
): { agora: Passo | null; depois: Passo[] } {
  const ult = ultimas(respostas)
  const confirmar = paraConfirmar(banco, respostas, opcoes)
  const noBanco = new Set(banco.map((q) => q.id))
  const pendentes = [...ult.values()].filter((r) => !r.certa && noBanco.has(r.questaoId)).length
  const erros = passoDosErros(banco, ult, edital, confirmar)
  const fila = candidatas(banco, ult, edital).map((c, i) =>
    passoDaMateria(c, ult, i === 0 && ult.size === 0, confirmar)
  )
  if (erros && pendentes >= ERROS_PARA_LACUNAS) return { agora: erros, depois: fila.slice(0, 2) }
  if (!fila.length) return { agora: erros, depois: [] }
  const refazer = !pendentes
    ? []
    : [{ ...erros!, titulo: pendentes === 1 ? 'Refazer 1 erro' : `Refazer ${pendentes} erros` }]
  return { agora: fila[0], depois: [...refazer, ...fila.slice(1)].slice(0, 2) }
}

/** a sugestão de causa raiz com a sessão curta para treinar a base; null se
 *  não há sugestão ou o banco não tem questões dessa base */
export function passoDaCausa(
  banco: QuestaoDoBanco[],
  respostas: Resposta[],
  dispensadas: string[] = []
): { sugestao: SugestaoDeCausa; passo: Passo } | null {
  const ult = ultimas(respostas)
  const porTopicoMedido = desempenhoPorTopico(respostas)
  const fora = [...dispensadas]
  // tenta a próxima sugestão quando a base não tem questões no banco
  for (let tentativa = 0; tentativa < 10; tentativa++) {
    const sugestao = sugerirCausaRaiz(porTopicoMedido, { dispensadas: fora })
    if (!sugestao) return null
    const daBase = banco.filter((q) => q.topico && noDoTopico(q.topico)?.id === sugestao.causa.id)
    const ordem = (q: QuestaoDoBanco): number => {
      const r = ult.get(q.id)
      return !r ? 0 : !r.certa ? 1 : 2
    }
    const qs = [...daBase]
      .filter((q) => ordem(q) < 2)
      .sort((a, b) => ordem(a) - ordem(b))
      .slice(0, QUESTOES_DA_CAUSA)
    if (qs.length >= 3)
      return {
        sugestao,
        passo: {
          motivo: 'causa',
          titulo: `Base: ${sugestao.causa.nome}`,
          detalhe: `${questoes(qs.length)} · ${minutos(qs.length)}`,
          questoes: qs.map((q) => q.id)
        }
      }
    fora.push(sugestao.causa.id)
  }
  return null
}

/** nota de 0 a 10 pelo acerto em cada matéria (a última resposta de cada
 *  questão). Matéria sem medida usa o acerto geral. null enquanto as
 *  matérias medidas (3+ respostas) não somam metade da nota: cedo demais. */
/** A nota (0–10) como a banca calcula (cada prova de 0 a 10, ponderada pelo
 *  peso), só com as matérias medidas, como no app do computador. Cada
 *  tentativa conta (refazer certo não apaga o erro) e matéria não medida não
 *  entra com o acerto das outras. Sem medir metade da nota, não há número. */
export function notaEstimada(edital: PacoteDeEdital, respostas: Resposta[]): number | null {
  const fracoes = fracaoDaNota(edital)
  let pontos = 0
  let medida = 0
  edital.materias.forEach((m, i) => {
    const r = recentesDaMateria(respostas, m.nome)
    if (r.length < MIN_PARA_MEDIR) return
    medida += fracoes[i]
    pontos += fracoes[i] * (r.filter((x) => x.certa).length / r.length)
  })
  return medida < 0.5 ? null : Math.round((pontos / medida) * 100) / 10
}

/** O que falta para a nota estimada aparecer: a parte da prova já medida e
 *  quantas respostas dar em quais matérias (as que mais valem primeiro) até
 *  somar metade. `faltam` vazio: já dá para estimar. */
export function faltaParaANota(
  edital: PacoteDeEdital,
  respostas: Resposta[]
): { medida: number; faltam: { nome: string; questoes: number }[] } {
  const materias = edital.materias.map((m, i) => ({
    nome: m.nome,
    fracao: fracaoDaNota(edital)[i],
    tem: recentesDaMateria(respostas, m.nome).length
  }))
  const medida = materias.reduce((a, m) => a + (m.tem >= MIN_PARA_MEDIR ? m.fracao : 0), 0)
  const faltam: { nome: string; questoes: number }[] = []
  let soma = medida
  for (const m of materias
    .filter((x) => x.tem < MIN_PARA_MEDIR && x.fracao > 0)
    .sort((a, b) => b.fracao - a.fracao)) {
    if (soma >= 0.5) break
    faltam.push({ nome: m.nome, questoes: MIN_PARA_MEDIR - m.tem })
    soma += m.fracao
  }
  return { medida, faltam }
}

/** "2026-12-04" no fuso do aparelho */
export const diaLocal = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** dias seguidos de estudo até hoje; se hoje ainda não estudou, conta até ontem */
export function sequencia(dias: string[], hoje = new Date()): number {
  const feitos = new Set(dias)
  const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
  if (!feitos.has(diaLocal(d))) d.setDate(d.getDate() - 1)
  let n = 0
  while (feitos.has(diaLocal(d))) {
    n++
    d.setDate(d.getDate() - 1)
  }
  return n
}
