import { diasAte } from '@estudaai/core/edital'
import { StyleSheet, View } from 'react-native'
import { Painel } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto } from '../../componentes/Texto'
import { useSessao } from '../../dados/Sessao'
import { useTema } from '../../tema/TemaProvider'

/** Início: o "Meu edital" do app. Por ora, o objetivo e a contagem; o painel
 *  completo do canvas (nota estimada, plano do dia, dicas) vem no próximo PR. */
export default function Inicio(): React.JSX.Element {
  const { preferencia, mudarPreferencia } = useTema()
  const { objetivo, sair } = useSessao()
  const proximo =
    preferencia === 'escuro' ? 'claro' : preferencia === 'claro' ? 'sistema' : 'escuro'
  const dias = objetivo?.data_prova ? diasAte(objetivo.data_prova) : null
  return (
    <Tela>
      <View style={estilos.topo}>
        <Rotulo tom="texto" style={estilos.marca}>
          ESTUDA<Rotulo style={estilos.marca}>AI</Rotulo>
        </Rotulo>
        <Numero tom="fraco" onPress={() => mudarPreferencia(proximo)} accessibilityRole="button">
          tema: {preferencia}
        </Numero>
      </View>
      <Painel>
        <Rotulo tom="medio">Seu objetivo</Rotulo>
        <Texto style={estilos.grande}>{objetivo?.titulo}</Texto>
        {objetivo?.banca ? <Numero tom="medio">{objetivo.banca}</Numero> : null}
        <View style={estilos.contagem}>
          <Numero tom="destaque" brilha style={{ fontSize: 40 }}>
            {dias !== null ? dias : '—'}
          </Numero>
          <Texto tom="fraco">{dias !== null ? 'dias até a prova' : 'prova ainda sem data'}</Texto>
        </View>
      </Painel>
      <Texto tom="fraco" style={{ textAlign: 'center' }} onPress={() => void sair()}>
        Sair da conta
      </Texto>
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
  contagem: { flexDirection: 'row', alignItems: 'baseline', gap: 10 }
})
