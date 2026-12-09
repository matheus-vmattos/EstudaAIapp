import type { ErrorBoundaryProps } from 'expo-router'
import { router } from 'expo-router'
import { Pressable, ScrollView, StyleSheet, Text, useColorScheme, View } from 'react-native'
import { RAIO, TEMAS } from '../tema/tokens'

/** Quando uma tela quebra, em vez da tela branca: o que houve, tentar de
 *  novo e voltar ao início. Fica fora dos provedores (o tema e as fontes
 *  podem ser justamente o que quebrou), por isso usa só o claro/escuro do
 *  aparelho e a fonte do sistema. */
export function ErroGeral({ error, retry }: ErrorBoundaryProps): React.JSX.Element {
  const t = TEMAS[useColorScheme() === 'light' ? 'claro' : 'escuro']
  return (
    <View style={[estilos.fundo, { backgroundColor: t.fundo }]}>
      <View style={estilos.caixa}>
        <Text accessibilityRole="header" style={[estilos.titulo, { color: t.texto }]}>
          Algo deu errado nesta tela
        </Text>
        <Text style={[estilos.texto, { color: t.medio }]}>
          Seus dados estão guardados. Tente de novo; se continuar, volte ao início.
        </Text>
        <ScrollView style={[estilos.detalhe, { borderColor: t.borda }]}>
          <Text selectable style={[estilos.codigo, { color: t.fraco }]}>
            {error.message || String(error)}
          </Text>
        </ScrollView>
        <Pressable
          accessibilityRole="button"
          onPress={() => void retry()}
          style={[
            estilos.botao,
            { borderWidth: 1.5, borderColor: t.bordaForte, backgroundColor: t.destaqueFundo }
          ]}
        >
          <Text style={[estilos.botaoTexto, { color: t.destaque }]}>Tentar de novo</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            router.replace('/')
            void retry()
          }}
          style={[estilos.botao, { borderWidth: 1, borderColor: t.borda }]}
        >
          <Text style={[estilos.botaoTexto, { color: t.texto }]}>Voltar ao início</Text>
        </Pressable>
      </View>
    </View>
  )
}

const estilos = StyleSheet.create({
  fundo: { flex: 1, justifyContent: 'center', padding: 24 },
  caixa: { gap: 14, maxWidth: 480, width: '100%', alignSelf: 'center' },
  titulo: { fontSize: 22, fontWeight: '600' },
  texto: { fontSize: 16, lineHeight: 22 },
  detalhe: { maxHeight: 120, borderWidth: 1, borderRadius: RAIO.pequeno, padding: 10 },
  codigo: { fontSize: 13, fontFamily: 'monospace' },
  botao: {
    minHeight: 48,
    borderRadius: RAIO.medio,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16
  },
  botaoTexto: { fontSize: 16, fontWeight: '600' }
})
