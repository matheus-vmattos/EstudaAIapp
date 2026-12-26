import { formatoDaBanca } from '@estudaai/core/bancoCompartilhado'
import { textoDoPedido, type PedidoParaIa } from '@estudaai/core/gerarComIa'
import { errosAntigosNaSessao } from '@estudaai/core/erros'
import { entenderComando, pareceEco } from '@estudaai/core/comandoDeVoz'
import {
  ANTES_DAS_ERRADAS,
  falasDoResultado,
  fraseDoPadrao,
  linhaDoErro,
  novoPedidoDaLacuna,
  resultadoDaSessao
} from '@estudaai/core/lacuna'
import { falasDasErradas } from '@estudaai/core/falar'
import { Redirect, useFocusEffect, useRouter, type Href } from 'expo-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { Enviado, Folha } from '../componentes/GerarComIa'
import { ErrosAntigos } from '../componentes/ErrosAntigos'
import { Icone } from '../componentes/Icone'
import { Botao } from '../componentes/Painel'
import { Tela } from '../componentes/Tela'
import { Numero, Rotulo, Texto } from '../componentes/Texto'
import { Secundario } from '../componentes/Turmas'
import { useEstudo } from '../dados/Estudo'
import { textoDaEscuta, tocarNaEscuta, useEscuta, usePreferenciasDeVoz } from '../dados/escuta'
import { idDoPedido, useGerar } from '../dados/Gerar'
import { useSessao } from '../dados/Sessao'
import { useLeitor } from '../dados/voz'
import { useVozEnsinada } from '../dados/vozEnsinada'
import { useTema } from '../tema/TemaProvider'
import { FONTES, RAIO } from '../tema/tokens'

/** Depois da sessão: o placar por assunto, os erros de cada um e, quando o
 *  mesmo engano aparece em 2 ou mais erros, o padrão com o treino da lacuna. */
export default function Resultado(): React.JSX.Element {
  const { fim } = useEstudo()
  if (!fim) return <Redirect href="/" />
  return <Placar />
}

const tituloDeRefazer = (n: number): string =>
  n === 1 ? 'Refazer a que errou' : `Refazer as ${n} que errou`

function Placar(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const estudo = useEstudo()
  const gerar = useGerar()
  const { objetivo } = useSessao()
  const fim = estudo.fim!
  const r = useMemo(() => resultadoDaSessao(fim.questoes, fim.marcadas, fim.brancoConta), [fim])
  const [aberto, setAberto] = useState<string | null>(
    () => r.assuntos.find((a) => a.erros.length)?.nome ?? null
  )
  const [pedido, setPedido] = useState<PedidoParaIa | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  // a lacuna chegou (a pilha já abre a tela dela): a folha do pedido fecha
  const chegou = gerar.lacuna?.pedidoId
  useEffect(() => {
    if (pedido && chegou === pedido.id) setPedido(null)
  }, [pedido, chegou])
  // os erros antigos que esta sessão mexeu: conta uma vez, quando ela acaba
  // (refazer daqui não muda o que ela fez)
  const antigos = useMemo(
    () =>
      fim.atividade || fim.treino
        ? null
        : errosAntigosNaSessao(
            fim.questoes.flatMap((q, k) => (fim.marcadas[k] ? [q.id] : [])),
            estudo.respostas ?? [],
            objetivo?.data_prova
          ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fim]
  )
  const minutos = Math.max(1, Math.round(fim.segundos / 60))

  // acabou com o fone ligado: lê o Resultado; com "Responder falando",
  // ouve "repetir" e "concluir"
  const leitor = useLeitor()
  const acabouHaPouco = useRef<{ texto: string; ate: number }[]>([])
  const falaAnterior = useRef<string | null>(null)
  // onde a leitura parou: o leitor volta a 0 quando acaba sozinho, e
  // "voltar"/"próxima" depois do fim precisam saber que já passou de tudo
  const ondeParou = useRef(0)
  const voz = usePreferenciasDeVoz()
  const { ensinada } = useVozEnsinada()
  // com o fone, depois do placar vêm as erradas, cada uma com a certa e a
  // explicação ("próxima" pula para a seguinte)
  const erradas = useMemo(
    () => (fim.ouvir ? falasDasErradas(fim.questoes, fim.marcadas, fim.brancoConta) : null),
    [fim]
  )
  const falas = useMemo(() => falasDoResultado(r, erradas?.falas), [r, erradas])
  // a fala que acabou vale como eco por 3 s (o reconhecedor entrega atrasado)
  useEffect(() => {
    const agora = Date.now()
    if (falaAnterior.current)
      acabouHaPouco.current = [
        ...acabouHaPouco.current.filter((r) => r.ate > agora),
        { texto: falaAnterior.current, ate: agora + 3000 }
      ]
    falaAnterior.current = leitor.falando ? (falas[leitor.atual] ?? null) : null
    if (leitor.falando) ondeParou.current = leitor.atual
  }, [leitor.atual, leitor.falando, falas])
  const posicao = (): number => (leitor.falando ? leitor.atual : ondeParou.current)
  // "voltar": a errada anterior (na primeira, ela de novo; passadas as
  // erradas, a última)
  const voltarErrada = (): void => {
    if (!erradas?.falas.length) return
    const base = falas.indexOf(ANTES_DAS_ERRADAS) + 1
    const inicios = erradas.inicios.map((k) => base + k)
    const onde = posicao()
    const agora = inicios.filter((k) => k <= onde).length - 1
    const alvo =
      onde >= base + erradas.falas.length
        ? inicios[inicios.length - 1]
        : inicios[Math.max(0, agora - 1)]
    leitor.falar(falas, alvo)
  }
  const pularErrada = (): void => {
    if (!erradas?.falas.length) return
    const base = falas.indexOf(ANTES_DAS_ERRADAS) + 1
    const depois = erradas.inicios.map((k) => base + k).find((k) => k > posicao())
    leitor.falar(falas, depois ?? base + erradas.falas.length)
  }
  const [porVoz, setPorVoz] = useState(!!fim.porVoz)
  const lerAgora = useRef(() => leitor.falar(falas))
  lerAgora.current = () => leitor.falar(falas)
  const pararDeLer = useRef(leitor.parar)
  pararDeLer.current = leitor.parar
  useEffect(() => {
    if (fim.ouvir) lerAgora.current()
    return () => pararDeLer.current()
  }, [fim])
  // outra tela por cima (refazer uma questão): para de ler e de ouvir
  const [focada, setFocada] = useState(true)
  useFocusEffect(
    useCallback(() => {
      setFocada(true)
      return () => {
        setFocada(false)
        pararDeLer.current()
      }
    }, [])
  )
  const escuta = useEscuta(
    !!fim.ouvir && voz.responderFalando && !pedido && focada,
    (frases, parcial) => {
      // aqui não tem letra: espera a frase final
      if (parcial) return 'nada'
      // o reconhecedor entrega com atraso: a fala que acabou há pouco ainda
      // pode ser eco (por um tempo, não enquanto a seguinte durar)
      const agora = Date.now()
      const lendo = [
        ...acabouHaPouco.current.filter((r) => r.ate > agora).map((r) => r.texto),
        falas[leitor.atual] ?? ''
      ].join(' ')
      const cmd = entenderComando(frases, { letras: [], lendoAgora: lendo, ensinada })
      if (!cmd) return pareceEco(frases[0], lendo) ? 'eco' : 'nada'
      setPorVoz(false)
      if (cmd.tipo === 'repetir') leitor.falar(falas)
      else if (cmd.tipo === 'terminar') sair()
      else if (cmd.tipo === 'proxima') pularErrada()
      else if (cmd.tipo === 'voltar') voltarErrada()
      else if (cmd.tipo === 'pausar') leitor.parar()
      else if (cmd.tipo === 'continuar') leitor.continuar()
      return 'comando'
    }
  )

  const sair = (): void => {
    leitor.parar()
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }

  const refazer = (questaoId: string, n: number): void => {
    leitor.parar()
    // Treino da turma: a questão não está no seu banco; abre ela mesma
    const doTreino = fim.treino ? fim.questoes.find((q) => q.id === questaoId) : null
    if (doTreino) {
      estudo.abrirTreino({ chave: questaoId, titulo: `Refazer Q${n}`, questoes: [doTreino] })
      router.push('/estudar')
      return
    }
    estudo.abrir(
      { motivo: 'lacunas', titulo: `Refazer Q${n}`, detalhe: '', questoes: [questaoId] },
      false
    )
    router.push('/estudar')
  }

  // todas as que errou agora, numa sessão só
  const erradasAgora = r.assuntos.flatMap((a) => a.erros.map((e) => e.questaoId))
  const refazerTodas = (): void => {
    leitor.parar()
    const titulo =
      erradasAgora.length === 1 ? 'Refazer a que errou' : `Refazer as ${erradasAgora.length}`
    if (fim.treino)
      estudo.abrirTreino({
        chave: 'refazer',
        titulo,
        questoes: fim.questoes.filter((q) => erradasAgora.includes(q.id)),
        embaralhar: true
      })
    else estudo.abrir({ motivo: 'lacunas', titulo, detalhe: '', questoes: erradasAgora }, false)
    // no lugar desta tela: ao acabar, Concluir não volta para este resultado
    router.replace('/estudar')
  }

  // atividade da turma: a correção, com o comentário de cada letra
  const verCorrecao = (id: string): void => {
    leitor.parar()
    router.push({ pathname: '/turmas/fazer', params: { id } } as unknown as Href)
  }

  const treinar = async (): Promise<void> => {
    if (!r.padrao) return
    const p = novoPedidoDaLacuna({
      id: idDoPedido(),
      padrao: r.padrao,
      banca: objetivo?.banca ?? null,
      formato: formatoDaBanca(objetivo?.banca),
      banco: estudo.banco ?? [],
      daSessao: fim.questoes.map((q) => q.id)
    })
    const ok = await gerar.pedir(p, textoDoPedido(p))
    if (!ok) {
      setErro('Não deu para copiar o pedido. Tente de novo.')
      return
    }
    setErro(null)
    gerar.fecharRecebido()
    setPedido(p)
  }

  const recebido = gerar.recebido
  const fecharFolha = (): void => {
    setPedido(null)
    if (recebido?.estado === 'erro') gerar.fecharRecebido()
  }

  return (
    <Tela abas={false}>
      <View style={estilos.topo}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar"
          onPress={sair}
          style={estilos.toque}
        >
          <Icone nome="fechar" cor={t.texto} />
        </Pressable>
        <Rotulo tom="texto" accessibilityRole="header" style={{ flex: 1, fontSize: 14 }}>
          Resultado
        </Rotulo>
        <View style={{ flexDirection: 'row', maxWidth: '60%' }}>
          <Numero tom="fraco" numberOfLines={1} style={{ fontSize: 12, flexShrink: 1 }}>
            {fim.titulo}
          </Numero>
          <Numero tom="fraco" style={{ fontSize: 12 }}>
            {` · ${minutos} min`}
          </Numero>
        </View>
      </View>

      <View style={estilos.placar}>
        <Text
          accessibilityLabel={`${r.certas} certas de ${r.total}`}
          style={[estilos.nota, { color: t.destaque, textShadowColor: t.brilho ?? undefined }]}
        >
          {r.certas}
          <Text style={[estilos.de, { color: t.fraco }]}>/{r.total}</Text>
        </Text>
        <Texto tom="medio" style={{ flex: 1, fontSize: 15, lineHeight: 22 }}>
          {r.resumo}
        </Texto>
      </View>

      {antigos ? <ErrosAntigos e={antigos} /> : null}

      <View style={{ gap: 8 }}>
        <Rotulo tom="fraco" style={{ fontSize: 12 }}>
          Por assunto
        </Rotulo>
        {r.assuntos.map((a) => {
          const taxa = a.certas / a.total
          const ruim = taxa < 0.6
          const cor = ruim ? t.vermelho : t.verde
          const abrir = aberto === a.nome && a.erros.length > 0
          return (
            <View
              key={a.nome}
              style={[
                estilos.assunto,
                { borderColor: ruim ? t.vermelho : t.borda, backgroundColor: t.painel }
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: abrir, disabled: !a.erros.length }}
                accessibilityLabel={`${a.nome}: ${a.certas} de ${a.total}`}
                disabled={!a.erros.length}
                onPress={() => setAberto(aberto === a.nome ? null : a.nome)}
                style={estilos.linhaDoAssunto}
              >
                <Texto style={{ flex: 1, fontSize: 16 }}>{a.nome}</Texto>
                <View style={[estilos.barra, { backgroundColor: t.trilho }]}>
                  <View
                    style={[
                      estilos.barra,
                      { width: `${Math.round(taxa * 100)}%`, backgroundColor: cor }
                    ]}
                  />
                </View>
                <Numero style={{ width: 40, textAlign: 'right', fontSize: 14, color: cor }}>
                  {a.certas}/{a.total}
                </Numero>
              </Pressable>
              {abrir ? (
                <View style={estilos.erros}>
                  {a.erros.map((e) => (
                    <Pressable
                      key={e.questaoId}
                      accessibilityRole="button"
                      accessibilityLabel={`${fim.atividade ? 'Ver a correção da questão' : 'Refazer a questão'} ${e.n}: ${linhaDoErro(e, 200)}`}
                      onPress={() =>
                        fim.atividade ? verCorrecao(fim.atividade) : refazer(e.questaoId, e.n)
                      }
                      style={estilos.erro}
                    >
                      <Numero tom="vermelho" style={{ fontSize: 12 }}>
                        Q{e.n}
                      </Numero>
                      <Numero tom="medio" style={{ flex: 1, fontSize: 12, lineHeight: 17 }}>
                        {linhaDoErro(e)}
                      </Numero>
                      <Icone nome="seguir" cor={t.fraco} tamanho={16} />
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          )
        })}
      </View>

      {r.padrao ? (
        <View
          style={[estilos.padrao, { borderColor: t.ambarBorda, backgroundColor: t.ambarFundo }]}
        >
          <View style={estilos.linha}>
            <Icone nome="bussola" cor={t.ambar} tamanho={16} />
            <Rotulo tom="ambar" style={{ fontSize: 13 }}>
              Padrão nos seus erros
            </Rotulo>
          </View>
          <Texto style={{ fontSize: 16, lineHeight: 24 }}>{fraseDoPadrao(r.padrao)}</Texto>
          {fim.atividade ? null : (
            <>
              <Botao titulo="Treinar essa lacuna" aoTocar={() => void treinar()} />
              <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 19 }}>
                Uma aula de 5 min sobre o seu engano + 6 questões só disso.
              </Texto>
            </>
          )}
          {erro ? (
            <Texto tom="vermelho" style={{ fontSize: 14 }}>
              {erro}
            </Texto>
          ) : null}
        </View>
      ) : null}

      <View style={{ flex: 1, minHeight: 12 }} />
      {erradasAgora.length && !fim.atividade ? (
        // com um padrão nos erros, a ação principal é treinar a lacuna
        r.padrao ? (
          <Secundario titulo={tituloDeRefazer(erradasAgora.length)} aoTocar={refazerTodas} />
        ) : (
          <Botao titulo={tituloDeRefazer(erradasAgora.length)} aoTocar={refazerTodas} />
        )
      ) : null}
      {fim.ouvir ? (
        <View style={[estilos.player, { borderColor: t.bordaForte, backgroundColor: t.folha }]}>
          {porVoz ? (
            <View
              accessibilityLiveRegion="polite"
              style={[
                estilos.avisoDeVoz,
                { borderBottomColor: t.borda, backgroundColor: t.destaqueFundo }
              ]}
            >
              <Texto style={{ fontSize: 14, lineHeight: 19 }}>
                Você disse “terminar” · sessão encerrada
              </Texto>
            </View>
          ) : null}
          <View style={estilos.linhaDoPlayer}>
            <Icone nome="fone" cor={t.destaque} tamanho={18} />
            <Texto tom="medio" style={{ flex: 1, fontSize: 14 }}>
              {leitor.falando ? 'Lendo · resultado' : 'Resultado lido'}
            </Texto>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={leitor.falando ? 'Pausar a leitura' : 'Ouvir o resultado de novo'}
              onPress={() => (leitor.falando ? leitor.parar() : leitor.falar(falas))}
              style={[estilos.tocar, { borderColor: t.borda }]}
            >
              <Icone nome={leitor.falando ? 'pausar' : 'tocar'} cor={t.texto} tamanho={18} />
            </Pressable>
          </View>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: voz.responderFalando }}
            accessibilityLabel="Responder falando"
            onPress={() => tocarNaEscuta(escuta, voz.responderFalando)}
            style={[estilos.linhaDoMicrofone, { borderTopColor: t.borda }]}
          >
            <Icone
              nome="microfone"
              cor={escuta.estado === 'ouvindo' ? t.verde : t.fraco}
              tamanho={15}
            />
            <Texto tom="medio" style={{ flex: 1, fontSize: 13, lineHeight: 17 }}>
              {!voz.responderFalando
                ? 'Responder falando · toque para ligar'
                : textoDaEscuta(escuta, 'diga “repetir” ou “concluir”')}
            </Texto>
          </Pressable>
        </View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={sair}
        style={({ pressed }) => [
          estilos.concluir,
          { borderColor: t.borda, backgroundColor: t.painel, opacity: pressed ? 0.8 : 1 }
        ]}
      >
        <Texto style={{ fontSize: 16 }}>Concluir</Texto>
      </Pressable>

      <Modal visible={!!pedido} transparent animationType="slide" onRequestClose={fecharFolha}>
        {pedido ? (
          <Folha fechar={fecharFolha}>
            {recebido?.estado === 'lendo' ? (
              <View style={[estilos.linha, { paddingVertical: 20 }]}>
                <ActivityIndicator color={t.destaque} />
                <Texto tom="medio">Lendo a resposta…</Texto>
              </View>
            ) : (
              <>
                <Enviado pedido={pedido} colar={() => void gerar.colar()} />
                {recebido?.estado === 'erro' ? (
                  <Texto tom="vermelho" style={{ fontSize: 14, lineHeight: 20 }}>
                    {recebido.erro}
                  </Texto>
                ) : null}
              </>
            )}
          </Folha>
        ) : null}
      </Modal>
    </Tela>
  )
}

const estilos = StyleSheet.create({
  topo: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  toque: { width: 44, height: 44, marginLeft: -12, alignItems: 'center', justifyContent: 'center' },
  placar: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  nota: { fontFamily: FONTES.numero, fontSize: 54, textShadowRadius: 18 },
  de: { fontFamily: FONTES.numero, fontSize: 26 },
  assunto: { borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  linhaDoAssunto: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 6
  },
  barra: { width: 84, height: 6, borderRadius: 3, overflow: 'hidden' },
  erros: { paddingHorizontal: 14, paddingBottom: 8 },
  erro: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  padrao: { borderRadius: RAIO.medio, borderWidth: 1, padding: 14, gap: 10 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  player: { borderRadius: RAIO.medio, borderWidth: 1, overflow: 'hidden' },
  avisoDeVoz: { paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1 },
  linhaDoPlayer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    minHeight: 52
  },
  tocar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  linhaDoMicrofone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    minHeight: 44,
    borderTopWidth: 1
  },
  concluir: {
    minHeight: 48,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  }
})
