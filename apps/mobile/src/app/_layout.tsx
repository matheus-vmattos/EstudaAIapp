import { Barlow_400Regular, Barlow_500Medium } from '@expo-google-fonts/barlow'
import { BarlowCondensed_600SemiBold } from '@expo-google-fonts/barlow-condensed'
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import { TemaProvider, useTema } from '../tema/TemaProvider'

function Pilha(): React.JSX.Element {
  const { t } = useTema()
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.fundo } }}>
      <Stack.Screen name="(abas)" />
    </Stack>
  )
}

export default function RootLayout(): React.JSX.Element | null {
  const [prontas] = useFonts({
    Barlow_400Regular,
    Barlow_500Medium,
    BarlowCondensed_600SemiBold,
    JetBrainsMono_400Regular
  })
  if (!prontas) return null
  return (
    <TemaProvider>
      <Pilha />
    </TemaProvider>
  )
}
