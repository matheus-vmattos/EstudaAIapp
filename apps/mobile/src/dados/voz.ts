import * as Speech from 'expo-speech'
import { useCallback, useEffect, useRef, useState } from 'react'

/** Leitor em voz alta com a voz do próprio aparelho (grátis, sem internet).
 *  Recebe as falas prontas do core (falasDaQuestao, falasDaResolucao) e lê
 *  uma por vez, com uma pausa curta entre elas. */

const PAUSA_MS = 350

export interface Leitor {
  falando: boolean
  /** qual fala está sendo lida (para destacar na tela) */
  atual: number
  falar: (falas: string[], desde?: number) => void
  parar: () => void
  velocidade: number
  mudarVelocidade: (v: number) => void
}

export function useLeitor(): Leitor {
  const [falando, setFalando] = useState(false)
  const [atual, setAtual] = useState(0)
  const [velocidade, setVelocidade] = useState(1)
  // a cada falar() ou parar(), uma nova vez; callbacks de vezes antigas não fazem nada
  const vez = useRef(0)
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null)

  const parar = useCallback(() => {
    vez.current++
    if (espera.current) clearTimeout(espera.current)
    void Speech.stop()
    setFalando(false)
  }, [])

  const falar = useCallback(
    (falas: string[], desde = 0) => {
      parar()
      const minha = vez.current
      const ler = (i: number): void => {
        if (minha !== vez.current) return
        if (i >= falas.length) {
          setFalando(false)
          return
        }
        setAtual(i)
        Speech.speak(falas[i], {
          language: 'pt-BR',
          rate: velocidade,
          onDone: () => {
            espera.current = setTimeout(() => ler(i + 1), PAUSA_MS)
          },
          onError: () => setFalando(false)
        })
      }
      setFalando(true)
      ler(desde)
    },
    [parar, velocidade]
  )

  // saiu da tela: cala
  useEffect(() => parar, [parar])

  return { falando, atual, falar, parar, velocidade, mudarVelocidade: setVelocidade }
}
