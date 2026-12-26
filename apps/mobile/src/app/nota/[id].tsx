import { autoria, blocosDaNota, caminhoDe, formulasDoTexto, type Bloco } from '@estudaai/core/notas'
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState
} from 'expo-audio'
import { useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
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
import { DoisBotoes, FolhaModal } from '../../componentes/FolhaSimples'
import { Fundo } from '../../componentes/Fundo'
import { Icone } from '../../componentes/Icone'
import { Numero, Rotulo, Texto } from '../../componentes/Texto'
import { MAX_GRAVACAO_MS, tempo, useAnotacoes, type AudioDaNota } from '../../dados/Anotacoes'
import { useTema } from '../../tema/TemaProvider'
import { FONTES } from '../../tema/tokens'

const VELOCIDADES = [1, 1.25, 1.5, 1.75, 2] as const
const rotuloDaVelocidade = (v: number): string => `${String(v).replace('.', ',')}×`

/** A anotação de um tópico: ler (com o selo DO CLAUDE e os áudios), editar
 *  o texto (com atalhos e a prévia das fórmulas) e gravar uma explicação. */
export default function Nota(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()
  const { nos, materias, audios, marcarAberta } = useAnotacoes()
  const no = nos?.find((n) => n.id === id)
  const [editando, setEditando] = useState(false)
  const [gravando, setGravando] = useState(false)

  useEffect(() => {
    if (no && !no.abertaEm) marcarAberta(no.id)
  }, [no, marcarAberta])

  const voltar = (): void => {
    if (router.canGoBack()) router.back()
    else router.replace('/notas' as Href)
  }

  if (!nos || !no) {
    return (
      <Moldura>
        <View style={estilos.topo}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Voltar"
            onPress={voltar}
            style={estilos.voltar}
          >
            <Icone nome="voltar" cor={t.texto} />
          </Pressable>
        </View>
        {!nos ? (
          <ActivityIndicator color={t.destaque} style={{ marginTop: 30 }} />
        ) : (
          <Texto tom="medio" style={{ padding: 18 }}>
            Essa anotação não existe mais.
          </Texto>
        )}
      </Moldura>
    )
  }

  const materia = materias.find((m) => m.id === no.materiaId)
  const caminho = [
    materia?.nome,
    ...caminhoDe(nos, no.id)
      .slice(0, -1)
      .map((c) => c.nome)
  ]
    .filter(Boolean)
    .join(' / ')
  const deste = audios.filter((a) => a.topicoId === no.id)
  const doClaude = autoria(no) === 'claude'

  if (editando)
    return (
      <Edicao
        id={no.id}
        nome={no.nome}
        inicial={no.nota}
        doClaude={doClaude}
        fechar={() => setEditando(false)}
      />
    )

  return (
    <Moldura>
      <ScrollView contentContainerStyle={estilos.rolagem}>
        <View style={estilos.topo}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Voltar"
            onPress={voltar}
            style={estilos.voltar}
          >
            <Icone nome="voltar" cor={t.texto} />
          </Pressable>
          <Rotulo tom="fraco" numberOfLines={1} style={{ flex: 1, fontSize: 13 }}>
            {caminho}
          </Rotulo>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Editar"
            onPress={() => setEditando(true)}
            style={[estilos.redondo, { borderColor: t.borda, backgroundColor: t.painel }]}
          >
            <Icone nome="lapis" cor={t.medio} tamanho={18} />
          </Pressable>
        </View>
        <Text accessibilityRole="header" style={[estilos.titulo, { color: t.texto }]}>
          {no.nome}
        </Text>
        {doClaude ? (
          <View
            style={[estilos.selo, { borderColor: t.bordaForte, backgroundColor: t.destaqueFundo }]}
          >
            <Icone nome="faisca" cor={t.destaque} tamanho={14} />
            <Rotulo style={{ fontSize: 12 }}>Do EstudaAI</Rotulo>
            <Texto tom="medio" style={{ fontSize: 13, lineHeight: 17 }}>
              vira sua quando você editar
            </Texto>
          </View>
        ) : null}

        {deste.map((a) => (
          <PlayerDoAudio key={a.id} audio={a} />
        ))}

        {no.nota.trim() ? (
          <Blocos texto={no.nota} />
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => setEditando(true)}
            style={[estilos.vazia, { borderColor: t.borda }]}
          >
            <Texto tom="medio">Sem anotação ainda.</Texto>
            <Texto tom="destaque" style={{ fontSize: 15 }}>
              Toque para escrever
            </Texto>
          </Pressable>
        )}
      </ScrollView>

      <View style={[estilos.barra, { backgroundColor: t.barra, borderTopColor: t.borda }]}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setGravando(true)}
          style={({ pressed }) => [
            estilos.gravar,
            { backgroundColor: t.vermelho, opacity: pressed ? 0.85 : 1 }
          ]}
        >
          <Icone nome="microfone" cor="#FFFFFF" tamanho={18} />
          <Text style={estilos.gravarTexto}>{deste.length ? 'GRAVAR OUTRO' : 'GRAVAR ÁUDIO'}</Text>
        </Pressable>
      </View>

      <Gravacao visivel={gravando} topicoId={no.id} fechar={() => setGravando(false)} />
    </Moldura>
  )
}

/** fundo do tema e área segura, sem a barra de abas */
function Moldura({ children }: { children: React.ReactNode }): React.JSX.Element {
  const { t } = useTema()
  return (
    <View style={{ flex: 1, backgroundColor: t.fundo }}>
      <Fundo />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right', 'bottom']}>
        <View style={estilos.coluna}>{children}</View>
      </SafeAreaView>
    </View>
  )
}

// ---------- o texto ----------

/** **negrito**, ==marcado== e *itálico* dentro de um bloco */
function Trechos({ texto }: { texto: string }): React.JSX.Element {
  const { t } = useTema()
  const partes: { texto: string; negrito?: boolean; marcado?: boolean; italico?: boolean }[] = []
  const re = /\*\*(.+?)\*\*|==(.+?)==|(?<![\p{L}\p{N}*])\*([^*\s][^*]*?)\*(?![\p{L}\p{N}*])/gu
  let ultimo = 0
  for (let m = re.exec(texto); m; m = re.exec(texto)) {
    if (m.index > ultimo) partes.push({ texto: texto.slice(ultimo, m.index) })
    partes.push(
      m[1] !== undefined
        ? { texto: m[1], negrito: true }
        : m[2] !== undefined
          ? { texto: m[2], marcado: true }
          : { texto: m[3], italico: true }
    )
    ultimo = m.index + m[0].length
  }
  if (ultimo < texto.length) partes.push({ texto: texto.slice(ultimo) })
  return (
    <>
      {partes.map((p, k) => (
        <Text
          key={k}
          style={[
            p.negrito && { fontFamily: FONTES.textoMedio, color: t.texto },
            p.italico && { fontStyle: 'italic' },
            p.marcado && { color: t.destaque, backgroundColor: t.destaqueFundo }
          ]}
        >
          {p.texto}
        </Text>
      ))}
    </>
  )
}

const PEGADINHA = /^\**\s*pegadinha\s*:?\s*\**\s*:?\s*/i

function Blocos({ texto }: { texto: string }): React.JSX.Element {
  const { t } = useTema()
  const blocos = useMemo(() => blocosDaNota(texto), [texto])
  const corpo = { fontFamily: FONTES.texto, fontSize: 16, lineHeight: 25, color: t.texto }
  const um = (b: Bloco, k: number): React.JSX.Element => {
    switch (b.tipo) {
      case 'titulo':
        return (
          <Text
            key={k}
            accessibilityRole="header"
            style={[estilos.subtitulo, { color: t.destaque }]}
          >
            {b.texto.replace(/\*\*/g, '').toUpperCase()}
          </Text>
        )
      case 'item':
        return (
          <View key={k} style={{ flexDirection: 'row', gap: 8 }}>
            <Text
              style={[
                corpo,
                { color: t.destaque, minWidth: b.marca === '•' ? 0 : 20 },
                b.marca !== '•' && { fontFamily: FONTES.numero, fontSize: 14 }
              ]}
            >
              {b.marca}
            </Text>
            <Text style={[corpo, { flex: 1 }]}>
              <Trechos texto={b.texto} />
            </Text>
          </View>
        )
      case 'formula':
        return (
          <View key={k} style={[estilos.formula, { backgroundColor: t.destaqueFundo }]}>
            <Text style={[estilos.formulaTexto, { color: t.texto }]}>{b.texto}</Text>
          </View>
        )
      case 'pegadinha': {
        const ehPegadinha = PEGADINHA.test(b.texto)
        return (
          <View
            key={k}
            style={[
              estilos.pegadinha,
              { borderColor: t.ambarBorda, backgroundColor: t.ambarFundo }
            ]}
          >
            <Text style={[corpo, { fontSize: 15, lineHeight: 23 }]}>
              {ehPegadinha ? (
                <Text style={[estilos.rotuloPegadinha, { color: t.ambar }]}>PEGADINHA </Text>
              ) : null}
              <Trechos texto={ehPegadinha ? b.texto.replace(PEGADINHA, '') : b.texto} />
            </Text>
          </View>
        )
      }
      case 'tabela':
        return <Tabela key={k} cabecalho={b.cabecalho} linhas={b.linhas} />
      default:
        return (
          <Text key={k} style={[corpo, /^exemplo\b/i.test(b.texto) && { color: t.medio }]}>
            <Trechos texto={b.texto} />
          </Text>
        )
    }
  }
  return <View style={{ gap: 10 }}>{blocos.map(um)}</View>
}

/** tabela do Markdown: colunas que dividem a largura; larga demais, rola de lado */
function Tabela({
  cabecalho,
  linhas
}: {
  cabecalho: string[]
  linhas: string[][]
}): React.JSX.Element {
  const { t } = useTema()
  const colunas = Math.max(cabecalho.length, ...linhas.map((l) => l.length))
  const larga = colunas > 3
  const celula = (texto: string, j: number, topo: boolean): React.JSX.Element => (
    <View
      key={j}
      style={[
        estilos.celula,
        larga ? { width: 130 } : { flex: 1 },
        j > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: t.borda }
      ]}
    >
      <Text
        style={{
          fontFamily: topo ? FONTES.textoMedio : FONTES.texto,
          fontSize: 14,
          lineHeight: 20,
          color: topo ? t.destaque : t.texto
        }}
      >
        <Trechos texto={texto} />
      </Text>
    </View>
  )
  const linha = (l: string[], i: number, topo: boolean): React.JSX.Element => (
    <View
      key={i}
      style={[
        { flexDirection: 'row' },
        topo && { backgroundColor: t.destaqueFundo },
        (i > 0 || (!topo && cabecalho.length > 0)) && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: t.borda
        }
      ]}
    >
      {Array.from({ length: colunas }, (_, j) => celula(l[j] ?? '', j, topo))}
    </View>
  )
  const corpo = (
    <View style={[estilos.tabela, { borderColor: t.borda }]}>
      {cabecalho.length ? linha(cabecalho, 0, true) : null}
      {linhas.map((l, i) => linha(l, i, false))}
    </View>
  )
  return larga ? (
    <ScrollView horizontal showsHorizontalScrollIndicator>
      {corpo}
    </ScrollView>
  ) : (
    corpo
  )
}

// ---------- o áudio ----------

/** barras fixas, sorteadas pelo id (é só para ver o andamento) */
function barras(id: string, n: number): number[] {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return Array.from({ length: n }, () => {
    h = (h * 1103515245 + 12345) >>> 0
    return 6 + (h % 24)
  })
}

function quando(iso: string): string {
  const d = new Date(iso)
  const hoje = new Date()
  if (d.toDateString() === hoje.toDateString()) return 'gravado hoje'
  return `gravado em ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}

function PlayerDoAudio({ audio }: { audio: AudioDaNota }): React.JSX.Element {
  const { t } = useTema()
  const { enderecoDoAudio, apagarAudio } = useAnotacoes()
  const player = useAudioPlayer(null, { updateInterval: 250 })
  const status = useAudioPlayerStatus(player)
  const [carregado, setCarregado] = useState(false)
  const [falhou, setFalhou] = useState(false)
  const [vel, setVel] = useState(0)
  const [apagando, setApagando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const ondas = useMemo(() => barras(audio.id, 40), [audio.id])

  const tocar = async (): Promise<void> => {
    if (status.playing) {
      player.pause()
      return
    }
    if (!carregado) {
      const url = await enderecoDoAudio(audio)
      if (!url) {
        setFalhou(true)
        return
      }
      player.replace({ uri: url })
      player.setPlaybackRate(VELOCIDADES[vel])
      setCarregado(true)
      setFalhou(false)
    } else if (
      status.didJustFinish ||
      (status.duration && status.currentTime >= status.duration - 0.05)
    ) {
      await player.seekTo(0)
    }
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(
      () => undefined
    )
    player.play()
  }
  const trocarVelocidade = (): void => {
    const v = (vel + 1) % VELOCIDADES.length
    setVel(v)
    player.setPlaybackRate(VELOCIDADES[v])
  }

  const total = status.duration > 0 ? status.duration * 1000 : audio.duracaoMs
  const feito = total ? Math.min(1, (status.currentTime * 1000) / total) : 0
  return (
    <View style={[estilos.player, { borderColor: t.borda, backgroundColor: t.painel }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={status.playing ? 'Pausar áudio' : 'Tocar áudio'}
          onPress={() => void tocar()}
          style={[estilos.play, { backgroundColor: t.destaque }]}
        >
          <Icone nome={status.playing ? 'pausar' : 'tocar'} cor={t.acaoTexto} tamanho={18} />
        </Pressable>
        <View style={estilos.ondas} {...ESCONDIDO}>
          {ondas.map((h, i) => (
            <View
              key={i}
              style={{
                flex: 1,
                height: h,
                borderRadius: 2,
                backgroundColor: i / ondas.length < feito ? t.destaque : t.trilho
              }}
            />
          ))}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Velocidade ${rotuloDaVelocidade(VELOCIDADES[vel])}`}
          onPress={trocarVelocidade}
          style={[estilos.velocidade, { borderColor: t.borda }]}
        >
          <Numero style={{ fontSize: 12 }}>{rotuloDaVelocidade(VELOCIDADES[vel])}</Numero>
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Numero tom="fraco" style={{ fontSize: 11, flex: 1 }}>
          {`Minha explicação · ${tempo(status.currentTime * 1000)} / ${tempo(total)}`}
        </Numero>
        <Numero tom="fraco" style={{ fontSize: 11 }}>
          {quando(audio.criadoEm)}
        </Numero>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Apagar áudio"
          onPress={() => setApagando(true)}
          hitSlop={8}
          style={{ padding: 4 }}
        >
          <Icone nome="lixo" cor={t.fraco} tamanho={16} />
        </Pressable>
      </View>
      {falhou ? (
        <Texto tom="vermelho" style={{ fontSize: 14 }}>
          Não deu para baixar o áudio. Confira a internet.
        </Texto>
      ) : null}
      <FolhaModal visivel={apagando} fechar={() => setApagando(false)}>
        <Rotulo tom="vermelho" style={{ fontSize: 13 }}>
          Apagar áudio
        </Rotulo>
        <Texto style={{ lineHeight: 23 }}>
          {`Apagar esta gravação de ${tempo(audio.duracaoMs)}? Não dá para desfazer.`}
        </Texto>
        {erro ? <Texto tom="vermelho">{erro}</Texto> : null}
        <DoisBotoes
          sair={() => setApagando(false)}
          rotulo="Apagar"
          vermelho
          fazer={() => {
            player.pause()
            void apagarAudio(audio).then((e) => (e ? setErro(e) : setApagando(false)))
          }}
        />
      </FolhaModal>
    </View>
  )
}

/** a folha de gravar: até 5 minutos, com o nível do microfone ao vivo */
function Gravacao({
  visivel,
  topicoId,
  fechar
}: {
  visivel: boolean
  topicoId: string
  fechar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  const { guardarAudio } = useAnotacoes()
  const gravador = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true })
  const estado = useAudioRecorderState(gravador, 120)
  const [niveis, setNiveis] = useState<number[]>([])
  const [fase, setFase] = useState<'pedindo' | 'gravando' | 'guardando' | 'negado' | 'erro'>(
    'pedindo'
  )
  const [erro, setErro] = useState<string | null>(null)
  const parando = useRef(false)

  // abriu: pede o microfone e começa
  useEffect(() => {
    if (!visivel) return
    let vale = true
    parando.current = false
    setNiveis([])
    setErro(null)
    setFase('pedindo')
    void (async () => {
      try {
        const p = await requestRecordingPermissionsAsync()
        if (!vale) return
        if (!p.granted) {
          setFase('negado')
          return
        }
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })
        await gravador.prepareToRecordAsync()
        if (!vale) return
        gravador.record()
        setFase('gravando')
      } catch {
        if (vale) setFase('erro')
      }
    })()
    return () => {
      vale = false
    }
  }, [visivel, gravador])

  // o nível do microfone vira uma barra (de -60 dB a 0)
  useEffect(() => {
    if (fase !== 'gravando' || !estado.isRecording) return
    const db = estado.metering ?? -60
    const h = Math.max(4, Math.min(40, ((db + 60) / 60) * 40))
    setNiveis((n) => [...n.slice(-47), h])
  }, [estado.durationMillis, estado.metering, estado.isRecording, fase])

  const parar = async (guardar: boolean): Promise<void> => {
    if (parando.current) return
    parando.current = true
    const duracao = estado.durationMillis
    try {
      if (gravador.isRecording) await gravador.stop()
    } catch {
      // já parado
    }
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(
      () => undefined
    )
    if (!guardar || !gravador.uri || duracao < 500) {
      fechar()
      return
    }
    setFase('guardando')
    const falhou = await guardarAudio(topicoId, gravador.uri, duracao)
    if (falhou) {
      setErro(falhou)
      setFase('erro')
      return
    }
    fechar()
  }

  // chegou a 5 minutos: para e guarda sozinho
  useEffect(() => {
    if (fase === 'gravando' && estado.durationMillis >= MAX_GRAVACAO_MS) void parar(true)
  })

  const descartar = (): void => void parar(false)

  return (
    <FolhaModal visivel={visivel} fechar={descartar}>
      <View style={{ alignItems: 'center', gap: 14 }}>
        {fase === 'negado' ? (
          <>
            <Rotulo tom="vermelho">Sem o microfone</Rotulo>
            <Texto tom="medio" style={{ textAlign: 'center' }}>
              Para gravar, libere o microfone para o EstudaAI nas configurações do celular.
            </Texto>
          </>
        ) : fase === 'erro' ? (
          <>
            <Rotulo tom="vermelho">Não gravou</Rotulo>
            <Texto tom="medio" style={{ textAlign: 'center' }}>
              {erro ?? 'Não deu para usar o microfone. Tente de novo.'}
            </Texto>
          </>
        ) : (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={[estilos.luz, { backgroundColor: t.vermelho }]} />
              <Rotulo tom="vermelho">{fase === 'guardando' ? 'Guardando' : 'Gravando'}</Rotulo>
            </View>
            <Numero style={{ fontSize: 44, lineHeight: 48 }}>{tempo(estado.durationMillis)}</Numero>
            <View style={[estilos.ondas, { height: 40, alignSelf: 'stretch' }]} {...ESCONDIDO}>
              {Array.from({ length: 48 }, (_, i) => {
                const h = niveis[i - (48 - niveis.length)]
                return (
                  <View
                    key={i}
                    style={{
                      flex: 1,
                      height: h ?? 4,
                      borderRadius: 2,
                      backgroundColor: h === undefined ? t.trilho : t.vermelho
                    }}
                  />
                )
              })}
            </View>
            <Texto tom="medio" style={{ fontSize: 14, lineHeight: 20, textAlign: 'center' }}>
              Explique com as suas palavras, como se fosse para alguém. Até 5 minutos; fica só na
              sua conta.
            </Texto>
          </>
        )}
      </View>
      {fase === 'gravando' || fase === 'pedindo' || fase === 'guardando' ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable
            accessibilityRole="button"
            onPress={descartar}
            disabled={fase === 'guardando'}
            style={[estilos.descartar, { borderColor: t.borda, backgroundColor: t.painel }]}
          >
            <Texto>Descartar</Texto>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={fase !== 'gravando'}
            onPress={() => void parar(true)}
            style={[
              estilos.guardar,
              { backgroundColor: t.vermelho, opacity: fase === 'gravando' ? 1 : 0.5 }
            ]}
          >
            {fase === 'guardando' ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={estilos.gravarTexto}>PARAR E GUARDAR</Text>
            )}
          </Pressable>
        </View>
      ) : (
        <DoisBotoes sair={fechar} fazer={fechar} rotulo="Entendi" />
      )}
    </FolhaModal>
  )
}

// ---------- a edição ----------

const ATALHOS: { sinal: string; rotulo: string; inserir: string; linha: boolean }[] = [
  { sinal: '##', rotulo: 'Título', inserir: '## ', linha: true },
  { sinal: '•', rotulo: 'Lista', inserir: '- ', linha: true },
  { sinal: '∑', rotulo: 'Fórmula', inserir: '$$  $$', linha: true },
  { sinal: '!', rotulo: 'Pegadinha', inserir: '> **PEGADINHA** ', linha: true },
  { sinal: 'ex', rotulo: 'Exemplo', inserir: 'Exemplo: ', linha: true }
]

function Edicao({
  id,
  nome,
  inicial,
  doClaude,
  fechar
}: {
  id: string
  nome: string
  inicial: string
  doClaude: boolean
  fechar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  const { salvarNota } = useAnotacoes()
  const [texto, setTexto] = useState(inicial)
  const [selecao, setSelecao] = useState({ start: inicial.length, end: inicial.length })
  const [forcar, setForcar] = useState<{ start: number; end: number } | undefined>(undefined)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const formulas = useMemo(() => formulasDoTexto(texto), [texto])

  const inserir = (a: (typeof ATALHOS)[number]): void => {
    const { start, end } = selecao
    const antes = texto.slice(0, start)
    const novaLinha = a.linha && antes.length > 0 && !antes.endsWith('\n') ? '\n' : ''
    const novo = antes + novaLinha + a.inserir + texto.slice(end)
    // na fórmula, o cursor fica entre os $$
    const pos = antes.length + novaLinha.length + (a.rotulo === 'Fórmula' ? 3 : a.inserir.length)
    setTexto(novo)
    setSelecao({ start: pos, end: pos })
    setForcar({ start: pos, end: pos })
  }

  const salvar = async (): Promise<void> => {
    if (texto === inicial) {
      fechar()
      return
    }
    setSalvando(true)
    const falhou = await salvarNota(id, texto.slice(0, 100000))
    setSalvando(false)
    if (falhou) setErro(falhou)
    else fechar()
  }

  return (
    <Moldura>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[estilos.edicao]}>
          <View style={[estilos.topo, { justifyContent: 'space-between' }]}>
            <Pressable
              accessibilityRole="button"
              onPress={fechar}
              style={{ height: 40, justifyContent: 'center' }}
            >
              <Texto tom="medio">Cancelar</Texto>
            </Pressable>
            <Rotulo tom="fraco" style={{ fontSize: 13 }}>
              Editando
            </Rotulo>
            <Pressable
              accessibilityRole="button"
              disabled={salvando}
              onPress={() => void salvar()}
              style={[estilos.salvar, { backgroundColor: t.destaque, opacity: salvando ? 0.5 : 1 }]}
            >
              <Text style={[estilos.salvarTexto, { color: t.acaoTexto }]}>SALVAR</Text>
            </Pressable>
          </View>
          <Text style={[estilos.titulo, { fontSize: 28, lineHeight: 31, color: t.texto }]}>
            {nome}
          </Text>
          <TextInput
            value={texto}
            onChangeText={(v) => {
              setTexto(v)
              setForcar(undefined)
            }}
            selection={forcar}
            onSelectionChange={(e) => {
              setSelecao(e.nativeEvent.selection)
              setForcar(undefined)
            }}
            multiline
            autoFocus
            maxLength={100000}
            textAlignVertical="top"
            placeholder="Escreva com as suas palavras. ## título, - lista, $$fórmula$$, > pegadinha."
            placeholderTextColor={t.fraco}
            selectionColor={t.destaque}
            accessibilityLabel="Texto da anotação"
            style={[
              estilos.campo,
              { color: t.texto, borderColor: t.bordaForte, backgroundColor: t.painel },
              Platform.OS === 'web' && SEM_CONTORNO
            ]}
          />
          {formulas.length ? (
            <View style={[estilos.previa, { borderColor: t.borda, backgroundColor: t.painel }]}>
              <Rotulo tom="fraco" style={{ fontSize: 12 }}>
                Fórmula como vai ficar
              </Rotulo>
              {formulas.slice(-3).map((f, k) => (
                <Text key={k} style={[estilos.formulaTexto, { color: t.texto }]}>
                  {f}
                </Text>
              ))}
            </View>
          ) : null}
          {doClaude ? (
            <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 19 }}>
              Salvando, a anotação vira sua: correções do EstudaAI não mexem mais nela.
            </Texto>
          ) : null}
          {erro ? <Texto tom="vermelho">{erro}</Texto> : null}
        </View>
        <View style={[estilos.atalhos, { backgroundColor: t.barra, borderTopColor: t.borda }]}>
          {ATALHOS.map((a) => (
            <Pressable
              key={a.rotulo}
              accessibilityRole="button"
              accessibilityLabel={`Inserir ${a.rotulo}`}
              onPress={() => inserir(a)}
              style={({ pressed }) => [
                estilos.atalho,
                { borderColor: t.borda, backgroundColor: t.painel, opacity: pressed ? 0.7 : 1 }
              ]}
            >
              <Numero tom="destaque" style={{ fontSize: 15 }}>
                {a.sinal}
              </Numero>
              <Texto tom="fraco" style={{ fontSize: 10, lineHeight: 13 }}>
                {a.rotulo}
              </Texto>
            </Pressable>
          ))}
        </View>
      </KeyboardAvoidingView>
    </Moldura>
  )
}

// o leitor de tela pula as barras (são enfeite)
const ESCONDIDO =
  Platform.OS === 'web'
    ? { 'aria-hidden': true }
    : {
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no-hide-descendants' as const
      }

const SEM_CONTORNO = { outlineStyle: 'none' } as object

const estilos = StyleSheet.create({
  coluna: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
  rolagem: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 24, gap: 14 },
  topo: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8 },
  voltar: {
    width: 44,
    height: 44,
    marginLeft: -10,
    alignItems: 'center',
    justifyContent: 'center'
  },
  redondo: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  titulo: { fontFamily: FONTES.titulo, fontSize: 34, lineHeight: 37, letterSpacing: 0.5 },
  selo: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1
  },
  subtitulo: { fontFamily: FONTES.titulo, fontSize: 17, lineHeight: 22, letterSpacing: 1.4 },
  formula: {
    alignSelf: 'stretch',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 12
  },
  formulaTexto: { fontFamily: FONTES.numero, fontSize: 16, lineHeight: 24, textAlign: 'center' },
  tabela: { borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
  celula: { paddingVertical: 8, paddingHorizontal: 10 },
  pegadinha: { borderRadius: 14, borderWidth: 1, paddingVertical: 12, paddingHorizontal: 14 },
  rotuloPegadinha: { fontFamily: FONTES.titulo, letterSpacing: 1.8 },
  vazia: {
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    padding: 18,
    gap: 4,
    alignItems: 'center'
  },
  barra: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 12, borderTopWidth: 1 },
  gravar: {
    height: 52,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8
  },
  gravarTexto: { fontFamily: FONTES.titulo, fontSize: 15, letterSpacing: 1.5, color: '#FFFFFF' },
  player: { borderRadius: 18, borderWidth: 1, paddingVertical: 12, paddingHorizontal: 14, gap: 10 },
  play: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  ondas: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2, height: 32 },
  velocidade: {
    height: 32,
    minWidth: 56,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  luz: { width: 10, height: 10, borderRadius: 5 },
  descartar: {
    flex: 1,
    height: 54,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  guardar: {
    flex: 2,
    height: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center'
  },
  edicao: { flex: 1, paddingHorizontal: 18, paddingTop: 12, gap: 12 },
  salvar: { height: 40, paddingHorizontal: 16, borderRadius: 12, justifyContent: 'center' },
  salvarTexto: { fontFamily: FONTES.titulo, fontSize: 15, letterSpacing: 1.5 },
  campo: {
    flex: 1,
    minHeight: 160,
    borderRadius: 16,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: FONTES.numero,
    fontSize: 14,
    lineHeight: 23
  },
  previa: { borderRadius: 14, borderWidth: 1, paddingVertical: 10, paddingHorizontal: 14, gap: 6 },
  atalhos: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 10,
    borderTopWidth: 1
  },
  atalho: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  }
})
