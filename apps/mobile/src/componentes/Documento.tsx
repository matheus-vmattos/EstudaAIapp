import { useRouter } from 'expo-router'
import { Pressable, StyleSheet, View } from 'react-native'
import { useTema } from '../tema/TemaProvider'
import { Icone } from './Icone'
import { Tela } from './Tela'
import { Numero, Rotulo, Texto, Titulo } from './Texto'

/** contato do controlador e encarregado (Termos e Privacidade) */
export const CONTATO = 'matheusvmattos1@gmail.com'

export interface SecaoDoDocumento {
  titulo: string
  /** cada item é um parágrafo; começando com "• ", vira item de lista */
  texto: string[]
}

/** Página de texto longo (Termos, Privacidade): abre sem conta */
export function Documento({
  titulo,
  atualizado,
  secoes
}: {
  titulo: string
  atualizado: string
  secoes: SecaoDoDocumento[]
}): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  return (
    <Tela abas={false}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Voltar"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        style={estilos.voltar}
      >
        <Icone nome="voltar" cor={t.texto} />
      </Pressable>
      <Titulo style={{ fontSize: 30, lineHeight: 34 }}>{titulo}</Titulo>
      <Numero tom="fraco">Atualizado em {atualizado}</Numero>
      {secoes.map((s) => (
        <View key={s.titulo} style={{ gap: 8 }}>
          <Rotulo style={{ marginTop: 8 }}>{s.titulo}</Rotulo>
          {s.texto.map((p) =>
            p.startsWith('• ') ? (
              <View key={p} style={estilos.item}>
                <Texto tom="medio">•</Texto>
                <Texto style={{ flex: 1 }}>{p.slice(2)}</Texto>
              </View>
            ) : (
              <Texto key={p}>{p}</Texto>
            )
          )}
        </View>
      ))}
    </Tela>
  )
}

const estilos = StyleSheet.create({
  voltar: { width: 44, height: 44, marginLeft: -10, justifyContent: 'center' },
  item: { flexDirection: 'row', gap: 8, paddingLeft: 4 }
})
