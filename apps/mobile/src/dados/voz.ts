import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  pausaNaVelocidade,
  ritmo,
  taxaDaVoz,
  velocidadeGuardada,
  VELOCIDADES_DA_VOZ,
  type Trecho
} from '@estudaai/core/falar'
import * as Speech from 'expo-speech'
import { useCallback, useEffect, useRef, useState } from 'react'

/** Leitor em voz alta com a voz do próprio aparelho (grátis, sem internet).
 *  Recebe as falas prontas do core (falasDaQuestao, falasDaResolucao) e lê
 *  uma por vez, no ritmo da questão (ritmo, no core): a letra da alternativa
 *  sozinha, pausa longa antes das alternativas, média entre elas. Pausar
 *  para e lembra onde estava; continuar recomeça aquela fala (nem todo
 *  aparelho pausa no meio). A velocidade escolhida fica guardada; as pausas
 *  encurtam ou alongam com ela. */

export const VELOCIDADES = VELOCIDADES_DA_VOZ
// a chave antiga guardava a taxa da voz; a nova guarda a velocidade do botão
const CHAVE_ANTIGA = 'voz:velocidade'
const CHAVE_DA_VELOCIDADE = 'voz:velocidade:botao'

export interface Leitor {
  falando: boolean
  /** qual fala está sendo lida (para destacar na tela) */
  atual: number
  total: number
  /** `aoTerminar` roda quando a última fala acaba sozinha (não ao parar) */
  falar: (falas: string[], desde?: number, aoTerminar?: () => void) => void
  parar: () => void
  /** continua da fala em que parou */
  continuar: () => void
  pular: () => void
  /** diz uma frase curta na hora (a letra que entendeu), parando a leitura */
  avisar: (texto: string) => void
  velocidade: number
  trocarVelocidade: () => void
}

export function useLeitor(): Leitor {
  const [falando, setFalando] = useState(false)
  const [atual, setAtual] = useState(0)
  const [total, setTotal] = useState(0)
  const [velocidade, setVelocidade] = useState<number>(1)
  const trechos = useRef<Trecho[][]>([])
  const posicao = useRef(0)
  const escolhida = useRef<number>(1)
  // a cada falar() ou parar(), uma nova vez; callbacks de vezes antigas não fazem nada
  const vez = useRef(0)
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null)
  const fim = useRef<(() => void) | null>(null)

  const parar = useCallback(() => {
    vez.current++
    if (espera.current) clearTimeout(espera.current)
    void Speech.stop()
    setFalando(false)
  }, [])

  const ler = useCallback(
    (desde: number) => {
      parar()
      const minha = vez.current
      const passo = (i: number): void => {
        if (minha !== vez.current) return
        if (i >= trechos.current.length) {
          posicao.current = 0
          setAtual(0)
          setFalando(false)
          fim.current?.()
          return
        }
        posicao.current = i
        setAtual(i)
        trecho(i, 0)
      }
      // os trechos de uma fala, um depois do outro, com o silêncio de cada um
      const trecho = (i: number, j: number): void => {
        if (minha !== vez.current) return
        const t = trechos.current[i]?.[j]
        if (!t) return passo(i + 1)
        const seguir = (): void => {
          espera.current = setTimeout(
            () => trecho(i, j + 1),
            pausaNaVelocidade(t.pausaDepois, escolhida.current)
          )
        }
        Speech.speak(t.texto, {
          language: 'pt-BR',
          rate: taxaDaVoz(escolhida.current),
          pitch: t.tom ?? 1,
          onDone: seguir,
          // sem voz no aparelho (ou erro dela): segue, para o fone não travar
          onError: seguir
        })
      }
      setFalando(true)
      passo(Math.max(0, desde))
    },
    [parar]
  )

  const falar = useCallback(
    (novas: string[], desde = 0, aoTerminar?: () => void) => {
      trechos.current = ritmo(novas)
      fim.current = aoTerminar ?? null
      setTotal(novas.length)
      ler(desde)
    },
    [ler]
  )

  const continuar = useCallback(() => ler(posicao.current), [ler])

  const avisar = useCallback(
    (texto: string) => {
      parar()
      Speech.speak(texto, { language: 'pt-BR', rate: taxaDaVoz(escolhida.current) })
    },
    [parar]
  )

  const pular = useCallback(() => {
    const proxima = posicao.current + 1
    if (proxima < trechos.current.length) ler(proxima)
  }, [ler])

  const trocarVelocidade = useCallback(() => {
    const i = VELOCIDADES.indexOf(escolhida.current as (typeof VELOCIDADES)[number])
    escolhida.current = VELOCIDADES[(i + 1) % VELOCIDADES.length]
    setVelocidade(escolhida.current)
    void AsyncStorage.setItem(CHAVE_DA_VELOCIDADE, String(escolhida.current)).catch(() => undefined)
    // a nova velocidade vale já: recomeça a fala de agora
    if (falando) ler(posicao.current)
  }, [falando, ler])

  // a velocidade que você escolheu da última vez
  useEffect(() => {
    let vale = true
    void AsyncStorage.multiGet([CHAVE_DA_VELOCIDADE, CHAVE_ANTIGA])
      .then(([[, nova], [, antiga]]) => {
        if (!vale || (!nova && !antiga)) return
        const v = velocidadeGuardada(nova, antiga)
        escolhida.current = v
        setVelocidade(v)
        if (!nova) void AsyncStorage.setItem(CHAVE_DA_VELOCIDADE, String(v)).catch(() => undefined)
      })
      .catch(() => undefined)
    return () => {
      vale = false
    }
  }, [])

  // saiu da tela: cala
  useEffect(() => parar, [parar])

  return {
    falando,
    atual,
    total,
    falar,
    parar,
    continuar,
    pular,
    avisar,
    velocidade,
    trocarVelocidade
  }
}
