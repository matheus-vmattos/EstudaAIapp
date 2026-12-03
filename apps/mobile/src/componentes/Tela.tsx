import { StatusBar } from 'expo-status-bar'
import type { ReactNode } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTema } from '../tema/TemaProvider'
import { Fundo } from './Fundo'

/** Moldura de toda tela: fundo do tema, área segura e rolagem com largura
 *  máxima (na web o conteúdo não se espalha: nada de vazio lateral) */
export function Tela({
  children,
  rolar = true,
  abas = true
}: {
  children: ReactNode
  rolar?: boolean
  /** false nas telas sem barra de abas (entrar, cadastro) */
  abas?: boolean
}): React.JSX.Element {
  const { t } = useTema()
  const corpo = <View style={[estilos.coluna, !abas && estilos.semAbas]}>{children}</View>
  return (
    <View style={[estilos.raiz, { backgroundColor: t.fundo }]}>
      <StatusBar style={t.barraDeStatus} />
      <Fundo />
      <SafeAreaView style={estilos.raiz} edges={abas ? ['top', 'left', 'right'] : undefined}>
        {rolar ? (
          <ScrollView contentContainerStyle={estilos.rolagem} keyboardShouldPersistTaps="handled">
            {corpo}
          </ScrollView>
        ) : (
          corpo
        )}
      </SafeAreaView>
    </View>
  )
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  rolagem: { flexGrow: 1 },
  coluna: {
    flex: 1,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 110, // a barra de abas fica por cima do conteúdo
    gap: 14
  },
  semAbas: { maxWidth: 480, paddingBottom: 30 }
})
