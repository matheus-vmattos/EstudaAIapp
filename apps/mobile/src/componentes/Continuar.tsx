import { duracaoEscrita } from '@estudaai/core/abaQuestoes'
import { feitasNaSessao, type SessaoParaContinuar } from '@estudaai/core/continuar'
import { MINUTOS_POR_QUESTAO } from '@estudaai/core/proximoPasso'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useTema } from '../tema/TemaProvider'
import { FONTES, RAIO } from '../tema/tokens'
import { Icone } from './Icone'
import { Botao } from './Painel'
import { Numero, Rotulo, Texto } from './Texto'

/** o treino que ficou no meio, no lugar do próximo passo (canvas: Aprender
 *  melhor e voltar mais fácil, tela 2) */
export function VoceParouAqui({
  s,
  continuar,
  deixar
}: {
  s: SessaoParaContinuar
  continuar: (ouvir: boolean) => void
  deixar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  // deixar um treino não perde nada (as respostas já valem); deixar um
  // simulado perde o que foi marcado: confirma antes
  const [certeza, setCerteza] = useState(false)
  const feitas = feitasNaSessao(s)
  const total = s.questoes.length
  const resta = s.prova?.minutos ? Math.max(1, Math.round(s.prova.minutos - s.ms / 60_000)) : null
  const detalhe = s.prova
    ? `${feitas} de ${total} marcadas${resta ? ` · restam ${duracaoEscrita(resta)}` : ''}`
    : `${feitas} de ${total} feitas · faltam ~${(total - feitas) * MINUTOS_POR_QUESTAO} min`
  return (
    <>
      <Rotulo>Você parou aqui</Rotulo>
      <Text accessibilityRole="header" style={[estilos.titulo, { color: t.texto }]}>
        {s.titulo}
      </Text>
      <View style={[estilos.barra, { backgroundColor: t.trilho }]}>
        <View
          style={[
            estilos.barra,
            { width: `${Math.round((feitas / total) * 100)}%`, backgroundColor: t.destaque }
          ]}
        />
      </View>
      <Numero tom="medio" style={{ lineHeight: 18 }}>
        {detalhe}
      </Numero>
      <View style={estilos.linha}>
        <View style={{ flex: 1 }}>
          <Botao titulo={`Continuar · questão ${s.i + 1}`} aoTocar={() => continuar(false)} />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Continuar ouvindo no fone"
          onPress={() => continuar(true)}
          style={({ pressed }) => [
            estilos.fone,
            { borderColor: t.borda, opacity: pressed ? 0.7 : 1 }
          ]}
        >
          <Icone nome="fone" cor={t.medio} tamanho={20} />
        </Pressable>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => (s.prova && !certeza ? setCerteza(true) : deixar())}
        style={({ pressed }) => [estilos.deixar, { opacity: pressed ? 0.6 : 1 }]}
      >
        <Texto
          tom={certeza ? 'vermelho' : 'medio'}
          style={{ fontSize: 15, textDecorationLine: 'underline' }}
        >
          {certeza
            ? `Perder ${feitas === 1 ? 'a marcada' : `as ${feitas} marcadas`}? Toque de novo`
            : 'Deixar para lá e ver o próximo passo'}
        </Texto>
      </Pressable>
    </>
  )
}

const estilos = StyleSheet.create({
  titulo: { fontFamily: FONTES.titulo, fontSize: 22, lineHeight: 26 },
  barra: { height: 5, borderRadius: 3 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fone: {
    width: 52,
    height: 52,
    borderRadius: RAIO.medio,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  deixar: { minHeight: 44, alignItems: 'center', justifyContent: 'center' }
})
