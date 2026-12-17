import {
  MAX_EXERCICIOS,
  nomePadrao,
  nomeValido,
  respostaPrincipal,
  validarExercicio
} from '@estudaai/core/exercicios'
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native'
import { Campo, Link } from '../../componentes/Formulario'
import { Icone } from '../../componentes/Icone'
import { Botao } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto, Titulo } from '../../componentes/Texto'
import { useExercicios, type ExercicioEditado } from '../../dados/Exercicios'
import { useTema } from '../../tema/TemaProvider'
import { RAIO } from '../../tema/tokens'

/** Conferir (canvas "Gabriel · exercícios do professor"): o adulto vê o que
 *  chegou, corrige, tira, acrescenta e dá nome à lista. Também edita uma
 *  lista que já existe (?lista=id). */
export default function Conferir(): React.JSX.Element {
  const { lista: listaId } = useLocalSearchParams<{ lista?: string }>()
  const ex = useExercicios()
  if (listaId) {
    if (!ex.listas) return <Carregando />
    const lista = ex.listas.find((l) => l.id === listaId)
    if (!lista) return <Redirect href="/questoes" />
    return (
      <Formulario
        key={lista.id}
        listaId={lista.id}
        nomeInicial={lista.nome}
        iniciais={lista.exercicios}
        titulo="Editar a lista"
      />
    )
  }
  if (!ex.chegada) return <Redirect href="/questoes" />
  const n = ex.chegada.prontos.length
  return (
    <Formulario
      nomeInicial={nomePadrao()}
      iniciais={ex.chegada.prontos}
      titulo={n ? `Chegaram ${n} ${n === 1 ? 'exercício' : 'exercícios'}` : 'Digite os exercícios'}
      fora={[
        ...ex.chegada.fora.map((f) => `${f.n}º: ${f.motivo}`),
        ...ex.chegada.deixados,
        ...(ex.chegada.cortada ? ['a resposta da IA acabou no meio'] : [])
      ]}
      digitando={n === 0}
    />
  )
}

function Carregando(): React.JSX.Element {
  const { t } = useTema()
  return (
    <Tela abas={false}>
      <ActivityIndicator color={t.destaque} style={{ marginTop: 40 }} />
    </Tela>
  )
}

function Formulario({
  listaId,
  nomeInicial,
  iniciais,
  titulo,
  fora = [],
  digitando = false
}: {
  listaId?: string
  nomeInicial: string
  iniciais: ExercicioEditado[]
  titulo: string
  fora?: string[]
  digitando?: boolean
}): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const ex = useExercicios()
  const [nome, setNome] = useState(nomeInicial)
  const [itens, setItens] = useState<ExercicioEditado[]>(iniciais)
  /** o que está aberto para editar: posição, 'novo' ou nada */
  const [aberto, setAberto] = useState<number | 'novo' | null>(digitando ? 'novo' : null)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [apagar, setApagar] = useState(false)
  const nomeOk = nomeValido(nome)
  const pode = !!nomeOk && itens.length > 0 && aberto === null && !salvando

  const salvar = async (): Promise<void> => {
    if (!nomeOk) return
    setSalvando(true)
    setErro(null)
    const r = await ex.salvar({ listaId, nome: nomeOk, itens })
    setSalvando(false)
    if (!r.ok) {
      setErro(r.erro)
      return
    }
    if (listaId) router.back()
    else router.replace(`/exercicios/${r.id}` as Href)
  }
  const apagarLista = async (): Promise<void> => {
    if (!listaId) return
    setSalvando(true)
    setErro(null)
    const ok = await ex.apagar(listaId)
    setSalvando(false)
    if (!ok) {
      setErro('Não deu para apagar. Confira a internet e tente de novo.')
      return
    }
    router.back()
  }

  return (
    <Tela abas={false}>
      <View style={estilos.barra}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          onPress={() => router.back()}
          hitSlop={6}
          style={estilos.voltar}
        >
          <Icone nome="voltar" cor={t.texto} />
        </Pressable>
        <Rotulo tom="medio" style={{ fontSize: 13 }}>
          Conferir
        </Rotulo>
      </View>
      <Titulo style={{ fontSize: 30, lineHeight: 34 }}>{titulo}</Titulo>
      {fora.length ? (
        <View style={[estilos.aviso, { borderColor: t.ambarBorda, backgroundColor: t.ambarFundo }]}>
          <Rotulo tom="ambar" style={{ fontSize: 12 }}>
            Ficaram de fora
          </Rotulo>
          {fora.slice(0, 8).map((f, i) => (
            <Texto key={i} tom="medio" style={{ fontSize: 14, lineHeight: 20 }}>
              {f}
            </Texto>
          ))}
          <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
            Dá para acrescentar à mão aqui embaixo.
          </Texto>
        </View>
      ) : null}
      <Campo
        rotulo="Nome da lista"
        placeholder="Ex.: Matemática · tarefa de 9/12"
        value={nome}
        onChangeText={setNome}
        maxLength={120}
        erro={nomeOk ? null : 'Dê um nome à lista.'}
      />

      <View style={{ gap: 8 }}>
        {itens.map((e, i) =>
          aberto === i ? (
            <Editor
              key={i}
              n={i + 1}
              inicial={e}
              aoPronto={(novo) => {
                setItens((xs) => xs.map((x, j) => (j === i ? { ...novo, id: x.id, n: x.n } : x)))
                setAberto(null)
              }}
              aoRemover={() => {
                setItens((xs) => xs.filter((_, j) => j !== i))
                setAberto(null)
              }}
              aoCancelar={() => setAberto(null)}
            />
          ) : (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={`Exercício ${i + 1}: ${e.enunciado}. Resposta ${respostaPrincipal(e)}${e.conferido ? '' : ', da IA, confira'}. Tocar para corrigir.`}
              onPress={() => setAberto(i)}
              disabled={aberto !== null}
              style={({ pressed }) => [
                estilos.cartao,
                {
                  borderColor: e.conferido ? t.borda : t.ambarBorda,
                  backgroundColor: e.conferido ? t.painel : t.ambarFundo,
                  opacity: pressed ? 0.85 : 1
                }
              ]}
            >
              <View style={[estilos.n, { backgroundColor: t.trilho }]}>
                <Numero tom="medio" style={{ fontSize: 13 }}>
                  {i + 1}
                </Numero>
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Texto style={{ fontSize: 15, lineHeight: 21 }}>{e.enunciado}</Texto>
                <Texto
                  style={{ fontSize: 13, lineHeight: 18, color: e.conferido ? t.verde : t.ambar }}
                >
                  Resposta: {respostaPrincipal(e)}
                  {e.unidade ? ` ${e.unidade}` : ''} ·{' '}
                  {e.conferido
                    ? e.deQuem === 'ia'
                      ? 'da IA, conferida'
                      : 'do professor'
                    : 'resposta da IA, confira'}
                </Texto>
              </View>
            </Pressable>
          )
        )}
        {aberto === 'novo' ? (
          <Editor
            // um editor novo (vazio) a cada exercício acrescentado
            key={`novo-${itens.length}`}
            n={itens.length + 1}
            aoPronto={(novo) => {
              setItens((xs) => [...xs, novo])
              // digitando um por um: já abre o próximo
              setAberto(digitando && itens.length + 1 < MAX_EXERCICIOS ? 'novo' : null)
            }}
            aoCancelar={() => setAberto(null)}
            novo
          />
        ) : aberto === null && itens.length < MAX_EXERCICIOS ? (
          <Link aoTocar={() => setAberto('novo')} tom="destaque">
            + Acrescentar um exercício
          </Link>
        ) : null}
      </View>

      {itens.some((e) => !e.conferido) ? (
        <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 19 }}>
          Toque num exercício para corrigir. A resposta “da IA” fica marcada até um adulto conferir.
        </Texto>
      ) : null}

      <View style={{ flex: 1, minHeight: 8 }} />
      {erro ? <Texto tom="vermelho">{erro}</Texto> : null}
      {salvando ? (
        <ActivityIndicator color={t.destaque} style={{ height: 52 }} />
      ) : (
        <Botao
          titulo={listaId ? 'Salvar' : 'Salvar e fazer agora'}
          desligado={!pode}
          aoTocar={() => void salvar()}
        />
      )}
      {listaId && !salvando ? (
        apagar ? (
          <View style={{ gap: 6 }}>
            <Texto tom="medio" style={{ textAlign: 'center', fontSize: 14 }}>
              Apagar a lista e as respostas dela?
            </Texto>
            <View style={estilos.dupla}>
              <View style={{ flex: 1 }}>
                <Link aoTocar={() => setApagar(false)}>Não</Link>
              </View>
              <View style={{ flex: 1 }}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void apagarLista()}
                  style={estilos.apagar}
                >
                  <Texto tom="vermelho" style={{ textAlign: 'center', fontSize: 15 }}>
                    Apagar
                  </Texto>
                </Pressable>
              </View>
            </View>
          </View>
        ) : (
          <Link aoTocar={() => setApagar(true)} tom="fraco">
            Apagar a lista
          </Link>
        )
      ) : null}
    </Tela>
  )
}

/** um exercício aberto para corrigir (ou o novo, digitado) */
function Editor({
  n,
  inicial,
  aoPronto,
  aoRemover,
  aoCancelar,
  novo
}: {
  n: number
  inicial?: ExercicioEditado
  aoPronto: (e: ExercicioEditado) => void
  aoRemover?: () => void
  aoCancelar: () => void
  novo?: boolean
}): React.JSX.Element {
  const { t } = useTema()
  const [enunciado, setEnunciado] = useState(inicial?.enunciado ?? '')
  const [resposta, setResposta] = useState(inicial?.resposta.split('|').join(' | ') ?? '')
  const [unidade, setUnidade] = useState(inicial?.unidade ?? '')
  const [dica, setDica] = useState(inicial?.dica ?? '')
  const [erro, setErro] = useState<string | null>(null)
  const daIa = inicial?.deQuem === 'ia'
  const mudou = useMemo(
    () =>
      !inicial ||
      enunciado.trim() !== inicial.enunciado ||
      resposta
        .split('|')
        .map((r) => r.trim())
        .filter(Boolean)
        .join('|') !== inicial.resposta ||
      (unidade.trim() || null) !== inicial.unidade ||
      (dica.trim() || null) !== inicial.dica,
    [inicial, enunciado, resposta, unidade, dica]
  )

  const pronto = (): void => {
    const v = validarExercicio({
      enunciado,
      resposta,
      unidade,
      dica,
      // um adulto olhou e tocou em Pronto: está conferida
      deQuem: inicial?.deQuem ?? 'professor',
      conferido: true
    })
    if (!v.ok) {
      setErro(`Falta arrumar: ${v.motivo}.`)
      return
    }
    aoPronto(v.exercicio)
  }

  return (
    <View style={[estilos.editor, { borderColor: t.bordaForte, backgroundColor: t.painel }]}>
      <Rotulo tom="destaque" style={{ fontSize: 12 }}>
        {novo ? `Exercício ${n} · novo` : `Exercício ${n}`}
      </Rotulo>
      <Campo
        rotulo="Pergunta"
        placeholder="Ex.: Quanto é 3 × 8?"
        value={enunciado}
        onChangeText={setEnunciado}
        multiline
        maxLength={3000}
        autoFocus={novo}
      />
      <View style={estilos.dupla}>
        <Campo
          rotulo="Resposta"
          placeholder="Ex.: 24"
          value={resposta}
          onChangeText={setResposta}
          maxLength={200}
          style={{ flex: 3 }}
        />
        <Campo
          rotulo="Unidade (opcional)"
          placeholder="Ex.: cm"
          value={unidade}
          onChangeText={setUnidade}
          maxLength={40}
          style={{ flex: 2 }}
        />
      </View>
      <Texto tom="fraco" style={{ fontSize: 12, lineHeight: 17 }}>
        Mais de um jeito certo? Separe com | (ex.: 63 | sessenta e três).
      </Texto>
      <Campo
        rotulo="Dica quando errar (opcional)"
        placeholder="Ex.: Some as dezenas primeiro."
        value={dica}
        onChangeText={setDica}
        multiline
        maxLength={1000}
      />
      {erro ? <Texto tom="vermelho">{erro}</Texto> : null}
      <Botao
        titulo={
          novo ? 'Acrescentar' : daIa && !inicial?.conferido && !mudou ? 'Está certa' : 'Pronto'
        }
        aoTocar={pronto}
      />
      <View style={estilos.dupla}>
        <View style={{ flex: 1 }}>
          <Link aoTocar={aoCancelar}>{novo ? 'Fechar' : 'Cancelar'}</Link>
        </View>
        {aoRemover ? (
          <View style={{ flex: 1 }}>
            <Pressable accessibilityRole="button" onPress={aoRemover} style={estilos.apagar}>
              <Texto tom="vermelho" style={{ textAlign: 'center', fontSize: 15 }}>
                Tirar da lista
              </Texto>
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  )
}

const estilos = StyleSheet.create({
  barra: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  voltar: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -12
  },
  aviso: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 6 },
  cartao: {
    flexDirection: 'row',
    gap: 12,
    borderWidth: 1,
    borderRadius: RAIO.medio,
    padding: 12,
    alignItems: 'flex-start'
  },
  n: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  editor: { borderWidth: 1.5, borderRadius: RAIO.medio, padding: 14, gap: 10 },
  dupla: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  apagar: { minHeight: 44, justifyContent: 'center' }
})
