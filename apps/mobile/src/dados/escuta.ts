import AsyncStorage from '@react-native-async-storage/async-storage'
import { normalizarFala, VOCABULARIO_DA_VOZ } from '@estudaai/core/comandoDeVoz'
import {
  ExpoSpeechRecognitionModule,
  type ExpoSpeechRecognitionErrorEvent,
  type ExpoSpeechRecognitionResultEvent
} from 'expo-speech-recognition'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Alert, AppState, Platform, Share } from 'react-native'

/** Responder falando: as escolhas (do aparelho, como o tema e a velocidade)
 *  e a escuta com o reconhecimento de voz do próprio celular. Nada é gravado
 *  pelo app; o texto ouvido só vira comando (core/comandoDeVoz). */

const CHAVE_RESPONDER = 'voz:responder-falando'
const CHAVE_CONFERIR = 'voz:conferir-sozinho'
const CHAVE_ABRIR_LENDO = 'voz:abrir-lendo'
const CHAVE_NO_APARELHO = 'voz:no-aparelho'

export interface PreferenciasDeVoz {
  /** opcional: desligado até a pessoa ligar */
  responderFalando: boolean
  /** marcou falando: confere sozinho em 1 s (desligado: diga "conferir") */
  conferirSozinho: boolean
  /** toda sessão começa com o fone ligado (desligar numa desliga só nela) */
  abrirLendo: boolean
  /** reconhecer no próprio celular, sem internet (em teste) */
  noAparelho: boolean
}

let atual: PreferenciasDeVoz = {
  responderFalando: false,
  conferirSozinho: true,
  abrirLendo: false,
  noAparelho: false
}
const ouvintes = new Set<() => void>()
let lido = false

function carregar(): void {
  if (lido) return
  lido = true
  void AsyncStorage.multiGet([
    CHAVE_RESPONDER,
    CHAVE_CONFERIR,
    CHAVE_ABRIR_LENDO,
    CHAVE_NO_APARELHO
  ])
    .then(([[, r], [, c], [, l], [, n]]) => {
      atual = {
        responderFalando: r === '1',
        conferirSozinho: c !== '0',
        abrirLendo: l === '1',
        noAparelho: n === '1'
      }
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
    [CHAVE_ABRIR_LENDO, atual.abrirLendo ? '1' : '0'],
    [CHAVE_NO_APARELHO, atual.noAparelho ? '1' : '0']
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

/** o celular reconhece voz sem internet? (Android 13+ e iPhone) */
export function reconheceNoAparelho(): boolean {
  if (Platform.OS === 'android' && Number(Platform.Version) < 33) return false
  try {
    return ExpoSpeechRecognitionModule.supportsOnDeviceRecognition()
  } catch {
    return false
  }
}

/** Ligou "reconhecer no próprio celular": o Android precisa do português
 *  baixado; pede ao sistema se faltar. Devolve o que dizer à pessoa, ou null. */
export async function prepararNoAparelho(): Promise<string | null> {
  if (Platform.OS !== 'android') return null
  try {
    const { installedLocales } = await ExpoSpeechRecognitionModule.getSupportedLocales({
      androidRecognitionServicePackage: 'com.google.android.as'
    })
    if (installedLocales.some((l) => l.replace('_', '-').toLowerCase() === 'pt-br')) return null
  } catch {
    // sem a lista: pede mesmo assim (baixado, o sistema responde na hora)
  }
  try {
    const r = await ExpoSpeechRecognitionModule.androidTriggerOfflineModelDownload({
      locale: 'pt-BR'
    })
    anotarEscuta(`português no aparelho: ${r.status}`)
    if (r.status === 'download_success') return null
    return 'O celular vai baixar o português. Até terminar, o app usa o reconhecimento de sempre.'
  } catch (e) {
    anotarEscuta(`português no aparelho: ${String(e)}`)
    return 'O celular não baixou o português agora. O app segue com o reconhecimento de sempre.'
  }
}

/** pede o microfone (e, no iPhone, o reconhecimento). true = liberado */
/** já tem o microfone: não pede de novo. No Android, pedir (mesmo já tendo)
 *  abre por um instante a tela de permissão do sistema; o app vai para o
 *  fundo e volta, e a escuta desligava e religava sem parar (pisca). */
let microfoneLiberado = false
export async function pedirMicrofone(): Promise<boolean> {
  if (microfoneLiberado) return true
  try {
    const ja = await ExpoSpeechRecognitionModule.getPermissionsAsync()
    if (ja.granted) {
      microfoneLiberado = true
      return true
    }
    const r = await ExpoSpeechRecognitionModule.requestPermissionsAsync()
    microfoneLiberado = r.granted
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

/** Registro do que a escuta fez (os últimos 150 passos), para a pessoa ver
 *  e mandar quando o microfone não funciona no celular dela. */
const registro: string[] = []
export function anotarEscuta(msg: string): void {
  const d = new Date()
  const h = `${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}.${String(Math.floor(d.getMilliseconds() / 100))}`
  registro.push(`${h} ${msg}`)
  if (registro.length > 150) registro.shift()
}
export function registroDaEscuta(): string {
  return [`${Platform.OS} ${String(Platform.Version)}`, ...registro].join('\n')
}
/** segurar o microfone: manda o registro (funciona ouvindo ou não) */
export function enviarRegistroDaEscuta(): void {
  void Share.share({ message: `EstudaAI · microfone\n${registroDaEscuta()}` }).catch(
    () => undefined
  )
}

/** O que a tela fez com uma frase ouvida: virou comando, era a voz do app
 *  (eco) ou nada */
export type Ouvido = 'comando' | 'eco' | 'nada'

/** sem sinal de vida do reconhecedor nesse tempo, ele travou: troca de modo */
const VIGIA_MS = 5000
/** erros seguidos (fora silêncio) antes de trocar de modo ou de serviço */
const ERROS_PARA_TROCAR = 3

/** Parcial parado por este tempo vale como frase final: na escuta contínua a
 *  final às vezes não chega, e a fala ("bê") se perdia */
const PARCIAL_PARADO_MS = 1200

/** para o registro: todas as transcrições, a melhor primeiro */
const emLinha = (frases: readonly string[]): string => frases.map((f) => `“${f}”`).join(' | ')

/** no lugar do pacote do serviço: o reconhecimento do próprio aparelho */
const NO_APARELHO = 'no aparelho'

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

/** Escuta enquanto `ligada`. Cada frase chega em `aoOuvir` com as
 *  transcrições alternativas (a melhor primeiro): primeiro os parciais
 *  (`parcial`, enquanto a pessoa ainda fala), depois a final. A tela age
 *  num comando claro já no parcial e ignora a final do mesmo comando logo
 *  depois (a final nem sempre chega: nada pode depender dela, e o parcial que
 *  ficou parado, ou o último antes do nomatch, vale como final). `aoOuvir`
 *  devolve o que fez, para a tela mostrar o que foi ouvido quando não
 *  virou nada.
 *
 *  Só diz 'ouvindo' quando o reconhecedor avisa que abriu ('start'). Se ele
 *  não abre (serviço de voz travado ou desligado no celular), troca: sai da
 *  escuta contínua, depois tenta os outros serviços do aparelho; sem nenhum,
 *  'falhou'. Reabre só no 'end' (o 'error' sempre vem antes dele), com
 *  espera maior para rede e erro repetido. */
export function useEscuta(
  ligada: boolean,
  aoOuvir: (frases: string[], parcial: boolean, fala: number) => Ouvido
): Escuta {
  const [estado, setEstado] = useState<EstadoDaEscuta>('desligada')
  const [ouvido, setOuvido] = useState<string | null>(null)
  const [tentativa, setTentativa] = useState(0)
  const callback = useRef(aoOuvir)
  callback.current = aoOuvir
  const tentarDeNovo = useCallback(() => setTentativa((t) => t + 1), [])
  const { noAparelho } = usePreferenciasDeVoz()

  useEffect(() => {
    if (!ouvido) return
    const id = setTimeout(() => setOuvido(null), 4000)
    return () => clearTimeout(id)
  }, [ouvido])

  useEffect(() => {
    anotarEscuta(`escuta ${ligada ? 'ligada' : 'desligada'} (tentativa ${tentativa})`)
    if (!ligada) {
      setEstado('desligada')
      return
    }
    if (!escutaDisponivel()) {
      anotarEscuta('isRecognitionAvailable = false')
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
    /** número da fala de agora: muda na final, no nomatch e no fim da escuta */
    let fala = 0
    const servicos = servicosDoAparelho().slice(0, 2)
    // sem o português baixado ou travado, a troca segue para os de sempre
    if (noAparelho && reconheceNoAparelho()) servicos.unshift(NO_APARELHO)
    anotarEscuta(`serviços: ${servicos.map((x) => x ?? 'padrão').join(', ')}`)
    let servico = 0
    let continua = CONTINUA_NO_ANDROID
    setEstado('ligando')

    /** o último parcial que ainda não virou comando, à espera da final */
    let pendente = null as {
      frases: string[]
      texto: string
      /** todas as transcrições: a melhor pode ser a mesma e as outras não */
      chave: string
      avaliado: boolean
    } | null
    let parado: ReturnType<typeof setTimeout> | null = null
    /** a fala que já virou comando pelo parcial */
    let falaFeita = -1
    /** o texto já entregue como final sem ela ter chegado: quando chegar (ou
     *  outro parcial da mesma fala), só conta o que veio depois */
    let entregue: { fala: number; texto: string } | null = null

    const largarPendente = (): void => {
      if (parado) clearTimeout(parado)
      parado = null
      pendente = null
    }
    /** a final não veio: o último parcial vale por ela */
    const entregarPendente = (motivo: string, acabou: boolean): void => {
      if (parado) clearTimeout(parado)
      parado = null
      const p = pendente
      if (!p) return
      if (!p.avaliado) {
        p.avaliado = true
        const r = callback.current(p.frases, false, fala)
        anotarEscuta(`${motivo}: ${emLinha(p.frases)} → ${r}`)
        if (r === 'comando') {
          entregue = { fala, texto: p.texto }
          pendente = null
          return
        }
        if (acabou && r === 'nada') setOuvido(p.frases[0])
      }
      if (acabou) pendente = null
    }
    /** tira das frases o que já foi entregue nesta fala; null = nada novo */
    const soONovo = (frases: string[]): string[] | null => {
      if (entregue?.fala !== fala) return frases
      const ja = entregue.texto
      const melhor = normalizarFala(frases[0])
      if (melhor === ja) return null
      if (!melhor.startsWith(`${ja} `)) return frases
      return [melhor.slice(ja.length + 1)]
    }

    const limpar = (): void => {
      if (espera) clearTimeout(espera)
      if (vigia) clearTimeout(vigia)
      espera = vigia = null
      largarPendente()
    }
    const desistir = (e: EstadoDaEscuta): void => {
      anotarEscuta(`desistiu: ${e}`)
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
      // no aparelho não deu: direto para o serviço de sempre
      if (continua && servicos[servico] !== NO_APARELHO) continua = false
      else if (servico + 1 < servicos.length) {
        servico++
        continua = CONTINUA_NO_ANDROID
      } else return desistir('falhou')
      anotarEscuta(`troca para ${modo()}`)
      setEstado('ligando')
    }
    const modo = (): string =>
      `${continua ? 'contínua' : 'frase a frase'} · ${servicos[servico] ?? 'padrão'}`
    const comecar = (): void => {
      espera = null
      if (!vale || rodando) return
      rodando = true
      abriu = false
      anotarEscuta(`start ${modo()}`)
      try {
        ExpoSpeechRecognitionModule.start({
          lang: 'pt-BR',
          // parciais: o comando age enquanto a pessoa ainda fala
          interimResults: true,
          maxAlternatives: 5,
          continuous: continua,
          contextualStrings: VOCABULARIO_DA_VOZ,
          ...(servicos[servico] === NO_APARELHO
            ? { requiresOnDeviceRecognition: true }
            : { androidRecognitionServicePackage: servicos[servico] }),
          // o volume só chega com o reconhecedor ouvindo de verdade: é o sinal
          // de vida que não depende do 'start' (nem todo serviço manda)
          volumeChangeEventOptions: { enabled: true, intervalMillis: 500 },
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
      } catch (e) {
        anotarEscuta(`start lançou: ${String(e)}`)
        rodando = false
        trocar()
        if (vale) espera = setTimeout(comecar, 300)
        return
      }
      vigia = setTimeout(() => {
        vigia = null
        if (!vale || abriu) return
        anotarEscuta('vigia: sem sinal de vida em 5 s')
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

    // o pedido de permissão ainda aberto (a pessoa pode demorar a aprovar)
    let respondeu = false
    let esperandoPermissao = false
    /** o reconhecedor deu sinal de vida: está ouvindo */
    const vivo = (de: string): void => {
      if (!vale || abriu) return
      anotarEscuta(`abriu (${de})`)
      abriu = true
      if (vigia) clearTimeout(vigia)
      vigia = null
      setEstado('ouvindo')
    }
    const ouvintes = [
      ExpoSpeechRecognitionModule.addListener('start', () => vivo('start')),
      ExpoSpeechRecognitionModule.addListener('speechstart', () => vivo('fala')),
      ExpoSpeechRecognitionModule.addListener('volumechange', () => vivo('volume')),
      ExpoSpeechRecognitionModule.addListener('audiostart', () => anotarEscuta('audiostart')),
      ExpoSpeechRecognitionModule.addListener('nomatch', () => {
        anotarEscuta('nomatch')
        if (vale) entregarPendente('valeu o parcial', true)
        fala++
      }),
      ExpoSpeechRecognitionModule.addListener('result', (e: ExpoSpeechRecognitionResultEvent) => {
        if (!vale) return
        vivo('resultado')
        const todas = e.results.map((x) => x.transcript.trim()).filter(Boolean)
        const frases = todas.length ? soONovo(todas) : todas
        if (!frases) {
          // a mesma fala que o parcial parado já entregou
          if (e.isFinal) {
            anotarEscuta(`final já feita: ${emLinha(todas)}`)
            fala++
          }
          return
        }
        // parcial: a tela age só no comando claro (e não repete o mesmo
        // quando chega a frase final dele); nada aqui fica esperando
        if (!e.isFinal) {
          if (!frases.length) return
          if (callback.current(frases, true, fala) === 'comando') {
            anotarEscuta(`agiu no parcial: ${emLinha(frases)}`)
            falaFeita = fala
            largarPendente()
          } else if (falaFeita !== fala) {
            // a fala inteira, com o que já tinha sido entregue dela
            const texto = normalizarFala(todas[0])
            // o mesmo resultado de novo não recomeça a contagem; mudou uma das
            // transcrições, sim: ela também decide o comando
            const chave = frases.map(normalizarFala).join('|')
            if (pendente?.texto === texto && pendente.chave === chave) return
            if (parado) clearTimeout(parado)
            pendente = { frases, texto, chave, avaliado: false }
            parado = setTimeout(() => {
              if (vale) entregarPendente('parcial parado', false)
            }, PARCIAL_PARADO_MS)
          }
          return
        }
        errosSeguidos = 0
        largarPendente()
        const r = frases.length ? callback.current(frases, false, fala) : 'nada'
        anotarEscuta(`ouviu: ${emLinha(frases)} → ${r}`)
        // a final fecha a fala: o próximo parcial é de outra
        fala++
        if (frases.length && r === 'nada') setOuvido(frases[0])
      }),
      ExpoSpeechRecognitionModule.addListener('error', (e: ExpoSpeechRecognitionErrorEvent) => {
        anotarEscuta(`erro ${e.error}: ${e.message}`)
        if (!vale) return
        switch (e.error) {
          case 'aborted':
            return
          case 'not-allowed':
          case 'service-not-allowed':
            // começou antes da resposta: espera a pessoa aprovar
            if (!respondeu) {
              esperandoPermissao = true
              if (vigia) clearTimeout(vigia)
              vigia = null
              return
            }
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
        anotarEscuta('end')
        if (vale) entregarPendente('valeu o parcial', true)
        fala++
        rodando = false
        if (vigia) clearTimeout(vigia)
        vigia = null
        if (!vale || esperandoPermissao) return
        if (espera) clearTimeout(espera)
        espera = setTimeout(comecar, atraso)
        atraso = 150
      })
    ]

    // a permissão pode não responder (pedido preso no sistema): em 3 s começa
    // mesmo assim; sem permissão, o próprio start avisa 'not-allowed'
    anotarEscuta('pedindo o microfone')
    const semResposta = setTimeout(() => {
      if (respondeu || !vale) return
      anotarEscuta('permissão sem resposta em 3 s: começa assim mesmo')
      comecar()
    }, 3000)
    void pedirMicrofone().then((ok) => {
      respondeu = true
      esperandoPermissao = false
      clearTimeout(semResposta)
      anotarEscuta(`permissão: ${ok ? 'sim' : 'não'}`)
      if (!vale) return
      if (ok) comecar()
      else desistir('sem-permissao')
    })
    return () => {
      vale = false
      clearTimeout(semResposta)
      limpar()
      for (const o of ouvintes) o.remove()
      try {
        ExpoSpeechRecognitionModule.abort()
      } catch {
        // já parado
      }
    }
  }, [ligada, tentativa, noAparelho])

  return { estado, ouvido, tentarDeNovo }
}

/** O app está na frente? Um piscar (a tela de permissão do sistema, a cortina
 *  de notificações) não conta: só é fundo depois de 1,5 s. */
export function useAppAberto(): boolean {
  const [aberto, setAberto] = useState(true)
  useEffect(() => {
    let fundo: ReturnType<typeof setTimeout> | null = null
    const s = AppState.addEventListener('change', (e) => {
      if (fundo) clearTimeout(fundo)
      fundo = null
      if (e === 'active') setAberto(true)
      else fundo = setTimeout(() => setAberto(false), 1500)
    })
    return () => {
      if (fundo) clearTimeout(fundo)
      s.remove()
    }
  }, [])
  return aberto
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
      return 'Ligando o microfone… · toque se demorar'
  }
}

/** Tocar no microfone: desligado, liga; ouvindo, desliga; em qualquer outro
 *  estado (ligando, não abriu, sem permissão), mostra o que fazer e deixa
 *  mandar o registro do que aconteceu no celular. */
export function tocarNaEscuta(e: Escuta, ligado: boolean): void {
  if (!ligado) return mudarResponderFalando(true)
  if (e.estado === 'ouvindo') return mudarResponderFalando(false)
  if (Platform.OS === 'web') {
    const tentar = window.confirm(
      `O microfone não abriu.\n\nOK: tentar de novo · Cancelar: desligar o responder falando\n\n${registroDaEscuta()}`
    )
    return tentar ? e.tentarDeNovo() : mudarResponderFalando(false)
  }
  Alert.alert(
    'O microfone não abriu',
    'Tente de novo. Se continuar, envie os detalhes para a gente ver o que o celular respondeu.',
    [
      { text: 'Desligar', style: 'destructive', onPress: () => mudarResponderFalando(false) },
      { text: 'Enviar detalhes', onPress: enviarRegistroDaEscuta },
      { text: 'Tentar de novo', onPress: e.tentarDeNovo }
    ]
  )
}
