import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View
} from 'react-native'
import { useTema } from '../tema/TemaProvider'
import { FONTES, RAIO } from '../tema/tokens'
import { Folha } from './GerarComIa'
import { Icone, type NomeDoIcone } from './Icone'
import { Texto } from './Texto'

/** a folha de baixo num Modal (véu, alça e rolagem) */
export function FolhaModal({
  visivel,
  fechar,
  children
}: {
  visivel: boolean
  fechar: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Modal visible={visivel} transparent animationType="fade" onRequestClose={fechar}>
      <Folha fechar={fechar}>{children}</Folha>
    </Modal>
  )
}

/** uma linha de opção da folha (ícone + texto) */
export function OpcaoDaFolha({
  rotulo,
  icone,
  vermelho,
  aoTocar
}: {
  rotulo: string
  icone: NomeDoIcone
  vermelho?: boolean
  aoTocar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.opcao,
        { borderBottomColor: t.borda, opacity: pressed ? 0.8 : 1 }
      ]}
    >
      <Icone nome={icone} cor={vermelho ? t.vermelho : t.medio} tamanho={18} />
      <Texto tom={vermelho ? 'vermelho' : 'texto'} style={{ fontSize: 16 }}>
        {rotulo}
      </Texto>
    </Pressable>
  )
}

/** uma opção de marcar (várias) ou de escolher (uma), com a explicação */
export function EscolhaDaFolha({
  papel,
  on,
  titulo,
  sub,
  ocupada,
  aoTocar
}: {
  papel: 'checkbox' | 'radio'
  on: boolean
  titulo: string
  sub: string
  ocupada?: boolean
  aoTocar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <Pressable
      accessibilityRole={papel}
      accessibilityState={{ checked: on, busy: !!ocupada }}
      aria-checked={on}
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.escolha,
        {
          borderColor: on ? t.bordaForte : t.borda,
          backgroundColor: on ? t.destaqueFundo : t.painel,
          opacity: pressed ? 0.8 : 1
        }
      ]}
    >
      <View
        style={[
          estilos.caixa,
          { borderRadius: papel === 'radio' ? 11 : 6 },
          {
            borderColor: on ? t.destaque : t.fraco,
            backgroundColor: on ? t.destaque : 'transparent'
          }
        ]}
      >
        {on ? <Icone nome="feito" cor={t.acaoTexto} tamanho={14} /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto style={{ fontSize: 15, lineHeight: 20 }}>{titulo}</Texto>
        <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
          {sub}
        </Texto>
      </View>
      {ocupada ? <ActivityIndicator color={t.destaque} /> : null}
    </Pressable>
  )
}

/** campo de uma linha, no estilo dos outros */
export function CampoDaFolha({
  valor,
  mudar,
  rotulo,
  aoEnviar
}: {
  valor: string
  mudar: (v: string) => void
  rotulo: string
  aoEnviar?: () => void
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <TextInput
      value={valor}
      onChangeText={mudar}
      autoFocus
      maxLength={300}
      placeholder={rotulo}
      placeholderTextColor={t.fraco}
      selectionColor={t.destaque}
      accessibilityLabel={rotulo}
      onSubmitEditing={aoEnviar}
      returnKeyType="done"
      style={[
        estilos.campo,
        { color: t.texto, borderColor: t.bordaForte, backgroundColor: t.painel },
        Platform.OS === 'web' && SEM_CONTORNO
      ]}
    />
  )
}

/** dois botões lado a lado: o de sair e o de fazer */
export function DoisBotoes({
  sair,
  fazer,
  rotulo,
  vermelho,
  desligado
}: {
  sair: () => void
  fazer: () => void
  rotulo: string
  vermelho?: boolean
  desligado?: boolean
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <View style={estilos.dupla}>
      <Pressable
        accessibilityRole="button"
        onPress={sair}
        style={[estilos.botao, { borderWidth: 1, borderColor: t.borda, backgroundColor: t.painel }]}
      >
        <Texto>Cancelar</Texto>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !!desligado }}
        disabled={desligado}
        onPress={fazer}
        style={[
          estilos.botao,
          { backgroundColor: vermelho ? t.vermelho : t.destaque, opacity: desligado ? 0.45 : 1 }
        ]}
      >
        <Texto
          style={{
            fontFamily: FONTES.titulo,
            letterSpacing: 1.5,
            color: vermelho ? '#FFFFFF' : t.acaoTexto
          }}
        >
          {rotulo.toUpperCase()}
        </Texto>
      </Pressable>
    </View>
  )
}

const SEM_CONTORNO = { outlineStyle: 'none' } as object

const estilos = StyleSheet.create({
  opcao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    borderBottomWidth: StyleSheet.hairlineWidth
  },
  escolha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 54,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1
  },
  caixa: {
    width: 22,
    height: 22,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center'
  },
  campo: {
    height: 50,
    borderRadius: RAIO.pequeno + 4,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    fontSize: 16
  },
  dupla: { flexDirection: 'row', gap: 8 },
  botao: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center'
  }
})
