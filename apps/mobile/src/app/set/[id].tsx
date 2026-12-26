import type { PacoteDeEdital } from '@estudaai/core/edital'
import type { Passo, Resposta } from '@estudaai/core/proximoPasso'
import {
  andamentoDoSet,
  quaisErrou,
  quaisFaltam,
  quandoChegou,
  questoesDasPartes,
  semParte
} from '@estudaai/core/sets'
import {
  idDaPrevia,
  idNaSessao,
  montarEnvio,
  ultimasDoSet,
  type QuestaoEnviada
} from '@estudaai/core/setsNaTurma'
import { doProfessor, quantasQuestoes } from '@estudaai/core/turmas'
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from 'react-native'
import { FolhaEnviarSet } from '../../componentes/EnviarSet'
import { FolhaGerar } from '../../componentes/GerarComIa'
import { Icone, type NomeDoIcone } from '../../componentes/Icone'
import { Botao } from '../../componentes/Painel'
import { DoisBotoes, FolhaModal } from '../../componentes/FolhaSimples'
import { origemEscrita, useSets } from '../../componentes/Sets'
import { FolhaDoNome, FolhaPorNumSet, FolhaPorSets } from '../../componentes/SetsSeus'
import { MisturarPartes, PartesDoSet } from '../../componentes/TreinarPartes'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto } from '../../componentes/Texto'
import { Topo } from '../../componentes/Turmas'
import { useEstudo } from '../../dados/Estudo'
import { useGerar } from '../../dados/Gerar'
import { useSessao } from '../../dados/Sessao'
import { useSetsDaTurma } from '../../dados/SetsDaTurma'
import { useSetsSeus } from '../../dados/SetsSeus'
import { useTurmas } from '../../dados/Turmas'
import { useTema } from '../../tema/TemaProvider'
import { semAcento } from '@estudaai/core/texto'

/** um set aberto: continuar de onde parou, refazer o que errou, pedir mais
 *  do mesmo assunto à IA e a lista das questões com o que deu em cada uma */
export default function SetAberto(): React.JSX.Element {
  const { id } = useLocalSearchParams<{ id: string }>()
  if (id?.startsWith('seu:')) return <SetSeuAberto id={id.slice(4)} />
  if (id?.startsWith('previa:')) return <PreviaDoSet id={id.slice(7)} />
  if (id?.startsWith('turma:')) return <SetDaTurmaAberto id={id.slice(6)} />
  return <SetDoBanco id={id} />
}

function SetDoBanco({ id }: { id: string }): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { objetivo } = useSessao()
  const estudo = useEstudo()
  const gerar = useGerar()
  const { sets, ult } = useSets()
  const [pedir, setPedir] = useState(false)
  const [porNumSet, setPorNumSet] = useState(false)
  const s = sets?.find((x) => x.id === id) ?? null
  const porId = useMemo(() => new Map((estudo.banco ?? []).map((q) => [q.id, q])), [estudo.banco])
  const edital =
    objetivo?.edital && 'materias' in objetivo.edital ? (objetivo.edital as PacoteDeEdital) : null
  const daMateria =
    s?.materia && edital
      ? (edital.materias.find((m) => semAcento(m.nome).trim() === semAcento(s.materia!).trim()) ??
        null)
      : null

  if (!s)
    return (
      <Tela abas={false}>
        <Topo titulo="Set" />
        {sets ? (
          <Texto tom="medio">Esse set não está mais no seu banco.</Texto>
        ) : (
          <ActivityIndicator color={t.destaque} />
        )}
      </Tela>
    )

  const a = andamentoDoSet(s, ult)
  const faltam = quaisFaltam(s, ult)
  const errou = quaisErrou(s, ult)
  const quando = quandoChegou(s.chegouEm)
  const abrir = (questoes: string[], detalhe: string): void => {
    if (!questoes.length) return
    const passo: Passo = { motivo: 'materia', titulo: s.titulo, detalhe, questoes }
    estudo.abrir(passo, false)
    router.push('/estudar')
  }

  return (
    <Tela abas={false}>
      <Topo
        titulo={s.titulo}
        direita={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Pôr este set num set seu"
            onPress={() => setPorNumSet(true)}
            style={({ pressed }) => [
              estilos.porNumSet,
              { borderColor: t.bordaForte, opacity: pressed ? 0.8 : 1 }
            ]}
          >
            <Icone nome="mais" cor={t.destaque} tamanho={14} />
            <Rotulo tom="destaque" style={{ fontSize: 11 }}>
              Pôr num set
            </Rotulo>
          </Pressable>
        }
      />
      <Numero tom="medio" style={{ fontSize: 12, lineHeight: 18 }}>
        {[
          `${a.total} ${a.total === 1 ? 'questão' : 'questões'}`,
          origemEscrita(s),
          quando
            ? `chegou ${quando === 'hoje' || quando === 'ontem' ? quando : `em ${quando}`}`
            : null,
          a.feitas ? `${a.feitas} respondidas, ${a.certas} certas` : 'nenhuma respondida'
        ]
          .filter(Boolean)
          .join(' · ')}
      </Numero>

      {faltam.length ? (
        <Botao
          titulo={
            a.feitas ? `Continuar · faltam ${faltam.length}` : `Começar · ${faltam.length} questões`
          }
          aoTocar={() => abrir(faltam, a.feitas ? 'continuar' : '')}
        />
      ) : (
        <Botao titulo="Treinar de novo" aoTocar={() => abrir(s.ids, 'de novo')} />
      )}
      {errou.length ? (
        <Secundario
          titulo={`Refazer ${errou.length === 1 ? 'a que errei' : `as ${errou.length} que errei`}`}
          aoTocar={() => abrir(errou, 'refazer erros')}
        />
      ) : null}
      {daMateria ? (
        <Secundario titulo="Mais deste assunto" icone="faisca" aoTocar={() => setPedir(true)} />
      ) : null}

      <Rotulo tom="fraco" style={{ fontSize: 12 }}>
        Questões
      </Rotulo>
      <View style={{ gap: 6 }}>
        {s.ids.map((qid, i) => {
          const q = porId.get(qid)
          const r = ult.get(qid)
          return (
            <View
              key={qid}
              accessible
              accessibilityLabel={`Questão ${i + 1}: ${r ? (r.certa ? 'acertou' : 'errou') : 'não respondida'}`}
              style={[estilos.questao, { borderColor: t.borda, backgroundColor: t.painel }]}
            >
              <Numero tom="fraco" style={{ width: 26, fontSize: 12 }}>
                {String(i + 1).padStart(2, '0')}
              </Numero>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Texto numberOfLines={2} style={{ fontSize: 14, lineHeight: 19 }}>
                  {q?.enunciado.replace(/\s+/g, ' ').trim() ?? '—'}
                </Texto>
                {q?.topico ? (
                  <Numero tom="fraco" numberOfLines={1} style={{ fontSize: 11 }}>
                    {q.topico}
                  </Numero>
                ) : null}
              </View>
              <Numero
                style={{
                  fontSize: 12,
                  color: r ? (r.certa ? t.verde : t.vermelho) : t.fraco
                }}
              >
                {r ? (r.certa ? 'certa' : 'errou') : '—'}
              </Numero>
            </View>
          )
        })}
      </View>

      {porNumSet ? <FolhaPorNumSet visivel set={s} fechar={() => setPorNumSet(false)} /> : null}

      <Modal
        visible={pedir && !!daMateria && !gerar.recebido}
        transparent
        animationType="fade"
        onRequestClose={() => setPedir(false)}
      >
        {daMateria && pedir ? (
          <FolhaGerar
            materia={daMateria}
            assunto={s.assunto}
            banca={edital?.banca || objetivo?.banca || null}
            fechar={() => setPedir(false)}
          />
        ) : null}
      </Modal>
    </Tela>
  )
}

/** um set seu (canvas, tela 7): treinar uma parte, ou misturar as partes
 *  ligadas e sortear 10, 20 ou todas (as nunca vistas primeiro) */
function SetSeuAberto({ id }: { id: string }): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const estudo = useEstudo()
  const seus = useSetsSeus()
  const { sets, ult } = useSets()
  const { turmas } = useTurmas()
  const ensina = (turmas ?? []).some((x) => x.papel === 'professor')
  const [porOutro, setPorOutro] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [renomear, setRenomear] = useState(false)
  const [apagar, setApagar] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const s = seus.sets?.find((x) => x.id === id) ?? null
  const noBanco = useMemo(() => new Set((estudo.banco ?? []).map((q) => q.id)), [estudo.banco])
  // só as questões que ainda estão no banco (uma pode ter sido retirada)
  const partes = useMemo(
    () =>
      (s?.partes ?? [])
        .map((p) => ({ ...p, ids: p.ids.filter((q) => noBanco.has(q)) }))
        .filter((p) => p.ids.length),
    [s, noBanco]
  )

  if (!s)
    return (
      <Tela abas={false}>
        <Topo titulo="Set" />
        {seus.erro ? (
          <View style={{ gap: 12 }}>
            <Texto>{seus.erro}</Texto>
            <Botao titulo="Tentar de novo" aoTocar={seus.carregar} />
          </View>
        ) : seus.sets && estudo.banco ? (
          <Texto tom="medio">Esse set não existe mais.</Texto>
        ) : (
          <ActivityIndicator color={t.destaque} />
        )}
      </Tela>
    )

  const total = questoesDasPartes(partes).length
  const feitas = questoesDasPartes(partes).filter((q) => ult.has(q)).length

  const abrir = (questoes: string[], detalhe: string): void => {
    if (!questoes.length) return
    estudo.abrir({ motivo: 'materia', titulo: s.titulo, detalhe, questoes }, false)
    router.push('/estudar')
  }
  const tirar = async (set: string): Promise<void> => {
    setErro(null)
    const e = await seus.mudar(s.id, { partes: semParte(s.partes, set) })
    if (e) setErro(e)
  }

  return (
    <Tela abas={false}>
      <Topo titulo={s.titulo} />
      <Numero tom="medio" style={{ fontSize: 12, lineHeight: 18 }}>
        {partes.length
          ? `${partes.length === 1 ? '1 parte' : `${partes.length} partes`} · ${total} questões · ${feitas} respondidas`
          : 'Vazio'}
      </Numero>

      {!partes.length ? (
        <View style={[estilos.misturar, { borderColor: t.borda, backgroundColor: t.painel }]}>
          <Texto tom="medio" style={{ fontSize: 15, lineHeight: 22 }}>
            Um set seu junta sets inteiros: os da sua IA e os do EstudaAI. Cada um vira uma parte, e
            você treina uma só ou mistura.
          </Texto>
          <Botao titulo="Pôr um set" aoTocar={() => setPorOutro(true)} />
        </View>
      ) : (
        <>
          <PartesDoSet partes={partes} ult={ult} abrir={abrir} tirar={(p) => void tirar(p)} />
          <Secundario titulo="Pôr outro set" icone="mais" aoTocar={() => setPorOutro(true)} />
          {ensina ? (
            <View style={{ gap: 8 }}>
              <Botao titulo="Enviar para a turma" aoTocar={() => setEnviando(true)} />
              <Secundario
                titulo="Ver como o aluno"
                icone="olho"
                aoTocar={() => router.push(`/set/${encodeURIComponent(idDaPrevia(s.id))}` as Href)}
              />
            </View>
          ) : null}
          <MisturarPartes partes={partes} ult={ult} abrir={abrir} />
        </>
      )}

      {erro ? (
        <Texto tom="vermelho" style={{ fontSize: 14 }}>
          {erro}
        </Texto>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Secundario titulo="Renomear" aoTocar={() => setRenomear(true)} />
        </View>
        <View style={{ flex: 1 }}>
          <Secundario titulo="Apagar set" vermelho aoTocar={() => setApagar(true)} />
        </View>
      </View>

      {porOutro ? <FolhaPorSets s={s} sets={sets} fechar={() => setPorOutro(false)} /> : null}
      {enviando ? <FolhaEnviarSet set={s} fechar={() => setEnviando(false)} /> : null}
      <FolhaDoNome
        visivel={renomear}
        titulo="Renomear o set"
        inicial={s.titulo}
        rotulo="Salvar"
        confirmar={(nome) => seus.mudar(s.id, { titulo: nome })}
        fechar={() => setRenomear(false)}
      />
      <FolhaModal visivel={apagar} fechar={() => setApagar(false)}>
        <Rotulo style={{ fontSize: 13 }}>Apagar “{s.titulo}”?</Rotulo>
        <Texto tom="medio" style={{ fontSize: 14, lineHeight: 20 }}>
          Só o set some. As questões e as suas respostas continuam no app
          {ensina ? ', e o que você já enviou continua na turma' : ''}.
        </Texto>
        <DoisBotoes
          sair={() => setApagar(false)}
          rotulo="Apagar"
          vermelho
          fazer={() =>
            void seus.apagar(s.id).then((e) => {
              setApagar(false)
              if (e) setErro(e)
              else router.back()
            })
          }
        />
      </FolhaModal>
    </Tela>
  )
}

/** os passos comuns da prévia e do set da turma: abre as questões escolhidas
 *  na tela do estudo, embaralhadas */
function useTreinarEnviadas(
  titulo: string,
  questoes: QuestaoEnviada[] | null,
  idNaTela: (id: string) => string
): (ids: string[], detalhe: string) => void {
  const router = useRouter()
  const { abrirTreino } = useEstudo()
  return (ids, detalhe) => {
    const porId = new Map((questoes ?? []).map((q) => [q.id, q]))
    const qs = ids.flatMap((id) => {
      const q = porId.get(id)
      return q ? [{ ...q, id: idNaTela(id) }] : []
    })
    if (!qs.length) return
    abrirTreino({
      chave: titulo,
      titulo: detalhe && detalhe !== 'misturado' ? detalhe : titulo,
      questoes: qs,
      embaralhar: true
    })
    router.push('/estudar' as Href)
  }
}

const NADA_FEITO: Map<string, Resposta> = new Map()

/** "Ver como o aluno": o set seu do jeito que ele chega na turma, nada feito
 *  ainda. Dá para treinar; nada é gravado */
function PreviaDoSet({ id }: { id: string }): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { banco } = useEstudo()
  const seus = useSetsSeus()
  const s = seus.sets?.find((x) => x.id === id) ?? null
  const envio = useMemo(() => (s && banco ? montarEnvio(s, banco) : null), [s, banco])
  const abrir = useTreinarEnviadas(
    s?.titulo ?? '',
    envio?.questoes ?? null,
    (q) => `treino-previa#${q}`
  )
  return (
    <Tela abas={false}>
      <Topo titulo={s?.titulo ?? 'Set'} />
      <View style={[estilos.faixa, { borderColor: t.ambarBorda, backgroundColor: t.ambarFundo }]}>
        <Icone nome="olho" cor={t.ambar} tamanho={16} />
        <Texto tom="ambar" style={{ flex: 1, fontSize: 14, lineHeight: 19 }}>
          Prévia: como o aluno vê. Pode treinar, nada fica gravado.
        </Texto>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar a prévia"
          hitSlop={8}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/sets' as Href))}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Texto tom="ambar" style={{ fontSize: 14 }}>
            Fechar
          </Texto>
        </Pressable>
      </View>
      {!envio ? (
        seus.sets && banco ? (
          <Texto tom="medio">Esse set não existe mais.</Texto>
        ) : (
          <ActivityIndicator color={t.destaque} />
        )
      ) : (
        <>
          <Numero tom="medio" style={{ fontSize: 12, lineHeight: 18 }}>
            {`da sua turma · treino · ${quantasQuestoes(envio.questoes.length)}`}
          </Numero>
          <PartesDoSet partes={envio.partes} ult={NADA_FEITO} abrir={abrir} />
          <MisturarPartes partes={envio.partes} ult={NADA_FEITO} abrir={abrir} />
        </>
      )}
    </Tela>
  )
}

/** um set que o professor mandou (canvas "Sets na turma", tela 7): igual ao
 *  set seu para treinar, sem mexer nas partes; o andamento sobe para a turma */
function SetDaTurmaAberto({ id }: { id: string }): React.JSX.Element {
  const { t } = useTema()
  const daTurma = useSetsDaTurma()
  const { carregar, questoesDe } = daTurma
  const { vistos, marcarVisto } = useTurmas()
  const [questoes, setQuestoes] = useState<QuestaoEnviada[] | null>(null)
  const [falhou, setFalhou] = useState(false)
  const [vez, setVez] = useState(0)
  const s = daTurma.sets?.find((x) => x.id === id) ?? null
  useFocusEffect(useCallback(() => carregar(), [carregar]))
  // abriu: deixa de contar como novo na aba Turmas
  // (só depois de ler os vistos do aparelho, para não gravar por cima deles)
  useEffect(() => {
    if (vistos && !vistos.has(id)) marcarVisto(id)
  }, [id, vistos, marcarVisto])
  // as questões vêm logo ao abrir; de novo só se o professor atualizou
  const alvo = useRef(s)
  alvo.current = s
  const versao = s?.atualizado_em
  useEffect(() => {
    if (!versao || !alvo.current) return
    let vale = true
    setFalhou(false)
    void questoesDe(alvo.current).then((qs) => {
      if (!vale) return
      if (qs) setQuestoes(qs)
      else setFalhou(true)
    })
    return () => {
      vale = false
    }
  }, [id, versao, questoesDe, vez])
  const ult = useMemo(() => ultimasDoSet(s?.minhas ?? []), [s])
  // só as questões que já vieram (a lista pode ser mais nova que a cópia)
  const partes = useMemo(() => {
    if (!s) return []
    if (!questoes) return s.partes
    const tem = new Set(questoes.map((q) => q.id))
    return s.partes
      .map((p) => ({ ...p, ids: p.ids.filter((q) => tem.has(q)) }))
      .filter((p) => p.ids.length)
  }, [s, questoes])
  const abrir = useTreinarEnviadas(s?.titulo ?? '', questoes, (q) => idNaSessao(id, q))

  if (!s)
    return (
      <Tela abas={false}>
        <Topo titulo="Set" />
        {daTurma.erro ? (
          <View style={{ gap: 12 }}>
            <Texto>{daTurma.erro}</Texto>
            <Botao titulo="Tentar de novo" aoTocar={carregar} />
          </View>
        ) : daTurma.sets ? (
          <Texto tom="medio">Esse set não está mais na turma.</Texto>
        ) : (
          <ActivityIndicator color={t.destaque} />
        )}
      </Tela>
    )

  const quando = quandoChegou(s.enviado_em)
  return (
    <Tela abas={false}>
      <Topo titulo={s.titulo} />
      <Numero tom="medio" style={{ fontSize: 12, lineHeight: 18 }}>
        {[
          `da turma ${s.turma}`,
          doProfessor(s.professor),
          'treino',
          quando
            ? `chegou ${quando === 'hoje' || quando === 'ontem' ? quando : `em ${quando}`}`
            : ''
        ]
          .filter(Boolean)
          .join(' · ')}
      </Numero>
      {falhou && !questoes ? (
        <View style={{ gap: 12 }}>
          <Texto tom="ambar">Não deu para trazer as questões. Confira a internet.</Texto>
          <Botao titulo="Tentar de novo" aoTocar={() => setVez((v) => v + 1)} />
        </View>
      ) : !questoes ? (
        <ActivityIndicator color={t.destaque} />
      ) : (
        <>
          <PartesDoSet partes={partes} ult={ult} abrir={abrir} />
          <MisturarPartes partes={partes} ult={ult} abrir={abrir} />
          <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
            {`É treino: não vale nota. ${s.professor === 'o professor' ? 'O professor' : s.professor} vê quantos alunos já fizeram cada parte e o acerto da turma.`}
          </Texto>
        </>
      )}
    </Tela>
  )
}

function Secundario({
  titulo,
  aoTocar,
  icone,
  vermelho
}: {
  titulo: string
  aoTocar: () => void
  icone?: NomeDoIcone
  vermelho?: boolean
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.secundario,
        { borderColor: t.borda, backgroundColor: t.painel, opacity: pressed ? 0.8 : 1 }
      ]}
    >
      {icone ? <Icone nome={icone} cor={t.destaque} tamanho={16} /> : null}
      <Texto tom={vermelho ? 'vermelho' : 'texto'} style={{ fontSize: 15 }}>
        {titulo}
      </Texto>
    </Pressable>
  )
}

const estilos = StyleSheet.create({
  porNumSet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: 18,
    borderWidth: 1
  },
  faixa: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1
  },
  misturar: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 12 },
  questao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 56,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1
  },
  secundario: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center'
  }
})
