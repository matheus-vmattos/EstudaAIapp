import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  aprender,
  COMANDOS_A_ENSINAR,
  LETRAS_A_ENSINAR,
  lerAmostras,
  type AmostrasDaVoz,
  type VozEnsinada
} from '@estudaai/core/vozEnsinada'
import { useSyncExternalStore } from 'react'
import { useSessao } from './Sessao'

/** O que a pessoa ensinou da voz dela: só o texto que o celular escreveu,
 *  neste aparelho e por conta (outra pessoa no mesmo celular tem a sua). */
const chave = (pessoa: string): string => `voz-ensinada:${pessoa}`

interface Guardada {
  pessoa: string | null
  pronta: boolean
  amostras: AmostrasDaVoz
  ensinada: VozEnsinada
  /** ensinou com "reconhecer no próprio celular" ligado? */
  noAparelho: boolean
}

const vazia = (pessoa: string | null, pronta: boolean): Guardada => ({
  pessoa,
  pronta,
  amostras: {},
  ensinada: { sons: {}, duvidas: {} },
  noAparelho: false
})

let atual = vazia(null, false)
const ouvintes = new Set<() => void>()
const mudar = (g: Guardada): void => {
  atual = g
  ouvintes.forEach((f) => f())
}

function carregar(pessoa: string | null): void {
  if (atual.pessoa === pessoa) return
  // sem avisar os ouvintes: quem chama está desenhando e já lê o novo
  atual = vazia(pessoa, false)
  if (!pessoa) return
  void AsyncStorage.getItem(chave(pessoa))
    .then((texto) => {
      if (atual.pessoa !== pessoa || atual.pronta) return
      let g: { amostras?: unknown; noAparelho?: unknown } = {}
      try {
        g = (JSON.parse(texto ?? '{}') ?? {}) as typeof g
      } catch {
        // estragado: começa do zero
      }
      const amostras = lerAmostras(JSON.stringify(g.amostras ?? {}))
      mudar({
        pessoa,
        pronta: true,
        amostras,
        ensinada: aprender(amostras),
        noAparelho: g.noAparelho === true
      })
    })
    .catch(() => {
      if (atual.pessoa === pessoa && !atual.pronta) mudar(vazia(pessoa, true))
    })
}

export interface MinhaVoz {
  pronta: boolean
  amostras: AmostrasDaVoz
  ensinada: VozEnsinada
  letras: number
  comandos: number
  mudouOReconhecimento: boolean
  /** soma ao que já havia: ensinou de novo a letra, vale a nova */
  guardar: (novas: AmostrasDaVoz) => void
  apagar: () => void
}

export function useVozEnsinada(noAparelho = false): MinhaVoz {
  const pessoa = useSessao().sessao?.user.id ?? null
  carregar(pessoa)
  const g = useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    () => atual,
    () => atual
  )
  const letras = LETRAS_A_ENSINAR.filter((l) => g.amostras[l]?.length).length
  const comandos = COMANDOS_A_ENSINAR.filter((c) => g.amostras[c]?.length).length
  return {
    pronta: g.pronta,
    amostras: g.amostras,
    ensinada: g.ensinada,
    letras,
    comandos,
    mudouOReconhecimento: letras + comandos > 0 && g.noAparelho !== noAparelho,
    guardar: (novas) => {
      if (!pessoa || !Object.keys(novas).length) return
      const amostras = { ...atual.amostras, ...novas }
      mudar({ pessoa, pronta: true, amostras, ensinada: aprender(amostras), noAparelho })
      void AsyncStorage.setItem(chave(pessoa), JSON.stringify({ amostras, noAparelho })).catch(
        () => undefined
      )
    },
    apagar: () => {
      if (!pessoa) return
      mudar(vazia(pessoa, true))
      void AsyncStorage.removeItem(chave(pessoa)).catch(() => undefined)
    }
  }
}
