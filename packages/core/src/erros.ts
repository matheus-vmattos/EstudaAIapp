/** O que falta para um erro sair da lista: acertar em dois dias diferentes.
 *  Acertar logo depois de ver o gabarito mostra que leu, não que aprendeu;
 *  lembrar de novo dias depois é o que fixa. Então o erro refeito volta uma
 *  vez, 2 dias depois, só para confirmar. */

import type { QuestaoDoBanco } from './banco'
import { diaLocal, type Resposta } from './proximoPasso'
import { maisAntigo } from './texto'

export type EstadoDoErro =
  /** a última resposta foi errada */
  | { tipo: 'errado' }
  /** acertou depois de errar, num dia só. `volta`: o dia ("2026-12-28") em
   *  que ela volta; null se não dá mais tempo antes da prova */
  | { tipo: 'confirmar'; volta: string | null }
  /** errou um dia e depois acertou em dois dias diferentes */
  | { tipo: 'resolvido' }

export interface OpcoesDosErros {
  agora?: Date
  /** o dia da prova ("2027-01-24") */
  prova?: string | null
}

/** dias entre o primeiro acerto e a confirmação */
const DIAS_PARA_CONFIRMAR = 2
/** confirmações num treino só de erros e num treino da matéria */
export const MAX_CONFIRMAR = 5
export const MAX_CONFIRMAR_NA_MATERIA = 3

const somarDias = (dia: string, n: number): string => {
  const [a, m, d] = dia.split('-').map(Number)
  return diaLocal(new Date(a, m - 1, d + n))
}

/** o dia em que volta: 2 dias depois; com a prova em cima, no dia seguinte */
function quandoVolta(acertou: string, prova: string | null | undefined): string | null {
  for (let n = DIAS_PARA_CONFIRMAR; n > 0; n--) {
    const dia = somarDias(acertou, n)
    if (!prova || dia < prova) return dia
  }
  return null
}

/** cada questão que a pessoa já errou alguma vez, e em que pé está */
export function estadosDosErros(
  respostas: Resposta[],
  prova?: string | null
): Map<string, EstadoDoErro> {
  // os acertos depois do último erro de cada questão, do mais velho ao mais novo
  const acertos = new Map<string, string[]>()
  for (const r of [...respostas].sort((a, b) => maisAntigo(a.quando, b.quando))) {
    if (!r.certa) acertos.set(r.questaoId, [])
    else acertos.get(r.questaoId)?.push(r.quando)
  }
  const estados = new Map<string, EstadoDoErro>()
  for (const [id, quando] of acertos) {
    if (!quando.length) {
      estados.set(id, { tipo: 'errado' })
      continue
    }
    const dias = quando.map((q) => diaLocal(new Date(q)))
    estados.set(
      id,
      dias.some((d) => d !== dias[0])
        ? { tipo: 'resolvido' }
        : { tipo: 'confirmar', volta: quandoVolta(dias[0], prova) }
    )
  }
  return estados
}

/** as que já podem ser confirmadas hoje, a que espera há mais tempo primeiro */
export function paraConfirmar(
  banco: QuestaoDoBanco[],
  respostas: Resposta[],
  { agora = new Date(), prova }: OpcoesDosErros = {}
): QuestaoDoBanco[] {
  const hoje = diaLocal(agora)
  const estados = estadosDosErros(respostas, prova)
  const volta = (q: QuestaoDoBanco): string | null => {
    const e = estados.get(q.id)
    return e?.tipo === 'confirmar' ? e.volta : null
  }
  return banco
    .flatMap((q) => {
      const dia = volta(q)
      return dia && dia <= hoje ? [{ q, dia }] : []
    })
    .sort((a, b) => maisAntigo(a.dia, b.dia))
    .map((x) => x.q)
}

const SEMANA = [
  'no domingo',
  'na segunda',
  'na terça',
  'na quarta',
  'na quinta',
  'na sexta',
  'no sábado'
]

/** "amanhã", "na segunda", "em 04/01" */
export function diaEscrito(dia: string, agora = new Date()): string {
  const hoje = diaLocal(agora)
  if (dia <= hoje) return 'hoje'
  if (dia === somarDias(hoje, 1)) return 'amanhã'
  const [a, m, d] = dia.split('-').map(Number)
  return dia < somarDias(hoje, 7)
    ? SEMANA[new Date(a, m - 1, d).getDay()]
    : `em ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`
}

export interface ErrosAntigosNaSessao {
  resolvidos: number
  /** acertou hoje; falta outro dia */
  voltam: number
  /** o primeiro dia em que uma delas volta */
  voltaEm: string | null
  errados: number
}

/** Os erros antigos que esta sessão mexeu. `ids`: as respondidas nela, cuja
 *  última resposta é a da sessão. null se nenhuma era erro antigo. */
export function errosAntigosNaSessao(
  ids: string[],
  respostas: Resposta[],
  prova?: string | null
): ErrosAntigosNaSessao | null {
  const daSessao = new Set(ids)
  const delas = respostas
    .filter((r) => daSessao.has(r.questaoId))
    .sort((a, b) => maisAntigo(a.quando, b.quando))
  const ultima = new Map(delas.map((r) => [r.questaoId, r]))
  const antes = estadosDosErros(
    delas.filter((r) => ultima.get(r.questaoId) !== r),
    prova
  )
  const depois = estadosDosErros(delas, prova)
  const s: ErrosAntigosNaSessao = { resolvidos: 0, voltam: 0, voltaEm: null, errados: 0 }
  let mexeu = false
  for (const id of daSessao) {
    const era = antes.get(id)?.tipo
    if (era !== 'errado' && era !== 'confirmar') continue
    mexeu = true
    const e = depois.get(id)!
    if (e.tipo === 'errado') s.errados++
    // sem tempo antes da prova: não volta mais, sai da lista
    else if (e.tipo === 'resolvido' || !e.volta) s.resolvidos++
    else {
      s.voltam++
      if (!s.voltaEm || e.volta < s.voltaEm) s.voltaEm = e.volta
    }
  }
  return mexeu ? s : null
}
