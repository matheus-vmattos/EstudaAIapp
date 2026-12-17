import {
  guardadaHa,
  juntarNaAtividade,
  lerAtividadeDaIa,
  pedidoDeAtividade,
  quantasQuestoes,
  questaoCorrigida,
  questaoEscrita,
  resumoDaQuestao,
  QUANTAS_NA_ATIVIDADE,
  type PrazoDoRascunho
} from '@estudaai/core/turmas'
import type { Questao } from '@estudaai/core/tipos'
import * as Clipboard from 'expo-clipboard'
import * as Linking from 'expo-linking'
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native'
import { Campo } from '../../componentes/Formulario'
import { IAS } from '../../componentes/GerarComIa'
import { Icone } from '../../componentes/Icone'
import { Botao, Painel } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto } from '../../componentes/Texto'
import { Abas, Secundario, Topo } from '../../componentes/Turmas'
import {
  apagarRascunho,
  guardarRascunho,
  lerRascunho,
  tirarChegada
} from '../../dados/rascunhoDaAtividade'
import { criarAtividade, useTurmas } from '../../dados/Turmas'
import { useTema } from '../../tema/TemaProvider'
import { FONTES, RAIO } from '../../tema/tokens'

type Modo = 'ia' | 'escrever'
type Prazo = PrazoDoRascunho
/** na lista de conferir, antes de "Ver as outras" */
const VISIVEIS = 4
const LETRAS = ['A', 'B', 'C', 'D', 'E']

const prazoEm = (p: Prazo): string | null => {
  if (p === 'sem') return null
  const d = new Date(Date.now() + Number(p) * 86_400_000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Nova atividade (canvas "Turmas · reforma", tela 1): fica guardada no
 *  aparelho enquanto o professor vai à IA. O que chega (colado ou pelo
 *  Compartilhar) entra numa lista para conferir, corrigir ou tirar cada
 *  questão antes de publicar. */
export default function NovaAtividade(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { turma: turmaId } = useLocalSearchParams<{ turma: string }>()
  const { turmas, recarregar } = useTurmas()
  const turma = turmas?.find((x) => x.id === turmaId && x.papel === 'professor')
  const [nome, setNome] = useState('')
  const [prazo, setPrazo] = useState<Prazo>('7')
  const [questoes, setQuestoes] = useState<Questao[]>([])
  const [modo, setModo] = useState<Modo>('ia')
  // com questões, "Pedir mais" e "Escrever uma" abrem o painel embaixo
  const [aberto, setAberto] = useState<Modo | null>(null)
  const [corrigindo, setCorrigindo] = useState<number | null>(null)
  const [todas, setTodas] = useState(false)
  const [chegaram, setChegaram] = useState<{ n: number; de: 'compartilhar' | 'colar' } | null>(null)
  const [guardadaEm, setGuardadaEm] = useState<number | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [indo, setIndo] = useState(false)
  // o rascunho só é gravado depois de lido (senão o vazio apagaria o guardado)
  const lido = useRef(false)
  const gravadoEm = useRef(0)

  // abre (e, ao voltar para a tela, relê) o que está guardado: o
  // Compartilhar pode ter posto questões nele enquanto estava fora
  useFocusEffect(
    useCallback(() => {
      let vale = true
      void (async () => {
        const r = await lerRascunho(turmaId)
        const n = await tirarChegada(turmaId)
        if (!vale) return
        if (r && r.em > gravadoEm.current) {
          gravadoEm.current = r.em
          setNome(r.nome)
          setPrazo(r.prazo)
          setQuestoes(r.questoes)
          setGuardadaEm(r.em)
        }
        if (n) {
          setChegaram({ n, de: 'compartilhar' })
          setAberto(null)
        }
        lido.current = true
      })()
      return () => {
        vale = false
      }
    }, [turmaId])
  )

  useEffect(() => {
    if (!lido.current || !turma) return
    const vazio = !nome.trim() && !questoes.length
    const id = setTimeout(() => {
      if (vazio) {
        void apagarRascunho(turma.id)
        setGuardadaEm(null)
        return
      }
      const em = Date.now()
      gravadoEm.current = em
      setGuardadaEm(em)
      void guardarRascunho({ turmaId: turma.id, turmaNome: turma.nome, nome, prazo, questoes, em })
    }, 400)
    return () => clearTimeout(id)
  }, [nome, prazo, questoes, turma])

  if (turmas && !turma) return <Redirect href={'/turmas' as Href} />

  const publicar = async (): Promise<void> => {
    if (!turma) return
    if (!nome.trim()) {
      setErro('Dê um nome à atividade.')
      return
    }
    setIndo(true)
    const ok = await criarAtividade({ turmaId: turma.id, nome, questoes, prazo: prazoEm(prazo) })
    setIndo(false)
    if (!ok) {
      setErro(
        'Não deu para publicar. Confira a internet e tente de novo. A atividade continua guardada.'
      )
      return
    }
    lido.current = false
    await apagarRascunho(turma.id)
    recarregar()
    router.back()
  }

  const chegou = (qs: Questao[], tema: string): void => {
    const r = juntarNaAtividade(questoes, qs)
    setQuestoes(r.questoes)
    if (!nome.trim() && tema) setNome(tema)
    setChegaram({ n: r.entraram, de: 'colar' })
    setAberto(null)
    if (r.sobraram) setErro(`${quantasQuestoes(r.sobraram)} ficaram de fora: o limite é 60.`)
  }
  const tirar = (i: number): void => {
    setCorrigindo(null)
    setQuestoes((qs) => qs.filter((_, j) => j !== i))
  }
  const visiveis = todas || questoes.length <= VISIVEIS + 1 ? questoes : questoes.slice(0, VISIVEIS)

  return (
    <Tela abas={false}>
      <Topo
        titulo="Nova atividade"
        direita={
          guardadaEm ? (
            <View
              accessibilityLabel={`Atividade ${guardadaHa(guardadaEm)}`}
              style={estilos.guardada}
            >
              <Icone nome="guardado" cor={t.verde} tamanho={15} />
              <Texto tom="verde" style={{ fontSize: 12 }}>
                Guardada
              </Texto>
            </View>
          ) : null
        }
      />
      <Texto tom="fraco" style={{ fontSize: 13, marginTop: -8 }}>
        para {turma?.nome ?? '…'}
        {questoes.length ? ` · ${quantasQuestoes(questoes.length)}` : ''}
      </Texto>
      <Campo
        rotulo="Nome da atividade"
        placeholder="Multiplicação de frações"
        value={nome}
        onChangeText={(v) => {
          setNome(v)
          setErro(null)
        }}
        maxLength={120}
      />
      <View style={{ gap: 6 }}>
        <Rotulo tom="medio" style={{ fontSize: 12 }}>
          Prazo
        </Rotulo>
        <Abas<Prazo>
          rotulo="Prazo"
          atual={prazo}
          mudar={setPrazo}
          opcoes={[
            { valor: 'sem', nome: 'Sem prazo' },
            { valor: '3', nome: 'Em 3 dias' },
            { valor: '7', nome: 'Em 7 dias' }
          ]}
        />
      </View>

      {chegaram && chegaram.n > 0 ? (
        <View
          accessibilityLiveRegion="polite"
          style={[estilos.chegaram, { borderColor: t.verde, backgroundColor: t.verdeFundo }]}
        >
          <Icone nome="feito" cor={t.verde} tamanho={20} />
          <View style={{ flex: 1 }}>
            <Texto style={{ fontSize: 15, lineHeight: 20 }}>
              {chegaram.n === 1
                ? 'Chegou 1 questão da sua IA'
                : `Chegaram ${chegaram.n} questões da sua IA`}
            </Texto>
            <Texto tom="medio" style={{ fontSize: 13, lineHeight: 18 }}>
              {chegaram.de === 'compartilhar' ? 'Vieram pelo Compartilhar. ' : ''}Confira, corrija
              ou tire antes de publicar.
            </Texto>
          </View>
        </View>
      ) : null}

      {questoes.length ? (
        <>
          <Rotulo tom="fraco" style={{ fontSize: 12 }}>
            {`Confira · ${quantasQuestoes(questoes.length)}`}
          </Rotulo>
          <Painel style={{ gap: 0, paddingVertical: 4 }}>
            {visiveis.map((q, i) =>
              corrigindo === i ? (
                <View
                  key={i}
                  style={[
                    estilos.corrigindo,
                    i > 0 && { borderTopColor: t.borda, borderTopWidth: StyleSheet.hairlineWidth }
                  ]}
                >
                  <Rotulo tom="medio" style={{ fontSize: 12 }}>
                    {`Corrigir a questão ${i + 1}`}
                  </Rotulo>
                  <EscreverQuestao
                    inicial={q}
                    titulo="Guardar a correção"
                    aoPor={(nova) => {
                      setQuestoes((qs) =>
                        qs.map((x, j) => (j === i ? questaoCorrigida(x, nova) : x))
                      )
                      setCorrigindo(null)
                    }}
                    aoCancelar={() => setCorrigindo(null)}
                  />
                </View>
              ) : (
                <View
                  key={i}
                  style={[
                    estilos.questao,
                    i > 0 && { borderTopColor: t.borda, borderTopWidth: StyleSheet.hairlineWidth }
                  ]}
                >
                  <Numero tom="fraco" style={{ width: 22, fontSize: 13 }}>
                    {i + 1}
                  </Numero>
                  <View style={{ flex: 1 }}>
                    <Texto style={{ fontSize: 14, lineHeight: 19 }} numberOfLines={2}>
                      {q.enunciado}
                    </Texto>
                    <Texto tom="fraco" style={{ fontSize: 12, lineHeight: 17 }}>
                      {resumoDaQuestao(q)}
                    </Texto>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Corrigir a questão ${i + 1}`}
                    onPress={() => {
                      setAberto(null)
                      setCorrigindo(i)
                    }}
                    style={[estilos.acao, { borderColor: t.borda }]}
                  >
                    <Icone nome="lapis" cor={t.medio} tamanho={17} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Tirar a questão ${i + 1}`}
                    onPress={() => tirar(i)}
                    style={[estilos.acao, { borderColor: t.borda }]}
                  >
                    <Icone nome="lixo" cor={t.medio} tamanho={17} />
                  </Pressable>
                </View>
              )
            )}
            {visiveis.length < questoes.length ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setTodas(true)}
                style={[estilos.verMais, { borderTopColor: t.borda }]}
              >
                <Texto tom="destaque" style={{ fontSize: 14 }}>
                  Ver as outras {questoes.length - visiveis.length}
                </Texto>
              </Pressable>
            ) : null}
          </Painel>
          <View style={estilos.dupla}>
            <View style={{ flex: 1 }}>
              <Secundario
                titulo="Pedir mais"
                icone="copiar"
                aoTocar={() => {
                  setCorrigindo(null)
                  setAberto((a) => (a === 'ia' ? null : 'ia'))
                }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Secundario
                titulo="Escrever uma"
                icone="lapis"
                aoTocar={() => {
                  setCorrigindo(null)
                  setAberto((a) => (a === 'escrever' ? null : 'escrever'))
                }}
              />
            </View>
          </View>
          {aberto === 'ia' ? <GerarComIa temaInicial={nome} aoChegar={chegou} /> : null}
          {aberto === 'escrever' ? (
            <EscreverQuestao
              aoPor={(q) => setQuestoes((atual) => juntarNaAtividade(atual, [q]).questoes)}
            />
          ) : null}
        </>
      ) : (
        <>
          <Rotulo tom="medio" style={{ fontSize: 12 }}>
            As questões
          </Rotulo>
          <Abas<Modo>
            rotulo="Como pôr as questões"
            atual={modo}
            mudar={setModo}
            opcoes={[
              { valor: 'ia', nome: 'Gerar com a sua IA' },
              { valor: 'escrever', nome: 'Escrever' }
            ]}
          />
          {modo === 'ia' ? (
            <GerarComIa temaInicial={nome} aoChegar={chegou} />
          ) : (
            <EscreverQuestao aoPor={(q) => setQuestoes((atual) => [...atual, q])} />
          )}
          <Texto tom="fraco" style={{ fontSize: 12, lineHeight: 17 }}>
            A atividade fica guardada enquanto você vai à IA: sair do app não perde nada.
          </Texto>
        </>
      )}

      {erro ? <Texto tom="vermelho">{erro}</Texto> : null}
      <Botao
        titulo={
          indo
            ? 'Publicando…'
            : questoes.length
              ? `Publicar ${quantasQuestoes(questoes.length)}`
              : 'Publicar'
        }
        desligado={indo || !questoes.length || corrigindo !== null}
        aoTocar={() => void publicar()}
      />
      <Texto tom="fraco" style={{ fontSize: 12, lineHeight: 17, textAlign: 'center' }}>
        A turma toda recebe. O gabarito só aparece para o aluno depois que ele entrega.
      </Texto>
    </Tela>
  )
}

function GerarComIa({
  temaInicial,
  aoChegar
}: {
  temaInicial: string
  aoChegar: (q: Questao[], tema: string) => void
}): React.JSX.Element {
  const { t } = useTema()
  const [tema, setTema] = useState('')
  const [publico, setPublico] = useState('')
  const [quantas, setQuantas] = useState<number>(10)
  const [copiado, setCopiado] = useState(false)
  const [colado, setColado] = useState('')
  const [aviso, setAviso] = useState<{ tom: 'verde' | 'vermelho'; texto: string } | null>(null)
  const temaFinal = tema.trim() || temaInicial.trim()

  const copiar = async (): Promise<void> => {
    if (!temaFinal) {
      setAviso({ tom: 'vermelho', texto: 'Escreva o tema (ou o nome da atividade) primeiro.' })
      return
    }
    await Clipboard.setStringAsync(
      pedidoDeAtividade({ tema: temaFinal, quantidade: quantas, publico })
    )
    setCopiado(true)
    setAviso(null)
  }
  const ler = (texto: string): void => {
    const r = lerAtividadeDaIa(texto)
    if (!r.ok) {
      setAviso({ tom: 'vermelho', texto: r.erro })
      return
    }
    setColado('')
    setAviso(null)
    aoChegar(r.questoes, r.tema)
  }

  return (
    <Painel style={{ gap: 12 }}>
      <Campo
        rotulo="Tema"
        placeholder={temaInicial || 'Multiplicação de frações'}
        value={tema}
        onChangeText={setTema}
        maxLength={200}
      />
      <Campo
        rotulo="Para quem"
        placeholder="alunos do 8º ano"
        value={publico}
        onChangeText={setPublico}
        maxLength={120}
      />
      <Abas<string>
        rotulo="Quantas questões"
        atual={String(quantas)}
        mudar={(v) => setQuantas(Number(v))}
        opcoes={QUANTAS_NA_ATIVIDADE.map((n) => ({ valor: String(n), nome: `${n} questões` }))}
      />
      <Secundario
        titulo={copiado ? 'Pedido copiado' : '1. Copiar o pedido'}
        icone={copiado ? 'feito' : 'copiar'}
        aoTocar={() => void copiar()}
      />
      {copiado ? (
        <>
          <Texto tom="medio" style={{ fontSize: 14, lineHeight: 20 }}>
            2. Abra a sua IA, cole o pedido e envie (a conta grátis serve).
          </Texto>
          <View style={estilos.dupla}>
            {IAS.map((ia) => (
              <View key={ia.url} style={{ flex: 1 }}>
                <Secundario titulo={ia.nome} aoTocar={() => void Linking.openURL(ia.url)} />
              </View>
            ))}
          </View>
          <Texto tom="medio" style={{ fontSize: 14, lineHeight: 20 }}>
            3. Copie a resposta inteira da IA e volte aqui.
          </Texto>
          <Botao
            titulo="Colar a resposta"
            aoTocar={() =>
              void Clipboard.getStringAsync()
                .then(ler)
                .catch(() =>
                  setAviso({ tom: 'vermelho', texto: 'Não deu para ler. Cole no campo abaixo.' })
                )
            }
          />
          <TextInput
            value={colado}
            onChangeText={(v) => {
              setColado(v)
              if (v.trim().length > 40) ler(v)
            }}
            multiline
            placeholder="ou cole a resposta aqui"
            placeholderTextColor={t.fraco}
            accessibilityLabel="Resposta da IA"
            style={[
              estilos.colar,
              { color: t.texto, borderColor: t.borda, backgroundColor: t.painel },
              Platform.OS === 'web' && SEM_CONTORNO
            ]}
          />
        </>
      ) : null}
      {aviso ? (
        <Texto tom={aviso.tom} style={{ fontSize: 14, lineHeight: 20 }}>
          {aviso.texto}
        </Texto>
      ) : null}
    </Painel>
  )
}

function EscreverQuestao({
  aoPor,
  inicial,
  titulo = 'Pôr na atividade',
  aoCancelar
}: {
  aoPor: (q: Questao) => void
  /** corrigir uma que já está na lista */
  inicial?: Questao
  titulo?: string
  aoCancelar?: () => void
}): React.JSX.Element {
  const { t } = useTema()
  const [enunciado, setEnunciado] = useState(inicial?.enunciado ?? '')
  const [alts, setAlts] = useState(() =>
    LETRAS.map((l) => inicial?.alternativas.find((a) => a.letra === l)?.texto ?? '')
  )
  const [gabarito, setGabarito] = useState<string | null>(inicial?.gabarito ?? null)
  const [comentario, setComentario] = useState(inicial?.resolucao ?? '')
  const [erro, setErro] = useState<string | null>(null)

  const por = (): void => {
    const r = questaoEscrita({ enunciado, alternativas: alts, gabarito, comentario })
    if (!r.ok) {
      setErro(r.erro)
      return
    }
    aoPor(r.questao)
    if (inicial) return
    setEnunciado('')
    setAlts(['', '', '', '', ''])
    setGabarito(null)
    setComentario('')
    setErro(null)
  }

  return (
    <Painel style={{ gap: 10 }}>
      <Campo
        rotulo="Enunciado"
        placeholder="Quanto é 2/3 × 4/5?"
        value={enunciado}
        onChangeText={setEnunciado}
        multiline
        maxLength={3000}
      />
      <Rotulo tom="medio" style={{ fontSize: 12 }}>
        Alternativas · toque na letra certa
      </Rotulo>
      {LETRAS.map((l, i) => {
        const certa = gabarito === l
        return (
          <View key={l} style={estilos.alternativa}>
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: certa }}
              aria-checked={certa}
              accessibilityLabel={`Marcar ${l} como a certa`}
              onPress={() => setGabarito(l)}
              style={[
                estilos.letra,
                certa
                  ? { backgroundColor: t.verde, borderColor: t.verde }
                  : { borderColor: t.borda, backgroundColor: t.painel }
              ]}
            >
              <Texto style={{ fontFamily: FONTES.titulo, color: certa ? '#05230F' : t.medio }}>
                {l}
              </Texto>
            </Pressable>
            <TextInput
              value={alts[i]}
              onChangeText={(v) => setAlts((a) => a.map((x, j) => (j === i ? v : x)))}
              placeholder={`alternativa ${l}`}
              placeholderTextColor={t.fraco}
              accessibilityLabel={`Alternativa ${l}`}
              maxLength={500}
              style={[
                estilos.campoDaAlternativa,
                {
                  color: t.texto,
                  borderColor: certa ? t.verde : t.borda,
                  backgroundColor: t.painel
                },
                Platform.OS === 'web' && SEM_CONTORNO
              ]}
            />
          </View>
        )
      })}
      <Campo
        rotulo={inicial ? 'Resolução' : 'Comentário (opcional)'}
        placeholder="por que é essa; o aluno vê depois de entregar"
        value={comentario}
        onChangeText={setComentario}
        multiline
        maxLength={1000}
      />
      {erro ? (
        <Texto tom="vermelho" style={{ fontSize: 14 }}>
          {erro}
        </Texto>
      ) : null}
      <Secundario titulo={titulo} icone={inicial ? 'feito' : 'mais'} aoTocar={por} />
      {aoCancelar ? <Secundario titulo="Cancelar" aoTocar={aoCancelar} /> : null}
    </Painel>
  )
}

const SEM_CONTORNO = { outlineStyle: 'none' } as object

const estilos = StyleSheet.create({
  questao: { flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 8 },
  corrigindo: { gap: 8, paddingVertical: 10 },
  acao: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  verMais: {
    minHeight: 44,
    justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth
  },
  guardada: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  chegaram: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    borderWidth: 1,
    borderRadius: RAIO.medio,
    paddingHorizontal: 14,
    paddingVertical: 12
  },
  dupla: { flexDirection: 'row', gap: 8 },
  colar: {
    minHeight: 80,
    borderWidth: 1,
    borderRadius: RAIO.medio,
    padding: 12,
    fontFamily: FONTES.texto,
    fontSize: 14,
    textAlignVertical: 'top'
  },
  alternativa: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  letra: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center'
  },
  campoDaAlternativa: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontFamily: FONTES.texto,
    fontSize: 15
  }
})
