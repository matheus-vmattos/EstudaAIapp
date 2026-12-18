import AsyncStorage from '@react-native-async-storage/async-storage'

/** A resposta da IA que chegou pelo Compartilhar fica guardada no aparelho
 *  até a leitura terminar (com as questões ou com um aviso). No Android, o
 *  compartilhamento às vezes reabre o app no meio da leitura: sem isso, a
 *  resposta (e a cópia do arquivo, já apagada) se perdia calada. */

const CHAVE = 'chegada:pendente'
/** depois disso é coisa esquecida: não reabre sozinha */
const VALIDADE_MS = 30 * 60_000

export interface ChegadaGuardada {
  texto: string
  arquivoApagado?: boolean
  em: number
}

export async function guardarChegada(texto: string, arquivoApagado?: boolean): Promise<void> {
  const c: ChegadaGuardada = {
    texto,
    em: Date.now(),
    ...(arquivoApagado ? { arquivoApagado } : {})
  }
  try {
    await AsyncStorage.setItem(CHAVE, JSON.stringify(c))
  } catch {
    // sem espaço: segue só na memória, como antes
  }
}

export async function chegadaGuardada(agora = Date.now()): Promise<ChegadaGuardada | null> {
  try {
    const t = await AsyncStorage.getItem(CHAVE)
    if (!t) return null
    const c = JSON.parse(t) as ChegadaGuardada
    if (typeof c?.texto !== 'string' || typeof c.em !== 'number') return null
    if (agora - c.em > VALIDADE_MS || c.em > agora + 60_000) {
      await esquecerChegada()
      return null
    }
    return c
  } catch {
    return null
  }
}

export async function esquecerChegada(): Promise<void> {
  try {
    await AsyncStorage.removeItem(CHAVE)
  } catch {
    // some sozinha pela validade
  }
}
