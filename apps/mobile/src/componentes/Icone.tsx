import { Platform, type ColorValue } from 'react-native'
import Svg, { Circle, Path, Rect } from 'react-native-svg'

export type NomeDoIcone =
  | 'inicio'
  | 'notas'
  | 'questoes'
  | 'cartoes'
  | 'links'
  | 'voltar'
  | 'seguir'
  | 'busca'
  | 'mais'
  | 'feito'
  | 'marca'

// ícone é enfeite: leitor de tela pula (cada plataforma tem o seu jeito)
const ESCONDIDO =
  Platform.OS === 'web'
    ? { 'aria-hidden': true }
    : {
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no-hide-descendants' as const
      }

/** ícones de traço, os mesmos do canvas aprovado */
export function Icone({
  nome,
  cor,
  tamanho = 22
}: {
  nome: NomeDoIcone
  cor: ColorValue
  tamanho?: number
}): React.JSX.Element {
  const p = {
    stroke: cor,
    strokeWidth: 1.8,
    fill: 'none',
    strokeLinecap: 'round',
    strokeLinejoin: 'round'
  } as const
  return (
    <Svg width={tamanho} height={tamanho} viewBox="0 0 24 24" {...ESCONDIDO}>
      {nome === 'inicio' && (
        <>
          <Circle cx={12} cy={12} r={9} {...p} />
          <Circle cx={12} cy={12} r={5} {...p} />
          <Circle cx={12} cy={12} r={1.5} {...p} />
        </>
      )}
      {nome === 'notas' && (
        <>
          <Path d="M6 3h9l4 4v14H6z" {...p} />
          <Path d="M9 12h7M9 16h5" {...p} />
        </>
      )}
      {nome === 'questoes' && (
        <>
          <Circle cx={12} cy={13} r={8} {...p} />
          <Path d="M12 9v4l3 2M9 2h6" {...p} />
        </>
      )}
      {nome === 'cartoes' && (
        <>
          <Rect x={3} y={7} width={14} height={13} rx={2} {...p} />
          <Path d="M7 4h12a2 2 0 0 1 2 2v11" {...p} />
        </>
      )}
      {nome === 'links' && (
        <>
          <Path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" {...p} />
          <Path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" {...p} />
        </>
      )}
      {nome === 'voltar' && <Path d="M15 18l-6-6 6-6" {...p} strokeWidth={2} />}
      {nome === 'seguir' && <Path d="M9 6l6 6-6 6" {...p} strokeWidth={2} />}
      {nome === 'busca' && (
        <>
          <Circle cx={11} cy={11} r={7} {...p} />
          <Path d="M20 20l-4-4" {...p} />
        </>
      )}
      {nome === 'mais' && <Path d="M12 5v14M5 12h14" {...p} />}
      {nome === 'feito' && <Path d="M5 12l5 5 9-10" {...p} />}
      {nome === 'marca' && (
        <>
          <Path d="M12 2l9 5v10l-9 5-9-5V7z" {...p} />
          <Path d="M12 22V12M21 7l-9 5-9-5" {...p} />
        </>
      )}
    </Svg>
  )
}
