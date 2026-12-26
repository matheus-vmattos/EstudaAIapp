import AsyncStorage from '@react-native-async-storage/async-storage'
import type { AuthError } from '@supabase/supabase-js'
import Constants from 'expo-constants'
import * as Linking from 'expo-linking'
import * as WebBrowser from 'expo-web-browser'
import { Platform } from 'react-native'
import { supabase } from './supabase'

/** Logins sociais ligados no app. A Apple já tem o caminho pronto: para ligar,
 *  criar as chaves na Apple, ativar o provedor no Supabase e virar para true.
 *  (No iOS, a App Store exige "Entrar com Apple" quando há login com Google.) */
export const PROVEDORES = { google: true, apple: false } as const
export type Provedor = keyof typeof PROVEDORES

// na web, fecha a janela do login quando ela volta para o app
WebBrowser.maybeCompleteAuthSession()

/** para onde o Supabase manda de volta (precisa estar na lista de URLs do
 *  projeto). Com um convite de turma esperando, o código vai junto: o link de
 *  confirmação pode abrir em outro navegador, sem o convite guardado. */
export function enderecoDeVolta(convite?: string | null, recuperar = false): string {
  const p = [
    ...(convite ? [`codigo=${encodeURIComponent(convite)}`] : []),
    ...(recuperar ? ['recuperar=1'] : [])
  ]
  const resto = p.length ? `?${p.join('&')}` : ''
  // na web, o site pode morar numa subpasta (github.io/EstudaAIapp)
  if (Platform.OS === 'web') {
    const base = Constants.expoConfig?.experiments?.baseUrl ?? ''
    return `${window.location.origin}${base}/entrar${resto}`
  }
  return Linking.createURL('/entrar') + resto
}

/** voltou pelo link de "Esqueci minha senha"? (o aviso do supabase-js pode
 *  sair antes de o app escutar; a marca no endereço não se perde) */
export const ehLinkDeNovaSenha = (url: string | null | undefined): boolean =>
  !!url && /[?&]recuperar=1\b/.test(url)

const MENSAGENS: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha errados.',
  user_already_exists: 'Esse e-mail já tem conta. Toque em Entrar.',
  email_exists: 'Esse e-mail já tem conta. Toque em Entrar.',
  email_not_confirmed: 'Falta confirmar o e-mail: abra o link que enviamos.',
  over_email_send_rate_limit:
    'Não deu para enviar o e-mail agora. Entre com o Google ou tente de novo em uma hora.',
  email_address_not_authorized:
    'Ainda não dá para enviar e-mail para esse endereço. Entre com o Google.',
  over_request_rate_limit: 'Muitas tentativas. Espere um pouco e tente de novo.',
  weak_password: 'Senha fraca: use pelo menos 8 caracteres.',
  email_address_invalid: 'Esse e-mail não parece válido.',
  validation_failed: 'Confira o e-mail e a senha.'
}

export function mensagemDeErro(e: AuthError | Error | null | undefined): string {
  if (!e) return 'Não deu certo. Tente de novo.'
  if (/provider is not enabled/i.test(e.message)) return 'Esse login ainda não está ativo.'
  const codigo = 'code' in e ? e.code : undefined
  if (typeof codigo === 'string' && MENSAGENS[codigo]) return MENSAGENS[codigo]
  if (/network|fetch/i.test(e.message)) return 'Sem conexão. Confira a internet.'
  // 5xx: o servidor caiu (ex.: 526 do Supabase em 13/12); não é culpa de quem tenta
  const status = 'status' in e ? Number(e.status) : 0
  if (status >= 500) return 'O servidor está fora do ar agora. Tente de novo em alguns minutos.'
  return 'Não deu certo. Tente de novo.'
}

/** Volta do login (Google/Apple) ou do link de confirmação: troca o ?code= por
 *  uma sessão. Devolve a mensagem de erro, ou null. */
export async function tratarLinkDeVolta(url: string): Promise<string | null> {
  const { queryParams } = Linking.parse(url)
  if (typeof queryParams?.error_description === 'string') return 'O login foi cancelado ou falhou.'
  const codigo = queryParams?.code
  if (typeof codigo !== 'string') return null
  const { error } = await supabase.auth.exchangeCodeForSession(codigo)
  return error ? mensagemDeErro(error) : null
}

/** Login social. Na web, a página vai e volta; no celular, abre a tela do
 *  provedor e volta pelo esquema estudaai://. Quando a Apple for ligada, no iOS
 *  o ideal é o login nativo (expo-apple-authentication + signInWithIdToken). */
export async function entrarCom(
  provedor: Provedor,
  convite?: string | null
): Promise<string | null> {
  const redirectTo = enderecoDeVolta(convite)
  if (Platform.OS === 'web') {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: provedor,
      options: { redirectTo }
    })
    return error ? mensagemDeErro(error) : null
  }
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: provedor,
    options: { redirectTo, skipBrowserRedirect: true }
  })
  if (error || !data.url) return mensagemDeErro(error)
  const r = await WebBrowser.openAuthSessionAsync(data.url, redirectTo)
  return r.type === 'success' ? tratarLinkDeVolta(r.url) : null
}

export async function criarConta(
  email: string,
  senha: string,
  convite?: string | null
): Promise<{ erro: string | null; confirmarEmail: boolean }> {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password: senha,
    options: { emailRedirectTo: enderecoDeVolta(convite) }
  })
  if (error) return { erro: mensagemDeErro(error), confirmarEmail: false }
  return { erro: null, confirmarEmail: !data.session }
}

export async function entrarComEmail(email: string, senha: string): Promise<string | null> {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha })
  return error ? mensagemDeErro(error) : null
}

/** "Esqueci minha senha": manda o link; ao voltar por ele, o app pede a nova */
export async function pedirNovaSenha(email: string): Promise<string | null> {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: enderecoDeVolta(null, true)
  })
  return error ? mensagemDeErro(error) : null
}

export async function trocarSenha(senha: string): Promise<string | null> {
  const { error } = await supabase.auth.updateUser({ password: senha })
  if (error) return mensagemDeErro(error)
  // trocou a senha: quem estava dentro com a antiga sai
  await supabase.auth.signOut({ scope: 'others' }).catch(() => undefined)
  return null
}

const CHAVE_JA_ENTROU = 'ja-entrou-neste-aparelho'

/** marca que alguém já entrou por este aparelho: o e-mail abre em "Entrar",
 *  não em "Criar conta" */
export function marcarQueEntrou(): void {
  void AsyncStorage.setItem(CHAVE_JA_ENTROU, '1').catch(() => undefined)
}

export async function jaEntrouNesteAparelho(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(CHAVE_JA_ENTROU)) === '1'
  } catch {
    return false
  }
}
