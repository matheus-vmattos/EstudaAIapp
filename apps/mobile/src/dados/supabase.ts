import AsyncStorage from '@react-native-async-storage/async-storage'
import { createClient } from '@supabase/supabase-js'
import { Platform } from 'react-native'

/** Projeto Supabase do produto (EstudaAI, sa-east-1). A chave publicável
 *  foi feita para ir dentro do app: só abre o que as regras (RLS) deixam,
 *  e cada usuário só enxerga as próprias linhas.
 *  EXPO_PUBLIC_*: para apontar para um Supabase local nos testes. */
const URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://lfczclhgkntraakcsifn.supabase.co'
const CHAVE =
  process.env.EXPO_PUBLIC_SUPABASE_KEY ?? 'sb_publishable_vPC4zSso5RNFZn6mYdYBow_rF89wC0a'

/** Com a conta aberta, todo pedido aos dados leva o acesso da pessoa. Se o
 *  supabase-js não conseguiu renovar o acesso (sem internet, ou a rede acabou
 *  de voltar e ele ainda espera para tentar de novo), ele manda o pedido só
 *  com a chave pública: a leitura volta vazia (as regras escondem tudo) e o
 *  app acharia que a pessoa não tem objetivo nem respostas. Esse pedido não
 *  sai: falha como sem internet, e fica valendo a cópia do aparelho e a fila. */
let comConta = false
export function marcarComConta(sim: boolean): void {
  comConta = sim
}

function semAcessoDaPessoa(url: string, autorizacao: string | null): boolean {
  return comConta && !url.includes('/auth/v1/') && autorizacao === `Bearer ${CHAVE}`
}

const buscar: typeof fetch = (entrada, init) => {
  const url =
    typeof entrada === 'string' ? entrada : String((entrada as { url?: string }).url ?? entrada)
  if (semAcessoDaPessoa(url, new Headers(init?.headers).get('Authorization')))
    return Promise.reject(new TypeError('Network request failed (acesso da conta não renovado)'))
  return fetch(entrada, init)
}

export const supabase = createClient(URL, CHAVE, {
  global: { fetch: buscar },
  auth: {
    // na web o próprio supabase-js usa o localStorage; no celular, o AsyncStorage
    storage: Platform.OS === 'web' ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web',
    // login com Google/Apple e link de confirmação voltam com ?code=, que vira sessão
    flowType: 'pkce'
  }
})
