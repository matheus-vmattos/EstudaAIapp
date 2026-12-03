import { BlurView } from 'expo-blur'
import { LinearGradient } from 'expo-linear-gradient'
import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native'
import { useTema } from '../tema/TemaProvider'
import { FONTES, RAIO } from '../tema/tokens'

/** cartão de vidro fosco com borda fina */
export function Painel({
  children,
  style
}: {
  children: ReactNode
  style?: ViewStyle
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <View style={[estilos.painel, { borderColor: t.borda }, style]}>
      <BlurView
        intensity={24}
        tint={t.nome === 'escuro' ? 'dark' : 'light'}
        style={StyleSheet.absoluteFill}
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: t.painel }]} />
      {children}
    </View>
  )
}

/** botão principal: gradiente ciano (escuro) ou dourado (claro) */
export function Botao({
  titulo,
  aoTocar,
  desligado
}: {
  titulo: string
  aoTocar: () => void
  desligado?: boolean
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!desligado }}
      disabled={desligado}
      onPress={aoTocar}
      style={({ pressed }) => [estilos.botao, { opacity: desligado ? 0.45 : pressed ? 0.85 : 1 }]}
    >
      <LinearGradient colors={t.acao} style={StyleSheet.absoluteFill} />
      <Text
        style={{ fontFamily: FONTES.titulo, fontSize: 16, letterSpacing: 2, color: t.acaoTexto }}
      >
        {titulo.toUpperCase()}
      </Text>
    </Pressable>
  )
}

const estilos = StyleSheet.create({
  painel: { borderRadius: RAIO.medio, borderWidth: 1, padding: 16, gap: 10, overflow: 'hidden' },
  botao: {
    height: 52,
    borderRadius: RAIO.medio,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden'
  }
})
