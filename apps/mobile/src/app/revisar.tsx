import {
  falaDoCartao,
  filaDeCartoes,
  ladoDoCartao,
  trechosParaTela,
  type CartaoDoBanco,
  type Lado
} from '@estudaai/core/cartoesDoBanco'
import type { PacoteDeEdital } from '@estudaai/core/edital'
import { formatarIntervalo, previsoes, type Nota } from '@estudaai/core/flashcards'
import { agendaNova } from '@estudaai/core/flashcards'
import { LinearGradient } from 'expo-linear-gradient'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Chave } from '../componentes/Formulario'
import { Fundo } from '../componentes/Fundo'
import { PilulaDaFila } from '../componentes/AvisoDaFila'
import { Icone } from '../componentes/Icone'
import { Botao } from '../componentes/Painel'
import { Numero, Rotulo, Texto } from '../componentes/Texto'
import { LIMITES_DO_TEMPO, useCartoes, type Tempos } from '../dados/Cartoes'
import { useSessao } from '../dados/Sessao'
import { prefixoDoGrupo } from '@estudaai/core/turmas'
import { useLeitor } from '../dados/voz'
import { useTema } from '../tema/TemaProvider'
import { FONTES, RAIO } from '../tema/tokens'

const NOTAS: { nota: Nota; nome: string; cor: 'vermelho' | 'ambar' | 'destaque' | 'verde' }[] = [
  { nota: 1, nome: 'Errei', cor: 'vermelho' },
  { nota: 2, nome: 'Difícil', cor: 'ambar' },
  { nota: 3, nome: 'Bom', cor: 'destaque' },
  { nota: 4, nome: 'Fácil', cor: 'verde' }
]
const ATALHOS = [5, 10, 15, 30, 60]

/** espera do modo fone: depois de ler, conta o tempo e vira (ou passa) */
interface Espera {
  acao: 'virar' | 'proximo'
  /** quanto já passou; o total vem do ajuste, então mudar o tempo vale na hora */
  passouMs: number
}

/** Revisão dos cartões de hoje (ou de uma matéria, ou de um cartão da busca).
 *  No fone, a voz lê a pergunta, espera o tempo escolhido, vira, lê a
 *  resposta, espera e passa. Avaliar é opcional no fone. */
export default function Revisar(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const params = useLocalSearchParams<{
    materia?: string
    grupo?: string
    cartao?: string
    ouvir?: string
  }>()
  const { objetivo } = useSessao()
  const { cartoes, estados, avaliar, tempos } = useCartoes()
  const leitor = useLeitor()
  const [fila, setFila] = useState<CartaoDoBanco[] | null>(null)
  const [i, setI] = useState(0)
  const [lado, setLado] = useState<Lado>('frente')
  const [ouvindo, setOuvindo] = useState(params.ouvir === '1')
  const [pausado, setPausado] = useState(false)
  const [contando, setEspera] = useState<Espera | null>(null)
  const [ajuste, setAjuste] = useState(false)
  const [avaliados, setAvaliados] = useState(0)

  // a fila é montada uma vez, ao abrir (avaliar não reorganiza a sessão)
  useEffect(() => {
    if (fila || !cartoes) return
    const e = objetivo?.edital as PacoteDeEdital | undefined
    const edital = e?.materias?.length ? e : null
    if (params.cartao) {
      setFila(cartoes.filter((c) => c.id === params.cartao))
      return
    }
    const f = filaDeCartoes(
      cartoes,
      estados,
      edital,
      new Date(),
      params.grupo
        ? (c) => c.id.startsWith(prefixoDoGrupo(params.grupo!))
        : params.materia
          ? (c) => c.materia === params.materia
          : null
    )
    setFila([...f.revisar, ...f.novos])
  }, [cartoes, estados, fila, objetivo, params.cartao, params.grupo, params.materia])

  const c = fila?.[i]
  const fim = !!fila && i >= fila.length

  const sair = (): void => {
    leitor.parar()
    if (router.canGoBack()) router.back()
    else router.replace('/cartoes')
  }

  const proximo = (): void => {
    setEspera(null)
    setLado('frente')
    setI((k) => k + 1)
  }

  // cada lado novo: lê (no fone) e, ao terminar, começa a contar
  useEffect(() => {
    setEspera(null)
    if (!c || !ouvindo) {
      leitor.parar()
      return
    }
    setPausado(false)
    // ao terminar, a espera começa; com o virar sozinho desligado ela fica parada
    leitor.falar([falaDoCartao(c, lado)], 0, () => {
      setEspera({ acao: lado === 'frente' ? 'virar' : 'proximo', passouMs: 0 })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c?.id, i, lado, ouvindo])

  // desligou o virar sozinho: a espera some
  const espera = contando && tempos.auto ? contando : null
  const totalMs = espera ? (espera.acao === 'virar' ? tempos.virar : tempos.proximo) * 1000 : 0
  const restanteMs = espera ? totalMs - espera.passouMs : 0

  // o relógio da espera
  const ultimo = useRef(Date.now())
  useEffect(() => {
    if (!espera || pausado) return
    ultimo.current = Date.now()
    const id = setInterval(() => {
      const agora = Date.now()
      const passou = agora - ultimo.current
      ultimo.current = agora
      setEspera((e) => (e ? { ...e, passouMs: e.passouMs + passou } : e))
    }, 200)
    return () => clearInterval(id)
  }, [espera === null, pausado]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!espera || restanteMs > 0) return
    if (espera.acao === 'virar') setLado('verso')
    else proximo()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [espera, restanteMs])

  const alternarFone = (): void => {
    setOuvindo((o) => !o)
    setPausado(false)
  }

  const alternarPausa = (): void => {
    if (pausado) {
      setPausado(false)
      if (!espera) leitor.continuar()
    } else {
      setPausado(true)
      if (leitor.falando) leitor.parar()
    }
  }

  /** pula a etapa: lendo → já conta como lido; esperando → faz agora */
  const pularEtapa = (): void => {
    if (espera) {
      setEspera({ ...espera, passouMs: totalMs })
      return
    }
    leitor.parar()
    if (lado === 'frente') setLado('verso')
    else proximo()
  }

  const virar = (): void => setLado((l) => (l === 'frente' ? 'verso' : l))

  const dar = (nota: Nota): void => {
    if (!c) return
    void avaliar(c, nota)
    setAvaliados((n) => n + 1)
    // errou: volta no fim desta sessão, como no Anki
    if (nota === 1 && fila && !params.cartao) setFila([...fila, c])
    proximo()
  }

  const tempoEscrito = tempos.auto ? `${tempos.virar} s` : 'manual'
  const segundos = espera ? Math.max(1, Math.ceil(restanteMs / 1000)) : 0

  return (
    <View style={[estilos.raiz, { backgroundColor: t.fundo }]}>
      <StatusBar style={t.barraDeStatus} />
      <Fundo />
      <SafeAreaView style={estilos.raiz}>
        <View style={estilos.coluna}>
          <View style={estilos.topo}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sair"
              onPress={sair}
              style={[estilos.toque, { marginLeft: -10 }]}
            >
              <Icone nome="fechar" cor={t.texto} />
            </Pressable>
            <Text numberOfLines={1} style={[estilos.titulo, { color: t.medio }]}>
              {fila && !fim ? `${i + 1}/${fila.length} · ` : ''}
              {params.materia ?? 'Cartões'}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ouvir no fone"
              accessibilityState={{ selected: ouvindo }}
              onPress={alternarFone}
              style={[
                estilos.redondo,
                ouvindo
                  ? {
                      borderWidth: 1.5,
                      borderColor: t.bordaForte,
                      backgroundColor: t.destaqueFundo
                    }
                  : { borderColor: t.borda, backgroundColor: t.painel }
              ]}
            >
              <Icone nome="fone" cor={ouvindo ? t.destaque : t.texto} tamanho={20} />
            </Pressable>
          </View>
          <View style={[estilos.trilho, { backgroundColor: t.trilho }]}>
            <LinearGradient
              colors={t.acao}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[
                estilos.trilho,
                { width: `${fila?.length ? (Math.min(i, fila.length) / fila.length) * 100 : 0}%` }
              ]}
            />
          </View>
          <PilulaDaFila />
        </View>

        {!fila ? (
          <ActivityIndicator color={t.destaque} style={{ marginTop: 40 }} />
        ) : fim || !c ? (
          <View style={[estilos.coluna, estilos.pronto]}>
            <Rotulo style={{ fontSize: 15 }}>{fila.length ? 'Pronto' : 'Nada para agora'}</Rotulo>
            <Texto style={{ fontSize: 18, lineHeight: 26 }}>
              {fila.length
                ? `${avaliados} ${avaliados === 1 ? 'cartão avaliado' : 'cartões avaliados'}. Os próximos voltam no dia certo.`
                : 'Esses cartões estão em dia. Volte amanhã.'}
            </Texto>
            <Botao titulo="Voltar" aoTocar={sair} />
          </View>
        ) : (
          <>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={[estilos.coluna, estilos.corpo]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={lado === 'frente' ? 'Virar o cartão' : 'Resposta'}
                onPress={virar}
                style={[
                  estilos.cartao,
                  {
                    borderColor: ouvindo && leitor.falando ? t.destaque : t.bordaForte,
                    borderWidth: ouvindo && leitor.falando ? 2 : 1,
                    backgroundColor: t.folha
                  }
                ]}
              >
                <View style={estilos.cabecalhoDoCartao}>
                  <Rotulo style={{ fontSize: 13 }}>
                    {lado === 'frente' ? 'Pergunta' : 'Resposta'}
                  </Rotulo>
                  <Numero tom="fraco" style={{ fontSize: 11, flexShrink: 1 }} numberOfLines={1}>
                    {c.materia}
                  </Numero>
                </View>
                <View style={estilos.meio}>
                  {lado === 'verso' && c.tipo !== 'lacuna' ? (
                    <Texto tom="fraco" style={{ fontSize: 15, lineHeight: 21 }}>
                      {trechosParaTela(ladoDoCartao(c, 'frente'))
                        .map((x) => x.texto)
                        .join('')}
                    </Texto>
                  ) : null}
                  <TextoDoCartao c={c} lado={lado} />
                </View>
                {lado === 'frente' && espera?.acao === 'virar' ? (
                  <View style={{ gap: 8 }}>
                    <View style={estilos.contagem}>
                      <Texto tom="medio" style={{ fontSize: 14 }}>
                        {pausado ? 'Pausado' : 'Pense na resposta…'}
                      </Texto>
                      <Numero tom="destaque">vira em {segundos} s</Numero>
                    </View>
                    <View style={[estilos.barrinha, { backgroundColor: t.trilho }]}>
                      <View
                        style={[
                          estilos.barrinha,
                          {
                            backgroundColor: t.destaque,
                            width: `${Math.min(100, (espera.passouMs / totalMs) * 100)}%`
                          }
                        ]}
                      />
                    </View>
                  </View>
                ) : lado === 'frente' ? (
                  <Rotulo tom="fraco" style={{ fontSize: 13, alignSelf: 'center' }}>
                    Toque para virar
                  </Rotulo>
                ) : (
                  <View />
                )}
              </Pressable>
            </ScrollView>

            <View style={[estilos.coluna, { gap: 10, paddingBottom: 16 }]}>
              {lado === 'verso' ? (
                <>
                  <View style={estilos.notas}>
                    {NOTAS.map((n) => {
                      const prazo = formatarIntervalo(
                        previsoes((estados.get(c.id) ?? { agenda: agendaNova() }).agenda)[n.nota]
                      )
                      return (
                        <Pressable
                          key={n.nota}
                          accessibilityRole="button"
                          accessibilityLabel={`${n.nome}: volta em ${prazo}`}
                          onPress={() => dar(n.nota)}
                          style={[estilos.nota, { borderColor: t[n.cor] }]}
                        >
                          <Rotulo style={{ color: t[n.cor], fontSize: 15 }}>{n.nome}</Rotulo>
                          <Numero tom="fraco" style={{ fontSize: 11 }}>
                            {prazo}
                          </Numero>
                        </Pressable>
                      )
                    })}
                  </View>
                  {ouvindo && tempos.auto ? (
                    <Texto tom="fraco" style={{ fontSize: 13, textAlign: 'center' }}>
                      Avaliar é opcional no fone: sem nota, segue sozinho
                    </Texto>
                  ) : null}
                </>
              ) : !ouvindo ? (
                <Botao titulo="Mostrar resposta" aoTocar={virar} />
              ) : null}

              {ouvindo ? (
                <View
                  style={[estilos.player, { borderColor: t.bordaForte, backgroundColor: t.folha }]}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={pausado ? 'Continuar' : 'Pausar'}
                    onPress={alternarPausa}
                    style={estilos.play}
                  >
                    <LinearGradient colors={t.acao} style={StyleSheet.absoluteFill} />
                    <View style={estilos.sobre}>
                      <Icone nome={pausado ? 'tocar' : 'pausar'} cor={t.acaoTexto} tamanho={20} />
                    </View>
                  </Pressable>
                  <Texto numberOfLines={1} style={{ flex: 1, fontSize: 14, lineHeight: 18 }}>
                    {rotuloDoPlayer(pausado, leitor.falando, lado, espera, segundos)}
                  </Texto>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Pular para a próxima etapa"
                    onPress={pularEtapa}
                    style={estilos.pular}
                  >
                    <Icone nome="pular" cor={t.texto} tamanho={20} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Tempo para virar: ${tempoEscrito}`}
                    onPress={() => setAjuste(true)}
                    style={[estilos.tempo, { borderColor: t.borda }]}
                  >
                    <Icone nome="relogio" cor={t.medio} tamanho={14} />
                    <Numero tom="medio" style={{ fontSize: 12 }}>
                      {tempoEscrito}
                    </Numero>
                  </Pressable>
                </View>
              ) : null}
            </View>
          </>
        )}
      </SafeAreaView>

      <AjusteDoTempo visivel={ajuste} fechar={() => setAjuste(false)} />
    </View>
  )
}

function rotuloDoPlayer(
  pausado: boolean,
  falando: boolean,
  lado: Lado,
  espera: Espera | null,
  segundos: number
): string {
  const parte = lado === 'frente' ? 'pergunta' : 'resposta'
  if (pausado) return `Pausado · ${parte}`
  if (falando) return `Lendo · ${parte}`
  if (espera?.acao === 'virar') return `Vira em ${segundos} s · pense na resposta`
  if (espera?.acao === 'proximo') return `Próximo cartão em ${segundos} s`
  return lado === 'frente' ? 'Toque no cartão para virar' : 'Avalie para seguir'
}

/** o texto do cartão com negrito, itálico e a resposta da lacuna marcada */
function TextoDoCartao({ c, lado }: { c: CartaoDoBanco; lado: Lado }): React.JSX.Element {
  const { t } = useTema()
  const texto = ladoDoCartao(c, lado)
  const curto = lado === 'frente' && texto.length < 110
  return (
    <Text
      style={{
        fontFamily: curto ? FONTES.titulo : FONTES.texto,
        fontSize: curto ? 28 : 19,
        lineHeight: curto ? 33 : 28,
        color: t.texto
      }}
    >
      {trechosParaTela(texto).map((p, k) => (
        <Text
          key={k}
          style={[
            p.negrito && { fontFamily: FONTES.textoMedio, color: t.destaque },
            p.italico && { fontStyle: 'italic' },
            p.marcado && { color: t.destaque, backgroundColor: t.destaqueFundo }
          ]}
        >
          {p.texto}
        </Text>
      ))}
    </Text>
  )
}

/** Virar sozinho: liga/desliga e os dois tempos, livres de 1 em 1 s */
function AjusteDoTempo({
  visivel,
  fechar
}: {
  visivel: boolean
  fechar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  const { tempos, mudarTempos } = useCartoes()
  return (
    <Modal visible={visivel} transparent animationType="fade" onRequestClose={fechar}>
      <View style={estilos.veu}>
        <Pressable accessibilityLabel="Fechar" style={{ flex: 1 }} onPress={fechar} />
        <View style={[estilos.folha, { backgroundColor: t.folha, borderColor: t.borda }]}>
          <View style={[estilos.alca, { backgroundColor: t.trilho }]} />
          <View style={estilos.linhaDaChave}>
            <Rotulo style={{ fontSize: 15 }}>Virar sozinho</Rotulo>
            <Chave
              ligada={tempos.auto}
              aoMudar={(auto) => mudarTempos({ auto })}
              rotulo="Virar sozinho"
            />
          </View>
          <View
            style={{ gap: 16, opacity: tempos.auto ? 1 : 0.4 }}
            pointerEvents={tempos.auto ? 'auto' : 'none'}
          >
            <Segundos
              rotulo="Virar depois de ler a pergunta"
              valor={tempos.virar}
              mudar={(virar) => mudarTempos({ virar })}
            />
            <Segundos
              rotulo="Próximo cartão depois da resposta"
              valor={tempos.proximo}
              mudar={(proximo) => mudarTempos({ proximo })}
            />
          </View>
          <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 19 }}>
            O tempo conta depois que a voz termina de ler. Ouvindo sem avaliar, o cartão volta no
            prazo de sempre; tocou Errei ou Bom, vale a nota.
          </Texto>
          <Botao titulo="Pronto" aoTocar={fechar} />
        </View>
      </View>
    </Modal>
  )
}

function Segundos({
  rotulo,
  valor,
  mudar
}: {
  rotulo: string
  valor: number
  mudar: (n: Tempos['virar']) => void
}): React.JSX.Element {
  const { t } = useTema()
  const [texto, setTexto] = useState(String(valor))
  useEffect(() => setTexto(String(valor)), [valor])
  const confirmar = (): void => {
    const n = Number(texto.replace(/\D/g, ''))
    if (n) mudar(n)
    else setTexto(String(valor))
  }
  return (
    <View style={{ gap: 10 }}>
      <Texto tom="medio" style={{ fontSize: 15 }}>
        {rotulo}
      </Texto>
      <View style={estilos.passo}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${rotulo}: menos um segundo`}
          disabled={valor <= LIMITES_DO_TEMPO.min}
          onPress={() => mudar(valor - 1)}
          style={[estilos.maisMenos, { borderColor: t.borda, backgroundColor: t.painel }]}
        >
          <Texto style={{ fontSize: 24, lineHeight: 28 }}>−</Texto>
        </Pressable>
        <View
          style={[estilos.valor, { borderColor: t.bordaForte, backgroundColor: t.destaqueFundo }]}
        >
          <TextInput
            value={texto}
            onChangeText={(novo) => {
              setTexto(novo)
              // vale na hora (sem depender de Enter): quem toca Pronto já leva o novo tempo
              const n = Number(novo.replace(/\D/g, ''))
              if (n) mudar(n)
            }}
            onBlur={confirmar}
            onSubmitEditing={confirmar}
            keyboardType="number-pad"
            // tocou: o número todo fica marcado e o que digitar substitui
            selectTextOnFocus
            maxLength={3}
            accessibilityLabel={`${rotulo}, em segundos`}
            selectionColor={t.destaque}
            style={[
              estilos.entradaDoValor,
              { color: t.destaque },
              Platform.OS === 'web' && SEM_CONTORNO
            ]}
          />
          <Numero tom="destaque" style={{ fontSize: 16 }}>
            s
          </Numero>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${rotulo}: mais um segundo`}
          disabled={valor >= LIMITES_DO_TEMPO.max}
          onPress={() => mudar(valor + 1)}
          style={[estilos.maisMenos, { borderColor: t.borda, backgroundColor: t.painel }]}
        >
          <Texto style={{ fontSize: 24, lineHeight: 28 }}>+</Texto>
        </Pressable>
      </View>
      <View style={estilos.atalhos}>
        {ATALHOS.map((n) => (
          <Pressable
            key={n}
            accessibilityRole="button"
            accessibilityState={{ selected: n === valor }}
            accessibilityLabel={`${n} segundos`}
            onPress={() => mudar(n)}
            style={[
              estilos.atalho,
              {
                borderColor: n === valor ? t.bordaForte : t.borda,
                borderWidth: n === valor ? 1.5 : 1
              }
            ]}
          >
            <Numero tom={n === valor ? 'destaque' : 'medio'} style={{ fontSize: 13 }}>
              {n} s
            </Numero>
          </Pressable>
        ))}
      </View>
    </View>
  )
}

const SEM_CONTORNO = { outlineStyle: 'none' } as object

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  coluna: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 18 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, marginTop: 12 },
  toque: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  titulo: { flex: 1, fontFamily: FONTES.titulo, fontSize: 15, letterSpacing: 1 },
  redondo: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  trilho: { height: 3, borderRadius: 2, marginTop: 10 },
  corpo: { paddingTop: 18, paddingBottom: 18, flexGrow: 1 },
  cartao: {
    flexGrow: 1,
    minHeight: 320,
    borderRadius: 26,
    padding: 22,
    gap: 18,
    justifyContent: 'space-between'
  },
  cabecalhoDoCartao: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12
  },
  meio: { flex: 1, justifyContent: 'center', gap: 14 },
  contagem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  barrinha: { height: 4, borderRadius: 2 },
  pronto: { flex: 1, justifyContent: 'center', gap: 16 },
  notas: { flexDirection: 'row', gap: 8 },
  nota: {
    flex: 1,
    height: 58,
    borderRadius: RAIO.medio,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2
  },
  player: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12
  },
  play: {
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center'
  },
  // na web, o gradiente (absoluto) cobre o ícone se o ícone não tiver posição
  sobre: { position: 'relative', zIndex: 1 },
  pular: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  tempo: {
    minWidth: 64,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 6
  },
  veu: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  folha: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingTop: 10,
    paddingHorizontal: 18,
    paddingBottom: 30,
    gap: 16,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center'
  },
  alca: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3 },
  linhaDaChave: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  passo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  maisMenos: {
    width: 52,
    height: 52,
    borderRadius: RAIO.medio,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  valor: {
    flex: 1,
    height: 52,
    borderRadius: RAIO.medio,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4
  },
  entradaDoValor: {
    minWidth: 48,
    fontFamily: FONTES.numero,
    fontSize: 22,
    textAlign: 'right',
    padding: 0
  },
  atalhos: { flexDirection: 'row', gap: 6 },
  atalho: { flex: 1, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }
})
