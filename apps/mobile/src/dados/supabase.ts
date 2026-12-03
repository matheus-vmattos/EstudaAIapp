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

export const supabase = createClient(URL, CHAVE, {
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
