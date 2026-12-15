import AsyncStorage from '@react-native-async-storage/async-storage'
import { lerEmLotes } from '@estudaai/core/lotes'
import { revisoesNaFila, type RevisaoNaFila } from '@estudaai/core/fila'
import { CATALOGO } from '@estudaai/core/catalogo'
import {
  carregarCartoes,
  estadoNovo,
  type CartaoDoBanco,
  type EstadoDoCartao
} from '@estudaai/core/cartoesDoBanco'
import { responder, type Nota } from '@estudaai/core/flashcards'
import type { Agenda } from '@estudaai/core/tipos'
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
import { useEstudo } from './Estudo'
import { useFila } from './Fila'
import { useSessao } from './Sessao'
import { useTurmas } from './Turmas'
import { buscarTexto } from './conteudo'
import { supabase } from './supabase'

/** Os cartões prontos da caixa do objetivo e a revisão de cada um (agenda do
 *  FSRS, em public.revisoes_de_cartao), mais o ajuste do modo fone. */

export interface Tempos {
  /** vira e passa sozinho, no fone */
  auto: boolean
  /** segundos depois de ler a pergunta, até virar */
  virar: number
  /** segundos depois de ler a resposta, até o próximo cartão */
  proximo: number
}
export const TEMPOS_PADRAO: Tempos = { auto: true, virar: 15, proximo: 10 }
export const LIMITES_DO_TEMPO = { min: 1, max: 600 } as const
const CHAVE_DOS_TEMPOS = 'cartoes:tempos'

interface ValorDosCartoes {
  /** null enquanto carrega; [] se o objetivo não tem cartões */
  cartoes: CartaoDoBanco[] | null
  erro: string | null
  estados: Map<string, EstadoDoCartao>
  avaliar: (c: CartaoDoBanco, nota: Nota) => Promise<void>
  tempos: Tempos
  mudarTempos: (t: Partial<Tempos>) => void
  recarregar: () => void
}

const Contexto = createContext<ValorDosCartoes | null>(null)

interface LinhaDeRevisao {
  cartao_id: string
  agenda: Agenda
  primeira_revisao: string | null
}

const doBanco = (l: LinhaDeRevisao | RevisaoNaFila): EstadoDoCartao => ({
  agenda: l.agenda as Agenda,
  ...(l.primeira_revisao ? { primeiraRevisao: Date.parse(l.primeira_revisao) } : {})
})

/** a cópia do aparelho: [cartão, agenda, primeira revisão em ms] */
type Guardada = [string, Agenda, number | null][]

function lerRevisoes(texto: string | null): Map<string, EstadoDoCartao> | null {
  if (!texto) return null
  try {
    const g = JSON.parse(texto) as Guardada
    if (!Array.isArray(g)) return null
    return new Map(
      g
        .filter((l) => Array.isArray(l) && typeof l[0] === 'string' && !!l[1])
        .map(([id, agenda, p]) => [id, { agenda, ...(p ? { primeiraRevisao: p } : {}) }])
    )
  } catch {
    return null
  }
}

const guardarRevisoes = (m: Map<string, EstadoDoCartao>): string =>
  JSON.stringify([...m].map(([id, e]) => [id, e.agenda, e.primeiraRevisao ?? null]))

const limitar = (n: number): number =>
  Math.max(
    LIMITES_DO_TEMPO.min,
    Math.min(LIMITES_DO_TEMPO.max, Math.round(n) || LIMITES_DO_TEMPO.min)
  )

export function CartoesProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const { objetivo, sessao } = useSessao()
  const { marcarDia } = useEstudo()
  // sem objetivo, só os cartões da turma: a revisão fica no aparelho, na
  // chave da pessoa (sair da conta não apaga) e sobe quando vier o objetivo
  const uid = sessao?.user.id
  const chaveLocal = uid ? `revisoes-locais:${uid}` : null
  const chaveSemObjetivo = objetivo ? null : chaveLocal
  const fonte = CATALOGO.find((c) => c.id === objetivo?.catalogo_id)?.banco
  const objetivoId = objetivo?.id
  const [cartoes, setCartoes] = useState<CartaoDoBanco[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [estados, setEstados] = useState<Map<string, EstadoDoCartao>>(new Map())
  const [tempos, setTempos] = useState<Tempos>(TEMPOS_PADRAO)
  const [vez, setVez] = useState(0)
  const [carregadas, setCarregadas] = useState(false)
  /** revisões feitas enquanto a leitura vai: ficam por cima do que ela trouxer
   *  (a leitura pode ter visto o banco antes delas subirem) */
  const feitasNaLeitura = useRef<Map<string, EstadoDoCartao> | null>(null)
  const fila = useFila()
  const { enfileirar, pronta: filaPronta } = fila
  const filaAtual = useRef(fila.atual)
  filaAtual.current = fila.atual
  const enfileirarAgora = useRef(enfileirar)
  enfileirarAgora.current = enfileirar

  // os cartões: primeiro a cópia do aparelho, depois a caixa
  useEffect(() => {
    let vale = true
    setErro(null)
    if (!fonte) {
      setCartoes([])
      return
    }
    const chave = `cartoes:${fonte}`
    void (async () => {
      try {
        const guardado = await AsyncStorage.getItem(chave)
        if (guardado && vale) setCartoes(JSON.parse(guardado) as CartaoDoBanco[])
      } catch {
        // sem cópia: espera a da internet
      }
      try {
        const novos = await carregarCartoes(fonte, buscarTexto)
        if (!vale) return
        setCartoes(novos)
        void AsyncStorage.setItem(chave, JSON.stringify(novos)).catch(() => undefined)
      } catch {
        if (vale) setErro('Não deu para baixar os cartões. Confira a internet.')
      }
    })()
    return () => {
      vale = false
    }
  }, [fonte, vez])

  // as revisões: primeiro a cópia do aparelho, depois a nuvem; a da fila
  // (ainda não subiu) é a mais nova e fica por cima
  useEffect(() => {
    if (!objetivoId && chaveSemObjetivo) {
      let vale = true
      setCarregadas(false)
      void AsyncStorage.getItem(chaveSemObjetivo)
        .then((c) => {
          if (!vale) return
          setEstados(lerRevisoes(c) ?? new Map())
          setCarregadas(true)
        })
        .catch(() => {
          if (vale) setCarregadas(true)
        })
      return () => {
        vale = false
      }
    }
    if (!objetivoId || !filaPronta) return
    let vale = true
    const chave = `revisoes:${objetivoId}`
    setCarregadas(false)
    const feitas = new Map<string, EstadoDoCartao>()
    feitasNaLeitura.current = feitas
    void (async () => {
      const naFila = (): RevisaoNaFila[] => revisoesNaFila(filaAtual.current(), objetivoId)
      // as revisões feitas antes de ter objetivo (cartões da turma)
      let locais: Map<string, EstadoDoCartao> | null = null
      if (chaveLocal) {
        try {
          locais = lerRevisoes(await AsyncStorage.getItem(chaveLocal))
        } catch {
          // sem revisões de antes
        }
      }
      const comFila = (base: Map<string, EstadoDoCartao>, ...fs: RevisaoNaFila[][]) => {
        const m = new Map(base)
        if (locais) for (const [id, e] of locais) if (!m.has(id)) m.set(id, e)
        for (const f of fs) for (const r of f) m.set(r.cartao_id, doBanco(r))
        for (const [id, e] of feitas) m.set(id, e)
        return m
      }
      let copia: Map<string, EstadoDoCartao> | null = null
      try {
        copia = lerRevisoes(await AsyncStorage.getItem(chave))
      } catch {
        // sem cópia
      }
      if (!vale) return
      if (copia) {
        setEstados(comFila(copia, naFila()))
        setCarregadas(true)
      }
      const antes = naFila()
      const { data } = await lerEmLotes((de, ate) =>
        supabase
          .from('revisoes_de_cartao')
          .select('cartao_id, agenda, primeira_revisao')
          .eq('objetivo_id', objetivoId)
          .order('cartao_id')
          .range(de, ate)
          .returns<LinhaDeRevisao[]>()
      )
      if (!vale) return
      if (data) {
        const daNuvem = new Map(data.map((l) => [l.cartao_id, doBanco(l)]))
        setEstados(comFila(daNuvem, antes, naFila()))
        setCarregadas(true)
        if (chaveLocal && locais) {
          // sobem para o objetivo (a fila guarda se estiver sem internet)
          const naFilaJa = new Set(naFila().map((r) => r.cartao_id))
          const agora = new Date().toISOString()
          for (const [id, e] of locais) {
            if (daNuvem.has(id) || naFilaJa.has(id) || feitas.has(id)) continue
            enfileirarAgora.current({
              tipo: 'revisao',
              objetivo_id: objetivoId,
              cartao_id: id,
              agenda: e.agenda,
              primeira_revisao: new Date(e.primeiraRevisao ?? Date.now()).toISOString(),
              atualizado_em: agora
            })
          }
          void AsyncStorage.removeItem(chaveLocal).catch(() => undefined)
        }
      } else if (!copia) {
        setEstados(comFila(new Map(), antes, naFila()))
      }
    })()
    return () => {
      vale = false
      if (feitasNaLeitura.current === feitas) feitasNaLeitura.current = null
    }
  }, [objetivoId, chaveSemObjetivo, chaveLocal, filaPronta, vez])

  // a cópia acompanha a tela
  useEffect(() => {
    const chave = objetivoId ? `revisoes:${objetivoId}` : chaveSemObjetivo
    if (!chave || !carregadas) return
    const t = setTimeout(() => {
      void AsyncStorage.setItem(chave, guardarRevisoes(estados)).catch(() => undefined)
    }, 2000)
    return () => clearTimeout(t)
  }, [objetivoId, chaveSemObjetivo, carregadas, estados])

  useEffect(() => {
    void AsyncStorage.getItem(CHAVE_DOS_TEMPOS)
      .then((t) => {
        if (t) setTempos({ ...TEMPOS_PADRAO, ...(JSON.parse(t) as Partial<Tempos>) })
      })
      .catch(() => undefined)
  }, [])

  const mudarTempos = useCallback((parte: Partial<Tempos>) => {
    setTempos((atual) => {
      const novo: Tempos = {
        auto: parte.auto ?? atual.auto,
        virar: limitar(parte.virar ?? atual.virar),
        proximo: limitar(parte.proximo ?? atual.proximo)
      }
      void AsyncStorage.setItem(CHAVE_DOS_TEMPOS, JSON.stringify(novo)).catch(() => undefined)
      return novo
    })
  }, [])

  const avaliar = useCallback(
    async (c: CartaoDoBanco, nota: Nota) => {
      if (!objetivoId && !chaveSemObjetivo) return
      const agora = new Date()
      const antes = estados.get(c.id) ?? estadoNovo(agora)
      const depois: EstadoDoCartao = {
        agenda: responder(antes.agenda, nota, agora),
        primeiraRevisao: antes.primeiraRevisao ?? agora.getTime()
      }
      setEstados((m) => new Map(m).set(c.id, depois))
      feitasNaLeitura.current?.set(c.id, depois)
      if (!objetivoId) {
        // sem objetivo não há onde guardar na nuvem: fica no aparelho, já
        // (sem esperar a cópia de 2 s: escolher o objetivo logo depois não perde)
        if (chaveSemObjetivo) {
          const todas = new Map(estados).set(c.id, depois)
          void AsyncStorage.setItem(chaveSemObjetivo, guardarRevisoes(todas)).catch(() => undefined)
        }
        await marcarDia()
        return
      }
      // na nuvem, pela fila (sem internet, fica guardada e sobe depois)
      enfileirar({
        tipo: 'revisao',
        objetivo_id: objetivoId,
        cartao_id: c.id,
        agenda: depois.agenda,
        primeira_revisao: new Date(depois.primeiraRevisao!).toISOString(),
        atualizado_em: agora.toISOString()
      })
      await marcarDia()
    },
    [objetivoId, chaveSemObjetivo, estados, marcarDia, enfileirar]
  )

  // os cartões que a turma mandou entram junto (a matéria é o nome do grupo)
  const { cartoesDaTurma } = useTurmas()
  const todos = useMemo(
    () => (cartoes && cartoesDaTurma.length ? [...cartoes, ...cartoesDaTurma] : cartoes),
    [cartoes, cartoesDaTurma]
  )

  // os cartões que a turma mandou entram junto (a matéria é o nome do grupo)
  const { cartoesDaTurma } = useTurmas()
  const todos = useMemo(
    () => (cartoes && cartoesDaTurma.length ? [...cartoes, ...cartoesDaTurma] : cartoes),
    [cartoes, cartoesDaTurma]
  )

  const valor: ValorDosCartoes = {
    cartoes: todos,
    erro,
    estados,
    avaliar,
    tempos,
    mudarTempos,
    recarregar: () => setVez((v) => v + 1)
  }
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useCartoes(): ValorDosCartoes {
  const v = useContext(Contexto)
  if (!v) throw new Error('useCartoes fora do CartoesProvider')
  return v
}
