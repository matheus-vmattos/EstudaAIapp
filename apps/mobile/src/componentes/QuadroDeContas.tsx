import { fazerConta } from '@estudaai/core/conta'
import {
  apagarPerto,
  caminhoDoTraco,
  comLinha,
  comTraco,
  desfazer,
  limpar,
  podeDesfazer,
  QUADRO_VAZIO,
  quadroVazio,
  semLinha,
  type CorDoQuadro,
  type Quadro
} from '@estudaai/core/quadro'
import { useCallback, useRef, useState } from 'react'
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
  /** a conta que está sendo digitada, ainda sem Enter, de cada questão */
  rascunhoDe: (id: string) => string
  mudarRascunho: (id: string, texto: string) => void
  ferramenta: Ferramenta
  setFerramenta: (f: Ferramenta) => void
  modo: 'mao' | 'teclado'
  setModo: (m: 'mao' | 'teclado') => void
  cor: CorDoQuadro
  setCor: (c: CorDoQuadro) => void
}

export function useQuadros(): EstadoDosQuadros {
  const [quadros, setQuadros] = useState<Record<string, Quadro>>({})
  const [ferramenta, setFerramenta] = useState<Ferramenta>('livre')
  const [modo, setModo] = useState<'mao' | 'teclado'>('mao')
  const [cor, setCor] = useState<CorDoQuadro>('tinta')
  const [rascunhos, setRascunhos] = useState<Record<string, string>>({})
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
  return {
    quadroDe,
    mudar,
    rascunhoDe,
    mudarRascunho,
    ferramenta,
    setFerramenta,
    modo,
    setModo,
    cor,
    setCor
  }
}

const OPERADORES = ['×', '÷', '+', '−', '^', '%', '(', ')', ',']

/** Quadro de contas, por baixo da questão: livre (à mão), teclado,
 *  borracha, desfazer e três cores. */
export function QuadroDeContas({
  id,
  estado,
  altura
}: {
  id: string
  estado: EstadoDosQuadros
  altura: number
}): React.JSX.Element {
  const { t } = useTema()
  const escuro = t.nome === 'escuro'
  const { ferramenta, setFerramenta, modo, setModo, cor, setCor } = estado
  const quadro = estado.quadroDe(id)
  const mudar = (f: (q: Quadro) => Quadro): void => estado.mudar(id, f)

  const cores: Record<CorDoQuadro, string> = {
    tinta: escuro ? '#E8F0F6' : '#14161A',
    destaque: t.destaque,
    vermelho: t.vermelho
  }
  const papel = escuro ? 'rgba(10,15,26,0.98)' : 'rgba(250,250,247,0.99)'
  const pontos = escuro ? 'rgba(140,210,255,0.14)' : 'rgba(30,34,40,0.12)'

  const ligado = (on: boolean): object => ({
    borderWidth: on ? 1.5 : 1,
    borderColor: on ? t.bordaForte : t.borda,
    backgroundColor: on ? t.destaqueFundo : t.painel
  })
  const ferramentas: { f: Ferramenta; icone: NomeDoIcone; rotulo: string }[] = [
    { f: 'livre', icone: 'lapis', rotulo: 'Livre: desenhar' },
    { f: 'teclado', icone: 'teclado', rotulo: 'Teclado: digitar as contas' },
    { f: 'borracha', icone: 'borracha', rotulo: 'Borracha' }
  ]
  const escolher = (f: Ferramenta): void => {
    setFerramenta(f)
    if (f !== 'borracha') setModo(f === 'teclado' ? 'teclado' : 'mao')
  }

  return (
    <View
      style={[
        estilos.folha,
        { height: altura, backgroundColor: papel, borderTopColor: t.bordaForte }
      ]}
    >
      <View style={[estilos.alca, { backgroundColor: t.trilho }]} />
      <View accessibilityRole="toolbar" style={estilos.ferramentas}>
        {ferramentas.map(({ f, icone, rotulo }) => {
          const on = ferramenta === f
          return (
            <Pressable
              key={f}
              accessibilityRole="button"
              accessibilityLabel={rotulo}
              accessibilityState={{ selected: on }}
              onPress={() => escolher(f)}
              style={[estilos.ferramenta, ligado(on)]}
            >
              <Icone nome={icone} cor={on ? t.destaque : t.texto} tamanho={19} />
            </Pressable>
          )
        })}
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
        <View style={[estilos.separador, { backgroundColor: t.borda }]} />
        {(['tinta', 'destaque', 'vermelho'] as const).map((c) => {
          const on = cor === c
          return (
            <Pressable
              key={c}
              accessibilityRole="button"
              accessibilityLabel={`Cor ${c}`}
              accessibilityState={{ selected: on }}
              onPress={() => {
                setCor(c)
                if (ferramenta === 'borracha') escolher(modo === 'teclado' ? 'teclado' : 'livre')
              }}
              style={estilos.cor}
            >
              <View style={[estilos.anel, { borderColor: on ? t.texto : 'transparent' }]}>
                <View style={[estilos.retangulo, { backgroundColor: cores[c] }]} />
              </View>
            </Pressable>
          )
        })}
        <View style={{ flex: 1 }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Limpar o quadro"
          accessibilityState={{ disabled: quadroVazio(quadro) }}
          disabled={quadroVazio(quadro)}
          onPress={() => mudar(limpar)}
          style={[estilos.lixo, { opacity: quadroVazio(quadro) ? 0.4 : 1 }]}
        >
          <Icone nome="lixo" cor={t.fraco} tamanho={19} />
        </Pressable>
      </View>
      <View style={[estilos.linhaFina, { backgroundColor: t.borda }]} />

      {modo === 'mao' ? (
        <AMao
          quadro={quadro}
          mudar={mudar}
          apagando={ferramenta === 'borracha'}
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
          apagando={ferramenta === 'borracha'}
          cor={cor}
          cores={cores}
        />
      )}
    </View>
  )
}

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
        setVivo([...p])
      },
      onPanResponderRelease: () => fechar(),
      onPanResponderTerminate: () => fechar()
    })
  ).current

  function fechar(): void {
    const p = traco.current
    traco.current = []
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
        <Defs>
          <Pattern id="pontos" width={22} height={22} patternUnits="userSpaceOnUse">
            <Circle cx={11} cy={11} r={1} fill={pontos} />
          </Pattern>
        </Defs>
        <Rect x={0} y={0} width="100%" height="100%" fill="url(#pontos)" />
        {quadro.tracos.map((tr, k) => (
          <Path
            key={k}
            d={caminhoDoTraco(tr.pontos)}
            stroke={cores[tr.cor]}
            strokeWidth={2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ))}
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
  // o cursor, e o texto de quando ele foi lido (texto mudou sem cursor novo: vai no fim)
  const [selecao, setSelecao] = useState({ start: 0, end: 0, texto: '' })
  // a seleção só é imposta logo depois de inserir um operador: controlada o
  // tempo todo, o cursor pula no Android
  const [forcada, setForcada] = useState<{ start: number; end: number } | undefined>()
  const campo = useRef<React.ComponentRef<typeof TextInput>>(null)
  const rolagem = useRef<React.ComponentRef<typeof ScrollView>>(null)
  const ao = fazerConta(texto)

  const guardar = (): void => {
    if (!texto.trim()) return
    mudar((q) => comLinha(q, { texto: texto.trim(), cor }))
    setTexto('')
    setSelecao({ start: 0, end: 0, texto: '' })
    setForcada(undefined)
    setTimeout(() => rolagem.current?.scrollToEnd({ animated: true }), 50)
  }
  const inserir = (op: string): void => {
    const { start, end } =
      selecao.texto === texto ? selecao : { start: texto.length, end: texto.length }
    const novo = texto.slice(0, start) + op + texto.slice(end)
    const pos = start + op.length
    setTexto(novo)
    setSelecao({ start: pos, end: pos, texto: novo })
    setForcada({ start: pos, end: pos })
    campo.current?.focus()
  }

  return (
    <View style={estilos.teclado}>
      <ScrollView
        ref={rolagem}
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => rolagem.current?.scrollToEnd({ animated: false })}
      >
        {quadro.linhas.map((l, k) => {
          const r = fazerConta(l.texto)
          return (
            <Pressable
              key={k}
              accessibilityRole={apagando ? 'button' : undefined}
              accessibilityLabel={apagando ? `Apagar a linha ${l.texto}` : undefined}
              disabled={!apagando}
              onPress={() => mudar((q) => semLinha(q, k))}
              style={[
                estilos.linha,
                {
                  borderBottomColor: t.borda,
                  backgroundColor: apagando ? t.vermelhoFundo : 'transparent'
                }
              ]}
            >
              <Text style={[estilos.conta, { color: cores[l.cor] }]}>{l.texto}</Text>
              {r.ok ? (
                <>
                  <Text style={[estilos.igual, { color: t.fraco }]}>=</Text>
                  <Text style={[estilos.resultado, { color: t.destaque }]}>{r.texto}</Text>
                </>
              ) : null}
            </Pressable>
          )
        })}
        {apagando ? null : (
          <View style={[estilos.linha, { borderBottomColor: t.bordaForte }]}>
            <TextInput
              ref={campo}
              accessibilityLabel="Digite a conta"
              value={texto}
              onChangeText={setTexto}
              selection={forcada}
              onSelectionChange={(e) => {
                setSelecao({ ...e.nativeEvent.selection, texto })
                setForcada(undefined)
              }}
              onSubmitEditing={guardar}
              submitBehavior="submit"
              returnKeyType="next"
              autoCorrect={false}
              autoCapitalize="none"
              spellCheck={false}
              placeholder="2000 × 1,1^2"
              placeholderTextColor={t.fraco}
              style={[
                estilos.conta,
                estilos.campo,
                { color: cores[cor] },
                Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null
              ]}
            />
            {ao.ok ? (
              <>
                <Text style={[estilos.igual, { color: t.fraco }]}>=</Text>
                <Text style={[estilos.resultado, { color: t.destaque }]}>{ao.texto}</Text>
              </>
            ) : null}
          </View>
        )}
      </ScrollView>
      {apagando ? (
        <Text style={[estilos.dicaTeclado, { color: t.fraco }]}>
          borracha: toque numa linha para apagar
        </Text>
      ) : (
        <View style={estilos.operadores}>
          {OPERADORES.map((op) => (
            <Pressable
              key={op}
              accessibilityRole="button"
              accessibilityLabel={`Inserir ${op}`}
              onPress={() => inserir(op)}
              style={estilos.operador}
            >
              <Text style={[estilos.textoDoOperador, { color: t.medio }]}>{op}</Text>
            </Pressable>
          ))}
        </View>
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
  alca: { alignSelf: 'center', width: 40, height: 5, marginTop: 8, borderRadius: 3 },
  ferramentas: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 44,
    paddingHorizontal: 10,
    marginTop: 2
  },
  ferramenta: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center'
  },
  separador: { width: 1, height: 20, marginHorizontal: 6 },
  cor: { width: 32, height: 38, alignItems: 'center', justifyContent: 'center' },
  anel: { padding: 3, borderWidth: 1, borderRadius: 3 },
  retangulo: { width: 22, height: 12, borderRadius: 2 },
  lixo: { width: 34, height: 38, alignItems: 'center', justifyContent: 'center' },
  linhaFina: { height: 1, marginHorizontal: 12 },
  papel: {
    flex: 1,
    marginTop: 8,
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
  teclado: { flex: 1, marginTop: 6, marginHorizontal: 12, marginBottom: 8 },
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 40,
    borderBottomWidth: 1,
    paddingHorizontal: 4
  },
  conta: { ...MONO, flex: 1, fontSize: 16 },
  campo: { paddingVertical: 8, paddingHorizontal: 0, margin: 0 },
  igual: { ...MONO, fontSize: 12 },
  resultado: { ...MONO, minWidth: 78, textAlign: 'right', fontSize: 16 },
  dicaTeclado: { ...MONO, fontSize: 11, letterSpacing: 0.5, textAlign: 'center', paddingTop: 6 },
  operadores: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 4 },
  operador: { minWidth: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  textoDoOperador: { ...MONO, fontSize: 15 }
})
