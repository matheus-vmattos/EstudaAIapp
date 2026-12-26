import { diaEscrito, type ErrosAntigosNaSessao } from '@estudaai/core/erros'
import { StyleSheet, View, type ColorValue } from 'react-native'
import { useTema } from '../tema/TemaProvider'
import { Icone, type NomeDoIcone } from './Icone'
import { Painel } from './Painel'
import { Rotulo, Texto } from './Texto'

/** acertou uma que já errou: volta noutro dia, só para confirmar */
export function VoltaNoutroDia({ volta }: { volta: string }): React.JSX.Element {
  const { t } = useTema()
  return (
    <View
      accessible
      style={[estilos.volta, { borderColor: t.ambarBorda, backgroundColor: t.ambarFundo }]}
    >
      <Icone nome="enviando" cor={t.ambar} tamanho={20} />
      <View style={{ flex: 1, gap: 2 }}>
        <Texto style={{ fontSize: 15, lineHeight: 21 }}>Falta acertar em outro dia</Texto>
        <Texto tom="medio" style={{ fontSize: 14, lineHeight: 20 }}>
          {`Você errou esta antes. Ela volta ${diaEscrito(volta)}, só para confirmar.`}
        </Texto>
      </View>
    </View>
  )
}

/** no Resultado: o que aconteceu com os erros antigos desta sessão */
export function ErrosAntigos({ e }: { e: ErrosAntigosNaSessao }): React.JSX.Element {
  const { t } = useTema()
  const linhas: { icone: NomeDoIcone; cor: ColorValue; titulo: string; texto: string }[] = []
  if (e.resolvidos)
    linhas.push({
      icone: 'feito',
      cor: t.verde,
      titulo: e.resolvidos === 1 ? '1 resolvido' : `${e.resolvidos} resolvidos`,
      texto:
        e.resolvidos === 1
          ? 'Acertou em dois dias diferentes. Saiu da lista.'
          : 'Acertou em dois dias diferentes. Saíram da lista.'
    })
  if (e.voltam && e.voltaEm)
    linhas.push({
      icone: 'enviando',
      cor: t.ambar,
      titulo: `${e.voltam} ${e.voltam === 1 ? 'volta' : 'voltam'} ${diaEscrito(e.voltaEm)}`,
      texto: 'Acertou hoje; falta confirmar em outro dia.'
    })
  if (e.errados)
    linhas.push({
      icone: 'fechar',
      cor: t.vermelho,
      titulo: e.errados === 1 ? '1 ainda errado' : `${e.errados} ainda errados`,
      texto: e.errados === 1 ? 'Volta nos próximos treinos.' : 'Voltam nos próximos treinos.'
    })
  return (
    <View style={{ gap: 8 }}>
      <Rotulo tom="fraco" style={{ fontSize: 12 }}>
        Seus erros antigos
      </Rotulo>
      <Painel style={{ gap: 0, paddingVertical: 4 }}>
        {linhas.map((l, i) => (
          <View
            key={l.titulo}
            accessible
            style={[
              estilos.linha,
              i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.borda }
            ]}
          >
            <View style={[estilos.bola, { borderColor: l.cor }]}>
              <Icone nome={l.icone} cor={l.cor} tamanho={15} />
            </View>
            <View style={{ flex: 1 }}>
              <Texto style={{ fontSize: 16, lineHeight: 22 }}>{l.titulo}</Texto>
              <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
                {l.texto}
              </Texto>
            </View>
          </View>
        ))}
      </Painel>
    </View>
  )
}

const estilos = StyleSheet.create({
  volta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 14
  },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  bola: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center'
  }
})
