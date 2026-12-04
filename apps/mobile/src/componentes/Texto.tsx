import { Text, type TextProps, type TextStyle } from 'react-native'
import { useTema } from '../tema/TemaProvider'
import { FONTES } from '../tema/tokens'

type Tom = 'texto' | 'medio' | 'fraco' | 'destaque' | 'verde' | 'vermelho' | 'ambar'
type Props = TextProps & { tom?: Tom }

function cor(tom: Tom, t: ReturnType<typeof useTema>['t']): string {
  return t[tom]
}

/** texto corrido (Barlow) */
export function Texto({ tom = 'texto', style, ...p }: Props): React.JSX.Element {
  const { t } = useTema()
  return (
    <Text
      {...p}
      style={[
        { fontFamily: FONTES.texto, fontSize: 16, lineHeight: 24, color: cor(tom, t) },
        style
      ]}
    />
  )
}

/** título grande (Barlow Condensed) */
export function Titulo({ tom = 'texto', style, ...p }: Props): React.JSX.Element {
  const { t } = useTema()
  return (
    <Text
      accessibilityRole="header"
      {...p}
      style={[
        { fontFamily: FONTES.titulo, fontSize: 34, lineHeight: 38, color: cor(tom, t) },
        style
      ]}
    />
  )
}

/** rótulo em MAIÚSCULAS espaçadas (Barlow Condensed) */
export function Rotulo({ tom = 'destaque', style, children, ...p }: Props): React.JSX.Element {
  const { t } = useTema()
  const s: TextStyle = {
    fontFamily: FONTES.titulo,
    fontSize: 14,
    letterSpacing: 2,
    color: cor(tom, t)
  }
  return (
    <Text {...p} style={[s, style]}>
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
  const brilho: TextStyle =
    p.brilha && t.brilho ? { textShadowColor: t.brilho, textShadowRadius: 18 } : {}
  return (
    <Text
      {...p}
      style={[{ fontFamily: FONTES.numero, fontSize: 12, color: cor(tom, t) }, brilho, style]}
    />
  )
}
