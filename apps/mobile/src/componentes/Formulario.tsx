import { LinearGradient } from 'expo-linear-gradient'
import { router } from 'expo-router'
import { useState, type ReactNode } from 'react'
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps
} from 'react-native'
import { useTema } from '../tema/TemaProvider'
import { FONTES, RAIO } from '../tema/tokens'
import { Icone, type NomeDoIcone } from './Icone'
import { Numero, Rotulo, Texto, Titulo } from './Texto'

/** topo das etapas do cadastro: voltar, progresso e "1/3" */
export function Etapa({
  passo,
  de = 3,
  aoVoltar
}: {
  passo: number
  de?: number
  aoVoltar?: () => void
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <View style={estilos.etapa}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Voltar"
        onPress={aoVoltar ?? (() => router.back())}
        style={estilos.voltar}
        hitSlop={6}
      >
        <Icone nome="voltar" cor={t.texto} />
      </Pressable>
      <View
        style={estilos.trilhos}
        accessibilityRole="progressbar"
        accessibilityLabel={`Etapa ${passo} de ${de}`}
        accessibilityValue={{ min: 0, max: de, now: passo }}
      >
        {Array.from({ length: de }, (_, i) => (
          <View
            key={i}
            style={[estilos.trilho, { backgroundColor: i < passo ? t.destaque : t.trilho }]}
          />
        ))}
      </View>
      <Numero tom="fraco">
        {passo}/{de}
      </Numero>
    </View>
  )
}

export function Cabecalho({
  titulo,
  texto
}: {
  titulo: string
  texto?: string
}): React.JSX.Element {
  return (
    <View style={{ gap: 8, marginTop: 8 }}>
      <Titulo>{titulo}</Titulo>
      {texto ? <Texto tom="medio">{texto}</Texto> : null}
    </View>
  )
}

/** campo de texto com rótulo em cima */
export function Campo({
  rotulo,
  icone,
  erro,
  style,
  ...p
}: TextInputProps & {
  rotulo: string
  icone?: NomeDoIcone
  erro?: string | null
}): React.JSX.Element {
  const { t } = useTema()
  const [foco, setFoco] = useState(false)
  return (
    <View style={[{ gap: 6 }, style as object]}>
      <Rotulo tom="medio" style={{ fontSize: 12 }}>
        {rotulo}
      </Rotulo>
      <View
        style={[
          estilos.campo,
          {
            borderColor: erro ? t.vermelho : foco ? t.bordaForte : t.borda,
            backgroundColor: t.painel
          }
        ]}
      >
        {icone ? <Icone nome={icone} cor={t.fraco} tamanho={18} /> : null}
        <TextInput
          accessibilityLabel={rotulo}
          placeholderTextColor={t.fraco}
          selectionColor={t.destaque}
          {...p}
          onFocus={(e) => {
            setFoco(true)
            p.onFocus?.(e)
          }}
          onBlur={(e) => {
            setFoco(false)
            p.onBlur?.(e)
          }}
          // na web o foco aparece na borda do campo, não no contorno do navegador
          style={[estilos.entrada, { color: t.texto }, Platform.OS === 'web' && SEM_CONTORNO]}
        />
      </View>
      {erro ? (
        <Texto tom="vermelho" style={{ fontSize: 13, lineHeight: 18 }}>
          {erro}
        </Texto>
      ) : null}
    </View>
  )
}

/** cartão que se escolhe (um entre vários) */
export function Opcao({
  marcada,
  aoTocar,
  children,
  rotulo
}: {
  marcada: boolean
  aoTocar: () => void
  children: ReactNode
  rotulo: string
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: marcada }}
      aria-checked={marcada}
      accessibilityLabel={rotulo}
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.opcao,
        {
          borderColor: marcada ? t.bordaForte : t.borda,
          borderWidth: marcada ? 1.5 : 1,
          backgroundColor: marcada ? t.destaqueFundo : t.painel,
          opacity: pressed ? 0.85 : 1
        }
      ]}
    >
      {children}
    </Pressable>
  )
}

/** a bolinha do rádio, à direita das opções */
export function Radio({ marcada }: { marcada: boolean }): React.JSX.Element {
  const { t } = useTema()
  return (
    <View
      style={[
        estilos.radio,
        marcada
          ? { borderWidth: 7, borderColor: t.destaque }
          : { borderWidth: 2, borderColor: t.fraco }
      ]}
    />
  )
}

/** a sigla quadrada (EN, CP...) das opções de objetivo */
export function Sigla({ texto, marcada }: { texto: string; marcada: boolean }): React.JSX.Element {
  const { t } = useTema()
  return (
    <View style={[estilos.sigla, { backgroundColor: t.trilho }]}>
      {marcada ? <LinearGradient colors={t.acao} style={StyleSheet.absoluteFill} /> : null}
      <Text
        style={{
          fontFamily: FONTES.titulo,
          fontSize: 15,
          letterSpacing: 1,
          color: marcada ? t.acaoTexto : t.medio
        }}
      >
        {texto}
      </Text>
    </View>
  )
}

/** botão de texto, discreto */
export function Link({
  children,
  aoTocar,
  tom = 'medio'
}: {
  children: ReactNode
  aoTocar: () => void
  tom?: 'medio' | 'destaque' | 'fraco'
}): React.JSX.Element {
  return (
    <Pressable accessibilityRole="button" onPress={aoTocar} style={estilos.link} hitSlop={4}>
      <Texto tom={tom} style={{ textAlign: 'center', fontSize: 15 }}>
        {children}
      </Texto>
    </Pressable>
  )
}

/** chave liga/desliga */
export function Chave({
  ligada,
  aoMudar,
  rotulo
}: {
  ligada: boolean
  aoMudar: (v: boolean) => void
  rotulo: string
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: ligada }}
      aria-checked={ligada}
      accessibilityLabel={rotulo}
      onPress={() => aoMudar(!ligada)}
      style={estilos.alvoDaChave}
    >
      <View
        style={[
          estilos.chave,
          {
            justifyContent: ligada ? 'flex-end' : 'flex-start',
            backgroundColor: ligada ? t.acao[t.acao.length - 1] : t.trilho
          }
        ]}
      >
        <View style={estilos.bolinha} />
      </View>
    </Pressable>
  )
}

const SEM_CONTORNO = { outlineStyle: 'none' } as object

const estilos = StyleSheet.create({
  etapa: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 44 },
  voltar: {
    width: 44,
    height: 44,
    marginLeft: -10,
    alignItems: 'center',
    justifyContent: 'center'
  },
  trilhos: { flex: 1, flexDirection: 'row', gap: 6 },
  trilho: { flex: 1, height: 3, borderRadius: 2 },
  campo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    borderWidth: 1,
    borderRadius: RAIO.medio,
    paddingHorizontal: 14
  },
  entrada: { flex: 1, fontFamily: FONTES.texto, fontSize: 16, paddingVertical: 12 },
  opcao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: RAIO.grande,
    minHeight: 64
  },
  radio: { width: 22, height: 22, borderRadius: 11 },
  sigla: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden'
  },
  link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  // a chave tem 32 px de altura; o toque, 44 (mínimo do app)
  alvoDaChave: { minHeight: 44, justifyContent: 'center' },
  chave: { width: 52, height: 32, borderRadius: 16, padding: 3, flexDirection: 'row' },
  bolinha: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF' }
})
