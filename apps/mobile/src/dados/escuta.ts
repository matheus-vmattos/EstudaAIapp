import AsyncStorage from '@react-native-async-storage/async-storage'
import { VOCABULARIO_DA_VOZ } from '@estudaai/core/comandoDeVoz'
import {
  ExpoSpeechRecognitionModule,
  type ExpoSpeechRecognitionErrorEvent,
  type ExpoSpeechRecognitionResultEvent
} from 'expo-speech-recognition'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Platform } from 'react-native'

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

export type EstadoDaEscuta =
  | 'desligada'
  /** pediu o microfone e espera o reconhecedor abrir de verdade */
  | 'ligando'
  | 'ouvindo'
  | 'sem-permissao'
  | 'indisponivel'
  /** o reconhecedor do celular não abriu nem trocando de modo e de serviço */
  | 'falhou'

export interface Escuta {
  estado: EstadoDaEscuta
  /** a última frase ouvida que não virou comando (some em 4 s) */
  ouvido: string | null
  /** depois de 'falhou': tenta tudo de novo */
  tentarDeNovo: () => void
}

/** sem o 'start' do reconhecedor nesse tempo, ele travou: troca de modo */
const VIGIA_MS = 5000
/** erros seguidos (fora silêncio) antes de trocar de modo ou de serviço */
const ERROS_PARA_TROCAR = 3

/** Os serviços de reconhecimento a tentar, o padrão do celular primeiro.
 *  `undefined` = o padrão. Só no Android; nos outros, só o padrão. */
function servicosDoAparelho(): (string | undefined)[] {
  if (Platform.OS !== 'android') return [undefined]
  const lista: (string | undefined)[] = [undefined]
  try {
    const padrao = ExpoSpeechRecognitionModule.getDefaultRecognitionService().packageName
    const conhecidos = [
      'com.google.android.googlequicksearchbox',
      'com.google.android.tts',
      'com.google.android.as'
    ]
    const tem = ExpoSpeechRecognitionModule.getSpeechRecognitionServices()
    for (const p of [...conhecidos, ...tem])
      if (p && p !== padrao && tem.includes(p) && !lista.includes(p)) lista.push(p)
  } catch {
    // sem a lista: fica só o padrão
  }
  return lista
}

/** Android 13+: escuta contínua (o app entrega o microfone ao reconhecedor):
 *  sem o bipe e sem o buraco de fechar e reabrir a cada frase */
const CONTINUA_NO_ANDROID = Platform.OS === 'android' && Number(Platform.Version) >= 33

/** Escuta enquanto `ligada`. Cada frase final chega em `aoOuvir` com as
 *  transcrições alternativas (a melhor primeiro); `aoOuvir` devolve se a
 *  frase virou comando (ou era a voz do app), para a tela mostrar o que
 *  foi ouvido quando não virou nada.
 *
 *  Só diz 'ouvindo' quando o reconhecedor avisa que abriu ('start'). Se ele
 *  não abre (serviço de voz travado ou desligado no celular), troca: sai da
 *  escuta contínua, depois tenta os outros serviços do aparelho; sem nenhum,
 *  'falhou'. Reabre só no 'end' (o 'error' sempre vem antes dele), com
 *  espera maior para rede e erro repetido. */
export function useEscuta(ligada: boolean, aoOuvir: (frases: string[]) => boolean): Escuta {
  const [estado, setEstado] = useState<EstadoDaEscuta>('desligada')
  const [ouvido, setOuvido] = useState<string | null>(null)
  const [tentativa, setTentativa] = useState(0)
  const callback = useRef(aoOuvir)
  callback.current = aoOuvir
  const tentarDeNovo = useCallback(() => setTentativa((t) => t + 1), [])

  useEffect(() => {
    if (!ouvido) return
    const id = setTimeout(() => setOuvido(null), 4000)
    return () => clearTimeout(id)
  }, [ouvido])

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
    let rodando = false
    let abriu = false
    let espera: ReturnType<typeof setTimeout> | null = null
    let vigia: ReturnType<typeof setTimeout> | null = null
    let atraso = 150
    let errosSeguidos = 0
    const servicos = servicosDoAparelho()
    let servico = 0
    let continua = CONTINUA_NO_ANDROID
    setEstado('ligando')

    const limpar = (): void => {
      if (espera) clearTimeout(espera)
      if (vigia) clearTimeout(vigia)
      espera = vigia = null
    }
    const desistir = (e: EstadoDaEscuta): void => {
      vale = false
      limpar()
      setEstado(e)
      try {
        ExpoSpeechRecognitionModule.abort()
      } catch {
        // já parado
      }
    }
    /** o modo de agora não funciona: o próximo, ou desiste */
    const trocar = (): void => {
      errosSeguidos = 0
      if (continua) continua = false
      else if (servico + 1 < servicos.length) {
        servico++
        continua = CONTINUA_NO_ANDROID
      } else return desistir('falhou')
      setEstado('ligando')
    }
    const comecar = (): void => {
      espera = null
      if (!vale || rodando) return
      rodando = true
      abriu = false
      try {
        ExpoSpeechRecognitionModule.start({
          lang: 'pt-BR',
          interimResults: false,
          maxAlternatives: 3,
          continuous: continua,
          contextualStrings: VOCABULARIO_DA_VOZ,
          androidRecognitionServicePackage: servicos[servico],
          // iPhone: grava e toca junto, com o cancelamento de eco da chamada
          iosCategory: {
            category: 'playAndRecord',
            categoryOptions: ['defaultToSpeaker', 'allowBluetooth', 'mixWithOthers'],
            mode: 'voiceChat'
          },
          // web_search: o Google recomenda para palavra solta ("B", "repetir")
          androidIntentOptions: continua
            ? { EXTRA_LANGUAGE_MODEL: 'web_search' }
            : {
                EXTRA_LANGUAGE_MODEL: 'web_search',
                EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 700
              }
        })
      } catch {
        rodando = false
        trocar()
        if (vale) espera = setTimeout(comecar, 300)
        return
      }
      vigia = setTimeout(() => {
        vigia = null
        if (!vale || abriu) return
        // não abriu: o 'end' do abort reabre no modo seguinte
        trocar()
        try {
          ExpoSpeechRecognitionModule.abort()
        } catch {
          rodando = false
          if (vale) espera = setTimeout(comecar, 300)
        }
      }, VIGIA_MS)
    }

    const ouvintes = [
      ExpoSpeechRecognitionModule.addListener('start', () => {
        if (!vale) return
        abriu = true
        if (vigia) clearTimeout(vigia)
        vigia = null
        setEstado('ouvindo')
      }),
      ExpoSpeechRecognitionModule.addListener('result', (e: ExpoSpeechRecognitionResultEvent) => {
        if (!vale || !e.isFinal) return
        errosSeguidos = 0
        const frases = e.results.map((x) => x.transcript.trim()).filter(Boolean)
        if (frases.length && !callback.current(frases)) setOuvido(frases[0])
      }),
      ExpoSpeechRecognitionModule.addListener('error', (e: ExpoSpeechRecognitionErrorEvent) => {
        if (!vale) return
        switch (e.error) {
          case 'aborted':
            return
          case 'not-allowed':
          case 'service-not-allowed':
            return desistir('sem-permissao')
          // silêncio ou nada entendido: normal, reabre logo
          case 'no-speech':
          case 'speech-timeout':
            errosSeguidos = 0
            atraso = 100
            return
          case 'network':
            atraso = 2000
            return
          case 'language-not-supported':
            return trocar()
          default:
            // busy, client, audio-capture...: espera mais e, repetindo, troca
            // sem outro modo para tentar (iPhone, site), só espera mais
            errosSeguidos++
            atraso = Math.min(600 * errosSeguidos, 3000)
            if (errosSeguidos >= ERROS_PARA_TROCAR && (continua || servico + 1 < servicos.length))
              trocar()
        }
      }),
      ExpoSpeechRecognitionModule.addListener('end', () => {
        rodando = false
        if (vigia) clearTimeout(vigia)
        vigia = null
        if (!vale) return
        if (espera) clearTimeout(espera)
        espera = setTimeout(comecar, atraso)
        atraso = 150
      })
    ]

    void pedirMicrofone().then((ok) => {
      if (!vale) return
      if (ok) comecar()
      else desistir('sem-permissao')
    })
    return () => {
      vale = false
      limpar()
      for (const o of ouvintes) o.remove()
      try {
        ExpoSpeechRecognitionModule.abort()
      } catch {
        // já parado
      }
    }
  }, [ligada, tentativa])

  return { estado, ouvido, tentarDeNovo }
}

/** A linha do microfone. `dica`: o que dá para dizer agora. Com uma frase
 *  ouvida que não virou comando, mostra o que foi ouvido: assim a pessoa
 *  sabe que o microfone funciona e o que o celular entendeu. */
export function textoDaEscuta(e: Escuta, dica: string): string {
  switch (e.estado) {
    case 'sem-permissao':
      return 'Sem o microfone · libere nas configurações do celular'
    case 'indisponivel':
      return 'Este aparelho não reconhece voz · responda tocando'
    case 'falhou':
      return 'O reconhecimento de voz do celular não abriu · toque para tentar de novo'
    case 'ouvindo': {
      if (!e.ouvido) return `Ouvindo · ${dica}`
      const o = e.ouvido.length > 40 ? `${e.ouvido.slice(0, 39)}…` : e.ouvido
      return `Ouvi “${o}” · ${dica}`
    }
    default:
      return 'Ligando o microfone…'
  }
}
