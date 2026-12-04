import { StyleSheet, View } from 'react-native'
import { Botao, Painel } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto } from '../../componentes/Texto'
import { useTema } from '../../tema/TemaProvider'

/** Início: o "Meu edital" do app. Enquanto não há objetivo, convida a escolher um. */
export default function Inicio(): React.JSX.Element {
  const { t, preferencia, mudarPreferencia } = useTema()
  const proximo =
    preferencia === 'escuro' ? 'claro' : preferencia === 'claro' ? 'sistema' : 'escuro'
  return (
    <Tela>
      <View style={estilos.topo}>
        <Rotulo tom="texto" style={estilos.marca}>
          ESTUDA<Rotulo>AI</Rotulo>
        </Rotulo>
        <Numero tom="fraco" onPress={() => mudarPreferencia(proximo)} accessibilityRole="button">
          tema: {preferencia}
        </Numero>
      </View>
      <Painel>
        <Rotulo tom="medio">Seu objetivo</Rotulo>
        <Texto style={estilos.grande}>Para o que você está estudando?</Texto>
        <Texto tom="medio">
          ENEM, concurso, vestibular, OAB ou faculdade. O app monta o plano, a contagem até a prova
          e a nota estimada a partir disso.
        </Texto>
        <Botao titulo="Escolher objetivo" aoTocar={() => undefined} desligado />
      </Painel>
      <View style={[estilos.dica, { borderColor: t.ambarBorda, backgroundColor: t.ambarFundo }]}>
        <Rotulo tom="ambar">Dica · pegadinha</Rotulo>
        <Texto>
          Subir 25% e depois descer 25% não volta ao preço: 1,25 × 0,75 = 0,9375 (cai 6,25%).
        </Texto>
      </View>
    </Tela>
  )
}

const estilos = StyleSheet.create({
  topo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44
  },
  marca: { fontSize: 20, letterSpacing: 3 },
  grande: { fontSize: 22, lineHeight: 28 },
  dica: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 4 }
})
