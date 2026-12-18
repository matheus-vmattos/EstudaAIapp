import AsyncStorage from '@react-native-async-storage/async-storage'
import { VOCABULARIO_DA_VOZ } from '@estudaai/core/comandoDeVoz'
import {
  ExpoSpeechRecognitionModule,
  type ExpoSpeechRecognitionErrorEvent,
  type ExpoSpeechRecognitionResultEvent
} from 'expo-speech-recognition'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

/** Responder falando: as escolhas (do aparelho, como o tema e a velocidade)
 *  e a escuta com o reconhecimento de voz do próprio celular. Nada é gravado
 *  pelo app; o texto ouvido só vira comando (core/comandoDeVoz). */

const CHAVE_RESPONDER = 'voz:responder-falando'
const CHAVE_CONFERIR = 'voz:conferir-sozinho'
const CHAVE_ABRIR_LENDO = 'voz:abrir-lendo'

export interface PreferenciasDeVoz {
  /** opcional: desligado até a pessoa ligar */
  responderFalando: boolean
  /** marcou falando: confere sozinho em 2 s (desligado: diga "conferir") */
  conferirSozinho: boolean
  /** toda sessão começa com o fone ligado (desligar numa desliga só nela) */
  abrirLendo: boolean
}

let atual: PreferenciasDeVoz = {
  responderFalando: false,
  conferirSozinho: true,
  abrirLendo: false
}
const ouvintes = new Set<() => void>()
let lido = false

function carregar(): void {
  if (lido) return
  lido = true
  void AsyncStorage.multiGet([CHAVE_RESPONDER, CHAVE_CONFERIR, CHAVE_ABRIR_LENDO])
    .then(([[, r], [, c], [, l]]) => {
      atual = { responderFalando: r === '1', conferirSozinho: c !== '0', abrirLendo: l === '1' }
      ouvintes.forEach((f) => f())
    })
    .catch(() => undefined)
}

export function mudarPreferenciaDeVoz(m: Partial<PreferenciasDeVoz>): void {
  atual = { ...atual, ...m }
  ouvintes.forEach((f) => f())
  void AsyncStorage.multiSet([
    [CHAVE_RESPONDER, atual.responderFalando ? '1' : '0'],
    [CHAVE_CONFERIR, atual.conferirSozinho ? '1' : '0'],
    [CHAVE_ABRIR_LENDO, atual.abrirLendo ? '1' : '0']
  ]).catch(() => undefined)
}

/** Responder falando só escuta com a voz lendo a questão: ligar um liga o
 *  outro, para funcionar sem procurar o fone. Desligar não mexe na leitura. */
export function mudarResponderFalando(ligar: boolean): void {
  mudarPreferenciaDeVoz(
    ligar ? { responderFalando: true, abrirLendo: true } : { responderFalando: false }
  )
}

export function usePreferenciasDeVoz(): PreferenciasDeVoz {
  carregar()
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    () => atual,
    () => atual
  )
}

/** o aparelho reconhece voz? (no site: Chrome e Edge; Firefox não) */
export function escutaDisponivel(): boolean {
  try {
    return ExpoSpeechRecognitionModule.isRecognitionAvailable()
  } catch {
    return false
  }
}

/** pede o microfone (e, no iPhone, o reconhecimento). true = liberado */
export async function pedirMicrofone(): Promise<boolean> {
  try {
    const r = await ExpoSpeechRecognitionModule.requestPermissionsAsync()
    return r.granted
  } catch {
    return false
  }
}

export type EstadoDaEscuta = 'desligada' | 'ouvindo' | 'sem-permissao' | 'indisponivel'

/** Escuta enquanto `ligada`: uma frase por vez (para e recomeça sozinho,
 *  o que funciona igual no Android, no iPhone e no site). Cada frase final
 *  chega em `aoOuvir` com as transcrições alternativas, a melhor primeiro. */
export function useEscuta(ligada: boolean, aoOuvir: (frases: string[]) => void): EstadoDaEscuta {
  const [estado, setEstado] = useState<EstadoDaEscuta>('desligada')
  const callback = useRef(aoOuvir)
  callback.current = aoOuvir

  useEffect(() => {
    if (!ligada) {
      setEstado('desligada')
      return
    }
    if (!escutaDisponivel()) {
      setEstado('indisponivel')
      return
    }
    let vale = true
    let espera: ReturnType<typeof setTimeout> | null = null
    const comecar = (): void => {
      if (!vale) return
      try {
        ExpoSpeechRecognitionModule.start({
          lang: 'pt-BR',
          interimResults: false,
          maxAlternatives: 3,
          continuous: false,
          contextualStrings: VOCABULARIO_DA_VOZ,
          // iPhone: grava e toca junto, com o cancelamento de eco da chamada
          iosCategory: {
            category: 'playAndRecord',
            categoryOptions: ['defaultToSpeaker', 'allowBluetooth', 'mixWithOthers'],
            mode: 'voiceChat'
          },
          androidIntentOptions: {
            EXTRA_LANGUAGE_MODEL: 'web_search',
            EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 700
          }
        })
        setEstado('ouvindo')
      } catch {
        setEstado('indisponivel')
      }
    }
    const recomecar = (ms: number): void => {
      if (espera) clearTimeout(espera)
      espera = setTimeout(comecar, ms)
    }
    const r = ExpoSpeechRecognitionModule.addListener(
      'result',
      (e: ExpoSpeechRecognitionResultEvent) => {
        if (!e.isFinal) return
        const frases = e.results.map((x) => x.transcript).filter(Boolean)
        if (frases.length) callback.current(frases)
      }
    )
    const fim = ExpoSpeechRecognitionModule.addListener('end', () => recomecar(150))
    const erro = ExpoSpeechRecognitionModule.addListener(
      'error',
      (e: ExpoSpeechRecognitionErrorEvent) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          vale = false
          setEstado('sem-permissao')
          return
        }
        // silêncio, nada entendido, rede: tenta de novo (o "end" também vem)
        recomecar(e.error === 'network' ? 2000 : 300)
      }
    )
    void pedirMicrofone().then((ok) => {
      if (!vale) return
      if (ok) comecar()
      else {
        vale = false
        setEstado('sem-permissao')
      }
    })
    return () => {
      vale = false
      if (espera) clearTimeout(espera)
      r.remove()
      fim.remove()
      erro.remove()
      try {
        ExpoSpeechRecognitionModule.abort()
      } catch {
        // já parado
      }
    }
  }, [ligada])

  return estado
}
