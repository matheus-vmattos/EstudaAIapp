import { BlurView } from 'expo-blur'
import { linkDoCompartilhado } from '@estudaai/core/links'
import { Tabs, useRouter, type Href } from 'expo-router'
import { useShareIntentContext } from 'expo-share-intent'
import { useEffect } from 'react'
import { Platform, StyleSheet } from 'react-native'
import { Icone, type NomeDoIcone } from '../../componentes/Icone'
import { useTema } from '../../tema/TemaProvider'
import { FONTES } from '../../tema/tokens'

const ABAS: { nome: string; titulo: string; icone: NomeDoIcone }[] = [
  { nome: 'index', titulo: 'Início', icone: 'inicio' },
  { nome: 'notas', titulo: 'Notas', icone: 'notas' },
  { nome: 'questoes', titulo: 'Questões', icone: 'questoes' },
  { nome: 'cartoes', titulo: 'Cartões', icone: 'cartoes' },
  { nome: 'links', titulo: 'Links', icone: 'links' }
]

/** chegou um link compartilhado de outro app: abre Links já com ele para guardar.
 *  Fica nas abas, então só age depois do login (o compartilhado espera). */
function useCompartilhado(): void {
  const router = useRouter()
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntentContext()
  useEffect(() => {
    if (!hasShareIntent) return
    const achado = linkDoCompartilhado(
      shareIntent.webUrl ?? null,
      shareIntent.text ?? null,
      shareIntent.meta?.title ?? null
    )
    resetShareIntent()
    if (achado)
      router.navigate({
        pathname: '/links',
        params: { novo: achado.url, nome: achado.nome }
      } as unknown as Href)
  }, [hasShareIntent, shareIntent, resetShareIntent, router])
}

export default function LayoutDasAbas(): React.JSX.Element {
  const { t } = useTema()
  useCompartilhado()
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.destaque,
        tabBarInactiveTintColor: t.fraco,
        tabBarLabelStyle: { fontFamily: FONTES.titulo, fontSize: 12, letterSpacing: 1 },
        tabBarStyle: {
          position: 'absolute',
          backgroundColor: t.barra,
          borderTopColor: t.borda,
          // na web não há área segura embaixo: dá altura para o rótulo não cortar
          ...(Platform.OS === 'web' ? { height: 64, paddingTop: 6, paddingBottom: 8 } : {})
        },
        tabBarBackground: () => (
          <BlurView
            intensity={30}
            tint={t.nome === 'escuro' ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
        ),
        sceneStyle: { backgroundColor: t.fundo }
      }}
    >
      {ABAS.map((a) => (
        <Tabs.Screen
          key={a.nome}
          name={a.nome}
          options={{
            title: a.titulo.toUpperCase(),
            tabBarAccessibilityLabel: a.titulo,
            tabBarIcon: ({ color }) => <Icone nome={a.icone} cor={color} />
          }}
        />
      ))}
    </Tabs>
  )
}
