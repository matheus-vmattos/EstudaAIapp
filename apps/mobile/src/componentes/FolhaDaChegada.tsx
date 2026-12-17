import { guardadaHa, quantasQuestoes, type RascunhoDeAtividade } from '@estudaai/core/turmas'
import { useState } from 'react'
import { Modal, Pressable, StyleSheet, View } from 'react-native'
import { useTema } from '../tema/TemaProvider'
import { RAIO } from '../tema/tokens'
import { Botao } from './Painel'
import { Texto } from './Texto'

export interface Chegada {
  texto: string
  arquivoApagado?: boolean
  quantas: number
  tema: string
  rascunho: RascunhoDeAtividade
}
export type Destino = 'atividade' | 'minhas'

/** Chegaram questões pelo Compartilhar e há uma atividade sendo montada:
 *  para onde vão? (canvas "Turmas · reforma", tela 2). Sem atividade aberta
 *  nem aparece: vai direto para Minhas questões. */
export function FolhaDaChegada({
  chegada,
  escolher,
  fechar
}: {
  chegada: Chegada | null
  escolher: (d: Destino) => void
  fechar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  const [destino, setDestino] = useState<Destino>('atividade')
  const opcoes: { valor: Destino; nome: string; detalhe: string }[] = chegada
    ? [
        {
          valor: 'atividade',
          nome: chegada.rascunho.paraATurma
            ? `Questões para ${chegada.rascunho.turmaNome}`
            : `Atividade · ${chegada.rascunho.nome.trim() || chegada.rascunho.turmaNome}`,
          detalhe: chegada.rascunho.paraATurma
            ? `As que você está criando para os colegas (${guardadaHa(chegada.rascunho.em)})`
            : `A que você está montando para ${chegada.rascunho.turmaNome} (${guardadaHa(chegada.rascunho.em)})`
        },
        {
          valor: 'minhas',
          nome: 'Minhas questões',
          detalhe: 'Para você treinar, na aba Questões'
        }
      ]
    : []
  return (
    <Modal visible={!!chegada} transparent animationType="slide" onRequestClose={fechar}>
      <View style={estilos.veu}>
        <Pressable accessibilityLabel="Fechar" style={{ flex: 1 }} onPress={fechar} />
        <View style={[estilos.folha, { backgroundColor: t.folha, borderColor: t.borda }]}>
          <View style={[estilos.alca, { backgroundColor: t.trilho }]} />
          <View>
            <Texto style={{ fontSize: 18, lineHeight: 24 }}>
              {chegada?.quantas === 1
                ? 'Chegou 1 questão'
                : `Chegaram ${quantasQuestoes(chegada?.quantas ?? 0)}`}
            </Texto>
            <Texto tom="medio" style={{ fontSize: 14, lineHeight: 19 }}>
              {chegada?.tema ? `${chegada.tema}. ` : ''}Para onde vão?
            </Texto>
          </View>
          <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
            {opcoes.map((o) => {
              const on = destino === o.valor
              return (
                <Pressable
                  key={o.valor}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  aria-checked={on}
                  accessibilityLabel={`${o.nome}. ${o.detalhe}`}
                  onPress={() => setDestino(o.valor)}
                  style={[
                    estilos.opcao,
                    on
                      ? { borderColor: t.destaque, backgroundColor: t.destaqueFundo }
                      : { borderColor: t.borda, backgroundColor: t.painel }
                  ]}
                >
                  <View style={[estilos.bolinha, { borderColor: on ? t.destaque : t.medio }]}>
                    {on ? <View style={[estilos.miolo, { backgroundColor: t.destaque }]} /> : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Texto style={{ fontSize: 15, lineHeight: 20 }}>{o.nome}</Texto>
                    <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 17 }}>
                      {o.detalhe}
                    </Texto>
                  </View>
                </Pressable>
              )
            })}
          </View>
          <Botao titulo="Continuar" aoTocar={() => escolher(destino)} />
          <Texto tom="fraco" style={{ fontSize: 12, lineHeight: 17, textAlign: 'center' }}>
            {chegada?.arquivoApagado
              ? 'A cópia do arquivo já foi apagada depois de ler.'
              : chegada?.rascunho.paraATurma
                ? 'Na lista, você confere cada questão antes de mandar.'
                : 'Na atividade, você confere cada questão antes de publicar.'}
          </Texto>
        </View>
      </View>
    </Modal>
  )
}

const estilos = StyleSheet.create({
  veu: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  folha: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingTop: 10,
    paddingHorizontal: 18,
    paddingBottom: 30,
    gap: 14,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center'
  },
  alca: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3 },
  opcao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    borderWidth: 1,
    borderRadius: RAIO.medio,
    paddingHorizontal: 14,
    paddingVertical: 12
  },
  bolinha: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center'
  },
  miolo: { width: 10, height: 10, borderRadius: 5 }
})
