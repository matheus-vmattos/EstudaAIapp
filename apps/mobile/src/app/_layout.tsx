// cada peso pelo caminho dele: importar do pacote leva todos os pesos (5,5 MB)
import { Barlow_400Regular } from '@expo-google-fonts/barlow/400Regular'
import { Barlow_500Medium } from '@expo-google-fonts/barlow/500Medium'
import { BarlowCondensed_600SemiBold } from '@expo-google-fonts/barlow-condensed/600SemiBold'
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono/400Regular'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import { ShareIntentProvider } from 'expo-share-intent'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { Botao } from '../componentes/Painel'
import { ErroGeral } from '../componentes/ErroGeral'
import { Tela } from '../componentes/Tela'
import { Texto } from '../componentes/Texto'
import { AnotacoesProvider } from '../dados/Anotacoes'
import { CartoesProvider } from '../dados/Cartoes'
import { EstudoProvider } from '../dados/Estudo'
import { FilaProvider } from '../dados/Fila'
import { GerarProvider } from '../dados/Gerar'
import { SessaoProvider, useSessao } from '../dados/Sessao'
import { TemaProvider, useTema } from '../tema/TemaProvider'

/** Quem vê o quê: sem conta → entrar; com conta e sem objetivo → cadastro;
 *  com objetivo → as abas. Ao mudar (entrou, salvou, saiu), o Expo Router
 *  troca de tela sozinho. */
function Pilha(): React.JSX.Element {
  const { t } = useTema()
  const { pronto, sessao, objetivo, erro, recarregar, sair } = useSessao()
  const destino = !sessao ? '/entrar' : !objetivo ? '/cadastro' : '/'
  // a pilha monta sempre (o Expo Router exige); enquanto carrega ou se deu
  // erro, uma camada cobre a tela
  return (
    <>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.fundo } }}>
        {/* redirectTo diz para onde ir quando a tela fecha; sem ele, o Expo
            Router escolhe outra tela liberada, e caía em Termos */}
        <Stack.Protected guard={!sessao} redirectTo={destino}>
          <Stack.Screen name="entrar" />
        </Stack.Protected>
        <Stack.Protected guard={!!sessao && !objetivo} redirectTo={destino}>
          <Stack.Screen name="cadastro" />
        </Stack.Protected>
        <Stack.Protected guard={!!sessao && !!objetivo} redirectTo={destino}>
          <Stack.Screen name="(abas)" />
          <Stack.Screen name="estudar" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="revisar" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="anotacoes/[materia]" />
          <Stack.Screen name="nota/[id]" />
          <Stack.Screen name="apagar-conta" />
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
    </>
  )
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
              <GerarProvider>
                <CartoesProvider>
                  <AnotacoesProvider>
                    <Pilha />
                  </AnotacoesProvider>
                </CartoesProvider>
              </GerarProvider>
            </EstudoProvider>
          </FilaProvider>
        </SessaoProvider>
      </TemaProvider>
    </ShareIntentProvider>
  )
}
