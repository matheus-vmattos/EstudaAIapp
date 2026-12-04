import { LinearGradient } from 'expo-linear-gradient'
import { memo } from 'react'
import { StyleSheet, View } from 'react-native'
import Svg, { Circle, Defs, RadialGradient, Rect, Stop } from 'react-native-svg'
import { useTema } from '../tema/TemaProvider'

// posições fixas (em %): o céu é sempre o mesmo, não pisca entre telas
const ESTRELAS: [number, number, number, number][] = [
  [8, 12, 1, 0.8],
  [72, 6, 1, 0.6],
  [88, 30, 1.5, 0.9],
  [30, 44, 1, 0.5],
  [60, 66, 1, 0.6],
  [14, 82, 1, 0.5],
  [92, 88, 1.5, 0.7],
  [46, 22, 0.8, 0.5],
  [80, 52, 0.8, 0.4],
  [22, 60, 1.2, 0.6],
  [54, 94, 1, 0.5],
  [4, 40, 0.8, 0.4],
  [66, 36, 1, 0.5],
  [38, 76, 0.8, 0.4]
]

/** Fundo da tela: espaço com nebulosa e estrelas (escuro) ou metal escovado (claro) */
export const Fundo = memo(function Fundo(): React.JSX.Element {
  const { t } = useTema()
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={t.fundoGradiente} style={StyleSheet.absoluteFill} />
      {t.estrelas ? (
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id="nebulosa" cx="95%" cy="0%" rx="80%" ry="45%">
              <Stop offset="0" stopColor="#5846B4" stopOpacity="0.38" />
              <Stop offset="1" stopColor="#5846B4" stopOpacity="0" />
            </RadialGradient>
            <RadialGradient id="nebulosa2" cx="0%" cy="100%" rx="70%" ry="40%">
              <Stop offset="0" stopColor="#107896" stopOpacity="0.3" />
              <Stop offset="1" stopColor="#107896" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#nebulosa)" />
          <Rect width="100%" height="100%" fill="url(#nebulosa2)" />
          {ESTRELAS.map(([x, y, r, o], i) => (
            <Circle key={i} cx={`${x}%`} cy={`${y}%`} r={r} fill="#FFFFFF" opacity={o} />
          ))}
        </Svg>
      ) : null}
    </View>
  )
})
