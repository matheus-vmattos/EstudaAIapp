import { StatusBar } from 'expo-status-bar'
import { useEffect, useRef, type ReactNode } from 'react'
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View
} from 'react-native'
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
  const rolagem = useRef<React.ComponentRef<typeof ScrollView>>(null)
  const topo = useRef(0)
  // no Android (de borda a borda) a tela não encolhe com o teclado: o campo
  // de baixo ficava atrás dele e se digitava às cegas. O espaço do teclado
  // sai da rolagem (KeyboardAvoidingView) e ela sobe até o campo em foco.
  // No iPhone, a própria rolagem cuida (automaticallyAdjustKeyboardInsets).
  useEffect(() => {
    if (Platform.OS !== 'android' || !rolar) return
    const s = Keyboard.addListener('keyboardDidShow', (e) => {
      const campo = TextInput.State.currentlyFocusedInput()
      if (!campo) return
      campo.measureInWindow((_x, y, _l, altura) => {
        const limite = e.endCoordinates.screenY - 24
        if (y + altura > limite)
          rolagem.current?.scrollTo({ y: topo.current + (y + altura - limite), animated: true })
      })
    })
    return () => s.remove()
  }, [rolar])
  const corpo = <View style={[estilos.coluna, !abas && estilos.semAbas]}>{children}</View>
  return (
    <View style={[estilos.raiz, { backgroundColor: t.fundo }]}>
      <StatusBar style={t.barraDeStatus} />
      <Fundo />
      <SafeAreaView style={estilos.raiz} edges={abas ? ['top', 'left', 'right'] : undefined}>
        {rolar ? (
          <KeyboardAvoidingView
            style={estilos.raiz}
            behavior={Platform.OS === 'android' ? 'padding' : undefined}
          >
            <ScrollView
              ref={rolagem}
              contentContainerStyle={estilos.rolagem}
              keyboardShouldPersistTaps="handled"
              automaticallyAdjustKeyboardInsets
              scrollEventThrottle={100}
              onScroll={(e) => {
                topo.current = e.nativeEvent.contentOffset.y
              }}
            >
              {corpo}
            </ScrollView>
          </KeyboardAvoidingView>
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
