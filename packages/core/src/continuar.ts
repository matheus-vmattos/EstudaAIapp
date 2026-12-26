/** O treino que ficou no meio: guardado no aparelho para seguir da questão em
 *  que parou. Só vão os ids, a ordem das alternativas e as letras marcadas
 *  (as originais); a questão em si vem do banco na volta. */

import type { QuestaoDoBanco } from './banco'
import { comOrdem, letraOriginal, ordemNaTela, type QuestaoEmbaralhada } from './embaralhar'

/** passou disso, o começo do treino já esfriou: vale o próximo passo novo */
export const HORAS_PARA_CONTINUAR = 48

export interface AndamentoDaSessao {
  /** a questão na tela */
  i: number
  /** a letra na tela, ou null */
  marcadas: (string | null)[]
  conferidas: boolean[]
  /** o cronômetro da sessão */
  ms: number
  /** simulado: o tempo em cada questão, em ms */
  tempos: number[]
}

export interface SessaoParaContinuar extends AndamentoDaSessao {
  id: string
  titulo: string
  questoes: QuestaoEmbaralhada[]
  prova?: { minutos: number | null }
}

type Linha = [
  id: string,
  ordem: string,
  /** a letra original; '' se não marcou */
  marcada: string,
  conferida: 0 | 1,
  segundos: number
]

interface Guardado {
  v: 1
  id: string
  /** quando parou (ms) */
  em: number
  t: string
  i: number
  ms: number
  p?: { minutos: number | null }
  q: Linha[]
}

/** quantas já contam: no treino, as conferidas; no simulado, as marcadas */
export const feitasNaSessao = (
  s: Pick<SessaoParaContinuar, 'marcadas' | 'conferidas' | 'prova'>
): number => (s.prova ? s.marcadas.filter(Boolean).length : s.conferidas.filter(Boolean).length)

/** null: não há o que continuar (nada feito, tudo feito ou uma questão só) */
export function guardarSessao(s: SessaoParaContinuar, agora = Date.now()): string | null {
  const feitas = feitasNaSessao(s)
  // no simulado, marcar tudo não é entregar: ainda dá para voltar
  if (!feitas || s.questoes.length < 2 || (!s.prova && feitas === s.questoes.length)) return null
  const g: Guardado = {
    v: 1,
    id: s.id,
    em: agora,
    t: s.titulo,
    i: s.i,
    ms: Math.round(s.ms),
    ...(s.prova ? { p: s.prova } : {}),
    q: s.questoes.map((q, k) => {
      const m = s.marcadas[k]
      return [
        q.id,
        ordemNaTela(q),
        m ? letraOriginal(q, m) : '',
        s.conferidas[k] ? 1 : 0,
        Math.round((s.tempos[k] ?? 0) / 1000)
      ]
    })
  }
  return JSON.stringify(g)
}

/** A sessão de volta, com as questões do banco de agora (a que saiu do banco
 *  sai daqui também). null: não tem, não serve ou passou do prazo. */
export function lerSessao(
  texto: string | null,
  banco: QuestaoDoBanco[],
  agora = Date.now()
): SessaoParaContinuar | null {
  if (!texto) return null
  try {
    const g = JSON.parse(texto) as Partial<Guardado>
    if (g.v !== 1 || typeof g.id !== 'string' || !Array.isArray(g.q)) return null
    if (typeof g.em !== 'number' || agora - g.em > HORAS_PARA_CONTINUAR * 3_600_000) return null
    const porId = new Map(banco.map((q) => [q.id, q]))
    const s: SessaoParaContinuar = {
      id: g.id,
      titulo: String(g.t ?? ''),
      questoes: [],
      marcadas: [],
      conferidas: [],
      tempos: [],
      i: 0,
      ms: Number(g.ms) || 0,
      ...(g.p ? { prova: { minutos: g.p.minutos ?? null } } : {})
    }
    g.q.forEach(([id, ordem, original, conferida, segundos], k) => {
      const base = porId.get(id)
      if (!base) return
      if (k === g.i) s.i = s.questoes.length
      const q = ordem ? comOrdem(base, ordem) : base
      const letra = q.alternativas.find((a) => letraOriginal(q, a.letra) === original)?.letra
      s.questoes.push(q)
      s.marcadas.push(letra ?? null)
      s.conferidas.push(!!letra && conferida === 1)
      s.tempos.push((Number(segundos) || 0) * 1000)
    })
    const n = s.questoes.length
    const feitas = feitasNaSessao(s)
    if (!n || !feitas || (!s.prova && feitas === n)) return null
    // parou na que já conferiu: segue na próxima em branco
    if (!s.prova)
      for (let d = 0; d < n; d++)
        if (!s.conferidas[(s.i + d) % n]) {
          s.i = (s.i + d) % n
          break
        }
    return s
  } catch {
    return null
  }
}

/** de quem é o texto guardado, sem montar a sessão; null se não vale mais */
export function donoDaSessao(
  texto: string | null,
  agora = Date.now()
): { id: string; prova: boolean } | null {
  try {
    const g = JSON.parse(texto ?? 'null') as Partial<Guardado> | null
    if (g?.v !== 1 || typeof g.id !== 'string' || typeof g.em !== 'number') return null
    return agora - g.em > HORAS_PARA_CONTINUAR * 3_600_000 ? null : { id: g.id, prova: !!g.p }
  } catch {
    return null
  }
}
