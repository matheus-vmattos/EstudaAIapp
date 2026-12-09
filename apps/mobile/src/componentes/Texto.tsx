import { createContext, useContext } from 'react'
import { StyleSheet, Text, type StyleProp, type TextProps, type TextStyle } from 'react-native'
import { useTema } from '../tema/TemaProvider'
import { FONTES } from '../tema/tokens'

/** Letra maior (conta de criança): multiplica o tamanho de todo texto do app */
export const EscalaDoTexto = createContext(1)

/** o estilo com a letra na escala (1: igual) */
function naEscala(style: StyleProp<TextStyle>, escala: number): StyleProp<TextStyle> {
  if (escala === 1) return style
  const f = StyleSheet.flatten(style) ?? {}
  return {
    ...f,
    ...(f.fontSize ? { fontSize: Math.round(f.fontSize * escala) } : {}),
    ...(f.lineHeight ? { lineHeight: Math.round(f.lineHeight * escala) } : {})
  }
}

type Tom = 'texto' | 'medio' | 'fraco' | 'destaque' | 'verde' | 'vermelho' | 'ambar'
type Props = TextProps & { tom?: Tom }

function cor(tom: Tom, t: ReturnType<typeof useTema>['t']): string {
  return t[tom]
}

/** texto corrido (Barlow) */
export function Texto({ tom = 'texto', style, ...p }: Props): React.JSX.Element {
  const { t } = useTema()
  const escala = useContext(EscalaDoTexto)
  return (
    <Text
      {...p}
      style={naEscala(
        [{ fontFamily: FONTES.texto, fontSize: 16, lineHeight: 24, color: cor(tom, t) }, style],
        escala
      )}
    />
  )
}

/** título grande (Barlow Condensed) */
export function Titulo({ tom = 'texto', style, ...p }: Props): React.JSX.Element {
  const { t } = useTema()
  const escala = useContext(EscalaDoTexto)
  return (
    <Text
      accessibilityRole="header"
      {...p}
      style={naEscala(
        [{ fontFamily: FONTES.titulo, fontSize: 34, lineHeight: 38, color: cor(tom, t) }, style],
        escala
      )}
    />
  )
}

/** rótulo em MAIÚSCULAS espaçadas (Barlow Condensed) */
export function Rotulo({ tom = 'destaque', style, children, ...p }: Props): React.JSX.Element {
  const { t } = useTema()
  const escala = useContext(EscalaDoTexto)
  const s: TextStyle = {
    fontFamily: FONTES.titulo,
    fontSize: 14,
    letterSpacing: 2,
    color: cor(tom, t)
  }
  return (
    <Text {...p} style={naEscala([s, style], escala)}>
      {typeof children === 'string' ? children.toUpperCase() : children}
    </Text>
  )
}

/** números, horas e metadados (JetBrains Mono) */
export function Numero({
  tom = 'texto',
  style,
  ...p
}: Props & { brilha?: boolean }): React.JSX.Element {
  const { t } = useTema()
  const escala = useContext(EscalaDoTexto)
  const brilho: TextStyle =
    p.brilha && t.brilho ? { textShadowColor: t.brilho, textShadowRadius: 18 } : {}
  return (
    <Text
      {...p}
      style={naEscala(
        [{ fontFamily: FONTES.numero, fontSize: 12, color: cor(tom, t) }, brilho, style],
        escala
      )}
    />
  )
}
