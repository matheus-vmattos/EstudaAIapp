import AsyncStorage from '@react-native-async-storage/async-storage'
import { lerEmLotes } from '@estudaai/core/lotes'
import { CATALOGO } from '@estudaai/core/catalogo'
import {
  carregarCartoes,
  estadoNovo,
  type CartaoDoBanco,
  type EstadoDoCartao
} from '@estudaai/core/cartoesDoBanco'
import { responder, type Nota } from '@estudaai/core/flashcards'
import type { Agenda } from '@estudaai/core/tipos'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { useEstudo } from './Estudo'
import { useSessao } from './Sessao'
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

const limitar = (n: number): number =>
  Math.max(
    LIMITES_DO_TEMPO.min,
    Math.min(LIMITES_DO_TEMPO.max, Math.round(n) || LIMITES_DO_TEMPO.min)
  )

export function CartoesProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const { objetivo } = useSessao()
  const { marcarDia } = useEstudo()
  const fonte = CATALOGO.find((c) => c.id === objetivo?.catalogo_id)?.banco
  const objetivoId = objetivo?.id
  const [cartoes, setCartoes] = useState<CartaoDoBanco[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [estados, setEstados] = useState<Map<string, EstadoDoCartao>>(new Map())
  const [tempos, setTempos] = useState<Tempos>(TEMPOS_PADRAO)
  const [vez, setVez] = useState(0)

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
        const novos = await carregarCartoes(fonte)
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

  useEffect(() => {
    if (!objetivoId) return
    let vale = true
    void (async () => {
      const { data } = await lerEmLotes((de, ate) =>
        supabase
          .from('revisoes_de_cartao')
          .select('cartao_id, agenda, primeira_revisao')
          .eq('objetivo_id', objetivoId)
          .order('cartao_id')
          .range(de, ate)
          .returns<LinhaDeRevisao[]>()
      )
      if (!vale || !data) return
      setEstados(
        new Map(
          data.map((l) => [
            l.cartao_id,
            {
              agenda: l.agenda,
              ...(l.primeira_revisao ? { primeiraRevisao: Date.parse(l.primeira_revisao) } : {})
            }
          ])
        )
      )
    })()
    return () => {
      vale = false
    }
  }, [objetivoId, vez])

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
      if (!objetivoId) return
      const agora = new Date()
      const antes = estados.get(c.id) ?? estadoNovo(agora)
      const depois: EstadoDoCartao = {
        agenda: responder(antes.agenda, nota, agora),
        primeiraRevisao: antes.primeiraRevisao ?? agora.getTime()
      }
      setEstados((m) => new Map(m).set(c.id, depois))
      await Promise.all([
        supabase.from('revisoes_de_cartao').upsert(
          {
            objetivo_id: objetivoId,
            cartao_id: c.id,
            agenda: depois.agenda,
            primeira_revisao: new Date(depois.primeiraRevisao!).toISOString(),
            atualizado_em: agora.toISOString()
          },
          { onConflict: 'user_id,objetivo_id,cartao_id' }
        ),
        marcarDia()
      ])
    },
    [objetivoId, estados, marcarDia]
  )

  const valor: ValorDosCartoes = {
    cartoes,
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
