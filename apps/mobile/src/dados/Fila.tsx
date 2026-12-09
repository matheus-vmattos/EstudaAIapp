import {
  FILA_VAZIA,
  aposEnvio,
  contar,
  enfileirar as porNaFila,
  espera,
  lerFila,
  lotes,
  resultado,
  semTentativasDe,
  separar,
  tentarDeNovo,
  type Contagem,
  type Fila,
  type ItemDaFila,
  type Lote,
  type Resultado
} from '@estudaai/core/fila'
import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'
import { AppState, Platform } from 'react-native'
import { useSessao } from './Sessao'
import { supabase } from './supabase'

/** A fila de envio (aprovada no canvas, "Sem internet · fila de envio"): o
 *  que a pessoa faz vai para a fila no aparelho e sai em lote, um pedido por
 *  tabela. Sem internet, fica guardado e tenta de novo sozinho (ao voltar
 *  para o app, quando o navegador avisa que a rede voltou, e de tempos em
 *  tempos, cada vez mais espaçado). */

export type Aviso = 'semInternet' | 'enviando' | 'enviado' | 'naoEnviou'

interface ValorDaFila {
  /** false até ler a fila guardada */
  pronta: boolean
  /** a fila de agora (para juntar o que ainda não subiu ao que carregou) */
  atual: () => Fila
  contagem: Contagem
  /** o que mostrar; null: nada (tudo enviado e ninguém precisa saber) */
  aviso: Aviso | null
  enfileirar: (...itens: ItemDaFila[]) => void
  /** a pessoa tocou em TENTAR */
  tentar: () => void
  /** a lista foi apagada: as tentativas dos exercícios dela não vão mais */
  descartarTentativas: (exercicios: readonly string[]) => void
}

const Contexto = createContext<ValorDaFila | null>(null)

/** sem resposta em tanto tempo, conta como sem internet */
const TEMPO_DO_PEDIDO = 20_000
/** quanto o "Tudo enviado" fica na tela */
const MOSTRA_ENVIADO = 3000

async function mandar(lote: Lote): Promise<Resultado> {
  const parar = new AbortController()
  let relogio: ReturnType<typeof setTimeout> | undefined
  // o tempo vale para o pedido inteiro: antes do fetch o supabase-js pode
  // ficar esperando renovar o acesso, e o abort só corta o fetch
  const esgotou = new Promise<Resultado>((ok) => {
    relogio = setTimeout(() => {
      parar.abort()
      ok('rede')
    }, TEMPO_DO_PEDIDO)
  })
  const pedido = (async (): Promise<Resultado> => {
    try {
      const r = await supabase
        .from(lote.tabela)
        .upsert(lote.linhas, { onConflict: lote.conflito, ignoreDuplicates: lote.ignorar })
        .abortSignal(parar.signal)
      return resultado(r)
    } catch {
      return 'rede'
    }
  })()
  try {
    return await Promise.race([pedido, esgotou])
  } finally {
    clearTimeout(relogio)
  }
}

export function FilaProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const { sessao } = useSessao()
  const usuario = sessao?.user.id
  const [fila, setFila] = useState<Fila>(FILA_VAZIA)
  const [pronta, setPronta] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [semRede, setSemRede] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const filaRef = useRef<Fila>(FILA_VAZIA)
  const chaveRef = useRef<string | null>(null)
  const ocupado = useRef(false)
  const deNovo = useRef(false)
  const falhas = useRef(0)
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null)
  /** houve problema antes deste envio: aí vale mostrar enviando/enviado */
  const avisar = useRef(false)

  const mudar = useCallback((f: (atual: Fila) => Fila) => {
    const antes = filaRef.current
    const depois = f(antes)
    if (depois === antes) return
    filaRef.current = depois
    setFila(depois)
    const chave = chaveRef.current
    if (chave) {
      const guardar = depois.pendentes.length
        ? AsyncStorage.setItem(chave, JSON.stringify(depois))
        : AsyncStorage.removeItem(chave)
      void guardar.catch(() => undefined)
    }
  }, [])

  const enviar = useCallback(async (): Promise<void> => {
    if (ocupado.current) {
      deNovo.current = true
      return
    }
    if (relogio.current) {
      clearTimeout(relogio.current)
      relogio.current = null
    }
    const chave = chaveRef.current
    const aMandar = lotes(filaRef.current)
    if (!chave || !aMandar.length) return
    ocupado.current = true
    deNovo.current = false
    setEnviando(true)
    let rede = false
    try {
      for (const lote of aMandar) {
        if (chaveRef.current !== chave) return
        const r = await mandar(lote)
        if (r === 'recusado' && lote.linhas.length > 1) {
          // acha qual a conta não aceita, sem segurar as outras
          for (const um of separar(lote)) {
            const r1 = await mandar(um)
            if (chaveRef.current !== chave) return
            if (r1 === 'rede') rede = true
            mudar((f) => aposEnvio(f, um.enviados, r1))
          }
          continue
        }
        if (chaveRef.current !== chave) return
        if (r === 'rede') rede = true
        mudar((f) => aposEnvio(f, lote.enviados, r))
        if (r === 'rede') break
      }
    } finally {
      ocupado.current = false
      setEnviando(false)
    }
    if (chaveRef.current !== chave) return
    setSemRede(rede)
    if (rede) {
      avisar.current = true
      relogio.current = setTimeout(() => void enviar(), espera(falhas.current++))
      return
    }
    if (deNovo.current) {
      deNovo.current = false
      void enviar()
      return
    }
    // a conta recusou, mas ainda não três vezes: tenta de novo mais tarde
    if (lotes(filaRef.current).length) {
      relogio.current = setTimeout(() => void enviar(), espera(falhas.current++))
      return
    }
    falhas.current = 0
    if (avisar.current && !filaRef.current.pendentes.length) {
      avisar.current = false
      setEnviado(true)
    }
  }, [mudar])

  // a fila de quem entrou (cada conta tem a sua)
  useEffect(() => {
    let vale = true
    const chave = usuario ? `fila:${usuario}` : null
    chaveRef.current = null
    filaRef.current = FILA_VAZIA
    setFila(FILA_VAZIA)
    setSemRede(false)
    setEnviado(false)
    falhas.current = 0
    avisar.current = false
    setPronta(false)
    if (!chave) {
      setPronta(true)
      return
    }
    void (async () => {
      let guardada = FILA_VAZIA
      try {
        guardada = lerFila(await AsyncStorage.getItem(chave))
      } catch {
        // sem acesso ao armazenamento: começa vazia
      }
      if (!vale) return
      chaveRef.current = chave
      filaRef.current = guardada
      setFila(guardada)
      setPronta(true)
      if (guardada.pendentes.length) {
        // ficou da última vez: houve problema, vale avisar quando subir
        avisar.current = true
        void enviar()
      }
    })()
    return () => {
      vale = false
    }
  }, [usuario, enviar])

  // o acesso renovou (a rede voltou e o supabase-js conseguiu): tenta já
  const acesso = sessao?.access_token
  useEffect(() => {
    if (acesso && filaRef.current.pendentes.length) void enviar()
  }, [acesso, enviar])

  // voltou para o app ou a rede voltou: tenta já
  useEffect(() => {
    const app = AppState.addEventListener('change', (e) => {
      if (e === 'active' && filaRef.current.pendentes.length) void enviar()
    })
    const online = (): void => void enviar()
    if (Platform.OS === 'web' && typeof window !== 'undefined')
      window.addEventListener('online', online)
    return () => {
      app.remove()
      if (Platform.OS === 'web' && typeof window !== 'undefined')
        window.removeEventListener('online', online)
      if (relogio.current) clearTimeout(relogio.current)
    }
  }, [enviar])

  useEffect(() => {
    if (!enviado) return
    const t = setTimeout(() => setEnviado(false), MOSTRA_ENVIADO)
    return () => clearTimeout(t)
  }, [enviado])

  const enfileirar = useCallback(
    (...itens: ItemDaFila[]) => {
      mudar((f) => itens.reduce(porNaFila, f))
      setEnviado(false)
      void enviar()
    },
    [mudar, enviar]
  )

  const tentar = useCallback(() => {
    mudar(tentarDeNovo)
    avisar.current = true
    falhas.current = 0
    void enviar()
  }, [mudar, enviar])

  const descartarTentativas = useCallback(
    (exercicios: readonly string[]) => mudar((f) => semTentativasDe(f, exercicios)),
    [mudar]
  )

  const contagem = useMemo(() => contar(fila), [fila])
  const aviso: Aviso | null =
    enviando && avisar.current && contagem.itens
      ? 'enviando'
      : contagem.recusados
        ? 'naoEnviou'
        : semRede && contagem.itens
          ? 'semInternet'
          : enviado
            ? 'enviado'
            : null

  const valor: ValorDaFila = {
    pronta,
    atual: () => filaRef.current,
    contagem,
    aviso,
    enfileirar,
    tentar,
    descartarTentativas
  }
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useFila(): ValorDaFila {
  const v = useContext(Contexto)
  if (!v) throw new Error('useFila fora do FilaProvider')
  return v
}
