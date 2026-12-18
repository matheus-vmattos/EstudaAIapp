import { MAX_TITULO_DO_SET, type ParteDoSet, type SetSeu } from '@estudaai/core/sets'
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
import { useSessao } from './Sessao'
import { supabase } from './supabase'

/** Os sets que a pessoa monta (public.sets_seus): juntam sets inteiros. Só
 *  carrega quando uma tela pede (não pesa na abertura do app). */

interface LinhaDoSet {
  id: string
  titulo: string
  partes: ParteDoSet[]
  criado_em: string
}

interface ValorDosSetsSeus {
  /** null enquanto não carregou */
  sets: SetSeu[] | null
  erro: string | null
  /** a tela que usa chama; carrega uma vez por objetivo */
  carregar: () => void
  /** devolve o set criado, ou null se não deu */
  criar: (titulo: string, partes?: ParteDoSet[]) => Promise<SetSeu | null>
  /** devolve uma mensagem de erro, ou null se deu certo */
  mudar: (id: string, m: { titulo?: string; partes?: ParteDoSet[] }) => Promise<string | null>
  apagar: (id: string) => Promise<string | null>
}

const SEM_INTERNET = 'Não deu para salvar. Confira a internet e tente de novo.'
const COLUNAS = 'id, titulo, partes, criado_em'

const paraSet = (l: LinhaDoSet): SetSeu => ({
  id: l.id,
  titulo: l.titulo,
  partes: Array.isArray(l.partes) ? l.partes : [],
  criadoEm: l.criado_em
})

const Contexto = createContext<ValorDosSetsSeus | null>(null)

export function SetsSeusProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const { objetivo } = useSessao()
  const objetivoId = objetivo?.id ?? null
  const [sets, setSets] = useState<SetSeu[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const pedido = useRef<string | null>(null)

  // trocou de objetivo (ou saiu): esquece
  useEffect(() => {
    pedido.current = null
    setSets(null)
    setErro(null)
  }, [objetivoId])

  const carregar = useCallback(() => {
    if (!objetivoId || pedido.current === objetivoId) return
    pedido.current = objetivoId
    setErro(null)
    void (async () => {
      const { data, error } = await supabase
        .from('sets_seus')
        .select(COLUNAS)
        .eq('objetivo_id', objetivoId)
        .order('criado_em', { ascending: false })
        .returns<LinhaDoSet[]>()
      if (pedido.current !== objetivoId) return
      if (error || !data) {
        pedido.current = null
        setErro('Não deu para carregar os seus sets. Confira a internet.')
        return
      }
      setSets(data.map(paraSet))
    })()
  }, [objetivoId])

  const criar = useCallback(
    async (titulo: string, partes: ParteDoSet[] = []): Promise<SetSeu | null> => {
      if (!objetivoId) return null
      const { data, error } = await supabase
        .from('sets_seus')
        .insert({
          objetivo_id: objetivoId,
          titulo: titulo.trim().slice(0, MAX_TITULO_DO_SET),
          partes
        })
        .select(COLUNAS)
        .single<LinhaDoSet>()
      if (error || !data) return null
      const novo = paraSet(data)
      setSets((ss) => [novo, ...(ss ?? [])])
      return novo
    },
    [objetivoId]
  )

  const mudar = useCallback(
    async (id: string, m: { titulo?: string; partes?: ParteDoSet[] }): Promise<string | null> => {
      const linha = {
        ...(m.titulo !== undefined ? { titulo: m.titulo.trim().slice(0, MAX_TITULO_DO_SET) } : {}),
        ...(m.partes !== undefined ? { partes: m.partes } : {})
      }
      const { data, error } = await supabase
        .from('sets_seus')
        .update(linha)
        .eq('id', id)
        .select(COLUNAS)
        .single<LinhaDoSet>()
      if (error || !data) return SEM_INTERNET
      const novo = paraSet(data)
      setSets((ss) => (ss ?? []).map((s) => (s.id === id ? novo : s)))
      return null
    },
    []
  )

  const apagar = useCallback(async (id: string): Promise<string | null> => {
    const { error } = await supabase.from('sets_seus').delete().eq('id', id)
    if (error) return SEM_INTERNET
    setSets((ss) => (ss ?? []).filter((s) => s.id !== id))
    return null
  }, [])

  const valor = useMemo(
    () => ({ sets, erro, carregar, criar, mudar, apagar }),
    [sets, erro, carregar, criar, mudar, apagar]
  )
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

/** os sets seus; carrega na primeira tela que pede */
export function useSetsSeus(): ValorDosSetsSeus {
  const v = useContext(Contexto)
  if (!v) throw new Error('useSetsSeus fora do SetsSeusProvider')
  const { carregar } = v
  useEffect(() => carregar(), [carregar])
  return v
}
