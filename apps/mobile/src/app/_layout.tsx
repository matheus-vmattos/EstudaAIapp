// cada peso pelo caminho dele: importar do pacote leva todos os pesos (5,5 MB)
import { Barlow_400Regular } from '@expo-google-fonts/barlow/400Regular'
import { Barlow_500Medium } from '@expo-google-fonts/barlow/500Medium'
import { BarlowCondensed_600SemiBold } from '@expo-google-fonts/barlow-condensed/600SemiBold'
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono/400Regular'
import { ehCrianca } from '@estudaai/core/exercicios'
import { codigoDoTexto } from '@estudaai/core/turmas'
import * as Linking from 'expo-linking'
import { useFonts } from 'expo-font'
import { Stack, usePathname, useRouter, type Href } from 'expo-router'
import { ShareIntentProvider } from 'expo-share-intent'
import { useEffect } from 'react'
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native'
import { Botao } from '../componentes/Painel'
import { ErroGeral } from '../componentes/ErroGeral'
import { Tela } from '../componentes/Tela'
import { EscalaDoTexto, Texto } from '../componentes/Texto'
import { AnotacoesProvider } from '../dados/Anotacoes'
import { CartoesProvider } from '../dados/Cartoes'
import { EstudoProvider } from '../dados/Estudo'
import { ExerciciosProvider } from '../dados/Exercicios'
import { FilaProvider } from '../dados/Fila'
import { GerarProvider, useGerar } from '../dados/Gerar'
import { SessaoProvider, useSessao } from '../dados/Sessao'
import { TurmasProvider, useTurmas } from '../dados/Turmas'
import { TemaProvider, useTema } from '../tema/TemaProvider'

/** Quem vê o quê: sem conta → entrar; com conta → as abas (com ou sem
 *  objetivo); o cadastro só existe enquanto não há objetivo. Ao mudar (entrou,
 *  salvou, saiu), o Expo Router troca de tela sozinho. */
function Pilha(): React.JSX.Element {
  const { t } = useTema()
  useLacunaQueChegou()
  const { pronto, sessao, objetivo, erro, recarregar, sair } = useSessao()
  useConviteDoLink(pronto, !!sessao)
  // o objetivo é opcional: com conta, já entra nas abas; o cadastro abre do
  // Início (ou quando uma tela precisa dele) e fecha sozinho ao salvar
  const destino = !sessao ? '/entrar' : '/'
  // conta de criança: letra maior em todo o app
  const escala = objetivo && ehCrianca(objetivo.edital) ? 1.15 : 1
  // a pilha monta sempre (o Expo Router exige); enquanto carrega ou se deu
  // erro, uma camada cobre a tela
  return (
    <EscalaDoTexto.Provider value={escala}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.fundo } }}>
        {/* redirectTo diz para onde ir quando a tela fecha; sem ele, o Expo
            Router escolhe outra tela liberada, e caía em Termos */}
        <Stack.Protected guard={!sessao} redirectTo={destino}>
          <Stack.Screen name="entrar" />
        </Stack.Protected>
        <Stack.Protected guard={!!sessao && !objetivo} redirectTo={destino}>
          <Stack.Screen name="cadastro" />
        </Stack.Protected>
        <Stack.Protected guard={!!sessao} redirectTo={destino}>
          <Stack.Screen name="(abas)" />
          <Stack.Screen name="estudar" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="resultado" />
          <Stack.Screen name="lacuna" />
          <Stack.Screen name="revisar" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="anotacoes/[materia]" />
          <Stack.Screen name="nota/[id]" />
          <Stack.Screen name="apagar-conta" />
          <Stack.Screen name="exercicios/conferir" />
          <Stack.Screen name="exercicios/[lista]" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="turmas/index" />
          <Stack.Screen name="turmas/nova" />
          <Stack.Screen name="turmas/entrar" />
          <Stack.Screen name="turmas/[id]" />
          <Stack.Screen name="turmas/atividade" />
          <Stack.Screen name="turmas/fazer" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="turmas/cartoes" />
        </Stack.Protected>
        {/* abrem com ou sem conta */}
        <Stack.Screen name="termos" />
        <Stack.Screen name="privacidade" />
      </Stack>
      {!pronto ? (
        <View
          style={[StyleSheet.absoluteFill, { backgroundColor: t.fundo, justifyContent: 'center' }]}
        >
          <ActivityIndicator color={t.destaque} />
        </View>
      ) : sessao && erro ? (
        <View style={StyleSheet.absoluteFill}>
          <Tela abas={false}>
            <View style={{ flex: 1, justifyContent: 'center', gap: 14 }}>
              <Texto style={{ textAlign: 'center' }}>{erro}</Texto>
              <Botao titulo="Tentar de novo" aoTocar={() => void recarregar()} />
              <Texto tom="fraco" style={{ textAlign: 'center' }} onPress={() => void sair()}>
                Sair da conta
              </Texto>
            </View>
          </Tela>
        </View>
      ) : null}
    </EscalaDoTexto.Provider>
  )
}

// no site, o endereço lido antes do roteador: sem conta, a tela protegida
// troca o endereço para /entrar antes de o Linking ler o convite
// (lido uma vez só: depois de aberto, o convite não volta)
let enderecoInicial: string | null =
  Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.href : null

/** O link do convite de turma: o código fica guardado e, quando a pessoa
 *  chega ao app (depois do login e do cadastro, se precisar), a tela do
 *  convite abre sozinha. */
function useConviteDoLink(pronto: boolean, dentro: boolean): void {
  const router = useRouter()
  const url = Linking.useURL()
  const { convitePendente, guardarConvite } = useTurmas()
  // guarda sempre: mesmo com conta, enquanto a sessão carrega a tela
  // protegida manda para o Início e o endereço do convite se perde
  useEffect(() => {
    const inicial = enderecoInicial
    enderecoInicial = null
    for (const u of [inicial, url]) {
      if (!u || !u.includes('turmas/entrar')) continue
      const codigo = codigoDoTexto(u)
      if (codigo) guardarConvite(codigo)
    }
  }, [url, guardarConvite])
  // espera chegar às abas: logo depois do login a pilha protegida ainda
  // troca de tela e desfaria a navegação
  const onde = usePathname()
  const nasAbas = onde !== '/entrar' && !onde.startsWith('/cadastro')
  useEffect(() => {
    if (!pronto || !dentro || !nasAbas || !convitePendente) return
    router.navigate({
      pathname: '/turmas/entrar',
      params: { codigo: convitePendente }
    } as unknown as Href)
  }, [pronto, dentro, nasAbas, convitePendente, router])
}

/** a resposta da IA ao treino da lacuna (pelo Colar ou pelo Compartilhar)
 *  abre a tela da lacuna, em vez da folha "Chegaram" de Questões */
function useLacunaQueChegou(): void {
  const router = useRouter()
  const { recebido, fecharRecebido } = useGerar()
  useEffect(() => {
    if (recebido?.estado !== 'pronto' || !recebido.pedido.lacuna) return
    fecharRecebido()
    router.navigate('/lacuna' as Href)
  }, [recebido, fecharRecebido, router])
}

// uma tela que quebra mostra o erro em vez de ficar branca
export { ErroGeral as ErrorBoundary }

export default function RootLayout(): React.JSX.Element | null {
  const [prontas] = useFonts({
    Barlow_400Regular,
    Barlow_500Medium,
    BarlowCondensed_600SemiBold,
    JetBrainsMono_400Regular
  })
  if (!prontas) return null
  return (
    // link compartilhado de outro app (YouTube, navegador): vira um link guardado
    <ShareIntentProvider>
      <TemaProvider>
        <SessaoProvider>
          <FilaProvider>
            <EstudoProvider>
              <TurmasProvider>
                <ExerciciosProvider>
                  <GerarProvider>
                    <CartoesProvider>
                      <AnotacoesProvider>
                        <Pilha />
                      </AnotacoesProvider>
                    </CartoesProvider>
                  </GerarProvider>
                </ExerciciosProvider>
              </TurmasProvider>
            </EstudoProvider>
          </FilaProvider>
        </SessaoProvider>
      </TemaProvider>
    </ShareIntentProvider>
  )
}
