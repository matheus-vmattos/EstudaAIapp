import { chavesDaConta } from '@estudaai/core/aparelho'
import type { TipoDeObjetivo } from '@estudaai/core/catalogo'
import type { PacoteDeEdital } from '@estudaai/core/edital'
import AsyncStorage from '@react-native-async-storage/async-storage'
import type { Session } from '@supabase/supabase-js'
import * as Linking from 'expo-linking'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { Platform } from 'react-native'
import { tratarLinkDeVolta } from './auth'
import { supabase } from './supabase'

/** linha de public.objetivos */
export interface Objetivo {
  id: string
  tipo: TipoDeObjetivo
  titulo: string
  banca: string | null
  data_prova: string | null
  nota_minima: number | null
  edital: PacoteDeEdital | Record<string, never>
  catalogo_id: string | null
  minutos_por_dia: number
  dias_semana: boolean[]
  lembrete: string | null
}

interface ValorDaSessao {
  /** false enquanto ainda não sabe se há sessão e objetivo */
  pronto: boolean
  sessao: Session | null
  objetivo: Objetivo | null
  /** não deu para ler o objetivo (sem internet, por exemplo) */
  erro: string | null
  recarregar: () => Promise<void>
  sair: () => Promise<void>
}

const Contexto = createContext<ValorDaSessao | null>(null)

export function SessaoProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined)
  const [objetivo, setObjetivo] = useState<Objetivo | null | undefined>(undefined)
  const [erro, setErro] = useState<string | null>(null)
  const url = Linking.useLinkingURL()
  const usuario = sessao?.user.id

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = supabase.auth.onAuthStateChange((_evento, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])

  // no celular, o link de confirmação do e-mail abre o app com ?code=
  // (na web o supabase-js já faz isso sozinho)
  useEffect(() => {
    if (Platform.OS !== 'web' && url?.includes('code=')) void tratarLinkDeVolta(url)
  }, [url])

  const recarregar = useCallback(async () => {
    if (!usuario) {
      setObjetivo(null)
      return
    }
    const { data, error } = await supabase
      .from('objetivos')
      .select(
        'id, tipo, titulo, banca, data_prova, nota_minima, edital, catalogo_id, minutos_por_dia, dias_semana, lembrete'
      )
      .eq('ativo', true)
      .maybeSingle<Objetivo>()
    if (error) {
      setErro('Não deu para carregar seus dados. Confira a internet.')
      return
    }
    setErro(null)
    setObjetivo(data)
  }, [usuario])

  const sabeDaSessao = sessao !== undefined
  useEffect(() => {
    if (!sabeDaSessao) return
    setObjetivo(undefined)
    void recarregar()
  }, [sabeDaSessao, recarregar])

  const sair = useCallback(async () => {
    await supabase.auth.signOut()
    // a cópia dos dados da conta não fica no aparelho (celular emprestado,
    // computador da biblioteca); o próximo login baixa de novo
    try {
      await AsyncStorage.multiRemove(chavesDaConta(await AsyncStorage.getAllKeys()))
    } catch {
      // sem acesso ao armazenamento: nada a apagar
    }
  }, [])

  const valor: ValorDaSessao = {
    pronto: sessao !== undefined && (sessao === null || objetivo !== undefined || erro !== null),
    sessao: sessao ?? null,
    objetivo: objetivo ?? null,
    erro,
    recarregar,
    sair
  }
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useSessao(): ValorDaSessao {
  const v = useContext(Contexto)
  if (!v) throw new Error('useSessao fora do SessaoProvider')
  return v
}
