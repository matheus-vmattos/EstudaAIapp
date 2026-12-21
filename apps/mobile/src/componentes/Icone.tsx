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
  | 'perfil'
  | 'fechar'
  | 'fone'
  | 'pausar'
  | 'tocar'
  | 'pular'
  | 'grade'
  | 'bussola'
  | 'relogio'
  | 'opcoes'
  | 'reticencias'
  | 'abrir'
  | 'faisca'
  | 'bandeira'
  | 'copiar'
  | 'quadro'
  | 'lapis'
  | 'teclado'
  | 'borracha'
  | 'desfazer'
  | 'lixo'
  | 'microfone'
  | 'abaixo'
  | 'semInternet'
  | 'enviando'
  | 'alerta'
  | 'foto'
  | 'colar'
  | 'expandir'
  | 'recolher'
  | 'pessoas'
  | 'enviar'
  | 'trofeu'
  | 'alvo'
  | 'sobe'
  | 'buraco'
  | 'guardado'
  | 'tesoura'
  | 'letra'
  | 'olho'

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
      {nome === 'pessoas' && (
        <>
          <Circle cx={9} cy={8} r={3.5} {...p} />
          <Path d="M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5" {...p} />
          <Circle cx={17} cy={9} r={2.5} {...p} />
          <Path d="M17 14c2.5 0 4 1.5 4.8 4" {...p} />
        </>
      )}
      {nome === 'enviar' && <Path d="M4 12l16-8-6 16-3-7z" {...p} />}
      {nome === 'trofeu' && (
        <Path
          d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4a3 3 0 0 0 3 4M16 6h4a3 3 0 0 1-3 4M12 13v4M8 21h8M10 17h4"
          {...p}
        />
      )}
      {nome === 'alvo' && (
        <Path
          d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0zM13 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0z"
          {...p}
        />
      )}
      {nome === 'sobe' && <Path d="M4 17l6-6 4 4 6-7M15 8h5v5" {...p} />}
      {nome === 'buraco' && (
        <Path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7v6M12 16.5v.01" {...p} />
      )}
      {nome === 'feito' && <Path d="M5 12l5 5 9-10" {...p} />}
      {nome === 'marca' && (
        <>
          <Path d="M12 2l9 5v10l-9 5-9-5V7z" {...p} />
          <Path d="M12 22V12M21 7l-9 5-9-5" {...p} />
        </>
      )}
      {nome === 'perfil' && (
        <>
          <Circle cx={12} cy={8} r={4} {...p} />
          <Path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" {...p} />
        </>
      )}
      {/* fila de envio: nuvem riscada, setas girando, alerta */}
      {nome === 'semInternet' && (
        <Path
          d="M2 2l20 20M17.5 17.5H7a5 5 0 0 1-.9-9.9M10.3 5.3A7 7 0 0 1 19 10a4 4 0 0 1 2.2 6.5"
          {...p}
        />
      )}
      {nome === 'enviando' && <Path d="M21 12a9 9 0 1 1-3-6.7M21 4v5h-5" {...p} />}
      {nome === 'alerta' && (
        <Path
          d="M12 8v5M12 16.5v.5M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"
          {...p}
        />
      )}
      {/* exercícios do professor: foto da folha e colar o texto */}
      {nome === 'foto' && (
        <Path
          d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"
          {...p}
        />
      )}
      {nome === 'colar' && <Path d="M9 4h6v3H9zM7 5H5v16h14V5h-2M8 12h8M8 16h5" {...p} />}
      {nome === 'fechar' && <Path d="M6 6l12 12M18 6L6 18" {...p} strokeWidth={2} />}
      {nome === 'fone' && (
        <>
          <Path d="M4 14v-2a8 8 0 0 1 16 0v2" {...p} />
          <Rect x={3} y={14} width={4} height={7} rx={1.5} {...p} />
          <Rect x={17} y={14} width={4} height={7} rx={1.5} {...p} />
        </>
      )}
      {nome === 'pausar' && (
        <>
          <Rect x={5} y={4} width={5} height={16} rx={1} fill={cor} />
          <Rect x={14} y={4} width={5} height={16} rx={1} fill={cor} />
        </>
      )}
      {nome === 'tocar' && <Path d="M8 5v14l11-7z" fill={cor} />}
      {nome === 'pular' && <Path d="M5 5v14l9-7zM15 5h3v14h-3z" fill={cor} />}
      {nome === 'grade' && (
        <>
          <Rect x={4} y={4} width={6} height={6} {...p} />
          <Rect x={14} y={4} width={6} height={6} {...p} />
          <Rect x={4} y={14} width={6} height={6} {...p} />
          <Rect x={14} y={14} width={6} height={6} {...p} />
        </>
      )}
      {nome === 'reticencias' && (
        <>
          <Circle cx={5} cy={12} r={1.8} fill={cor} />
          <Circle cx={12} cy={12} r={1.8} fill={cor} />
          <Circle cx={19} cy={12} r={1.8} fill={cor} />
        </>
      )}
      {nome === 'opcoes' && (
        <>
          <Circle cx={12} cy={5} r={1.8} fill={cor} />
          <Circle cx={12} cy={12} r={1.8} fill={cor} />
          <Circle cx={12} cy={19} r={1.8} fill={cor} />
        </>
      )}
      {nome === 'abrir' && <Path d="M7 17L17 7M9 7h8v8" {...p} />}
      {nome === 'relogio' && (
        <>
          <Circle cx={12} cy={13} r={8} {...p} />
          <Path d="M12 9v4l2 2M9 2h6" {...p} />
        </>
      )}
      {nome === 'faisca' && (
        <Path
          d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"
          {...p}
        />
      )}
      {nome === 'bandeira' && <Path d="M5 21V4M5 4h11l-2 4 2 4H5" {...p} strokeWidth={2} />}
      {nome === 'copiar' && (
        <>
          <Rect x={9} y={9} width={11} height={11} rx={2} {...p} />
          <Path d="M5 15V6a2 2 0 0 1 2-2h9" {...p} />
        </>
      )}
      {nome === 'bussola' && (
        <>
          <Circle cx={12} cy={12} r={9} {...p} strokeWidth={2} />
          <Path d="M15.5 8.5l-2 5-5 2 2-5z" {...p} strokeWidth={2} />
        </>
      )}
      {nome === 'quadro' && (
        <>
          <Rect x={3} y={4} width={18} height={13} rx={2} {...p} />
          <Path d="M7 13l3-3 2 2 4-4M8 21h8" {...p} />
        </>
      )}
      {nome === 'lapis' && <Path d="M4 20l4-1 11-11-3-3L5 16zM14 6l3 3" {...p} />}
      {nome === 'teclado' && (
        <>
          <Rect x={2.5} y={6} width={19} height={12} rx={2} {...p} />
          <Path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8" {...p} />
        </>
      )}
      {nome === 'borracha' && <Path d="M8 20h12M4 15l9-9 6 6-7 7H8zM9 10l6 6" {...p} />}
      {nome === 'desfazer' && <Path d="M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3" {...p} />}
      {nome === 'expandir' && <Path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" {...p} />}
      {nome === 'recolher' && <Path d="M3 8h5V3M21 8h-5V3M3 16h5v5M21 16h-5v5" {...p} />}
      {nome === 'guardado' && <Path d="M5 3h11l3 3v15H5zM8 3v6h8" {...p} />}
      {nome === 'tesoura' && (
        <>
          <Circle cx="6" cy="6" r="3" {...p} />
          <Circle cx="6" cy="18" r="3" {...p} />
          <Path d="M8.1 8.1L20 20M8.1 15.9L20 4" {...p} />
        </>
      )}
      {nome === 'olho' && (
        <>
          <Path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" {...p} />
          <Circle cx="12" cy="12" r="3" {...p} />
        </>
      )}
      {nome === 'letra' && <Path d="M3 18l5-12 5 12M5 14h6M15 18l3-8 3 8M16 16h4" {...p} />}
      {nome === 'lixo' && <Path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" {...p} />}
      {nome === 'microfone' && (
        <>
          <Rect x={9} y={3} width={6} height={11} rx={3} {...p} />
          <Path d="M5 11a7 7 0 0 0 14 0M12 18v3" {...p} />
        </>
      )}
      {nome === 'abaixo' && <Path d="M6 9l6 6 6-6" {...p} strokeWidth={2} />}
    </Svg>
  )
}
