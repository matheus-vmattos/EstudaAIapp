import {
  agruparLinks,
  EXPLICACAO_DO_TIPO,
  filtrarLinks,
  linkCerto,
  SIGLA_DO_TIPO,
  siteDoLink,
  tipoDoLink,
  type GrupoDeLinks,
  type LinkGuardado,
  type MateriaDoLink,
  type TipoDoLink
} from '@estudaai/core/links'
import * as Clipboard from 'expo-clipboard'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View
} from 'react-native'
import { Icone } from '../../componentes/Icone'
import { Botao } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto } from '../../componentes/Texto'
import { useLinks, type NovoLink } from '../../dados/links'
import { useTema } from '../../tema/TemaProvider'
import { FONTES, RAIO } from '../../tema/tokens'

const FILTROS: { nome: string; tipo: TipoDoLink | null }[] = [
  { nome: 'Todos', tipo: null },
  { nome: 'Vídeos', tipo: 'video' },
  { nome: 'PDFs', tipo: 'pdf' },
  { nome: 'Leis', tipo: 'lei' }
]
const pct = (f: number): string => `${Math.round(f * 100)}%`

/** uma linha da lista: o nome da matéria ou um link dela */
type Linha =
  | { chave: string; tipo: 'materia'; materia: GrupoDeLinks['materia'] }
  | { chave: string; tipo: 'link'; link: LinkGuardado }

/** os grupos viram linhas para a lista só montar as que aparecem na tela
 *  (com 2.000 links, montar tudo travava a aba 1 a 2 s) */
const emLinhas = (grupos: GrupoDeLinks[]): Linha[] =>
  grupos.flatMap((g): Linha[] => [
    { chave: `m:${g.materia?.id ?? 'sem'}`, tipo: 'materia', materia: g.materia },
    ...g.links.map((l): Linha => ({ chave: l.id, tipo: 'link', link: l }))
  ])

/** Links: vídeos, PDFs, leis e sites guardados por matéria. Tocar abre. */
export default function Links(): React.JSX.Element {
  const { t } = useTema()
  const { links, materias, erro, recarregar, guardar, apagar } = useLinks()
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<TipoDoLink | null>(null)
  // undefined = folha fechada; null = link novo
  const [editando, setEditando] = useState<LinkGuardado | null | undefined>(undefined)
  const [opcoes, setOpcoes] = useState<LinkGuardado | null>(null)
  // compartilhado de outro app (YouTube, navegador): abre a folha já preenchida
  const router = useRouter()
  const params = useLocalSearchParams<{ novo?: string; nome?: string }>()
  const [inicial, setInicial] = useState<{ url: string; titulo: string } | null>(null)
  useEffect(() => {
    if (!params.novo) return
    setInicial({ url: params.novo, titulo: params.nome ?? '' })
    setOpcoes(null)
    setEditando(null)
    router.setParams({ novo: undefined, nome: undefined })
  }, [params.novo, params.nome, router])

  const grupos = useMemo(
    () => (links ? agruparLinks(filtrarLinks(links, materias, busca, filtro), materias) : []),
    [links, materias, busca, filtro]
  )
  const linhas = useMemo(() => emLinhas(grupos), [grupos])
  const abrir = useCallback((url: string): void => {
    void Linking.openURL(url).catch(() => undefined)
  }, [])

  const cabecalho = (
    <View style={estilos.cabecalhoDaLista}>
      <View style={estilos.topo}>
        <Rotulo tom="texto" style={{ fontSize: 20, letterSpacing: 3, flex: 1 }}>
          Links
        </Rotulo>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Guardar link"
          onPress={() => setEditando(null)}
          style={[estilos.mais, { backgroundColor: t.destaque }]}
        >
          <Icone nome="mais" cor={t.acaoTexto} tamanho={20} />
        </Pressable>
      </View>

      <View
        style={[
          estilos.busca,
          { borderColor: busca ? t.bordaForte : t.borda, backgroundColor: t.painel }
        ]}
      >
        <Icone nome="busca" cor={t.fraco} tamanho={18} />
        <TextInput
          value={busca}
          onChangeText={setBusca}
          placeholder="Buscar link ou matéria"
          placeholderTextColor={t.fraco}
          selectionColor={t.destaque}
          accessibilityLabel="Buscar link ou matéria"
          autoCorrect={false}
          style={[estilos.entrada, { color: t.texto }, Platform.OS === 'web' && SEM_CONTORNO]}
        />
        {busca ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Limpar busca"
            onPress={() => setBusca('')}
            hitSlop={8}
            style={estilos.limpar}
          >
            <Icone nome="fechar" cor={t.medio} tamanho={16} />
          </Pressable>
        ) : null}
      </View>

      <View style={estilos.filtros}>
        {FILTROS.map((f) => {
          const ligado = filtro === f.tipo
          return (
            <Pressable
              key={f.nome}
              accessibilityRole="button"
              accessibilityState={{ selected: ligado }}
              aria-pressed={ligado}
              // 36 de altura + 4 em cima e embaixo = 44, o mínimo para o dedo
              hitSlop={{ top: 4, bottom: 4 }}
              onPress={() => setFiltro(f.tipo)}
              style={[
                estilos.filtro,
                ligado
                  ? {
                      borderWidth: 1.5,
                      borderColor: t.bordaForte,
                      backgroundColor: t.destaqueFundo
                    }
                  : { borderColor: t.borda }
              ]}
            >
              <Numero tom={ligado ? 'destaque' : 'medio'} style={{ fontSize: 12 }}>
                {f.nome}
              </Numero>
            </Pressable>
          )
        })}
      </View>

      {!links ? (
        erro ? (
          <View style={{ gap: 12 }}>
            <Texto tom="medio">{erro}</Texto>
            <Botao titulo="Tentar de novo" aoTocar={recarregar} />
          </View>
        ) : (
          <ActivityIndicator color={t.destaque} style={{ marginTop: 24 }} />
        )
      ) : !links.length ? (
        <View style={[estilos.vazio, { borderColor: t.borda, backgroundColor: t.painel }]}>
          <Icone nome="links" cor={t.destaque} tamanho={32} />
          <Texto tom="medio" style={{ textAlign: 'center', lineHeight: 22 }}>
            Guarde aqui os vídeos, PDFs e leis que você usa para estudar. Toque em + e cole o link.
          </Texto>
        </View>
      ) : !grupos.length ? (
        <Texto tom="medio">Nenhum link com esse filtro.</Texto>
      ) : null}
    </View>
  )

  return (
    <Tela rolar={false}>
      <FlatList
        data={links && grupos.length ? linhas : []}
        keyExtractor={(l) => l.chave}
        ListHeaderComponent={cabecalho}
        renderItem={({ item }) =>
          item.tipo === 'materia' ? (
            <CabecalhoDaMateria materia={item.materia} />
          ) : (
            <LinhaDoLink link={item.link} abrir={abrir} opcoes={setOpcoes} />
          )
        }
        keyboardShouldPersistTaps="handled"
        initialNumToRender={20}
        windowSize={7}
        style={estilos.lista}
        contentContainerStyle={estilos.conteudoDaLista}
      />

      <FolhaDoLink
        visivel={editando !== undefined}
        link={editando ?? null}
        inicial={inicial}
        materias={materias}
        fechar={() => {
          setEditando(undefined)
          setInicial(null)
        }}
        guardar={guardar}
      />
      <FolhaDeOpcoes
        link={opcoes}
        fechar={() => setOpcoes(null)}
        abrir={abrir}
        editar={(l) => {
          setOpcoes(null)
          setEditando(l)
        }}
        apagar={apagar}
      />
    </Tela>
  )
}

function CabecalhoDaMateria({ materia }: { materia: GrupoDeLinks['materia'] }): React.JSX.Element {
  return (
    <View style={[estilos.cabecalho, { marginTop: 14 }]}>
      <Rotulo tom="fraco" style={{ fontSize: 13, flex: 1 }} numberOfLines={1}>
        {materia?.nome ?? 'Sem matéria'}
      </Rotulo>
      {materia ? (
        <Numero tom="fraco" style={{ fontSize: 11 }}>
          {pct(materia.peso)} da nota
        </Numero>
      ) : null}
    </View>
  )
}

/** memo: buscar ou filtrar não remonta os links que continuam na tela */
const LinhaDoLink = memo(function LinhaDoLink({
  link: l,
  abrir,
  opcoes
}: {
  link: LinkGuardado
  abrir: (url: string) => void
  opcoes: (l: LinkGuardado) => void
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <View style={[estilos.link, { marginTop: 8, borderColor: t.borda, backgroundColor: t.painel }]}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${l.titulo}, ${SIGLA_DO_TIPO[l.tipo]}, abre ${siteDoLink(l.url)}`}
        onPress={() => abrir(l.url)}
        style={estilos.abrir}
      >
        <Selo tipo={l.tipo} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Texto
            numberOfLines={2}
            style={{ fontSize: 15, lineHeight: 20, fontFamily: FONTES.textoMedio }}
          >
            {l.titulo}
          </Texto>
          <Numero tom="fraco" numberOfLines={1} style={{ fontSize: 11 }}>
            {siteDoLink(l.url)}
          </Numero>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Opções de ${l.titulo}`}
        onPress={() => opcoes(l)}
        style={estilos.opcoes}
      >
        <Icone nome="opcoes" cor={t.fraco} tamanho={18} />
      </Pressable>
    </View>
  )
})

function Selo({ tipo, pequeno }: { tipo: TipoDoLink; pequeno?: boolean }): React.JSX.Element {
  const { t } = useTema()
  const [cor, fundo] =
    tipo === 'video'
      ? [t.vermelho, t.vermelhoFundo]
      : tipo === 'pdf'
        ? [t.ambar, t.ambarFundo]
        : tipo === 'lei'
          ? [t.verde, t.verdeFundo]
          : [t.destaque, t.destaqueFundo]
  return (
    <View style={[pequeno ? estilos.seloPequeno : estilos.selo, { backgroundColor: fundo }]}>
      <Numero style={{ fontSize: 11, color: cor }}>{SIGLA_DO_TIPO[tipo]}</Numero>
    </View>
  )
}

/** Guardar (link novo) ou editar: link, nome e matéria */
function FolhaDoLink({
  visivel,
  link,
  inicial,
  materias,
  fechar,
  guardar
}: {
  visivel: boolean
  link: LinkGuardado | null
  /** veio de outro app: link e nome já preenchidos */
  inicial: { url: string; titulo: string } | null
  materias: MateriaDoLink[]
  fechar: () => void
  guardar: (l: NovoLink, id?: string) => Promise<string | null>
}): React.JSX.Element {
  const { t } = useTema()
  const [url, setUrl] = useState('')
  const [titulo, setTitulo] = useState('')
  const [materiaId, setMateriaId] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [aberta, setAberta] = useState(false)

  // a cada abertura, começa do link (ou vazio)
  if (visivel !== aberta) {
    setAberta(visivel)
    if (visivel) {
      setUrl(link?.url ?? inicial?.url ?? '')
      setTitulo(link?.titulo ?? inicial?.titulo ?? '')
      setMateriaId(link?.materiaId ?? null)
      setErro(null)
      setSalvando(false)
    }
  }

  const certo = linkCerto(url)
  const tipo = certo ? tipoDoLink(certo) : null
  const opcoes = [
    ...[...materias].sort((a, b) => b.peso - a.peso).map((m) => ({ id: m.id, nome: m.nome })),
    { id: null, nome: 'Sem matéria' }
  ]

  const colar = async (): Promise<void> => {
    const texto = await Clipboard.getStringAsync().catch(() => '')
    // pega o primeiro link do que foi copiado (há apps que copiam "título + link")
    const achado = /https?:\/\/\S+/i.exec(texto)?.[0] ?? texto.trim()
    if (achado) {
      setUrl(achado)
      setErro(null)
    } else setErro('Não há link copiado. Copie o link no YouTube ou no navegador.')
  }

  const salvar = async (): Promise<void> => {
    if (!certo) {
      setErro('Isso não parece um link de site (ex.: youtube.com/…).')
      return
    }
    setSalvando(true)
    const nome = titulo.trim() || siteDoLink(certo)
    const falhou = await guardar({ url: certo, titulo: nome.slice(0, 200), materiaId }, link?.id)
    setSalvando(false)
    if (falhou) setErro(falhou)
    else fechar()
  }

  return (
    <Modal visible={visivel} transparent animationType="fade" onRequestClose={fechar}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={estilos.veu}
      >
        <Pressable accessibilityLabel="Fechar" style={{ flex: 1 }} onPress={fechar} />
        <View style={[estilos.folha, { backgroundColor: t.folha, borderColor: t.borda }]}>
          <View style={[estilos.alca, { backgroundColor: t.trilho }]} />
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }}>
            <Rotulo style={{ fontSize: 15 }}>{link ? 'Editar link' : 'Guardar link'}</Rotulo>

            <View style={{ gap: 6 }}>
              <Rotulo tom="medio" style={{ fontSize: 12 }}>
                Link
              </Rotulo>
              <View style={estilos.linha}>
                <TextInput
                  value={url}
                  onChangeText={(v) => {
                    setUrl(v)
                    setErro(null)
                  }}
                  placeholder="youtube.com/…"
                  placeholderTextColor={t.fraco}
                  selectionColor={t.destaque}
                  keyboardType="url"
                  autoCapitalize="none"
                  autoCorrect={false}
                  accessibilityLabel="Link"
                  style={[
                    estilos.campo,
                    estilos.campoUrl,
                    {
                      color: t.texto,
                      borderColor: erro ? t.vermelho : t.borda,
                      backgroundColor: t.painel
                    },
                    Platform.OS === 'web' && SEM_CONTORNO
                  ]}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Colar link"
                  onPress={() => void colar()}
                  style={[
                    estilos.colar,
                    { borderColor: t.bordaForte, backgroundColor: t.destaqueFundo }
                  ]}
                >
                  <Rotulo style={{ fontSize: 14 }}>Colar</Rotulo>
                </Pressable>
              </View>
              {tipo ? (
                <View style={estilos.linha}>
                  <Selo tipo={tipo} pequeno />
                  <Texto tom="medio" style={{ fontSize: 14 }}>
                    {EXPLICACAO_DO_TIPO[tipo]}
                  </Texto>
                </View>
              ) : null}
            </View>

            <View style={{ gap: 6 }}>
              <Rotulo tom="medio" style={{ fontSize: 12 }}>
                Nome que você vê
              </Rotulo>
              <TextInput
                value={titulo}
                onChangeText={setTitulo}
                placeholder={certo ? siteDoLink(certo) : 'Ex.: Pronomes'}
                placeholderTextColor={t.fraco}
                selectionColor={t.destaque}
                maxLength={200}
                accessibilityLabel="Nome que você vê"
                style={[
                  estilos.campo,
                  { color: t.texto, borderColor: t.borda, backgroundColor: t.painel },
                  Platform.OS === 'web' && SEM_CONTORNO
                ]}
              />
            </View>

            <View style={{ gap: 8 }}>
              <Rotulo tom="medio" style={{ fontSize: 12 }}>
                Matéria
              </Rotulo>
              <View style={estilos.chips}>
                {opcoes.map((m) => {
                  const ligada = materiaId === m.id
                  return (
                    <Pressable
                      key={m.id ?? 'sem'}
                      accessibilityRole="button"
                      accessibilityState={{ selected: ligada }}
                      aria-pressed={ligada}
                      // 36 de altura + 4 em cima e embaixo = 44, o mínimo para o dedo
                      hitSlop={{ top: 4, bottom: 4 }}
                      onPress={() => setMateriaId(m.id)}
                      style={[
                        estilos.chip,
                        ligada
                          ? {
                              borderWidth: 1.5,
                              borderColor: t.bordaForte,
                              backgroundColor: t.destaqueFundo
                            }
                          : { borderColor: t.borda }
                      ]}
                    >
                      <Texto
                        tom={ligada ? 'destaque' : 'texto'}
                        style={{ fontSize: 13, lineHeight: 18 }}
                      >
                        {m.nome}
                      </Texto>
                    </Pressable>
                  )
                })}
              </View>
            </View>

            {erro ? <Texto tom="vermelho">{erro}</Texto> : null}
            <Botao
              titulo={salvando ? 'Salvando…' : link ? 'Salvar' : 'Guardar'}
              aoTocar={() => void salvar()}
              desligado={salvando}
            />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

/** ⋯ de um link: abrir, editar, apagar (com confirmação) */
function FolhaDeOpcoes({
  link,
  fechar,
  abrir,
  editar,
  apagar
}: {
  link: LinkGuardado | null
  fechar: () => void
  abrir: (url: string) => void
  editar: (l: LinkGuardado) => void
  apagar: (id: string) => Promise<string | null>
}): React.JSX.Element {
  const { t } = useTema()
  const [confirmando, setConfirmando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [ultimo, setUltimo] = useState<string | null>(null)
  if ((link?.id ?? null) !== ultimo) {
    setUltimo(link?.id ?? null)
    setConfirmando(false)
    setErro(null)
  }
  return (
    <Modal visible={!!link} transparent animationType="fade" onRequestClose={fechar}>
      <View style={estilos.veu}>
        <Pressable accessibilityLabel="Fechar" style={{ flex: 1 }} onPress={fechar} />
        <View style={[estilos.folha, { backgroundColor: t.folha, borderColor: t.borda, gap: 8 }]}>
          <View style={[estilos.alca, { backgroundColor: t.trilho }]} />
          <Texto style={{ fontSize: 16, fontFamily: FONTES.textoMedio }}>{link?.titulo}</Texto>
          <Numero tom="fraco" style={{ fontSize: 11 }} numberOfLines={2}>
            {link?.url}
          </Numero>
          {!confirmando ? (
            <>
              <Opcao
                rotulo="Abrir no navegador"
                icone="abrir"
                aoTocar={() => {
                  if (link) abrir(link.url)
                  fechar()
                }}
              />
              <Opcao
                rotulo="Editar nome, link ou matéria"
                icone="notas"
                aoTocar={() => link && editar(link)}
              />
              <Opcao
                rotulo="Apagar link"
                icone="fechar"
                vermelho
                aoTocar={() => setConfirmando(true)}
              />
            </>
          ) : (
            <>
              <Texto tom="medio" style={{ paddingVertical: 8, lineHeight: 22 }}>
                Apagar este link? O site continua lá; só sai da sua lista.
              </Texto>
              {erro ? <Texto tom="vermelho">{erro}</Texto> : null}
              <View style={estilos.linha}>
                <Pressable
                  accessibilityRole="button"
                  onPress={fechar}
                  style={[estilos.confirma, { borderWidth: 1, borderColor: t.borda }]}
                >
                  <Texto>Cancelar</Texto>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Confirmar apagar"
                  onPress={() => {
                    if (!link) return
                    void apagar(link.id).then((falhou) => (falhou ? setErro(falhou) : fechar()))
                  }}
                  style={[estilos.confirma, { backgroundColor: t.vermelho }]}
                >
                  <Texto style={{ color: '#fff' }}>Apagar</Texto>
                </Pressable>
              </View>
            </>
          )}
        </View>
      </View>
    </Modal>
  )
}

function Opcao({
  rotulo,
  icone,
  vermelho,
  aoTocar
}: {
  rotulo: string
  icone: 'abrir' | 'notas' | 'fechar'
  vermelho?: boolean
  aoTocar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={aoTocar}
      style={[estilos.opcao, { borderBottomColor: t.borda }]}
    >
      <Icone nome={icone} cor={vermelho ? t.vermelho : t.medio} tamanho={18} />
      <Texto tom={vermelho ? 'vermelho' : 'texto'} style={{ fontSize: 16 }}>
        {rotulo}
      </Texto>
    </Pressable>
  )
}

const SEM_CONTORNO = { outlineStyle: 'none' } as object

const estilos = StyleSheet.create({
  topo: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  mais: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center'
  },
  busca: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1
  },
  entrada: { flex: 1, minWidth: 0, fontSize: 16, height: 46 },
  limpar: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  filtros: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  filtro: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  vazio: { alignItems: 'center', gap: 12, padding: 24, borderRadius: 20, borderWidth: 1 },
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cabecalhoDaLista: { gap: 14 },
  // a lista vai até a borda e passa por baixo da barra de abas, como a rolagem da Tela
  lista: { flex: 1, marginHorizontal: -18, marginBottom: -110 },
  conteudoDaLista: { paddingHorizontal: 18, paddingBottom: 110 },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    borderRadius: 16,
    borderWidth: 1,
    paddingLeft: 12
  },
  abrir: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10
  },
  opcoes: { width: 44, height: 52, alignItems: 'center', justifyContent: 'center' },
  selo: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  seloPequeno: {
    height: 24,
    paddingHorizontal: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center'
  },
  veu: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  folha: {
    maxHeight: '88%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingTop: 10,
    paddingHorizontal: 18,
    paddingBottom: 28,
    gap: 12,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center'
  },
  alca: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  campo: { height: 50, borderRadius: 14, borderWidth: 1, paddingHorizontal: 12, fontSize: 16 },
  campoUrl: { flex: 1, minWidth: 0, fontFamily: FONTES.numero, fontSize: 13 },
  colar: {
    height: 50,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  opcao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    borderBottomWidth: StyleSheet.hairlineWidth
  },
  confirma: {
    flex: 1,
    height: 50,
    borderRadius: RAIO.medio,
    alignItems: 'center',
    justifyContent: 'center'
  }
})
