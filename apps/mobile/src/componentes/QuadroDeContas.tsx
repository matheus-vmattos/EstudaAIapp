import {
  alturaDoQuadro,
  apagarPerto,
  caminhoDoTraco,
  comLinha,
  comTraco,
  desfazer,
  ENCAIXES,
  FRACAO_INICIAL,
  limpar,
  podeDesfazer,
  proximoEncaixe,
  QUADRO_VAZIO,
  quadroVazio,
  semLinha,
  soltarQuadro,
  trocarLinha,
  type CorDoQuadro,
  type LinhaDeConta,
  type Quadro
} from '@estudaai/core/quadro'
import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState
} from 'react'
import {
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type GestureResponderEvent
} from 'react-native'
import Svg, { Circle, Defs, Path, Pattern, Rect } from 'react-native-svg'
import { useTema } from '../tema/TemaProvider'
import { FONTES } from '../tema/tokens'
import { Icone, type NomeDoIcone } from './Icone'

export type Ferramenta = 'livre' | 'teclado' | 'borracha'

/** os quadros da sessão, um por questão; somem quando a sessão acaba */
export interface EstadoDosQuadros {
  quadroDe: (id: string) => Quadro
  mudar: (id: string, f: (q: Quadro) => Quadro) => void
  /** o que está sendo digitado, ainda sem Enter, de cada questão */
  rascunhoDe: (id: string) => string
  mudarRascunho: (id: string, texto: string) => void
  ferramenta: Ferramenta
  setFerramenta: (f: Ferramenta) => void
  modo: 'mao' | 'teclado'
  setModo: (m: 'mao' | 'teclado') => void
  cor: CorDoQuadro
  setCor: (c: CorDoQuadro) => void
  /** quanto da área o quadro ocupa (0 a 1); vale para a sessão toda */
  fracao: number
  setFracao: (f: number) => void
  /** no máximo (⤢), guardando a fração de antes para voltar */
  noMaximo: boolean
  alternarMaximo: () => void
}

export function useQuadros(): EstadoDosQuadros {
  const [quadros, setQuadros] = useState<Record<string, Quadro>>({})
  const [ferramenta, setFerramenta] = useState<Ferramenta>('livre')
  const [modo, setModo] = useState<'mao' | 'teclado'>('mao')
  const [cor, setCor] = useState<CorDoQuadro>('tinta')
  const [rascunhos, setRascunhos] = useState<Record<string, string>>({})
  const [tamanho, setTamanho] = useState<{ fracao: number; antes: number | null }>({
    fracao: FRACAO_INICIAL,
    antes: null
  })
  const quadroDe = useCallback((id: string) => quadros[id] ?? QUADRO_VAZIO, [quadros])
  const rascunhoDe = useCallback((id: string) => rascunhos[id] ?? '', [rascunhos])
  const mudarRascunho = useCallback(
    (id: string, texto: string) => setRascunhos((rs) => ({ ...rs, [id]: texto })),
    []
  )
  const mudar = useCallback(
    (id: string, f: (q: Quadro) => Quadro) =>
      setQuadros((qs) => {
        const antes = qs[id] ?? QUADRO_VAZIO
        const depois = f(antes)
        return depois === antes ? qs : { ...qs, [id]: depois }
      }),
    []
  )
  const setFracao = useCallback((fracao: number) => setTamanho({ fracao, antes: null }), [])
  const alternarMaximo = useCallback(
    () =>
      setTamanho((t) =>
        t.antes !== null ? { fracao: t.antes, antes: null } : { fracao: 1, antes: t.fracao }
      ),
    []
  )
  // o mesmo objeto enquanto nada do quadro muda: o relógio da questão
  // redesenha a tela a cada segundo, e o quadro não precisa ir junto
  return useMemo(
    () => ({
      quadroDe,
      mudar,
      rascunhoDe,
      mudarRascunho,
      ferramenta,
      setFerramenta,
      modo,
      setModo,
      cor,
      setCor,
      fracao: tamanho.fracao,
      setFracao,
      noMaximo: tamanho.antes !== null,
      alternarMaximo
    }),
    [
      quadroDe,
      mudar,
      rascunhoDe,
      mudarRascunho,
      ferramenta,
      modo,
      cor,
      tamanho,
      setFracao,
      alternarMaximo
    ]
  )
}

/** teclas que o teclado do celular esconde; o = só escreve, não calcula */
const TECLAS = ['×', '÷', '+', '−', '^', '%', '(', ')', ',', '=', '→']

const NOME_DO_ENCAIXE = ['baixo', 'meio', 'alto']
const nomeDoTamanho = (f: number): string => {
  if (f >= 0.95) return 'máximo'
  const k = ENCAIXES.findIndex((e) => Math.abs(e - f) < 0.01)
  return k >= 0 ? NOME_DO_ENCAIXE[k] : `${Math.round(f * 100)}%`
}

/** Rascunho por baixo da questão: desenhar à mão ou digitar, como o papel
 *  da prova (nada é calculado). A alça do topo muda o tamanho; a "área" é o
 *  espaço que o quadro divide com a questão. */
export const QuadroDeContas = memo(function QuadroDeContas({
  id,
  estado,
  area
}: {
  id: string
  estado: EstadoDosQuadros
  area: number
}): React.JSX.Element {
  const { t } = useTema()
  const escuro = t.nome === 'escuro'
  const { ferramenta, setFerramenta, modo, setModo, cor, setCor } = estado
  const quadro = estado.quadroDe(id)
  const mudar = (f: (q: Quadro) => Quadro): void => estado.mudar(id, f)

  // arrastando a alça: a altura acompanha o dedo; ao soltar vira fração
  const [arrasto, setArrasto] = useState<number | null>(null)
  const altura = arrasto ?? alturaDoQuadro(estado.fracao, area)
  const agora = useRef({ altura, area, setFracao: estado.setFracao })
  agora.current = { altura, area, setFracao: estado.setFracao }
  const inicio = useRef(0)
  const medir = (dy: number): number => {
    const { area: a } = agora.current
    return alturaDoQuadro(a > 0 ? (inicio.current - dy) / a : 0, a)
  }
  const alca = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        inicio.current = agora.current.altura
        setArrasto(agora.current.altura)
      },
      onPanResponderMove: (_e, g) => {
        // no navegador, arrastar com o mouse selecionaria o texto da questão
        if (Platform.OS === 'web') globalThis.getSelection?.()?.removeAllRanges()
        setArrasto(medir(g.dy))
      },
      onPanResponderRelease: (_e, g) => {
        if (Math.abs(g.dy) > 3) {
          const { area: a, setFracao } = agora.current
          setFracao(soltarQuadro(medir(g.dy), a))
        }
        setArrasto(null)
      },
      onPanResponderTerminate: () => setArrasto(null)
    })
  ).current

  const cores = useMemo<Record<CorDoQuadro, string>>(
    () => ({
      tinta: escuro ? '#E8F0F6' : '#14161A',
      destaque: t.destaque,
      vermelho: t.vermelho
    }),
    [escuro, t.destaque, t.vermelho]
  )
  const nomeDaCor: Record<CorDoQuadro, string> = {
    tinta: 'tinta',
    destaque: 'destaque',
    vermelho: 'vermelho'
  }
  const papel = escuro ? 'rgba(10,15,26,0.98)' : 'rgba(250,250,247,0.99)'
  const pontos = escuro ? 'rgba(140,210,255,0.14)' : 'rgba(30,34,40,0.12)'
  const apagando = ferramenta === 'borracha'

  const escolher = (f: Ferramenta): void => {
    setFerramenta(f)
    if (f !== 'borracha') setModo(f === 'teclado' ? 'teclado' : 'mao')
  }
  const modos: { m: 'mao' | 'teclado'; f: Ferramenta; icone: NomeDoIcone; rotulo: string }[] = [
    { m: 'mao', f: 'livre', icone: 'lapis', rotulo: 'Desenhar' },
    { m: 'teclado', f: 'teclado', icone: 'teclado', rotulo: 'Digitar' }
  ]
  const tamanhoAgora = nomeDoTamanho(estado.noMaximo ? 1 : estado.fracao)

  return (
    <View
      style={[
        estilos.folha,
        { height: altura, backgroundColor: papel, borderTopColor: t.bordaForte }
      ]}
    >
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Tamanho do quadro. Arraste para cima ou para baixo"
        accessibilityValue={{ text: tamanhoAgora }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) =>
          estado.setFracao(
            proximoEncaixe(estado.fracao, e.nativeEvent.actionName === 'increment' ? 1 : -1)
          )
        }
        style={[estilos.alca, Platform.OS === 'web' ? ({ cursor: 'ns-resize' } as object) : null]}
        {...alca.panHandlers}
      >
        <View
          style={[
            estilos.pegador,
            arrasto !== null
              ? { width: 56, backgroundColor: t.destaque }
              : { backgroundColor: t.trilho }
          ]}
        />
      </View>

      <View style={estilos.ferramentas}>
        <View
          accessibilityRole="radiogroup"
          style={[estilos.modos, { borderColor: t.borda, backgroundColor: t.painel }]}
        >
          {modos.map(({ m, f, icone, rotulo }) => {
            const on = modo === m
            return (
              <Pressable
                key={m}
                accessibilityRole="radio"
                accessibilityLabel={rotulo}
                accessibilityState={{ checked: on }}
                onPress={() => escolher(f)}
                style={[
                  estilos.modo,
                  on
                    ? { borderColor: t.bordaForte, backgroundColor: t.destaqueFundo }
                    : { borderColor: 'transparent' }
                ]}
              >
                <Icone nome={icone} cor={on ? t.destaque : t.medio} tamanho={16} />
                <Text style={[estilos.textoDoModo, { color: on ? t.destaque : t.medio }]}>
                  {rotulo}
                </Text>
              </Pressable>
            )
          })}
        </View>
        <View style={{ flex: 1 }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Desfazer"
          accessibilityState={{ disabled: !podeDesfazer(quadro) }}
          disabled={!podeDesfazer(quadro)}
          onPress={() => mudar(desfazer)}
          style={[estilos.ferramenta, { opacity: podeDesfazer(quadro) ? 1 : 0.4 }]}
        >
          <Icone nome="desfazer" cor={t.medio} tamanho={19} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Borracha"
          accessibilityState={{ selected: apagando }}
          onPress={() =>
            apagando
              ? escolher(modo === 'teclado' ? 'teclado' : 'livre')
              : setFerramenta('borracha')
          }
          style={[
            estilos.ferramenta,
            apagando
              ? { borderColor: t.bordaForte, backgroundColor: t.destaqueFundo }
              : { borderColor: 'transparent' }
          ]}
        >
          <Icone nome="borracha" cor={apagando ? t.destaque : t.medio} tamanho={19} />
        </Pressable>
      </View>

      <View style={estilos.segundaLinha}>
        {(['tinta', 'destaque', 'vermelho'] as const).map((c) => {
          const on = cor === c
          return (
            <Pressable
              key={c}
              accessibilityRole="button"
              accessibilityLabel={`Cor ${nomeDaCor[c]}`}
              accessibilityState={{ selected: on }}
              onPress={() => {
                setCor(c)
                if (apagando) escolher(modo === 'teclado' ? 'teclado' : 'livre')
              }}
              style={estilos.cor}
            >
              <View style={[estilos.anel, { borderColor: on ? t.texto : 'transparent' }]}>
                <View style={[estilos.bolinha, { backgroundColor: cores[c] }]} />
              </View>
            </Pressable>
          )
        })}
        <View style={{ flex: 1 }} />
        <Text numberOfLines={1} style={[estilos.legenda, { color: t.fraco }]}>
          rascunho desta questão
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Limpar o rascunho"
          accessibilityState={{ disabled: quadroVazio(quadro) }}
          disabled={quadroVazio(quadro)}
          onPress={() => mudar(limpar)}
          style={[estilos.pequeno, { opacity: quadroVazio(quadro) ? 0.4 : 1 }]}
        >
          <Icone nome="lixo" cor={t.fraco} tamanho={17} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={estado.noMaximo ? 'Voltar ao tamanho de antes' : 'Quadro no máximo'}
          accessibilityState={{ selected: estado.noMaximo }}
          onPress={estado.alternarMaximo}
          style={estilos.pequeno}
        >
          <Icone
            nome={estado.noMaximo ? 'recolher' : 'expandir'}
            cor={estado.noMaximo ? t.destaque : t.medio}
            tamanho={17}
          />
        </Pressable>
      </View>

      {modo === 'mao' ? (
        <AMao
          quadro={quadro}
          mudar={mudar}
          apagando={apagando}
          cor={cor}
          cores={cores}
          pontos={pontos}
        />
      ) : (
        <NoTeclado
          key={id}
          texto={estado.rascunhoDe(id)}
          setTexto={(texto) => estado.mudarRascunho(id, texto)}
          quadro={quadro}
          mudar={mudar}
          apagando={apagando}
          cor={cor}
          cores={cores}
        />
      )}
    </View>
  )
})

function AMao({
  quadro,
  mudar,
  apagando,
  cor,
  cores,
  pontos
}: {
  quadro: Quadro
  mudar: (f: (q: Quadro) => Quadro) => void
  apagando: boolean
  cor: CorDoQuadro
  cores: Record<CorDoQuadro, string>
  pontos: string
}): React.JSX.Element {
  const { t } = useTema()
  const [vivo, setVivo] = useState<number[] | null>(null)
  // o PanResponder é criado uma vez: lê o que muda por aqui
  const agora = useRef({ apagando, cor, mudar })
  agora.current = { apagando, cor, mudar }
  const traco = useRef<number[]>([])
  const origem = useRef({ x: 0, y: 0 })
  // um desenho por quadro da tela: o dedo manda mais pontos do que a tela
  // mostra, e cada desenho a mais pesa no celular de entrada
  const pedido = useRef<number | null>(null)
  const desenharNoProximoQuadro = (): void => {
    if (pedido.current !== null) return
    pedido.current = requestAnimationFrame(() => {
      pedido.current = null
      if (traco.current.length) setVivo([...traco.current])
    })
  }
  useEffect(
    () => () => {
      if (pedido.current !== null) cancelAnimationFrame(pedido.current)
    },
    []
  )

  const ponto = (e: GestureResponderEvent): [number, number] => [
    e.nativeEvent.pageX - origem.current.x,
    e.nativeEvent.pageY - origem.current.y
  ]

  const toque = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const { pageX, pageY, locationX, locationY } = e.nativeEvent
        origem.current = { x: pageX - locationX, y: pageY - locationY }
        const [x, y] = ponto(e)
        if (agora.current.apagando) {
          agora.current.mudar((q) => apagarPerto(q, x, y))
          return
        }
        traco.current = [x, y]
        setVivo([x, y])
      },
      onPanResponderMove: (e) => {
        const [x, y] = ponto(e)
        if (agora.current.apagando) {
          agora.current.mudar((q) => apagarPerto(q, x, y))
          return
        }
        const p = traco.current
        const dx = x - p[p.length - 2]
        const dy = y - p[p.length - 1]
        if (dx * dx + dy * dy < 4) return
        p.push(x, y)
        desenharNoProximoQuadro()
      },
      onPanResponderRelease: () => fechar(),
      onPanResponderTerminate: () => fechar()
    })
  ).current

  function fechar(): void {
    const p = traco.current
    traco.current = []
    if (pedido.current !== null) cancelAnimationFrame(pedido.current)
    pedido.current = null
    setVivo(null)
    if (p.length >= 2) {
      const { cor: c, mudar: m } = agora.current
      m((q) => comTraco(q, { pontos: p, cor: c }))
    }
  }

  const vazio = !quadro.tracos.length && !vivo
  return (
    <View
      accessibilityLabel="Quadro para desenhar as contas"
      style={estilos.papel}
      {...toque.panHandlers}
    >
      <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
        <PapelETracos tracos={quadro.tracos} cores={cores} pontos={pontos} />
        {vivo ? (
          <Path
            d={caminhoDoTraco(vivo)}
            stroke={cores[cor]}
            strokeWidth={2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ) : null}
      </Svg>
      {vazio ? (
        <View pointerEvents="none" style={estilos.vazio}>
          <Text style={[estilos.dica, { color: t.fraco }]}>
            {apagando ? 'Borracha: passe por cima do traço.' : 'Escreva com o dedo ou a caneta.'}
          </Text>
        </View>
      ) : null}
    </View>
  )
}

/** o papel e os traços já feitos: só redesenham quando o quadro muda, não a
 *  cada movimento do dedo (quem acompanha o dedo é só o traço vivo) */
const PapelETracos = memo(function PapelETracos({
  tracos,
  cores,
  pontos
}: {
  tracos: Quadro['tracos']
  cores: Record<CorDoQuadro, string>
  pontos: string
}): React.JSX.Element {
  const caminhos = useMemo(() => tracos.map((tr) => caminhoDoTraco(tr.pontos)), [tracos])
  return (
    <>
      <Defs>
        <Pattern id="pontos" width={22} height={22} patternUnits="userSpaceOnUse">
          <Circle cx={11} cy={11} r={1} fill={pontos} />
        </Pattern>
      </Defs>
      <Rect x={0} y={0} width="100%" height="100%" fill="url(#pontos)" />
      {tracos.map((tr, k) => (
        <Path
          key={k}
          d={caminhos[k]}
          stroke={cores[tr.cor]}
          strokeWidth={2.6}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      ))}
    </>
  )
})

/** um campo de uma linha do rascunho; as teclas de sinais escrevem onde
 *  está o cursor */
interface Campo {
  inserir: (sinal: string) => void
  focar: () => void
}

const CampoDaLinha = forwardRef<
  Campo,
  {
    valor: string
    mudar: (texto: string) => void
    aoEnviar: () => void
    aoFocar: () => void
    cor: string
    rotulo: string
    placeholder?: string
    autoFocus?: boolean
  }
>(function CampoDaLinha(
  { valor, mudar, aoEnviar, aoFocar, cor, rotulo, placeholder, autoFocus },
  ref
) {
  const { t } = useTema()
  // o cursor, e o texto de quando ele foi lido (texto mudou sem cursor novo: vai no fim)
  const [selecao, setSelecao] = useState({ start: 0, end: 0, texto: '' })
  // a seleção só é imposta logo depois de inserir um sinal: controlada o
  // tempo todo, o cursor pula no Android
  const [forcada, setForcada] = useState<{ start: number; end: number } | undefined>()
  const campo = useRef<React.ComponentRef<typeof TextInput>>(null)
  const agora = useRef({ valor, selecao })
  agora.current = { valor, selecao }

  useImperativeHandle(ref, () => ({
    inserir: (sinal) => {
      const { valor: v, selecao: s } = agora.current
      const { start, end } = s.texto === v ? s : { start: v.length, end: v.length }
      const novo = v.slice(0, start) + sinal + v.slice(end)
      const pos = start + sinal.length
      mudar(novo)
      setSelecao({ start: pos, end: pos, texto: novo })
      setForcada({ start: pos, end: pos })
      campo.current?.focus()
    },
    focar: () => campo.current?.focus()
  }))

  return (
    <TextInput
      ref={campo}
      accessibilityLabel={rotulo}
      value={valor}
      onChangeText={mudar}
      selection={forcada}
      onSelectionChange={(e) => {
        setSelecao({ ...e.nativeEvent.selection, texto: valor })
        setForcada(undefined)
      }}
      onFocus={aoFocar}
      onSubmitEditing={aoEnviar}
      submitBehavior="submit"
      returnKeyType="next"
      autoFocus={autoFocus}
      autoCorrect={false}
      autoCapitalize="none"
      spellCheck={false}
      placeholder={placeholder}
      placeholderTextColor={t.fraco}
      style={[
        estilos.conta,
        estilos.campo,
        { color: cor },
        Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null
      ]}
    />
  )
})

function NoTeclado({
  texto,
  setTexto,
  quadro,
  mudar,
  apagando,
  cor,
  cores
}: {
  texto: string
  setTexto: (texto: string) => void
  quadro: Quadro
  mudar: (f: (q: Quadro) => Quadro) => void
  apagando: boolean
  cor: CorDoQuadro
  cores: Record<CorDoQuadro, string>
}): React.JSX.Element {
  const { t } = useTema()
  const rolagem = useRef<React.ComponentRef<typeof ScrollView>>(null)
  const novo = useRef<Campo>(null)
  const daEdicao = useRef<Campo>(null)
  // onde as teclas de sinais escrevem: a linha nova ou a que está sendo corrigida
  const ativo = useRef<'novo' | 'edicao'>('novo')
  // corrigindo uma linha já escrita. A linha é achada pelo objeto, não pela
  // posição: apagar, desfazer ou limpar outra linha muda as posições
  const [edicao, setEdicao] = useState<{ linha: LinhaDeConta; texto: string } | null>(null)
  const pendente = useRef(edicao)
  pendente.current = edicao

  const guardarEdicao = (): void => {
    const e = pendente.current
    if (!e) return
    pendente.current = null
    mudar((q) => {
      const onde = q.linhas.indexOf(e.linha)
      return onde < 0 ? q : trocarLinha(q, onde, e.texto)
    })
    setEdicao(null)
    ativo.current = 'novo'
  }
  // sair da questão (ou do modo) no meio de uma correção: guarda o que tem
  const guardarAoSair = useRef(guardarEdicao)
  guardarAoSair.current = guardarEdicao
  useEffect(() => () => guardarAoSair.current(), [])
  // a borracha liga: a correção em curso é guardada antes
  useEffect(() => {
    if (apagando) guardarAoSair.current()
  }, [apagando])
  // a linha corrigida sumiu (desfazer, limpar): a correção não tem mais onde ir
  useEffect(() => {
    if (pendente.current && !quadro.linhas.includes(pendente.current.linha)) {
      pendente.current = null
      setEdicao(null)
      ativo.current = 'novo'
    }
  }, [quadro.linhas])

  const guardar = (): void => {
    if (!texto.trim()) return
    mudar((q) => comLinha(q, { texto: texto.trim(), cor }))
    setTexto('')
    setTimeout(() => rolagem.current?.scrollToEnd({ animated: true }), 50)
  }
  const corrigir = (onde: number): void => {
    guardarEdicao()
    const linha = quadro.linhas[onde]
    if (linha) setEdicao({ linha, texto: linha.texto })
    ativo.current = 'edicao'
  }
  const inserir = (sinal: string): void =>
    (ativo.current === 'edicao' && edicao ? daEdicao : novo).current?.inserir(sinal)

  const margem = { borderRightColor: t.vermelho + '59' }
  return (
    <View style={estilos.teclado}>
      <View style={estilos.folhaDoPapel}>
        <View
          pointerEvents="none"
          style={[estilos.margem, { backgroundColor: t.vermelho + '59' }]}
        />
        <ScrollView
          ref={rolagem}
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => {
            if (!pendente.current) rolagem.current?.scrollToEnd({ animated: false })
          }}
        >
          {quadro.linhas.map((l, k) =>
            edicao?.linha === l ? (
              <View
                key={k}
                style={[
                  estilos.linha,
                  { borderBottomColor: t.bordaForte, backgroundColor: t.destaqueFundo }
                ]}
              >
                <Text style={[estilos.numero, margem, { color: t.destaque }]}>{k + 1}</Text>
                <CampoDaLinha
                  ref={daEdicao}
                  valor={edicao.texto}
                  mudar={(texto) => setEdicao({ linha: l, texto })}
                  aoEnviar={guardarEdicao}
                  aoFocar={() => (ativo.current = 'edicao')}
                  cor={cores[l.cor]}
                  rotulo={`Corrigir a linha ${k + 1}`}
                  autoFocus
                />
              </View>
            ) : (
              <Pressable
                key={k}
                accessibilityRole="button"
                accessibilityLabel={
                  apagando
                    ? `Apagar a linha ${k + 1}: ${l.texto}`
                    : `Linha ${k + 1}: ${l.texto}. Tocar para corrigir`
                }
                onPress={() => (apagando ? mudar((q) => semLinha(q, k)) : corrigir(k))}
                style={[
                  estilos.linha,
                  {
                    borderBottomColor: t.borda,
                    backgroundColor: apagando ? t.vermelhoFundo : 'transparent'
                  }
                ]}
              >
                <Text style={[estilos.numero, margem, { color: t.fraco }]}>{k + 1}</Text>
                <Text style={[estilos.conta, { color: cores[l.cor] }]}>{l.texto}</Text>
              </Pressable>
            )
          )}
          {apagando ? null : (
            <View
              style={[
                estilos.linha,
                {
                  borderBottomColor: t.bordaForte,
                  borderBottomWidth: 1.5,
                  backgroundColor: edicao ? 'transparent' : t.destaqueFundo
                }
              ]}
            >
              <Text style={[estilos.numero, margem, { color: edicao ? t.fraco : t.destaque }]}>
                {quadro.linhas.length + 1}
              </Text>
              <CampoDaLinha
                ref={novo}
                valor={texto}
                mudar={setTexto}
                aoEnviar={guardar}
                aoFocar={() => {
                  guardarEdicao()
                  ativo.current = 'novo'
                }}
                cor={cores[cor]}
                rotulo="Escreva no rascunho"
                placeholder="escreva a conta, como no papel"
              />
            </View>
          )}
        </ScrollView>
      </View>
      {apagando ? (
        <Text style={[estilos.dicaTeclado, { color: t.fraco }]}>
          borracha: toque numa linha para apagar
        </Text>
      ) : (
        <ScrollView
          horizontal
          style={estilos.fileira}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="always"
          contentContainerStyle={estilos.teclas}
        >
          {TECLAS.map((sinal) => (
            <Pressable
              key={sinal}
              accessibilityRole="button"
              accessibilityLabel={`Escrever ${sinal}`}
              onPress={() => inserir(sinal)}
              style={({ pressed }) => [
                estilos.tecla,
                {
                  borderColor: t.borda,
                  backgroundColor: pressed ? t.destaqueFundo : t.painel
                }
              ]}
            >
              <Text style={[estilos.textoDaTecla, { color: t.texto }]}>{sinal}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  )
}

const MONO = { fontFamily: FONTES.numero }

const estilos = StyleSheet.create({
  folha: {
    flexShrink: 0,
    borderTopWidth: 1.5,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: -10 },
    elevation: 12,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center'
  },
  alca: { height: 26, alignItems: 'center', justifyContent: 'center' },
  pegador: { width: 44, height: 5, borderRadius: 3 },
  ferramentas: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 44,
    paddingHorizontal: 12
  },
  modos: { flexDirection: 'row', padding: 3, borderRadius: 12, borderWidth: 1 },
  modo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1.5
  },
  textoDoModo: { fontFamily: FONTES.textoMedio, fontSize: 14 },
  ferramenta: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center'
  },
  segundaLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 34,
    paddingLeft: 10,
    paddingRight: 8
  },
  cor: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  anel: { padding: 2, borderWidth: 1.5, borderRadius: 12 },
  bolinha: { width: 16, height: 16, borderRadius: 8 },
  legenda: { fontFamily: FONTES.texto, fontSize: 12, flexShrink: 1, marginRight: 4 },
  pequeno: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  papel: {
    flex: 1,
    marginTop: 4,
    marginHorizontal: 12,
    marginBottom: 10,
    borderRadius: 12,
    overflow: 'hidden'
  },
  vazio: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36
  },
  dica: { fontFamily: FONTES.texto, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  teclado: { flex: 1, marginTop: 4 },
  folhaDoPapel: { flex: 1, marginHorizontal: 12, borderRadius: 12, overflow: 'hidden' },
  margem: { position: 'absolute', left: 30, top: 0, bottom: 0, width: 1 },
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
    borderBottomWidth: 1
  },
  numero: {
    ...MONO,
    width: 31,
    paddingRight: 9,
    textAlign: 'right',
    fontSize: 11,
    borderRightWidth: 1,
    alignSelf: 'stretch',
    textAlignVertical: 'center',
    lineHeight: 40
  },
  conta: { ...MONO, flex: 1, fontSize: 16, paddingLeft: 10, paddingRight: 8 },
  campo: { paddingVertical: 8, margin: 0 },
  dicaTeclado: {
    ...MONO,
    fontSize: 11,
    letterSpacing: 0.5,
    textAlign: 'center',
    paddingVertical: 14
  },
  fileira: { flexGrow: 0, flexShrink: 0 },
  teclas: { flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 10 },
  tecla: {
    minWidth: 40,
    height: 40,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  textoDaTecla: { ...MONO, fontSize: 17 }
})
