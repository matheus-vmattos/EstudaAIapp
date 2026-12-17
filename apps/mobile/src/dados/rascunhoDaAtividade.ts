import AsyncStorage from '@react-native-async-storage/async-storage'
import { rascunhoAberto, type RascunhoDeAtividade } from '@estudaai/core/turmas'

/** A atividade que o professor está montando fica no aparelho (uma por
 *  turma) até publicar: dá para ir à IA, fechar o app e voltar. A última
 *  mexida é a "aberta", para onde o Compartilhar oferece mandar o que chega. */

const chave = (turmaId: string): string => `turmas:rascunho:${turmaId}`
const ABERTA = 'turmas:rascunho-aberto'

export async function lerRascunho(turmaId: string): Promise<RascunhoDeAtividade | null> {
  try {
    const r = JSON.parse(
      (await AsyncStorage.getItem(chave(turmaId))) ?? 'null'
    ) as RascunhoDeAtividade | null
    return r && r.turmaId === turmaId && Array.isArray(r.questoes) ? r : null
  } catch {
    return null
  }
}

export async function guardarRascunho(r: RascunhoDeAtividade): Promise<void> {
  try {
    await AsyncStorage.multiSet([
      [chave(r.turmaId), JSON.stringify(r)],
      [ABERTA, r.turmaId]
    ])
  } catch {
    // sem espaço: segue só na memória
  }
}

export async function apagarRascunho(turmaId: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(chave(turmaId))
    if ((await AsyncStorage.getItem(ABERTA)) === turmaId) await AsyncStorage.removeItem(ABERTA)
  } catch {
    // nada a fazer
  }
}

/** a atividade aberta (mexida nos últimos 7 dias), se houver */
export async function rascunhoAbertoAgora(): Promise<RascunhoDeAtividade | null> {
  try {
    const turmaId = await AsyncStorage.getItem(ABERTA)
    if (!turmaId) return null
    const r = await lerRascunho(turmaId)
    return rascunhoAberto(r) ? r : null
  } catch {
    return null
  }
}

/** quantas chegaram pelo Compartilhar e ainda não foram vistas na tela da
 *  atividade (mostra o aviso verde uma vez) */
const CHEGARAM = 'turmas:rascunho-chegaram'
export async function marcarChegada(turmaId: string, n: number): Promise<void> {
  try {
    await AsyncStorage.setItem(CHEGARAM, JSON.stringify({ turmaId, n }))
  } catch {
    // o aviso é só enfeite
  }
}
export async function tirarChegada(turmaId: string): Promise<number> {
  try {
    const c = JSON.parse((await AsyncStorage.getItem(CHEGARAM)) ?? 'null') as {
      turmaId: string
      n: number
    } | null
    if (!c || c.turmaId !== turmaId) return 0
    await AsyncStorage.removeItem(CHEGARAM)
    return c.n
  } catch {
    return 0
  }
}
