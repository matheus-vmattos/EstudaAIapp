import { pesoDaMateria } from '@estudaai/core/cartoesDoBanco'
import type { PacoteDeEdital } from '@estudaai/core/edital'
import { semAcento } from '@estudaai/core/texto'
import { supabase } from './supabase'

export interface MateriaDoObjetivo {
  id: string
  nome: string
  ordem: number
  /** parte da nota final, de 0 a 1 (para ordenar) */
  peso: number
  /** questões na prova e peso da prova; null se o edital não diz */
  questoes: number | null
  pesoNaProva: number | null
}

/** As matérias do objetivo (public.materias). Conta antiga sem as matérias
 *  em linhas: cria a partir do edital, como o cadastro faz. null = falhou. */
export async function carregarMaterias(
  objetivoId: string,
  editalBruto: unknown
): Promise<MateriaDoObjetivo[] | null> {
  const e = editalBruto as PacoteDeEdital | undefined
  const edital = e?.materias?.length ? e : null
  let { data: ms, error } = await supabase
    .from('materias')
    .select('id, nome, ordem')
    .eq('objetivo_id', objetivoId)
    .order('ordem')
    .returns<{ id: string; nome: string; ordem: number }[]>()
  if (!error && ms && !ms.length && edital) {
    const criadas = await supabase
      .from('materias')
      .insert(edital.materias.map((m, ordem) => ({ objetivo_id: objetivoId, nome: m.nome, ordem })))
      .select('id, nome, ordem')
      .returns<{ id: string; nome: string; ordem: number }[]>()
    ms = criadas.data
    error = criadas.error
  }
  if (error || !ms) return null
  const doEdital = (nome: string): { questoes: number; peso: number } | undefined =>
    edital?.materias.find((x) => semAcento(x.nome).trim() === semAcento(nome).trim())
  return ms.map((m) => ({
    ...m,
    peso: pesoDaMateria(edital, m.nome),
    questoes: doEdital(m.nome)?.questoes ?? null,
    pesoNaProva: doEdital(m.nome)?.peso ?? null
  }))
}
