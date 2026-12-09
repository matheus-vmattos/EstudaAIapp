import { textosDoAviso, type EstadoDoAviso } from '@estudaai/core/avisoDaFila'
import { useEffect, useRef } from 'react'
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View
} from 'react-native'
import { useFila } from '../dados/Fila'
import { useTema } from '../tema/TemaProvider'
import { FONTES } from '../tema/tokens'
import { Icone, type NomeDoIcone } from './Icone'
import { Texto } from './Texto'

/** O aviso da fila de envio (canvas: "Sem internet · fila de envio"):
 *  pílula embaixo da barra de progresso (questão e cartão) e cartão no
 *  Início. Some quando não há nada a dizer. */

type Tokens = ReturnType<typeof useTema>['t']

function cores(e: EstadoDoAviso, t: Tokens): { cor: string; fundo: string; borda: string } {
  switch (e) {
    case 'semInternet':
      return { cor: t.ambar, fundo: t.ambarFundo, borda: t.ambarBorda }
    case 'enviando':
      return { cor: t.destaque, fundo: t.destaqueFundo, borda: t.bordaForte }
    case 'enviado':
      return { cor: t.verde, fundo: t.verdeFundo, borda: t.verde }
    case 'naoEnviou':
      return { cor: t.vermelho, fundo: t.vermelhoFundo, borda: t.vermelho }
  }
}

const ICONE: Record<EstadoDoAviso, NomeDoIcone> = {
  semInternet: 'semInternet',
  enviando: 'enviando',
  enviado: 'feito',
  naoEnviou: 'alerta'
}

/** o ícone; enviando, gira (parado se a pessoa pediu menos movimento) */
function Sinal({ e, cor, tamanho }: { e: EstadoDoAviso; cor: string; tamanho: number }) {
  const giro = useRef(new Animated.Value(0)).current
  const gira = e === 'enviando'
  useEffect(() => {
    if (!gira) return
    let laco: Animated.CompositeAnimation | null = null
    let vale = true
    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((menos) => {
        if (!vale || menos) return
        giro.setValue(0)
        laco = Animated.loop(
          Animated.timing(giro, {
            toValue: 1,
            duration: 1100,
            easing: Easing.linear,
            useNativeDriver: true
          })
        )
        laco.start()
      })
    return () => {
      vale = false
      laco?.stop()
    }
  }, [gira, giro])
  const rotacao = giro.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] })
  return (
    <Animated.View style={gira ? { transform: [{ rotate: rotacao }] } : undefined}>
      <Icone nome={ICONE[e]} cor={cor} tamanho={tamanho} />
    </Animated.View>
  )
}

export function PilulaDaFila(): React.JSX.Element | null {
  const { t } = useTema()
  const { aviso, contagem, tentar } = useFila()
  if (!aviso) return null
  const c = cores(aviso, t)
  const { curto } = textosDoAviso(aviso, contagem)
  const tenta = aviso === 'naoEnviou'
  return (
    <Pressable
      accessibilityRole={tenta ? 'button' : undefined}
      accessibilityLabel={tenta ? `${curto}. Tentar de novo` : curto}
      accessibilityLiveRegion="polite"
      aria-live="polite"
      disabled={!tenta}
      onPress={tentar}
      style={[estilos.pilula, { borderColor: c.borda, backgroundColor: c.fundo }]}
    >
      <Sinal e={aviso} cor={c.cor} tamanho={18} />
      <Text style={[estilos.curto, { color: c.cor }]}>{curto}</Text>
      {tenta ? <Text style={[estilos.tentar, { color: c.cor }]}>TENTAR</Text> : null}
    </Pressable>
  )
}

export function CartaoDaFila(): React.JSX.Element | null {
  const { t } = useTema()
  const { aviso, contagem, tentar } = useFila()
  if (!aviso) return null
  const c = cores(aviso, t)
  const x = textosDoAviso(aviso, contagem)
  const tenta = aviso === 'naoEnviou'
  return (
    <Pressable
      accessibilityRole={tenta ? 'button' : undefined}
      accessibilityLabel={
        tenta ? `${x.titulo}. ${x.texto} Tentar agora` : `${x.titulo}. ${x.texto}`
      }
      accessibilityLiveRegion="polite"
      aria-live="polite"
      disabled={!tenta}
      onPress={tentar}
      style={[estilos.cartao, { borderColor: c.borda, backgroundColor: c.fundo }]}
    >
      <View style={{ marginTop: 2 }}>
        <Sinal e={aviso} cor={c.cor} tamanho={22} />
      </View>
      <View style={estilos.coluna}>
        <Text style={[estilos.titulo, { color: c.cor }]}>{x.titulo}</Text>
        <Texto tom="medio" style={{ fontSize: 15, lineHeight: 22 }}>
          {x.texto}
        </Texto>
        {tenta ? (
          <Text style={[estilos.tentarAgora, { color: t.destaque }]}>TENTAR AGORA</Text>
        ) : null}
      </View>
    </Pressable>
  )
}

const estilos = StyleSheet.create({
  pilula: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 36,
    paddingVertical: 6,
    paddingLeft: 10,
    paddingRight: 14,
    marginTop: 10,
    borderRadius: 18,
    borderWidth: 1
  },
  curto: { fontFamily: FONTES.texto, fontSize: 14, flexShrink: 1 },
  tentar: {
    fontFamily: FONTES.titulo,
    fontSize: 14,
    letterSpacing: 1.4,
    marginLeft: 4,
    textDecorationLine: 'underline'
  },
  cartao: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: 1
  },
  coluna: { flex: 1, gap: 4 },
  titulo: { fontFamily: FONTES.titulo, fontSize: 17, letterSpacing: 1.4 },
  tentarAgora: { fontFamily: FONTES.titulo, fontSize: 15, letterSpacing: 1.8, marginTop: 4 }
})
