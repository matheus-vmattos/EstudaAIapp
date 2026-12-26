/** A aba Questões: o placar de cada matéria do edital (quanto vale, quanto
 *  acerta, erros por refazer, questões ainda não vistas), o próximo treino
 *  e as sessões que ela abre (matéria, erros, simulado). Só regras, sem IA. */

import { maisNovasPrimeiro, type QuestaoDoBanco } from './banco'
import type { PacoteDeEdital } from './edital'
import { MAX_CONFIRMAR_NA_MATERIA, paraConfirmar, type OpcoesDosErros } from './erros'
import { fracaoDaNota } from './plano'
import {
  MINUTOS_POR_QUESTAO,
  nomeCurto,
  recentesDaMateria,
  ultimas,
  type Passo,
  type Resposta
} from './proximoPasso'
import { mesmoNome } from './texto'

/** respostas para a matéria contar como medida (o mesmo da nota estimada) */
export const MIN_PARA_MEDIR = 3
export const QUANTAS = [5, 10, 20] as const
export const MINI_SIMULADO = 20

export interface MateriaDaAba {
  nome: string
  /** questões dela na prova */
  questoes: number
  peso: number
  /** parte da nota final (0 a 1) */
  fracao: number
  /** pontos na nota de 0 a 10; null quando a nota não é de 0 a 10 (ENEM) */
  pontos: number | null
  /** acerto pela última resposta de cada questão; null antes de 3 respostas */
  acerto: number | null
  /** questões diferentes já respondidas */
  feitas: number
  /** última resposta errada, da mais recente para a mais antiga */
  erros: QuestaoDoBanco[]
  /** erros refeitos certo que já podem voltar para confirmar */
  confirmar: QuestaoDoBanco[]
  /** nunca respondidas, na ordem de treino (tópico mais fraco primeiro) */
  livres: QuestaoDoBanco[]
  /** questões dela no banco */
  noBanco: number
}

const mesmo = mesmoNome
const questoesEscrito = (n: number): string => (n === 1 ? '1 questão' : `${n} questões`)
const pct = (x: number): string => `${Math.round(x * 100)}%`

/** um de cada grupo, na ordem dada, até completar */
function revezar<T>(grupos: T[][], quantas: number): T[] {
  const filas = grupos.map((g) => [...g])
  const saida: T[] = []
  while (saida.length < quantas && filas.some((f) => f.length))
    for (const f of filas) {
      const x = f.shift()
      if (x !== undefined && saida.length < quantas) saida.push(x)
    }
  return saida
}

/** as questões nunca vistas, tópico com menos acerto primeiro (o nunca
 *  medido conta como 40%), revezando os tópicos */
function ordemDeTreino(livres: QuestaoDoBanco[], respondidas: Resposta[]): QuestaoDoBanco[] {
  const porTopico = new Map<string, { certas: number; total: number }>()
  for (const r of respondidas) {
    if (!r.topico) continue
    const d = porTopico.get(r.topico) ?? { certas: 0, total: 0 }
    porTopico.set(r.topico, { certas: d.certas + (r.certa ? 1 : 0), total: d.total + 1 })
  }
  const acertoDo = (t: string): number => {
    const d = porTopico.get(t)
    return d ? d.certas / d.total : 0.4
  }
  const grupos = new Map<string, QuestaoDoBanco[]>()
  // dentro de cada tópico, as que chegaram por último primeiro
  for (const q of maisNovasPrimeiro(livres))
    grupos.set(q.topico ?? '', [...(grupos.get(q.topico ?? '') ?? []), q])
  const ordenados = [...grupos.entries()]
    .sort(([a], [b]) => acertoDo(a) - acertoDo(b))
    .map(([, g]) => g)
  return revezar(ordenados, livres.length)
}

/** cada matéria do edital, da que mais vale para a que menos vale */
export function materiasDaAba(
  banco: QuestaoDoBanco[],
  respostas: Resposta[],
  edital: PacoteDeEdital,
  notaDe0a10: boolean,
  opcoes: OpcoesDosErros = {}
): MateriaDaAba[] {
  const ult = ultimas(respostas)
  const voltam = paraConfirmar(banco, respostas, opcoes)
  const doBanco = new Map(banco.map((q) => [q.id, q]))
  const fracoes = fracaoDaNota(edital)
  return edital.materias
    .map((m, i) => {
      const daMateria = banco.filter((q) => mesmo(q.materia, m.nome))
      const respondidas = [...ult.values()].filter((r) => mesmo(r.materia, m.nome))
      // o acerto conta cada tentativa (refazer certo não apaga o erro)
      const recentes = recentesDaMateria(respostas, m.nome)
      const certas = recentes.filter((r) => r.certa).length
      const erros = respondidas
        .filter((r) => !r.certa && doBanco.has(r.questaoId))
        .sort((a, b) => b.quando.localeCompare(a.quando))
        .map((r) => doBanco.get(r.questaoId)!)
      return {
        nome: m.nome,
        questoes: m.questoes,
        peso: m.peso,
        fracao: fracoes[i],
        pontos: notaDe0a10 ? Math.round(fracoes[i] * 1000) / 100 : null,
        acerto: recentes.length >= MIN_PARA_MEDIR ? certas / recentes.length : null,
        feitas: respondidas.length,
        erros,
        confirmar: voltam.filter((q) => mesmo(q.materia, m.nome)),
        livres: ordemDeTreino(
          daMateria.filter((q) => !ult.has(q.id)),
          respondidas
        ),
        noBanco: daMateria.length
      }
    })
    .sort((a, b) => b.fracao - a.fracao)
}

/** O que mais rende na nota: a matéria nunca medida vem primeiro (pela parte
 *  da nota), depois o que falta acertar × a parte da nota. Só entra matéria
 *  com questão nova para treinar. */
export function treinosEmOrdem(materias: MateriaDaAba[]): MateriaDaAba[] {
  const ganho = (m: MateriaDaAba): number =>
    m.acerto === null ? 1 + m.fracao : m.fracao * (1 - m.acerto)
  return materias
    .filter((m) => m.livres.length > 0 && m.fracao > 0)
    .sort((a, b) => ganho(b) - ganho(a))
}

export const proximoTreino = (materias: MateriaDaAba[]): MateriaDaAba | null =>
  treinosEmOrdem(materias)[0] ?? null

/** As prontas de uma matéria no cartão do topo: "38 questões de Português"
 *  e se todas são do conteúdo curado (conferido nas fontes). As do banco
 *  compartilhado (geradas pela IA de alguém) têm `origem`. */
export function prontasDaMateria(m: MateriaDaAba): { n: number; conferidas: boolean } {
  return {
    n: m.livres.length,
    conferidas: m.livres.every((q) => !q.origem || q.origem === 'curada')
  }
}

/** "vale 2,50 pontos" ou "vale 25% da nota" */
export const valeEscrito = (m: MateriaDaAba): string =>
  m.pontos !== null
    ? `vale ${m.pontos.toFixed(2).replace('.', ',')} ${m.pontos === 1 ? 'ponto' : 'pontos'}`
    : `vale ${pct(m.fracao)} da nota`

/** por que esta é a próxima: "Vale 2,50 pontos e você acerta 52%." */
export function porqueDoTreino(m: MateriaDaAba): string {
  const vale = valeEscrito(m).replace(/^vale/, 'Vale')
  return m.acerto === null
    ? `${vale} e você ainda não mediu. Comece por aqui.`
    : `${vale} e você acerta ${pct(m.acerto)}.`
}

const minutos = (n: number): string => `~${n * MINUTOS_POR_QUESTAO} min`

/** treinar a matéria: questões novas (tópico mais fraco primeiro) e até 3 para
 *  confirmar; faltando, completa com os erros dela */
export function sessaoDaMateria(m: MateriaDaAba, quantas: number): Passo {
  const voltam = m.confirmar.slice(0, Math.min(MAX_CONFIRMAR_NA_MATERIA, quantas))
  const novas = m.livres.slice(0, quantas - voltam.length)
  const qs = [...novas, ...voltam, ...m.erros.slice(0, quantas - novas.length - voltam.length)]
  const medida = m.acerto === null ? 'ainda não medida' : `acerto ${pct(m.acerto)}`
  return {
    motivo: 'materia',
    titulo: m.nome,
    detalhe: `${questoesEscrito(qs.length)} · ${minutos(qs.length)} · ${medida}`,
    questoes: qs.map((q) => q.id)
  }
}

/** refazer os erros de uma matéria ou de todas (os mais recentes primeiro,
 *  revezando as matérias) */
export function sessaoDeErros(materias: MateriaDaAba[], quantas = 20): Passo | null {
  const qs = revezar(
    materias.map((m) => m.erros),
    quantas
  )
  if (!qs.length) return null
  const topicos = [...new Set(qs.flatMap((q) => (q.topico ? [nomeCurto(q.topico)] : [])))]
  return {
    motivo: 'lacunas',
    titulo: materias.length === 1 ? `Erros · ${materias[0].nome}` : 'Refazer as que errei',
    detalhe: `${questoesEscrito(qs.length)} · ${minutos(qs.length)}${topicos.length ? ` · ${topicos.slice(0, 3).join(', ')}` : ''}`,
    questoes: qs.map((q) => q.id)
  }
}

/** quantas de cada matéria num simulado de `total` questões, na proporção da
 *  prova (maiores restos; empate: a que mais vale) */
export function cotasDoSimulado(edital: PacoteDeEdital, total: number): number[] {
  const naProva = edital.materias.reduce((a, m) => a + m.questoes, 0)
  if (!naProva) return edital.materias.map(() => 0)
  const n = Math.min(total, naProva)
  const exatas = edital.materias.map((m) => (m.questoes * n) / naProva)
  const cotas = exatas.map(Math.floor)
  const fracoes = fracaoDaNota(edital)
  const ordem = exatas
    .map((x, i) => ({ i, resto: x - Math.floor(x) }))
    .sort((a, b) => b.resto - a.resto || fracoes[b.i] - fracoes[a.i] || a.i - b.i)
  let falta = n - cotas.reduce((a, c) => a + c, 0)
  for (const { i } of ordem) {
    if (falta <= 0) break
    cotas[i]++
    falta--
  }
  return cotas
}

export interface Simulado extends Passo {
  /** tempo de prova, em minutos (proporcional à duração do edital) */
  minutos: number | null
  /** quantas a prova pedia e o banco não tinha */
  faltaram: number
}

/** Simulado na ordem do edital, na proporção da prova. Usa primeiro as
 *  questões nunca vistas; faltando, as respondidas há mais tempo. */
export function simulado(
  banco: QuestaoDoBanco[],
  respostas: Resposta[],
  edital: PacoteDeEdital,
  total: number
): Simulado {
  const ult = ultimas(respostas)
  const cotas = cotasDoSimulado(edital, total)
  const naProva = edital.materias.reduce((a, m) => a + m.questoes, 0)
  const escolhidas: QuestaoDoBanco[] = []
  let faltaram = 0
  edital.materias.forEach((m, i) => {
    const daMateria = banco.filter((q) => mesmo(q.materia, m.nome))
    const respondidas = [...ult.values()].filter((r) => mesmo(r.materia, m.nome))
    const novas = ordemDeTreino(
      daMateria.filter((q) => !ult.has(q.id)),
      respondidas
    )
    const vistas = daMateria
      .filter((q) => ult.has(q.id))
      .sort((a, b) => ult.get(a.id)!.quando.localeCompare(ult.get(b.id)!.quando))
    const qs = [...novas, ...vistas].slice(0, cotas[i])
    faltaram += cotas[i] - qs.length
    escolhidas.push(...qs)
  })
  const minutosDaProva =
    edital.duracaoMin && naProva
      ? Math.round((edital.duracaoMin * escolhidas.length) / naProva)
      : null
  const completo = total >= naProva
  return {
    motivo: 'materia',
    titulo: completo ? `Simulado ${edital.banca || 'completo'}`.trim() : 'Mini-simulado',
    detalhe: `${questoesEscrito(escolhidas.length)}${minutosDaProva ? ` · ${duracaoEscrita(minutosDaProva)}` : ''}`,
    questoes: escolhidas.map((q) => q.id),
    minutos: minutosDaProva,
    faltaram
  }
}

/** 69 → "1h09"; 240 → "4h"; 45 → "45 min" */
export function duracaoEscrita(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  if (!h) return `${m} min`
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`
}

/** o nome curto da matéria, para a faixa da aba Questões: "Conhecimentos
 *  Bancários" → "Bancários", "Vendas, Negociação e Atendimento" → "Vendas",
 *  "Língua Portuguesa" → "Português". Nome curto já fica como está. */
export function apelidoDaMateria(nome: string): string {
  const limpo = nome.trim()
  const lingua = /^l[íi]ngua\s+(portuguesa|inglesa|espanhola)$/i.exec(limpo)
  if (lingua) {
    const l = lingua[1].toLowerCase()
    return l === 'portuguesa' ? 'Português' : l === 'inglesa' ? 'Inglês' : 'Espanhol'
  }
  const sem = limpo.replace(/^(conhecimentos|no[çc][õo]es)\s+(de\s+|d[aeo]s?\s+)?/i, '')
  const corte = sem.split(/,|\/|\s+e\s+|\s+d[aeo]s?\s+/)[0].trim()
  const curto = corte || sem
  return curto.charAt(0).toUpperCase() + curto.slice(1)
}

/** a ordem da faixa: a que mais vale na nota primeiro (empate: a do edital) */
export function materiasPorPeso(materias: MateriaDaAba[]): MateriaDaAba[] {
  return materias
    .map((m, k) => ({ m, k }))
    .sort((a, b) => b.m.fracao - a.m.fracao || a.k - b.k)
    .map((x) => x.m)
}

/** a matéria do set é esta? (sem acento e sem caixa) */
export const mesmaMateria = (a: string | null, b: string): boolean => !!a && mesmo(a, b)
