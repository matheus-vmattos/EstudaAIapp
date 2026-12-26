/** O Início de evolução (canvas "Aba Turmas e Início de evolução"): a nota
 *  semana a semana contra a mínima do edital, o acerto por matéria (4
 *  semanas contra as 4 anteriores), a semana em números e as lacunas que
 *  mais tiram ponto. Só regras sobre as respostas, sem IA. */

import type { QuestaoDoBanco } from './banco'
import type { PacoteDeEdital } from './edital'
import { MAX_CONFIRMAR_NA_MATERIA, paraConfirmar, type OpcoesDosErros } from './erros'
import { fracaoDaNota } from './plano'
import {
  MINUTOS_POR_QUESTAO,
  nomeCurto,
  notaEstimada,
  recentesDaMateria,
  ultimas,
  diaLocal,
  type Passo,
  type Resposta
} from './proximoPasso'
import { maisAntigo, mesmoNome } from './texto'

const DIA = 24 * 60 * 60 * 1000
const mesmo = mesmoNome
const pct = (x: number): string => `${Math.round(x * 100)}%`

/** a nota estimada ao fim de cada uma das últimas `semanas` (de 7 em 7 dias,
 *  a última termina agora); null onde ainda não dava para estimar */
export function notaPorSemana(
  edital: PacoteDeEdital,
  respostas: Resposta[],
  agora = new Date(),
  semanas = 6
): (number | null)[] {
  // a data de cada resposta é lida uma vez só, não uma por semana
  const datas = respostas.map((r) => Date.parse(r.quando))
  return Array.from({ length: semanas }, (_, i) => {
    const fim = agora.getTime() - (semanas - 1 - i) * 7 * DIA
    return notaEstimada(
      edital,
      respostas.filter((_r, k) => datas[k] <= fim)
    )
  })
}

/** quanto vale, na nota de 0 a 10, uma questão de cada matéria */
export const valorDaQuestao = (edital: PacoteDeEdital): number[] =>
  fracaoDaNota(edital).map((f, i) =>
    edital.materias[i].questoes ? (f * 10) / edital.materias[i].questoes : 0
  )

/** respostas para a matéria contar como medida (como na nota estimada) */
const MIN_PARA_MEDIR = 3

/** "Faltam 0,1 ponto: 1 acerto a mais em Conhecimentos Bancários." Os
 *  acertos saem primeiro da matéria em que uma questão vale mais (empate: a de
 *  maior peso), até o que ainda dá para ganhar nela: as questões da prova que
 *  a pessoa erra hoje, pelo acerto recente (sem medida, pela nota estimada).
 *  Não cabendo numa, passa para a seguinte. null se nada falta ou não alcança. */
export function quantoFalta(
  edital: PacoteDeEdital,
  nota: number,
  minima: number,
  respostas: Resposta[] = []
): { pontos: number; acertos: number; materias: { nome: string; acertos: number }[] } | null {
  const pontos = Math.round((minima - nota) * 100) / 100
  if (pontos <= 0) return null
  const valores = valorDaQuestao(edital)
  const fracoes = fracaoDaNota(edital)
  const ordem = edital.materias
    .map((m, i) => {
      const r = recentesDaMateria(respostas, m.nome)
      const acerto =
        r.length >= MIN_PARA_MEDIR ? r.filter((x) => x.certa).length / r.length : nota / 10
      return {
        nome: m.nome,
        valor: valores[i],
        fracao: fracoes[i],
        cabem: Math.floor(m.questoes * (1 - acerto) + 1e-9)
      }
    })
    .filter((m) => m.valor > 0 && m.cabem > 0)
    .sort((a, b) => b.valor - a.valor || b.fracao - a.fracao)
  let falta = pontos
  const materias: { nome: string; acertos: number }[] = []
  for (const m of ordem) {
    if (falta <= 1e-9) break
    const n = Math.min(m.cabem, Math.ceil(falta / m.valor - 1e-9))
    materias.push({ nome: m.nome, acertos: n })
    falta -= n * m.valor
  }
  if (falta > 1e-9) return null
  return { pontos, acertos: materias.reduce((a, m) => a + m.acertos, 0), materias }
}

/** respostas para uma janela contar como medida */
const MIN_NA_JANELA = 3

export interface MateriaNaEvolucao {
  nome: string
  /** parte da nota (0–1) */
  fracao: number
  /** acerto nas últimas 4 semanas; null se não mediu */
  acerto: number | null
  /** diferença em pontos percentuais contra as 4 anteriores; null se não dá */
  mudanca: number | null
  respostas: number
}

/** cada matéria do edital, da que mais vale na nota para a que menos vale */
export function evolucaoPorMateria(
  edital: PacoteDeEdital,
  respostas: Resposta[],
  agora = new Date()
): MateriaNaEvolucao[] {
  const fracoes = fracaoDaNota(edital)
  const hoje = agora.getTime()
  const janela = (de: number, ate: number, materia: string): Resposta[] =>
    respostas.filter((r) => {
      const t = Date.parse(r.quando)
      return t > hoje - de * DIA && t <= hoje - ate * DIA && mesmo(r.materia, materia)
    })
  const acerto = (rs: Resposta[]): number | null =>
    rs.length >= MIN_NA_JANELA ? rs.filter((r) => r.certa).length / rs.length : null
  return edital.materias
    .map((m, i) => {
      const agoraR = janela(28, 0, m.nome)
      const antes = acerto(janela(56, 28, m.nome))
      const a = acerto(agoraR)
      return {
        nome: m.nome,
        fracao: fracoes[i],
        acerto: a,
        mudanca: a !== null && antes !== null ? Math.round((a - antes) * 100) : null,
        respostas: agoraR.length
      }
    })
    .sort((a, b) => b.fracao - a.fracao)
}

export interface SemanaEmNumeros {
  questoes: number
  /** questões nos 7 dias anteriores a esses */
  antes: number
  /** dias com estudo nos últimos 7 */
  dias: number
}

export function semanaEmNumeros(
  respostas: Resposta[],
  diasDeEstudo: string[],
  agora = new Date()
): SemanaEmNumeros {
  const hoje = agora.getTime()
  const entre = (de: number, ate: number): number =>
    respostas.filter((r) => {
      const t = Date.parse(r.quando)
      return t > hoje - de * DIA && t <= hoje - ate * DIA
    }).length
  const ultimos7 = new Set(
    Array.from({ length: 7 }, (_, i) => {
      const d = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - i)
      return diaLocal(d)
    })
  )
  return {
    questoes: entre(7, 0),
    antes: entre(14, 7),
    dias: diasDeEstudo.filter((d) => ultimos7.has(d)).length
  }
}

/** tentativas recentes de cada tópico que contam para a lacuna */
const RECENTES_DO_TOPICO = 10
const MIN_ERROS = 2
/** acima disso de acerto, o tópico não é lacuna */
const ACERTO_DE_LACUNA = 0.6
const QUESTOES_DA_LACUNA = 10

export interface Lacuna {
  topico: string
  /** o nome curto ("Crase") */
  nome: string
  materia: string
  erros: number
  total: number
  /** parte da nota da matéria (0–1) */
  fracao: number
  passo: Passo
}

/** os tópicos que mais tiram ponto: erros recentes × quanto vale cada questão
 *  da matéria. Só entra tópico com questões no banco para treinar. */
export function lacunas(
  banco: QuestaoDoBanco[],
  respostas: Resposta[],
  edital: PacoteDeEdital,
  max = 3,
  opcoes: OpcoesDosErros = {}
): Lacuna[] {
  const fracoes = fracaoDaNota(edital)
  const valores = valorDaQuestao(edital)
  const indice = (materia: string): number =>
    edital.materias.findIndex((m) => mesmo(m.nome, materia))
  const porTopico = new Map<string, Resposta[]>()
  for (const r of respostas) {
    if (!r.topico) continue
    const lista = porTopico.get(r.topico)
    if (lista) lista.push(r)
    else porTopico.set(r.topico, [r])
  }
  const ult = ultimas(respostas)
  const confirmar = paraConfirmar(banco, respostas, opcoes)
  const saida: (Lacuna & { peso: number })[] = []
  for (const [topico, rs] of porTopico) {
    const recentes = [...rs]
      .sort((a, b) => maisAntigo(b.quando, a.quando))
      .slice(0, RECENTES_DO_TOPICO)
    const erros = recentes.filter((r) => !r.certa).length
    if (erros < MIN_ERROS || 1 - erros / recentes.length >= ACERTO_DE_LACUNA) continue
    const i = indice(recentes[0].materia)
    if (i < 0 || !valores[i]) continue
    const doTopico = banco.filter((q) => q.topico === topico)
    // as que ainda estão erradas, as que voltam para confirmar e as nunca feitas
    const erradas = doTopico.filter((q) => ult.get(q.id)?.certa === false)
    const novas = doTopico.filter((q) => !ult.has(q.id))
    const voltam = confirmar.filter((q) => q.topico === topico).slice(0, MAX_CONFIRMAR_NA_MATERIA)
    const qs = [...erradas, ...voltam, ...novas].slice(0, QUESTOES_DA_LACUNA)
    if (!qs.length) continue
    const nome = nomeCurto(topico)
    saida.push({
      topico,
      nome,
      materia: edital.materias[i].nome,
      erros,
      total: recentes.length,
      fracao: fracoes[i],
      peso: erros * valores[i],
      passo: {
        motivo: 'lacunas',
        titulo: `Lacuna: ${nome}`,
        detalhe: `${qs.length === 1 ? '1 questão' : `${qs.length} questões`} · ~${
          qs.length * MINUTOS_POR_QUESTAO
        } min · ${edital.materias[i].nome} vale ${pct(fracoes[i])} da nota`,
        questoes: qs.map((q) => q.id)
      }
    })
  }
  return saida
    .sort((a, b) => b.peso - a.peso || b.erros - a.erros)
    .slice(0, max)
    .map(({ peso: _peso, ...l }) => l)
}
