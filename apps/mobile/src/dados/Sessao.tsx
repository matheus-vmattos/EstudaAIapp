import { chavesDaConta } from '@estudaai/core/aparelho'
import type { TipoDeObjetivo } from '@estudaai/core/catalogo'
import type { PacoteDeEdital } from '@estudaai/core/edital'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js'
import * as Linking from 'expo-linking'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { Platform } from 'react-native'
import { ehLinkDeNovaSenha, marcarQueEntrou, tratarLinkDeVolta } from './auth'
import { marcarComConta, supabase } from './supabase'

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
  /** voltou pelo link de "Esqueci minha senha": falta escolher a nova */
  novaSenha: boolean
  fecharNovaSenha: () => void
}

const Contexto = createContext<ValorDaSessao | null>(null)

async function lerObjetivo(chave: string): Promise<Objetivo | null> {
  try {
    const texto = await AsyncStorage.getItem(chave)
    const o = texto ? (JSON.parse(texto) as Objetivo) : null
    return o && typeof o.id === 'string' ? o : null
  } catch {
    return null
  }
}

/** a sessão que o supabase-js guardou (mesmo com o acesso vencido) */
async function sessaoGuardada(): Promise<Session | null> {
  try {
    const chave = (supabase.auth as unknown as { storageKey: string }).storageKey
    const texto =
      Platform.OS === 'web'
        ? globalThis.localStorage?.getItem(chave)
        : await AsyncStorage.getItem(chave)
    const s = texto ? (JSON.parse(texto) as Session) : null
    return s?.user?.id && s.refresh_token ? s : null
  } catch {
    return null
  }
}

// na web, o endereço da abertura, lido antes de o roteador ou o supabase-js
// mexerem nele
const ABRIU_PARA_NOVA_SENHA =
  Platform.OS === 'web' && typeof window !== 'undefined' && ehLinkDeNovaSenha(window.location.href)

export function SessaoProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [sessao, guardarSessao] = useState<Session | null | undefined>(undefined)
  // o aviso ao cliente vem antes do estado: nenhum pedido sai entre os dois
  const setSessao = useCallback((s: Session | null) => {
    marcarComConta(!!s)
    if (s) marcarQueEntrou()
    guardarSessao(s)
  }, [])
  const [objetivo, setObjetivo] = useState<Objetivo | null | undefined>(undefined)
  const [erro, setErro] = useState<string | null>(null)
  const [novaSenha, setNovaSenha] = useState(ABRIU_PARA_NOVA_SENHA)
  const url = Linking.useLinkingURL()
  const usuario = sessao?.user.id

  useEffect(() => {
    void supabase.auth.getSession().then(async ({ data, error }) => {
      // sem internet e com o acesso vencido, o supabase-js não consegue
      // renovar e diz "sem sessão", mas a sessão continua guardada: o app
      // abre com ela (o que fizer vai para a fila) e renova quando a rede voltar
      if (!data.session && error && isAuthRetryableFetchError(error)) {
        setSessao(await sessaoGuardada())
        return
      }
      setSessao(data.session)
    })
    const { data } = supabase.auth.onAuthStateChange((evento, s) => {
      // a primeira já veio do getSession acima (e, sem internet, viria vazia)
      if (evento !== 'INITIAL_SESSION') setSessao(s)
      if (evento === 'PASSWORD_RECOVERY') setNovaSenha(true)
      if (evento === 'SIGNED_OUT') setNovaSenha(false)
    })
    return () => data.subscription.unsubscribe()
  }, [setSessao])

  // no celular, o link de confirmação do e-mail abre o app com ?code=
  // (na web o supabase-js já faz isso sozinho)
  useEffect(() => {
    if (Platform.OS !== 'web' && url?.includes('code=')) {
      if (ehLinkDeNovaSenha(url)) setNovaSenha(true)
      void tratarLinkDeVolta(url)
    }
  }, [url])

  const recarregar = useCallback(async () => {
    if (!usuario) {
      setObjetivo(null)
      return
    }
    const chave = `objetivo:${usuario}`
    const { data, error } = await supabase
      .from('objetivos')
      .select(
        'id, tipo, titulo, banca, data_prova, nota_minima, edital, catalogo_id, minutos_por_dia, dias_semana, lembrete'
      )
      .eq('ativo', true)
      .maybeSingle<Objetivo>()
    if (error) {
      // sem internet: fica a cópia do aparelho, se tiver
      const copia = await lerObjetivo(chave)
      if (copia) {
        setErro(null)
        setObjetivo((atual) => atual ?? copia)
        return
      }
      setErro('Não deu para carregar seus dados. Confira a internet.')
      return
    }
    setErro(null)
    setObjetivo(data)
    void (
      data ? AsyncStorage.setItem(chave, JSON.stringify(data)) : AsyncStorage.removeItem(chave)
    ).catch(() => undefined)
  }, [usuario])

  const sabeDaSessao = sessao !== undefined
  useEffect(() => {
    if (!sabeDaSessao) return
    let vale = true
    setObjetivo(undefined)
    // abre na hora com a cópia do aparelho; a da nuvem chega em seguida
    if (usuario)
      void lerObjetivo(`objetivo:${usuario}`).then((copia) => {
        if (vale && copia) setObjetivo((atual) => (atual === undefined ? copia : atual))
      })
    void recarregar()
    return () => {
      vale = false
    }
  }, [sabeDaSessao, usuario, recarregar])

  const sair = useCallback(async () => {
    // só este aparelho: sair no computador não derruba o celular. E, sem
    // internet, o "global" falhava e a conta continuava aberta
    await supabase.auth.signOut({ scope: 'local' })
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
    sair,
    novaSenha,
    fecharNovaSenha: () => setNovaSenha(false)
  }
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useSessao(): ValorDaSessao {
  const v = useContext(Contexto)
  if (!v) throw new Error('useSessao fora do SessaoProvider')
  return v
}
