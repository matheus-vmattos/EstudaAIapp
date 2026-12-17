import { falasDaQuestao, falasDaResolucao } from '@estudaai/core/falar'
import { Redirect, useRouter, type Href } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { LinearGradient } from 'expo-linear-gradient'
import { useEffect, useRef, useState } from 'react'
import { AppState, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { FolhaDeDenuncia, SeloDaQuestao } from '../componentes/Denuncia'
import { Fundo } from '../componentes/Fundo'
import { PilulaDaFila } from '../componentes/AvisoDaFila'
import { Icone } from '../componentes/Icone'
import { Botao } from '../componentes/Painel'
import { QuadroDeContas, useQuadros } from '../componentes/QuadroDeContas'
import { useTecladoDoCelular } from '../componentes/tecladoDoCelular'
import { Numero, Rotulo, Texto } from '../componentes/Texto'
import { useEstudo } from '../dados/Estudo'
import { useLeitor } from '../dados/voz'
import { useTema } from '../tema/TemaProvider'
import { FONTES, RAIO } from '../tema/tokens'

const relogio = (ms: number): string => {
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0')
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

const velocidadeEscrita = (v: number): string => `${String(v).replace('.', ',')}×`

/** Questão, uma por tela, com o fone: a voz lê o enunciado e cada
 *  alternativa, destacando o que está lendo; depois de conferir, lê a
 *  resolução. Responde tocando, como sempre. */
export default function Estudar(): React.JSX.Element {
  const { sessao } = useEstudo()
  if (!sessao?.questoes.length) return <Redirect href="/" />
  return <Sessao />
}

type Lendo = 'questao' | 'resolucao'

function Sessao(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { sessao, responder, terminar: terminarSessao } = useEstudo()
  const questoes = sessao!.questoes
  const leitor = useLeitor()
  const [i, setI] = useState(0)
  const [marcadas, setMarcadas] = useState<(string | null)[]>(() => questoes.map(() => null))
  const [conferidas, setConferidas] = useState<boolean[]>(() => questoes.map(() => false))
  const [ouvindo, setOuvindo] = useState(sessao!.ouvir)
  const [lendo, setLendo] = useState<Lendo>('questao')
  const [mapa, setMapa] = useState(false)
  const [denunciando, setDenunciando] = useState(false)
  const [denunciadas, setDenunciadas] = useState<string[]>([])
  // quadro de contas: um por questão, só nesta sessão
  const [quadroAberto, setQuadroAberto] = useState(false)
  const quadros = useQuadros()
  const teclado = useTecladoDoCelular()
  // o espaço que a questão e o quadro dividem (encolhe com o teclado aberto)
  const [area, setArea] = useState(0)
  // simulado: nada de gabarito até entregar; o tempo da prova corre para baixo
  const prova = sessao!.prova
  const [entregue, setEntregue] = useState(false)
  const emProva = !!prova && !entregue
  const limite = prova?.minutos ? prova.minutos * 60_000 : null
  const tempos = useRef<number[]>(questoes.map(() => 0))
  // cronômetro da sessão, que pausa. Conta pelo relógio, não pelos tiques:
  // com o celular travado os tiques param, o tempo da prova não
  const [parado, setParado] = useState(false)
  const [acumulado, setAcumulado] = useState(0)
  const [desde, setDesde] = useState(() => Date.now())
  const [agora, setAgora] = useState(() => Date.now())
  const decorrido = parado ? acumulado : acumulado + Math.max(0, agora - desde)
  const pausar = (): void => {
    if (parado) return
    setAcumulado((a) => a + Math.max(0, Date.now() - desde))
    setParado(true)
  }
  const continuar = (): void => {
    if (!parado) return
    setDesde(Date.now())
    setAgora(Date.now())
    setParado(false)
  }
  const inicioDaQuestao = useRef(Date.now())
  const rolagem = useRef<React.ComponentRef<typeof ScrollView>>(null)

  const q = questoes[i]
  const marcada = marcadas[i]
  const conferida = conferidas[i]
  const falasQ = falasDaQuestao(q)
  const falasR = falasDaResolucao(q, marcada)
  const falas = lendo === 'questao' ? falasQ : falasR
  // as últimas falas da questão são as alternativas; o resto, o enunciado
  const primeiraAlternativa = falasQ.length - q.alternativas.length
  const lida = ouvindo && leitor.falando && lendo === 'questao' ? leitor.atual : -1

  // a alternativa que a voz lê fica à vista: com o player aberto, D e E
  // ficavam escondidas embaixo dele
  const visivel = useRef({ topo: 0, altura: 0, grupo: 0, alts: [] as { y: number; h: number }[] })
  useEffect(() => {
    const k = lida - primeiraAlternativa
    const v = visivel.current
    const a = v.alts[k]
    if (k < 0 || !a || !v.altura) return
    const y = v.grupo + a.y
    if (y >= v.topo && y + a.h <= v.topo + v.altura) return
    rolagem.current?.scrollTo({ y: Math.max(0, y + a.h - v.altura + 16), animated: true })
  }, [lida, primeiraAlternativa])

  useEffect(() => {
    if (parado) return
    const id = setInterval(() => setAgora(Date.now()), 1000)
    // voltou do segundo plano: acerta na hora
    const volta = AppState.addEventListener('change', (e) => {
      if (e === 'active') setAgora(Date.now())
    })
    return () => {
      clearInterval(id)
      volta.remove()
    }
  }, [parado])

  // nova questão: volta a ler do começo (se o fone está ligado)
  useEffect(() => {
    const k = i
    inicioDaQuestao.current = Date.now()
    // no simulado, soma o tempo de cada visita à questão
    const comeco = Date.now()
    const somar = (): void => {
      tempos.current[k] += Date.now() - comeco
    }
    setLendo('questao')
    if (ouvindo) leitor.falar(falasDaQuestao(questoes[i]))
    else leitor.parar()
    return somar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i])

  // conferiu: mostra a resolução, que fica embaixo das alternativas
  useEffect(() => {
    if (conferida) setTimeout(() => rolagem.current?.scrollToEnd({ animated: true }), 50)
    else rolagem.current?.scrollTo({ y: 0, animated: false })
  }, [conferida, i])

  const alternarFone = (): void => {
    if (ouvindo) {
      leitor.parar()
      setOuvindo(false)
    } else {
      setOuvindo(true)
      setLendo('questao')
      leitor.falar(falasQ)
    }
  }

  const alternarPausa = (): void => {
    if (leitor.falando) leitor.parar()
    else leitor.continuar()
  }

  const conferir = (): void => {
    if (!marcada || conferida) return
    setConferidas((c) => c.map((x, k) => (k === i ? true : x)))
    void responder(q, marcada, (Date.now() - inicioDaQuestao.current) / 1000)
    if (ouvindo) {
      setLendo('resolucao')
      leitor.falar(falasDaResolucao(q, marcada))
    }
  }

  const entregar = (): void => {
    if (!emProva) return
    tempos.current[i] += Date.now() - inicioDaQuestao.current
    inicioDaQuestao.current = Date.now()
    setEntregue(true)
    pausar()
    setConferidas(questoes.map(() => true))
    // em branco não vai para o banco (não há letra); no placar, conta como erro
    questoes.forEach((x, k) => {
      const m = marcadas[k]
      if (m) void responder(x, m, tempos.current[k] / 1000)
    })
    setMapa(true)
  }

  // acabou o tempo: entrega sozinho
  useEffect(() => {
    if (emProva && limite !== null && decorrido >= limite) entregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decorrido])

  const ouvirResolucao = (): void => {
    setOuvindo(true)
    setLendo('resolucao')
    leitor.falar(falasR)
  }

  const ir = (k: number): void => {
    if (k < 0) return
    if (k >= questoes.length) {
      setMapa(true)
      return
    }
    setMapa(false)
    setI(k)
  }

  const sair = (): void => {
    leitor.parar()
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }

  // terminou com alguma respondida: vai para o Resultado (no lugar desta tela)
  const terminar = (): void => {
    const valeram = marcadas.map((m, k) => (conferidas[k] ? m : null))
    if (!valeram.some(Boolean) && !(prova && entregue)) return sair()
    leitor.parar()
    terminarSessao({
      titulo: sessao!.titulo,
      questoes,
      marcadas: valeram,
      segundos: Math.round(decorrido / 1000),
      brancoConta: !!prova && entregue
    })
    router.replace('/resultado' as Href)
  }

  // no simulado conta o que foi marcado; no treino, o que foi conferido
  const respondidas = prova ? marcadas.filter(Boolean).length : conferidas.filter(Boolean).length
  const certas = questoes.filter((x, k) => marcadas[k] === x.gabarito).length
  const certa = marcada === q.gabarito
  const engano =
    conferida && !certa && marcada ? (q.comentarios?.[marcada] ?? q.enganos?.[marcada]) : undefined

  return (
    <View style={[estilos.raiz, { backgroundColor: t.fundo }]}>
      <StatusBar style={t.barraDeStatus} />
      <Fundo />
      <SafeAreaView ref={teclado.raiz} style={estilos.raiz}>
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
              {i + 1}/{questoes.length} · {sessao!.titulo}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Quadro de contas"
              accessibilityState={{ selected: quadroAberto }}
              onPress={() => setQuadroAberto((a) => !a)}
              style={[
                estilos.redondo,
                quadroAberto
                  ? {
                      borderWidth: 1.5,
                      borderColor: t.bordaForte,
                      backgroundColor: t.destaqueFundo
                    }
                  : { borderColor: t.borda, backgroundColor: t.painel }
              ]}
            >
              <Icone nome="quadro" cor={quadroAberto ? t.destaque : t.texto} tamanho={20} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ouvir a questão"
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
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={parado ? 'Continuar o cronômetro' : 'Pausar o cronômetro'}
              onPress={parado ? continuar : pausar}
              style={estilos.cronometro}
            >
              <Numero tom={parado ? 'fraco' : 'destaque'} brilha={!parado} style={{ fontSize: 15 }}>
                {limite !== null && !entregue
                  ? relogio(Math.max(0, limite - decorrido))
                  : relogio(limite !== null ? Math.min(decorrido, limite) : decorrido)}
              </Numero>
            </Pressable>
          </View>
          <View style={[estilos.trilho, { backgroundColor: t.trilho }]}>
            <LinearGradient
              colors={t.acao}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[estilos.trilho, { width: `${((i + 1) / questoes.length) * 100}%` }]}
            />
          </View>
          <PilulaDaFila />
          <SeloDaQuestao
            q={q}
            denunciada={denunciadas.includes(q.id)}
            aoDenunciar={() => setDenunciando(true)}
          />
        </View>

        <View
          style={{ flex: 1 }}
          onLayout={(e) => setArea(Math.round(e.nativeEvent.layout.height))}
        >
          <ScrollView
            ref={rolagem}
            style={{ flex: 1 }}
            contentContainerStyle={[estilos.coluna, estilos.corpo]}
            scrollEventThrottle={100}
            onScroll={(e) => {
              visivel.current.topo = e.nativeEvent.contentOffset.y
            }}
            onLayout={(e) => {
              visivel.current.altura = e.nativeEvent.layout.height
            }}
          >
            <View
              style={[
                estilos.enunciado,
                lida >= 0 && lida < primeiraAlternativa
                  ? { backgroundColor: t.destaqueFundo, borderColor: t.destaque }
                  : { borderColor: 'transparent' }
              ]}
            >
              <Texto style={{ fontSize: 18, lineHeight: 28 }}>{q.enunciado}</Texto>
            </View>

            <View
              accessibilityRole="radiogroup"
              style={{ gap: 12 }}
              onLayout={(e) => {
                visivel.current.grupo = e.nativeEvent.layout.y
              }}
            >
              {q.alternativas.map((a, k) => {
                const minha = marcada === a.letra
                const gabarito = conferida && a.letra === q.gabarito
                const errada = conferida && minha && !gabarito
                const sendoLida = lida === primeiraAlternativa + k
                const borda = gabarito
                  ? t.verde
                  : errada
                    ? t.vermelho
                    : minha
                      ? t.bordaForte
                      : sendoLida
                        ? t.destaque
                        : t.borda
                const fundo = gabarito
                  ? t.verdeFundo
                  : errada
                    ? t.vermelhoFundo
                    : minha || sendoLida
                      ? t.destaqueFundo
                      : t.painel
                return (
                  <Pressable
                    key={a.letra}
                    onLayout={(e) => {
                      const { y, height } = e.nativeEvent.layout
                      visivel.current.alts[k] = { y, h: height }
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: minha, disabled: conferida }}
                    aria-checked={minha}
                    accessibilityLabel={`Alternativa ${a.letra}: ${a.texto}`}
                    disabled={conferida}
                    onPress={() => setMarcadas((m) => m.map((x, j) => (j === i ? a.letra : x)))}
                    style={[
                      estilos.alternativa,
                      {
                        borderColor: borda,
                        borderWidth: gabarito || errada || minha || sendoLida ? 1.5 : 1,
                        backgroundColor: fundo
                      }
                    ]}
                  >
                    <View
                      style={[
                        estilos.letra,
                        {
                          backgroundColor: gabarito
                            ? t.verde
                            : errada
                              ? t.vermelho
                              : minha
                                ? t.destaque
                                : t.trilho
                        }
                      ]}
                    >
                      <Numero
                        style={{
                          fontSize: 14,
                          color: gabarito || errada ? '#FFFFFF' : minha ? t.acaoTexto : t.medio
                        }}
                      >
                        {a.letra}
                      </Numero>
                    </View>
                    <Texto style={{ flex: 1, fontSize: 17, lineHeight: 24 }}>{a.texto}</Texto>
                  </Pressable>
                )
              })}
            </View>

            {conferida ? (
              <View
                style={[
                  estilos.retorno,
                  {
                    backgroundColor: certa ? t.verdeFundo : t.vermelhoFundo,
                    borderColor: certa ? t.verde : t.vermelho
                  }
                ]}
              >
                <Texto style={{ fontSize: 15, lineHeight: 22 }}>
                  <Text
                    style={{
                      fontFamily: FONTES.titulo,
                      letterSpacing: 1.5,
                      color: certa ? t.verde : t.vermelho
                    }}
                  >
                    {certa ? 'CERTO. ' : `RESPOSTA: ${q.gabarito}. `}
                  </Text>
                  {q.resolucao}
                </Texto>
                {engano ? (
                  <Texto tom="medio" style={{ fontSize: 15, lineHeight: 22 }}>
                    Você marcou {marcada}: {engano}
                  </Texto>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  onPress={ouvirResolucao}
                  style={estilos.ouvirResolucao}
                >
                  <Icone nome="tocar" cor={t.destaque} tamanho={16} />
                  <Texto tom="destaque" style={{ fontSize: 14 }}>
                    Ouvir a resolução
                  </Texto>
                </Pressable>
              </View>
            ) : null}
          </ScrollView>

          {ouvindo ? (
            <View style={[estilos.coluna, { paddingBottom: 10 }]}>
              <View
                style={[estilos.player, { borderColor: t.bordaForte, backgroundColor: t.folha }]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={leitor.falando ? 'Pausar a leitura' : 'Continuar a leitura'}
                  onPress={alternarPausa}
                  style={estilos.play}
                >
                  <LinearGradient colors={t.acao} style={StyleSheet.absoluteFill} />
                  <View style={estilos.sobre}>
                    <Icone
                      nome={leitor.falando ? 'pausar' : 'tocar'}
                      cor={t.acaoTexto}
                      tamanho={20}
                    />
                  </View>
                </Pressable>
                <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                  <Texto numberOfLines={1} style={{ fontSize: 14, lineHeight: 18 }}>
                    {leitor.falando ? 'Lendo · ' : 'Pausado · '}
                    {rotuloDaFala(lendo, leitor.atual, primeiraAlternativa, q.alternativas)}
                  </Texto>
                  <View style={estilos.pontos}>
                    {falas.map((_, k) => (
                      <View
                        key={k}
                        style={[
                          estilos.ponto,
                          { backgroundColor: k <= leitor.atual ? t.destaque : t.trilho }
                        ]}
                      />
                    ))}
                  </View>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Pular para a próxima parte"
                  onPress={leitor.pular}
                  style={estilos.pular}
                >
                  <Icone nome="pular" cor={t.texto} tamanho={20} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Velocidade da voz: ${velocidadeEscrita(leitor.velocidade)}`}
                  onPress={leitor.trocarVelocidade}
                  style={[estilos.velocidade, { borderColor: t.borda }]}
                >
                  <Numero tom="medio">{velocidadeEscrita(leitor.velocidade)}</Numero>
                </Pressable>
              </View>
            </View>
          ) : null}

          {quadroAberto ? <QuadroDeContas id={q.id} estado={quadros} area={area} /> : null}
        </View>

        <View style={[estilos.barra, { backgroundColor: t.barra, borderTopColor: t.borda }]}>
          <View style={[estilos.coluna, estilos.botoes]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Anterior"
              accessibilityState={{ disabled: i === 0 }}
              disabled={i === 0}
              onPress={() => ir(i - 1)}
              style={[
                estilos.quadrado,
                { borderColor: t.borda, backgroundColor: t.painel, opacity: i === 0 ? 0.4 : 1 }
              ]}
            >
              <Icone nome="voltar" cor={t.texto} />
            </Pressable>
            <View style={{ flex: 1 }}>
              {conferida || emProva ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setMapa(true)}
                  style={[estilos.mapa, { borderColor: t.borda, backgroundColor: t.painel }]}
                >
                  <Icone nome="grade" cor={t.texto} tamanho={16} />
                  <Rotulo tom="texto" style={{ fontSize: 16 }}>
                    Mapa · {respondidas}/{questoes.length}
                  </Rotulo>
                </Pressable>
              ) : (
                <Botao titulo="Conferir" aoTocar={conferir} desligado={!marcada} />
              )}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={i === questoes.length - 1 ? 'Terminar' : 'Próxima'}
              onPress={() => ir(i + 1)}
              style={estilos.quadrado}
            >
              <LinearGradient colors={t.acao} style={StyleSheet.absoluteFill} />
              <View style={estilos.sobre}>
                <Icone nome="seguir" cor={t.acaoTexto} />
              </View>
            </Pressable>
          </View>
        </View>
        {teclado.cobre ? <View style={{ height: teclado.cobre }} /> : null}
      </SafeAreaView>

      <FolhaDeDenuncia
        key={q.id}
        q={q}
        aberta={denunciando}
        fechar={() => setDenunciando(false)}
        denunciada={() => setDenunciadas((d) => [...d, q.id])}
        proxima={() => ir(i + 1)}
      />

      <Modal visible={mapa} transparent animationType="fade" onRequestClose={() => setMapa(false)}>
        <View style={estilos.veu}>
          <Pressable
            accessibilityLabel="Fechar mapa"
            style={{ flex: 1 }}
            onPress={() => setMapa(false)}
          />
          <View style={[estilos.folha, { backgroundColor: t.folha, borderColor: t.borda }]}>
            <View style={[estilos.alca, { backgroundColor: t.trilho }]} />
            <View style={estilos.cabecalhoDoMapa}>
              <Rotulo style={{ fontSize: 15 }}>Questões</Rotulo>
              <Numero tom="fraco">
                {prova && entregue
                  ? `${certas} certas de ${questoes.length}`
                  : `${respondidas} respondidas · ${questoes.length - respondidas} em branco`}
              </Numero>
            </View>
            <ScrollView style={estilos.rolagemDaGrade} contentContainerStyle={estilos.grade}>
              {questoes.map((x, k) => {
                const feita = conferidas[k]
                const acertou = feita && marcadas[k] === x.gabarito
                const marcou = emProva && !!marcadas[k]
                const cor = feita
                  ? acertou
                    ? t.verde
                    : t.vermelho
                  : k === i || marcou
                    ? t.destaque
                    : t.medio
                return (
                  <Pressable
                    key={x.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Questão ${k + 1}${feita ? (acertou ? ', certa' : ', errada') : marcou ? `, marcou ${marcadas[k]}` : ''}`}
                    onPress={() => ir(k)}
                    style={[
                      estilos.celula,
                      {
                        borderColor: feita || k === i || marcou ? cor : t.borda,
                        borderWidth: k === i ? 1.5 : 1,
                        backgroundColor: feita
                          ? acertou
                            ? t.verdeFundo
                            : t.vermelhoFundo
                          : k === i || marcou
                            ? t.destaqueFundo
                            : 'transparent'
                      }
                    ]}
                  >
                    <Numero style={{ fontSize: 14, color: cor }}>{k + 1}</Numero>
                  </Pressable>
                )
              })}
            </ScrollView>
            {emProva ? (
              <>
                <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 19 }}>
                  {questoes.length - respondidas
                    ? `${questoes.length - respondidas} em branco: contam como erro.`
                    : 'Todas marcadas. Depois de entregar, você vê o gabarito e a resolução.'}
                </Texto>
                <Botao titulo="Entregar simulado" aoTocar={entregar} />
              </>
            ) : (
              <Botao
                titulo="Terminar sessão"
                aoTocar={() => {
                  setMapa(false)
                  terminar()
                }}
              />
            )}
          </View>
        </View>
      </Modal>
    </View>
  )
}

function rotuloDaFala(
  lendo: Lendo,
  atual: number,
  primeiraAlternativa: number,
  alternativas: { letra: string }[]
): string {
  if (lendo === 'resolucao') return atual === 0 ? 'Gabarito' : 'Resolução'
  if (atual >= primeiraAlternativa)
    return `Alternativa ${alternativas[atual - primeiraAlternativa]?.letra ?? ''}`
  return 'Enunciado'
}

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
  cronometro: { minWidth: 56, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  trilho: { height: 3, borderRadius: 2, marginTop: 10 },
  corpo: { paddingTop: 18, paddingBottom: 24, gap: 12 },
  enunciado: {
    borderRadius: 12,
    borderWidth: 2,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginHorizontal: -10,
    marginBottom: 4
  },
  alternativa: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: RAIO.medio
  },
  letra: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center'
  },
  retorno: { borderRadius: 14, borderWidth: 1, paddingVertical: 12, paddingHorizontal: 14, gap: 6 },
  ouvirResolucao: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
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
  pontos: { flexDirection: 'row', gap: 4 },
  ponto: { flex: 1, height: 3, borderRadius: 2 },
  pular: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  velocidade: {
    minWidth: 52,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  barra: { borderTopWidth: 1, paddingTop: 12, paddingBottom: 16 },
  botoes: { flexDirection: 'row', gap: 10 },
  quadrado: {
    width: 52,
    height: 52,
    borderRadius: RAIO.medio,
    borderWidth: 1,
    borderColor: 'transparent',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center'
  },
  mapa: {
    height: 52,
    borderRadius: RAIO.medio,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8
  },
  veu: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  folha: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingTop: 10,
    paddingHorizontal: 18,
    paddingBottom: 30,
    gap: 14,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    // o simulado completo (70) não cabe em celular pequeno: a grade rola
    maxHeight: '92%'
  },
  alca: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3 },
  cabecalhoDoMapa: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline'
  },
  rolagemDaGrade: { flexGrow: 0, flexShrink: 1 },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  celula: {
    width: '14.5%',
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center'
  }
})
