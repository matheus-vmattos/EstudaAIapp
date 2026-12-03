import { router } from 'expo-router'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Cabecalho, Chave, Etapa } from '../../componentes/Formulario'
import { Botao, Painel } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto } from '../../componentes/Texto'
import { useRascunho } from '../../dados/Rascunho'
import { useTema } from '../../tema/TemaProvider'
import { FONTES, RAIO } from '../../tema/tokens'

const TEMPOS: [number, string, string][] = [
  [30, '30m', '30 minutos'],
  [60, '1h', '1 hora'],
  [90, '1h30', '1 hora e meia'],
  [120, '2h+', '2 horas ou mais']
]
const DIAS = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo']
const LEMBRETE = '19:00'

/** etapa 3: quanto tempo por dia e em quais dias */
export default function Ritmo(): React.JSX.Element {
  const { r, mudar } = useRascunho()
  const n = r.dias.filter(Boolean).length
  const semana = String(Math.round((n * r.minutosPorDia) / 6) / 10).replace('.', ',')
  return (
    <Tela abas={false}>
      <Etapa passo={3} />
      <Cabecalho
        titulo="Quanto tempo por dia?"
        texto="O plano do dia cabe nesse tempo. Melhor pouco todo dia do que muito de vez em quando."
      />
      <View style={estilos.grade} accessibilityRole="radiogroup">
        {TEMPOS.map(([min, rotulo, nome]) => (
          <Botaozinho
            key={min}
            ligado={r.minutosPorDia === min}
            aoTocar={() => mudar({ minutosPorDia: min })}
            rotulo={rotulo}
            nome={nome}
            alto={64}
            mono
          />
        ))}
      </View>

      <Rotulo style={{ marginTop: 6 }}>Em quais dias</Rotulo>
      <View style={estilos.grade}>
        {DIAS.map((nome, i) => (
          <Botaozinho
            key={nome}
            ligado={r.dias[i]}
            aoTocar={() => mudar({ dias: r.dias.map((d, j) => (j === i ? !d : d)) })}
            rotulo={nome[0].toUpperCase()}
            nome={nome}
            alto={48}
            caixa
          />
        ))}
      </View>

      <Painel style={estilos.lembrete}>
        <View style={{ flex: 1 }}>
          <Texto style={{ fontFamily: FONTES.textoMedio }}>Lembrete diário</Texto>
          <Numero tom="fraco">às {LEMBRETE}</Numero>
        </View>
        <Chave
          rotulo="Lembrete diário"
          ligada={r.lembrete !== null}
          aoMudar={(v) => mudar({ lembrete: v ? LEMBRETE : null })}
        />
      </Painel>

      <View style={{ flex: 1, minHeight: 12 }} />
      <Numero tom="fraco" style={{ textAlign: 'center' }}>
        {n} {n === 1 ? 'dia' : 'dias'} por semana · {semana} h por semana
      </Numero>
      <Botao
        titulo="Montar meu plano"
        desligado={n === 0}
        aoTocar={() => router.push('/cadastro/plano')}
      />
    </Tela>
  )
}

function Botaozinho({
  ligado,
  aoTocar,
  rotulo,
  nome,
  alto,
  mono,
  caixa
}: {
  ligado: boolean
  aoTocar: () => void
  rotulo: string
  nome: string
  alto: number
  mono?: boolean
  /** dia da semana: liga e desliga (checkbox), não é um entre vários */
  caixa?: boolean
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <Pressable
      accessibilityRole={caixa ? 'checkbox' : 'radio'}
      accessibilityState={{ checked: ligado }}
      accessibilityLabel={nome}
      onPress={aoTocar}
      style={[
        estilos.botaozinho,
        {
          height: alto,
          borderWidth: ligado ? 1.5 : 1,
          borderColor: ligado ? t.bordaForte : t.borda,
          backgroundColor: ligado ? t.destaqueFundo : t.painel
        }
      ]}
    >
      <Text
        style={{
          fontFamily: mono ? FONTES.numero : FONTES.titulo,
          fontSize: mono ? 17 : 15,
          color: ligado ? t.destaque : t.medio
        }}
      >
        {rotulo}
      </Text>
    </Pressable>
  )
}

const estilos = StyleSheet.create({
  grade: { flexDirection: 'row', gap: 6 },
  botaozinho: { flex: 1, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  lembrete: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: RAIO.grande,
    marginTop: 6
  }
})
