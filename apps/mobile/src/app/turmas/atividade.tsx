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
  QUESTOES_DO_ALUNO,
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
import { useEstudo } from '../../dados/Estudo'
import {
  apagarRascunho,
  guardarRascunho,
  lerRascunho,
  tirarChegada
} from '../../dados/rascunhoDaAtividade'
import {
  apagarQuestoes,
  aprovarQuestoes,
  criarAtividade,
  lerQuestoesDosAlunos,
  mandarQuestoes,
  useTurmas
} from '../../dados/Turmas'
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
 *  questão antes de publicar.
 *  A mesma tela serve (tela 4) ao aluno que cria questões para a turma
 *  (mesmo caminho: IA ou escrever) e ao professor que confere as que um
 *  aluno mandou (?revisar=id): corrige, tira e aprova. */
export default function NovaAtividade(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const {
    turma: turmaId,
    revisar,
    autor
  } = useLocalSearchParams<{ turma: string; revisar?: string; autor?: string }>()
  const { turmas, recarregar } = useTurmas()
  const { abrirTreino } = useEstudo()
  const achada = turmas?.find((x) => x.id === turmaId)
  // o aluno cria (se o professor ligou); o professor monta ou confere
  const paraATurma = achada?.papel === 'aluno'
  const conferindo = achada?.papel === 'professor' && !!revisar
  const turma =
    achada &&
    (achada.papel === 'professor' || (achada.situacao === 'dentro' && achada.alunos_criam))
      ? achada
      : undefined
  const limite = paraATurma ? QUESTOES_DO_ALUNO : 60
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
  // alguma veio da IA (o professor vê "fez com a IA")
  const [daIa, setDaIa] = useState(false)
  const [recusar, setRecusar] = useState(false)
  // o rascunho só é gravado depois de lido (senão o vazio apagaria o guardado)
  const lido = useRef(false)
  const gravadoEm = useRef(0)

  // abre (e, ao voltar para a tela, relê) o que está guardado: o
  // Compartilhar pode ter posto questões nele enquanto estava fora
  useFocusEffect(
    useCallback(() => {
      let vale = true
      // conferir as de um aluno: lê do banco, sem rascunho
      if (revisar) {
        void lerQuestoesDosAlunos(revisar).then((r) => {
          if (!vale) return
          if (!r) {
            setErro('Não deu para abrir. Confira a internet e tente de novo.')
            return
          }
          if (lido.current) return
          setNome(r.nome)
          setQuestoes(r.questoes)
          setTodas(true)
          lido.current = true
        })
        return () => {
          vale = false
        }
      }
      void (async () => {
        const r = await lerRascunho(turmaId)
        const n = await tirarChegada(turmaId)
        if (!vale) return
        if (r && r.em > gravadoEm.current) {
          gravadoEm.current = r.em
          setNome(r.nome)
          setPrazo(r.prazo)
          setQuestoes(r.questoes)
          setDaIa(!!r.daIa)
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
    }, [turmaId, revisar])
  )

  // grava 400 ms depois da última mexida; sair da tela antes disso grava na
  // hora (senão a última edição se perdia)
  const pendente = useRef<(() => void) | null>(null)
  useEffect(() => {
    if (!lido.current || !turma || revisar) return
    const vazio = !nome.trim() && !questoes.length
    const salvar = (): void => {
      pendente.current = null
      // publicou (ou mandou) e apagou: não volta a guardar
      if (!lido.current) return
      if (vazio) {
        void apagarRascunho(turma.id)
        setGuardadaEm(null)
        return
      }
      const em = Date.now()
      gravadoEm.current = em
      setGuardadaEm(em)
      void guardarRascunho({
        turmaId: turma.id,
        turmaNome: turma.nome,
        nome,
        prazo,
        questoes,
        em,
        ...(paraATurma ? { paraATurma: true } : {}),
        ...(daIa ? { daIa: true } : {})
      })
    }
    pendente.current = salvar
    const id = setTimeout(salvar, 400)
    return () => clearTimeout(id)
  }, [nome, prazo, questoes, turma, revisar, paraATurma, daIa])
  useEffect(() => () => pendente.current?.(), [])

  if (turmas && (!turma || (revisar && !conferindo))) return <Redirect href={'/turmas' as Href} />

  const publicar = async (): Promise<void> => {
    if (!turma) return
    if (!nome.trim()) {
      setErro(paraATurma || conferindo ? 'Dê um nome (o tema).' : 'Dê um nome à atividade.')
      return
    }
    setIndo(true)
    if (conferindo && revisar) {
      const ok = await aprovarQuestoes(revisar, turma.id, { nome: nome.trim(), questoes })
      setIndo(false)
      if (!ok) {
        setErro('Não deu para aprovar. Confira a internet e tente de novo.')
        return
      }
      recarregar()
      router.back()
      return
    }
    if (paraATurma) {
      const situacao = await mandarQuestoes({
        turmaId: turma.id,
        nome,
        origem: daIa ? 'ia' : 'escrita',
        questoes
      })
      setIndo(false)
      if (!situacao) {
        setErro(
          'Não deu para mandar. Confira a internet e tente de novo. As questões continuam guardadas.'
        )
        return
      }
    } else {
      const ok = await criarAtividade({ turmaId: turma.id, nome, questoes, prazo: prazoEm(prazo) })
      setIndo(false)
      if (!ok) {
        setErro(
          'Não deu para publicar. Confira a internet e tente de novo. A atividade continua guardada.'
        )
        return
      }
    }
    lido.current = false
    pendente.current = null
    await apagarRascunho(turma.id)
    recarregar()
    router.back()
  }

  const recusarTudo = async (): Promise<void> => {
    if (!turma || !revisar) return
    if (!recusar) {
      setRecusar(true)
      return
    }
    setIndo(true)
    const ok = await apagarQuestoes(revisar, turma.id)
    setIndo(false)
    if (!ok) {
      setErro('Não deu para apagar. Confira a internet e tente de novo.')
      return
    }
    recarregar()
    router.back()
  }

  const chegou = (qs: Questao[], tema: string): void => {
    const r = juntarNaAtividade(questoes, qs, limite)
    setQuestoes(r.questoes)
    setDaIa(true)
    if (!nome.trim() && tema) setNome(tema)
    setChegaram({ n: r.entraram, de: 'colar' })
    setAberto(null)
    if (r.sobraram) setErro(`${quantasQuestoes(r.sobraram)} ficaram de fora: o limite é ${limite}.`)
  }
  const tirar = (i: number): void => {
    setCorrigindo(null)
    setQuestoes((qs) => qs.filter((_, j) => j !== i))
  }
  const visiveis = todas || questoes.length <= VISIVEIS + 1 ? questoes : questoes.slice(0, VISIVEIS)

  return (
    <Tela abas={false}>
      <Topo
        titulo={
          conferindo
            ? `Questões de ${autor || 'um aluno'}`
            : paraATurma
              ? 'Questões para a turma'
              : 'Nova atividade'
        }
        direita={
          guardadaEm && !conferindo ? (
            <View
              accessibilityLabel={`${paraATurma ? 'Questões' : 'Atividade'} ${guardadaHa(guardadaEm)}`}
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
        rotulo={paraATurma || conferindo ? 'Tema' : 'Nome da atividade'}
        placeholder={paraATurma ? 'Frações equivalentes' : 'Multiplicação de frações'}
        value={nome}
        onChangeText={(v) => {
          setNome(v)
          setErro(null)
        }}
        maxLength={120}
      />
      {paraATurma || conferindo ? null : (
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
      )}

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
              ou tire antes de {paraATurma ? 'mandar' : 'publicar'}.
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
                    dica={paraATurma || conferindo ? DICA_DO_TREINO : undefined}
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
                    onPress={() => {
                      setRecusar(false)
                      tirar(i)
                    }}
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
          {conferindo ? null : (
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
          )}
          {!conferindo && !paraATurma ? (
            <View style={{ gap: 4 }}>
              <Secundario
                titulo="Ver como o aluno"
                icone="olho"
                desligado={corrigindo !== null}
                aoTocar={() => {
                  // a mesma tela do aluno, com a faixa da prévia; o
                  // rascunho continua guardado e nada é gravado
                  abrirTreino({
                    chave: `previa-${turma?.id ?? 'turma'}`,
                    titulo: nome.trim() || 'Atividade',
                    questoes,
                    previa: true
                  })
                  router.push('/estudar' as Href)
                }}
              />
              <Texto tom="fraco" style={{ fontSize: 12, lineHeight: 17 }}>
                Abre na tela do aluno. Você responde se quiser; nada é gravado.
              </Texto>
            </View>
          ) : null}
          {aberto === 'ia' ? (
            <GerarComIa temaInicial={nome} aoChegar={chegou} paraATurma={paraATurma} />
          ) : null}
          {aberto === 'escrever' ? (
            <EscreverQuestao
              titulo={paraATurma ? 'Pôr na lista' : undefined}
              dica={paraATurma ? DICA_DO_TREINO : undefined}
              aoPor={(q) => setQuestoes((atual) => juntarNaAtividade(atual, [q], limite).questoes)}
            />
          ) : null}
        </>
      ) : conferindo ? (
        lido.current ? (
          <Texto tom="medio" style={{ fontSize: 15, lineHeight: 22 }}>
            Você tirou todas. Para não aprovar nada, recuse.
          </Texto>
        ) : null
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
            <GerarComIa temaInicial={nome} aoChegar={chegou} paraATurma={paraATurma} />
          ) : (
            <EscreverQuestao
              titulo={paraATurma ? 'Pôr na lista' : undefined}
              dica={paraATurma ? DICA_DO_TREINO : undefined}
              aoPor={(q) => setQuestoes((atual) => [...atual, q])}
            />
          )}
          <Texto tom="fraco" style={{ fontSize: 12, lineHeight: 17 }}>
            {paraATurma ? 'As questões ficam guardadas' : 'A atividade fica guardada'} enquanto você
            vai à IA: sair do app não perde nada.
          </Texto>
        </>
      )}

      {erro ? <Texto tom="vermelho">{erro}</Texto> : null}
      <Botao
        titulo={
          indo
            ? conferindo
              ? 'Aprovando…'
              : paraATurma
                ? 'Mandando…'
                : 'Publicando…'
            : `${conferindo ? 'Aprovar' : paraATurma ? 'Mandar' : 'Publicar'}${
                questoes.length ? ` ${quantasQuestoes(questoes.length)}` : ''
              }`
        }
        desligado={indo || !questoes.length || corrigindo !== null}
        aoTocar={() => void publicar()}
      />
      {conferindo ? (
        <Secundario
          titulo={recusar ? 'Toque de novo: apaga as questões' : 'Recusar'}
          icone="lixo"
          aoTocar={() => void recusarTudo()}
        />
      ) : null}
      <Texto tom="fraco" style={{ fontSize: 12, lineHeight: 17, textAlign: 'center' }}>
        {conferindo
          ? 'Aprovadas, vão para o Treino da turma com o nome de quem criou. Não contam nas atividades.'
          : paraATurma
            ? turma?.aprovar_questoes
              ? `${turma.professor ?? 'O professor'} confere antes de a turma ver. Aprovadas, vão para o Treino da turma com o seu nome.`
              : 'A turma vê no Treino da turma, com o seu nome.'
            : 'A turma toda recebe. O gabarito só aparece para o aluno depois que ele entrega.'}
      </Texto>
    </Tela>
  )
}

function GerarComIa({
  temaInicial,
  aoChegar,
  paraATurma = false
}: {
  temaInicial: string
  aoChegar: (q: Questao[], tema: string) => void
  /** aluno: até 30, para os colegas */
  paraATurma?: boolean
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
      setAviso({
        tom: 'vermelho',
        texto: paraATurma
          ? 'Escreva o tema primeiro.'
          : 'Escreva o tema (ou o nome da atividade) primeiro.'
      })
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
        placeholder={paraATurma ? 'meus colegas do 8º ano' : 'alunos do 8º ano'}
        value={publico}
        onChangeText={setPublico}
        maxLength={120}
      />
      <Abas<string>
        rotulo="Quantas questões"
        atual={String(quantas)}
        mudar={(v) => setQuantas(Number(v))}
        opcoes={QUANTAS_NA_ATIVIDADE.filter((n) => !paraATurma || n <= QUESTOES_DO_ALUNO).map(
          (n) => ({ valor: String(n), nome: `${n} questões` })
        )}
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
  aoCancelar,
  dica = 'por que é essa; o aluno vê depois de entregar'
}: {
  aoPor: (q: Questao) => void
  /** o que diz o campo do comentário */
  dica?: string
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
        placeholder={dica}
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
const DICA_DO_TREINO = 'por que é essa; o colega vê depois de responder'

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
