import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  autoria,
  caminhoDe,
  comDescendentes,
  filhosDe,
  linhasDaArvore,
  type LinhaDaArvore,
  type NoDeNota
} from '@estudaai/core/notas'
import { useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native'
import { CampoDaFolha, DoisBotoes, FolhaModal, OpcaoDaFolha } from '../../componentes/FolhaSimples'
import { Icone } from '../../componentes/Icone'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto, Titulo } from '../../componentes/Texto'
import { tempo, useAnotacoes } from '../../dados/Anotacoes'
import { useTema } from '../../tema/TemaProvider'
import { FONTES } from '../../tema/tokens'

type Acao =
  | { tipo: 'menu'; no: NoDeNota }
  | { tipo: 'novo'; paiId: string | null }
  | { tipo: 'renomear'; no: NoDeNota }
  | { tipo: 'mover'; no: NoDeNota }
  | { tipo: 'apagar'; no: NoDeNota }

/** A matéria em camadas: assunto › tópico › subtópico. Toque no nome abre a
 *  anotação; a seta abre a camada de baixo; segurar dá as opções. */
export default function MateriaDasNotas(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { materia: materiaId } = useLocalSearchParams<{ materia: string }>()
  const { materias, nos, audios } = useAnotacoes()
  const materia = materias.find((m) => m.id === materiaId)
  const [abertos, setAbertos] = useState<Set<string>>(new Set())
  const [acao, setAcao] = useState<Acao | null>(null)
  const chave = `notas:abertos:${materiaId}`

  // o que estava aberto fica aberto na volta
  useEffect(() => {
    void AsyncStorage.getItem(chave)
      .then((g) => g && setAbertos(new Set(JSON.parse(g) as string[])))
      .catch(() => undefined)
  }, [chave])
  // criou ou moveu para dentro: o lugar novo fica à vista
  const abrir = (id: string | null): void => {
    if (!id || !nos) return
    setAbertos((a) => {
      const novo = new Set([...a, ...caminhoDe(nos, id).map((n) => n.id)])
      void AsyncStorage.setItem(chave, JSON.stringify([...novo])).catch(() => undefined)
      return novo
    })
  }
  const alternar = useCallback(
    (id: string): void => {
      setAbertos((a) => {
        const novo = new Set(a)
        if (novo.has(id)) novo.delete(id)
        else novo.add(id)
        void AsyncStorage.setItem(chave, JSON.stringify([...novo])).catch(() => undefined)
        return novo
      })
    },
    [chave]
  )

  const linhas = useMemo(
    () => (nos && materiaId ? linhasDaArvore(nos, materiaId, abertos) : []),
    [nos, materiaId, abertos]
  )
  const assuntos = useMemo(
    () => (nos && materiaId ? filhosDe(nos, materiaId, null) : []),
    [nos, materiaId]
  )
  // quantos assuntos têm alguma nota dentro (o nos.find por id era 25 milhões
  // de comparações com 5.000 tópicos)
  const assuntosComNota = useMemo(() => {
    if (!nos) return 0
    const comNota = new Set(nos.filter((n) => autoria(n) !== 'vazia').map((n) => n.id))
    return assuntos.filter((a) => [...comDescendentes(nos, a.id)].some((id) => comNota.has(id)))
      .length
  }, [nos, assuntos])
  const audioDe = useMemo(() => {
    const m = new Map<string, number>()
    for (const a of audios) m.set(a.topicoId, a.duracaoMs)
    return m
  }, [audios])

  const voltar = (): void => {
    if (router.canGoBack()) router.back()
    else router.replace('/notas' as Href)
  }
  const abrirNota = useCallback(
    (id: string): void =>
      router.push({ pathname: '/nota/[id]', params: { id } } as unknown as Href),
    [router]
  )
  const menu = useCallback((no: NoDeNota): void => setAcao({ tipo: 'menu', no }), [])

  const metaDoEdital = [
    materia?.questoes ? `${materia.questoes} questões` : null,
    materia?.pesoNaProva ? `peso ${materia.pesoNaProva}` : null,
    assuntos.length ? `${assuntosComNota} de ${assuntos.length} assuntos com nota` : null
  ]
    .filter(Boolean)
    .join(' · ')

  const cabecalho = (
    <View style={estilos.cabecalhoDaLista}>
      <View style={estilos.topo}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          onPress={voltar}
          style={estilos.voltar}
        >
          <Icone nome="voltar" cor={t.texto} />
        </Pressable>
        <Rotulo tom="fraco" style={{ flex: 1, fontSize: 13 }}>
          Anotações
        </Rotulo>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Novo assunto"
          onPress={() => setAcao({ tipo: 'novo', paiId: null })}
          style={[estilos.redondo, { borderColor: t.borda, backgroundColor: t.painel }]}
        >
          <Icone nome="mais" cor={t.texto} tamanho={20} />
        </Pressable>
      </View>
      <Titulo style={{ fontSize: 32, lineHeight: 34 }}>{materia?.nome ?? 'Matéria'}</Titulo>
      {metaDoEdital ? (
        <Numero tom="fraco" style={{ marginTop: -6 }}>
          {metaDoEdital}
        </Numero>
      ) : null}

      <View style={estilos.legenda}>
        <View style={estilos.item}>
          <View style={[estilos.ponto, { backgroundColor: t.verde }]} />
          <Texto tom="fraco" style={estilos.pequeno}>
            sua
          </Texto>
        </View>
        <View style={estilos.item}>
          <View style={[estilos.ponto, { borderWidth: 1.5, borderColor: t.destaque }]} />
          <Texto tom="fraco" style={estilos.pequeno}>
            do EstudaAI
          </Texto>
        </View>
        <View style={estilos.item}>
          <Icone nome="microfone" cor={t.fraco} tamanho={13} />
          <Texto tom="fraco" style={estilos.pequeno}>
            áudio
          </Texto>
        </View>
        <View style={estilos.item}>
          <View style={{ width: 8, height: 1.5, backgroundColor: t.fraco }} />
          <Texto tom="fraco" style={estilos.pequeno}>
            vazia
          </Texto>
        </View>
      </View>

      {!nos ? (
        <ActivityIndicator color={t.destaque} style={{ marginTop: 30 }} />
      ) : !linhas.length ? (
        <View
          style={[
            estilos.arvore,
            { borderColor: t.borda, backgroundColor: t.painel, padding: 18, gap: 8 }
          ]}
        >
          <Texto>Nenhum assunto ainda.</Texto>
          <Texto tom="fraco" style={{ fontSize: 14, lineHeight: 20 }}>
            Toque no + para criar o primeiro. O mapa do edital chega sozinho quando o EstudaAI
            publica.
          </Texto>
        </View>
      ) : null}
    </View>
  )

  return (
    <Tela abas={false} rolar={false}>
      <FlatList
        data={nos ? linhas : []}
        keyExtractor={(l) => l.no.id}
        ListHeaderComponent={cabecalho}
        ListFooterComponent={
          linhas.length ? (
            <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 19, marginTop: 14 }}>
              Toque no nome para abrir a anotação; na seta, para ver a camada de baixo. Segure para
              mover, renomear ou criar um tópico dentro.
            </Texto>
          ) : undefined
        }
        renderItem={({ item, index }) => (
          <LinhaDoNo
            l={item}
            primeira={index === 0}
            ultima={index === linhas.length - 1}
            duracao={audioDe.get(item.no.id)}
            abrirNota={abrirNota}
            menu={menu}
            alternar={alternar}
          />
        )}
        initialNumToRender={25}
        windowSize={7}
        style={estilos.lista}
        contentContainerStyle={estilos.conteudoDaLista}
      />

      <FolhaDeAcao
        acao={acao}
        fechar={() => setAcao(null)}
        trocar={setAcao}
        abrir={abrir}
        materiaId={materiaId}
      />
    </Tela>
  )
}

/** uma linha da árvore; as linhas juntas formam o cartão (borda e cantos
 *  na primeira e na última), para a lista só montar as que aparecem */
const LinhaDoNo = memo(function LinhaDoNo({
  l,
  primeira,
  ultima,
  duracao,
  abrirNota,
  menu,
  alternar
}: {
  l: LinhaDaArvore
  primeira: boolean
  ultima: boolean
  duracao: number | undefined
  abrirNota: (id: string) => void
  menu: (no: NoDeNota) => void
  alternar: (id: string) => void
}): React.JSX.Element {
  const { t } = useTema()
  const a = autoria(l.no)
  const meta =
    (a === 'sua'
      ? 'sua anotação'
      : a === 'claude'
        ? !l.no.abertaEm
          ? 'do EstudaAI · nova'
          : 'do EstudaAI · vira sua quando você editar'
        : 'sem anotação') +
    (l.filhos ? ` · ${l.filhos} ${l.filhos === 1 ? 'tópico' : 'tópicos'}` : '')
  return (
    <View
      style={[
        estilos.linha,
        estilos.lados,
        { borderColor: t.borda, backgroundColor: t.painel },
        primeira ? estilos.primeira : { borderTopWidth: StyleSheet.hairlineWidth },
        ultima && estilos.ultima
      ]}
    >
      <View style={{ width: l.nivel ? 14 + (l.nivel - 1) * 18 : 8 }} />
      {l.nivel ? (
        <View style={{ width: 4, borderLeftWidth: 1.5, borderLeftColor: t.trilho }} />
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${l.no.nome}, ${meta}`}
        accessibilityHint="Segure para criar dentro, renomear, mover ou apagar"
        onPress={() => abrirNota(l.no.id)}
        onLongPress={() => menu(l.no)}
        style={({ pressed }) => [estilos.nome, { opacity: pressed ? 0.7 : 1 }]}
      >
        <View
          style={[
            estilos.marca,
            a === 'sua' && { backgroundColor: t.verde },
            a === 'claude' && { borderWidth: 1.5, borderColor: t.destaque },
            a === 'vazia' && { height: 1.5, backgroundColor: t.fraco }
          ]}
        />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Texto
            tom={a === 'vazia' ? 'medio' : 'texto'}
            style={{
              fontSize: l.nivel ? 15 : 16,
              lineHeight: l.nivel ? 20 : 21,
              fontFamily: l.nivel ? FONTES.texto : FONTES.textoMedio
            }}
          >
            {l.no.nome}
          </Texto>
          <Numero
            tom={a === 'claude' && !l.no.abertaEm ? 'destaque' : 'fraco'}
            style={{ fontSize: 11 }}
          >
            {meta}
          </Numero>
        </View>
        {duracao !== undefined ? (
          <View style={estilos.item}>
            <Icone nome="microfone" cor={t.medio} tamanho={13} />
            <Numero tom="medio" style={{ fontSize: 11 }}>
              {tempo(duracao)}
            </Numero>
          </View>
        ) : null}
      </Pressable>
      {l.filhos ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${l.aberto ? 'Fechar' : 'Abrir'} ${l.no.nome}`}
          accessibilityState={{ expanded: l.aberto }}
          onPress={() => alternar(l.no.id)}
          style={estilos.seta}
        >
          <View style={{ transform: [{ rotate: l.aberto ? '180deg' : '0deg' }] }}>
            <Icone nome="abaixo" cor={t.fraco} tamanho={16} />
          </View>
        </Pressable>
      ) : (
        <View style={{ width: 44 }} />
      )}
    </View>
  )
})

/** a folha das opções de um nó: criar dentro, renomear, mover, apagar */
function FolhaDeAcao({
  acao,
  fechar,
  trocar,
  abrir,
  materiaId
}: {
  acao: Acao | null
  fechar: () => void
  trocar: (a: Acao) => void
  abrir: (id: string | null) => void
  materiaId: string
}): React.JSX.Element {
  const { t } = useTema()
  const { nos, audios, criar, renomear, mover, apagar } = useAnotacoes()
  const [nome, setNome] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [ultima, setUltima] = useState<Acao | null>(null)
  if (acao !== ultima) {
    setUltima(acao)
    setErro(null)
    setOcupado(false)
    setNome(acao?.tipo === 'renomear' ? acao.no.nome : '')
  }
  const fazer = (p: Promise<string | null>): void => {
    setOcupado(true)
    void p.then((falhou) => {
      setOcupado(false)
      if (falhou) setErro(falhou)
      else fechar()
    })
  }

  let corpo: React.ReactNode = null
  if (acao?.tipo === 'menu') {
    const no = acao.no
    corpo = (
      <>
        <Texto style={{ fontFamily: FONTES.textoMedio }}>{no.nome}</Texto>
        <OpcaoDaFolha
          rotulo="Novo tópico dentro"
          icone="mais"
          aoTocar={() => trocar({ tipo: 'novo', paiId: no.id })}
        />
        <OpcaoDaFolha
          rotulo="Renomear"
          icone="lapis"
          aoTocar={() => trocar({ tipo: 'renomear', no })}
        />
        <OpcaoDaFolha
          rotulo="Mover para outro lugar"
          icone="seguir"
          aoTocar={() => trocar({ tipo: 'mover', no })}
        />
        <OpcaoDaFolha
          rotulo="Apagar"
          icone="lixo"
          vermelho
          aoTocar={() => trocar({ tipo: 'apagar', no })}
        />
      </>
    )
  } else if (acao?.tipo === 'novo' || acao?.tipo === 'renomear') {
    const pai = acao.tipo === 'novo' && acao.paiId ? nos?.find((n) => n.id === acao.paiId) : null
    const enviar = (): void => {
      if (!nome.trim() || ocupado) return
      if (acao.tipo === 'novo') abrir(acao.paiId)
      fazer(acao.tipo === 'novo' ? criar(materiaId, acao.paiId, nome) : renomear(acao.no.id, nome))
    }
    corpo = (
      <>
        <Rotulo style={{ fontSize: 13 }}>
          {acao.tipo === 'renomear'
            ? 'Renomear'
            : pai
              ? `Novo tópico em ${pai.nome}`
              : 'Novo assunto'}
        </Rotulo>
        <CampoDaFolha valor={nome} mudar={setNome} rotulo="Nome" aoEnviar={enviar} />
        <DoisBotoes
          sair={fechar}
          fazer={enviar}
          rotulo={acao.tipo === 'renomear' ? 'Salvar' : 'Criar'}
          desligado={!nome.trim() || ocupado}
        />
      </>
    )
  } else if (acao?.tipo === 'mover' && nos) {
    const no = acao.no
    const proibidos = comDescendentes(nos, no.id)
    const destinos = linhasDaArvore(nos, materiaId, new Set(nos.map((n) => n.id))).filter(
      (l) => !proibidos.has(l.no.id)
    )
    corpo = (
      <>
        <Rotulo style={{ fontSize: 13 }}>Mover para…</Rotulo>
        <Texto style={{ fontFamily: FONTES.textoMedio }}>{no.nome}</Texto>
        {no.paiId !== null ? (
          <OpcaoDaFolha
            rotulo="A raiz da matéria (vira assunto)"
            icone="notas"
            aoTocar={() => !ocupado && fazer(mover(no.id, null))}
          />
        ) : null}
        {destinos.map((l) => (
          <Pressable
            key={l.no.id}
            accessibilityRole="button"
            disabled={l.no.id === no.paiId}
            onPress={() => {
              if (ocupado) return
              abrir(l.no.id)
              fazer(mover(no.id, l.no.id))
            }}
            style={({ pressed }) => [
              estilos.destino,
              {
                paddingLeft: 4 + l.nivel * 16,
                borderBottomColor: t.borda,
                opacity: l.no.id === no.paiId ? 0.4 : pressed ? 0.7 : 1
              }
            ]}
          >
            <Texto style={{ fontSize: 15, fontFamily: l.nivel ? FONTES.texto : FONTES.textoMedio }}>
              {l.no.nome}
            </Texto>
            {l.no.id === no.paiId ? (
              <Numero tom="fraco" style={{ fontSize: 11 }}>
                está aqui
              </Numero>
            ) : null}
          </Pressable>
        ))}
      </>
    )
  } else if (acao?.tipo === 'apagar' && nos) {
    const dentro = comDescendentes(nos, acao.no.id)
    const outros = dentro.size - 1
    const comAudio = audios.filter((a) => dentro.has(a.topicoId)).length
    corpo = (
      <>
        <Rotulo tom="vermelho" style={{ fontSize: 13 }}>
          Apagar
        </Rotulo>
        <Texto style={{ lineHeight: 23 }}>
          {`Apagar ${acao.no.nome}` +
            (outros ? ` e os ${outros} ${outros === 1 ? 'tópico' : 'tópicos'} dentro dele` : '') +
            (comAudio ? `, com ${comAudio} ${comAudio === 1 ? 'áudio' : 'áudios'}` : '') +
            '? Não dá para desfazer.'}
        </Texto>
        <DoisBotoes
          sair={fechar}
          fazer={() => !ocupado && fazer(apagar(acao.no.id))}
          rotulo="Apagar"
          vermelho
          desligado={ocupado}
        />
      </>
    )
  }

  return (
    <FolhaModal visivel={!!acao} fechar={fechar}>
      {corpo}
      {erro ? <Texto tom="vermelho">{erro}</Texto> : null}
    </FolhaModal>
  )
}

const estilos = StyleSheet.create({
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
  legenda: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  ponto: { width: 8, height: 8, borderRadius: 4 },
  pequeno: { fontSize: 12, lineHeight: 16 },
  arvore: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  linha: { flexDirection: 'row', alignItems: 'stretch', minHeight: 50 },
  lados: { borderLeftWidth: 1, borderRightWidth: 1 },
  primeira: { borderTopWidth: 1, borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  ultima: { borderBottomWidth: 1, borderBottomLeftRadius: 18, borderBottomRightRadius: 18 },
  cabecalhoDaLista: { gap: 14, marginBottom: 14 },
  // a lista vai até a borda, como a rolagem da Tela
  lista: { flex: 1, marginHorizontal: -18, marginBottom: -30 },
  conteudoDaLista: { paddingHorizontal: 18, paddingBottom: 30 },
  nome: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingLeft: 6,
    paddingRight: 4
  },
  marca: { width: 8, height: 8, borderRadius: 4 },
  seta: { width: 44, alignItems: 'center', justifyContent: 'center' },
  destino: { minHeight: 46, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth }
})
