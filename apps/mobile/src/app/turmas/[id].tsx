import { quandoChegou } from '@estudaai/core/sets'
import type { AndamentoDoSet } from '@estudaai/core/setsNaTurma'
import {
  codigoNaTela,
  desempenhoDosAlunos,
  doProfessor,
  linkDoConvite,
  mensagemDoConvite,
  quantasQuestoes,
  quantosCartoes,
  resumoDaAtividade,
  situacaoDoAluno,
  textoDaMaisErrada,
  validadeDoConvite,
  type ModoDoRanking,
  type QuestoesDaTurma,
  type TurmaResumo
} from '@estudaai/core/turmas'
import * as Clipboard from 'expo-clipboard'
import * as Linking from 'expo-linking'
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native'
import { Chave } from '../../componentes/Formulario'
import { Icone } from '../../componentes/Icone'
import { Botao, Painel } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto } from '../../componentes/Texto'
import { LinhaDoSetDaTurma, useAbrirSetDaTurma } from '../../componentes/SetsSeus'
import { Abas, Inicial, Linha, Secundario, Topo } from '../../componentes/Turmas'
import { useEstudo } from '../../dados/Estudo'
import { useSessao } from '../../dados/Sessao'
import { tirarSetDaTurma, useSetsDaTurma } from '../../dados/SetsDaTurma'
import {
  aceitarAluno,
  apagarAtividade,
  apagarQuestoes,
  aprovarQuestoes,
  lerTurmaDoAluno,
  lerTurmaDoProfessor,
  turmaMudou,
  tirarAluno,
  useTurmas,
  type TurmaDoAluno,
  type TurmaDoProfessor
} from '../../dados/Turmas'
import { useTema } from '../../tema/TemaProvider'
import { FONTES, RAIO } from '../../tema/tokens'

/** Uma turma por dentro (telas 3 e 4 do professor; 2 do aluno). */
export default function Turma(): React.JSX.Element {
  const { id, convite } = useLocalSearchParams<{ id: string; convite?: string }>()
  const { turmas } = useTurmas()
  const { t } = useTema()
  if (!turmas)
    return (
      <Tela abas={false}>
        <ActivityIndicator color={t.destaque} />
      </Tela>
    )
  const turma = turmas.find((x) => x.id === id)
  if (!turma) return <Redirect href={'/turmas' as Href} />
  return turma.papel === 'professor' ? (
    <DoProfessor turma={turma} abrirConvite={convite === '1'} />
  ) : (
    <DoAluno turma={turma} />
  )
}

/** pede o segundo toque antes de algo que não volta */
function useConfirmar(): [string | null, (chave: string, fazer: () => void) => void] {
  const [armado, setArmado] = useState<string | null>(null)
  return [
    armado,
    (chave, fazer) => {
      if (armado === chave) {
        setArmado(null)
        fazer()
      } else setArmado(chave)
    }
  ]
}

function TextoDeAcao({
  children,
  aoTocar,
  tom = 'medio'
}: {
  children: string
  aoTocar: () => void
  tom?: 'medio' | 'vermelho' | 'destaque'
}): React.JSX.Element {
  return (
    <Pressable accessibilityRole="button" onPress={aoTocar} hitSlop={6} style={estilos.acao}>
      <Texto tom={tom} style={{ fontSize: 14 }}>
        {children}
      </Texto>
    </Pressable>
  )
}

// ---------------- professor ----------------

type AbaDoProfessor = 'atividades' | 'alunos' | 'cartoes'

function DoProfessor({
  turma,
  abrirConvite
}: {
  turma: TurmaResumo
  abrirConvite: boolean
}): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { mudar, apagar, trocarConvite, apagarGrupo, recarregar } = useTurmas()
  const [dados, setDados] = useState<TurmaDoProfessor | null>(null)
  const [falhou, setFalhou] = useState(false)
  const [aba, setAba] = useState<AbaDoProfessor>('atividades')
  const [mostrarConvite, setMostrarConvite] = useState(abrirConvite)
  const [copiado, setCopiado] = useState(false)
  const [armado, confirmar] = useConfirmar()

  const carregar = useCallback(() => {
    if (turmaMudou(turma.id)) setDados(null)
    void lerTurmaDoProfessor(turma.id).then((d) => {
      setFalhou(!d)
      if (d) setDados(d)
    })
  }, [turma.id])
  useFocusEffect(carregar)

  const dentro = useMemo(
    () => (dados?.membros ?? []).filter((m) => m.situacao === 'dentro'),
    [dados]
  )
  const pedidos = useMemo(
    () => (dados?.membros ?? []).filter((m) => m.situacao === 'pedido'),
    [dados]
  )
  const desempenho = useMemo(
    () => (dados ? desempenhoDosAlunos(dados.membros, dados.atividades, dados.respostas) : []),
    [dados]
  )
  const nomeDe = (id: string, senao = 'Você'): string =>
    dados?.membros.find((m) => m.user_id === id)?.apelido ?? senao
  const esperando = (dados?.dosAlunos ?? []).filter((q) => q.situacao === 'esperando')
  const noTreino = (dados?.dosAlunos ?? []).filter((q) => q.situacao === 'aprovada')
  const codigo = turma.codigo ?? ''
  const validade = validadeDoConvite(turma.convite_vence_em)

  // mudou algo aqui: atualiza a tela e o resumo da aba Turmas (contagens)
  const mudouAqui = (): void => {
    carregar()
    recarregar()
  }
  const aceitar = async (ids: string[]): Promise<void> => {
    await Promise.all(ids.map((u) => aceitarAluno(turma.id, u)))
    mudouAqui()
  }

  return (
    <Tela abas={false}>
      <Topo
        titulo={turma.nome}
        direita={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={mostrarConvite ? 'Esconder o convite' : 'Mostrar o convite'}
            onPress={() => setMostrarConvite((v) => !v)}
            style={estilos.icone}
          >
            <Icone nome="links" cor={mostrarConvite ? t.destaque : t.medio} tamanho={20} />
          </Pressable>
        }
      />

      {mostrarConvite || (dados && !dados.membros.length) ? (
        <Painel style={{ gap: 12 }}>
          <Rotulo tom="fraco" style={{ fontSize: 12 }}>
            Convite · {validade}
          </Rotulo>
          {validade === 'venceu' ? (
            <Texto tom="ambar" style={{ fontSize: 14 }}>
              Este convite venceu. Gere outro para mandar.
            </Texto>
          ) : (
            <>
              <Numero
                tom="destaque"
                accessibilityLabel={`Código ${codigo.split('').join(' ')}`}
                style={{ fontSize: 30, letterSpacing: 2 }}
              >
                {codigoNaTela(codigo)}
              </Numero>
              <Texto tom="fraco" style={{ fontSize: 12, lineHeight: 16 }} selectable>
                {linkDoConvite(codigo)}
              </Texto>
              <View style={estilos.dupla}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    void Linking.openURL(
                      `https://wa.me/?text=${encodeURIComponent(mensagemDoConvite(turma.nome, codigo))}`
                    )
                  }
                  style={[estilos.whats, { backgroundColor: t.verde }]}
                >
                  <Texto style={{ color: '#05230F', fontFamily: FONTES.texto, fontSize: 15 }}>
                    Mandar no WhatsApp
                  </Texto>
                </Pressable>
                <Secundario
                  titulo={copiado ? 'Copiado' : 'Copiar'}
                  icone={copiado ? 'feito' : 'copiar'}
                  aoTocar={() =>
                    void Clipboard.setStringAsync(mensagemDoConvite(turma.nome, codigo)).then(() =>
                      setCopiado(true)
                    )
                  }
                />
              </View>
            </>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Texto style={{ fontSize: 15 }}>Eu aprovo quem entra</Texto>
              <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
                {turma.aprovar
                  ? 'Cada pedido aparece aqui para você aceitar.'
                  : 'Quem tem o convite entra direto.'}
              </Texto>
            </View>
            <Chave
              ligada={!!turma.aprovar}
              aoMudar={(v) => void mudar(turma.id, { aprovar: v })}
              rotulo="Eu aprovo quem entra"
            />
          </View>
          <TextoDeAcao
            aoTocar={() =>
              confirmar('convite', () => {
                setCopiado(false)
                void trocarConvite(turma.id, 7)
              })
            }
            tom={armado === 'convite' ? 'vermelho' : 'medio'}
          >
            {armado === 'convite'
              ? 'Toque de novo: o código atual para de valer'
              : 'Gerar outro convite (7 dias)'}
          </TextoDeAcao>
        </Painel>
      ) : null}

      {!dados ? (
        falhou ? (
          <>
            <Texto tom="ambar">Não deu para abrir a turma. Confira a internet.</Texto>
            <Botao titulo="Tentar de novo" aoTocar={carregar} />
          </>
        ) : (
          <ActivityIndicator color={t.destaque} />
        )
      ) : (
        <>
          {pedidos.length ? (
            <Painel style={{ gap: 0, borderColor: t.ambarBorda }}>
              <Rotulo tom="ambar" style={{ fontSize: 12 }}>
                {pedidos.length === 1
                  ? '1 pedido para entrar'
                  : `${pedidos.length} pedidos para entrar`}
              </Rotulo>
              {pedidos.map((m) => (
                <Linha
                  key={m.user_id}
                  titulo={m.apelido}
                  direita={
                    <View style={{ flexDirection: 'row', gap: 4 }}>
                      <TextoDeAcao tom="destaque" aoTocar={() => void aceitar([m.user_id])}>
                        Aceitar
                      </TextoDeAcao>
                      <TextoDeAcao
                        tom={armado === `recusar:${m.user_id}` ? 'vermelho' : 'medio'}
                        aoTocar={() =>
                          confirmar(
                            `recusar:${m.user_id}`,
                            () => void tirarAluno(turma.id, m.user_id).then(mudouAqui)
                          )
                        }
                      >
                        {armado === `recusar:${m.user_id}` ? 'Confirmar' : 'Recusar'}
                      </TextoDeAcao>
                    </View>
                  }
                />
              ))}
              {pedidos.length > 1 ? (
                <TextoDeAcao
                  tom="destaque"
                  aoTocar={() => void aceitar(pedidos.map((m) => m.user_id))}
                >
                  Aceitar todos
                </TextoDeAcao>
              ) : null}
            </Painel>
          ) : null}

          {esperando.length ? (
            <Painel style={{ gap: 0, borderColor: t.ambarBorda }}>
              <Rotulo tom="ambar" style={{ fontSize: 12 }}>
                {`Esperando você · ${esperando.length}`}
              </Rotulo>
              {esperando.map((q, k) => (
                <View
                  key={q.id}
                  style={[
                    { paddingVertical: 10 },
                    k > 0 && { borderTopColor: t.borda, borderTopWidth: StyleSheet.hairlineWidth }
                  ]}
                >
                  <Texto style={{ fontSize: 15, lineHeight: 20 }}>
                    {`${nomeDe(q.autor_id, 'Um aluno')} · ${quantasQuestoes(q.questoes.length)}`}
                  </Texto>
                  <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
                    {`${q.nome} · ${q.origem === 'ia' ? 'fez com a IA' : 'escreveu na mão'}`}
                  </Texto>
                  <View style={[estilos.dupla, { marginTop: 8 }]}>
                    <View style={{ flex: 1 }}>
                      <Secundario
                        titulo="Ver e corrigir"
                        icone="lapis"
                        aoTocar={() =>
                          router.push({
                            pathname: '/turmas/atividade',
                            params: {
                              turma: turma.id,
                              revisar: q.id,
                              autor: nomeDe(q.autor_id, 'um aluno')
                            }
                          } as unknown as Href)
                        }
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Secundario
                        titulo="Aprovar"
                        icone="feito"
                        aoTocar={() => void aprovarQuestoes(q.id, turma.id).then(mudouAqui)}
                      />
                    </View>
                  </View>
                </View>
              ))}
            </Painel>
          ) : null}

          <Abas<AbaDoProfessor>
            rotulo="Parte da turma"
            atual={aba}
            mudar={setAba}
            opcoes={[
              { valor: 'atividades', nome: 'Atividades' },
              { valor: 'alunos', nome: `Alunos · ${dentro.length}` },
              { valor: 'cartoes', nome: 'Cartões' }
            ]}
          />

          {aba === 'atividades' ? (
            <>
              <Botao
                titulo="Nova atividade"
                aoTocar={() =>
                  router.push({
                    pathname: '/turmas/atividade',
                    params: { turma: turma.id }
                  } as unknown as Href)
                }
              />
              <Secundario
                titulo="Enviar um set"
                icone="grade"
                aoTocar={() =>
                  router.push({
                    pathname: '/sets',
                    params: { origem: 'seu' }
                  } as unknown as Href)
                }
              />
              {!dados.atividades.length && !dados.sets.length ? (
                <Texto tom="medio" style={{ fontSize: 15, lineHeight: 22 }}>
                  Nenhuma atividade ainda. Escreva as questões ou peça à sua IA (ChatGPT, Claude) e
                  cole a resposta: os alunos fazem no app e você vê quem foi bem e o erro mais
                  comum. Um set vai com as partes (soma, subtração…), para cada um treinar no ritmo
                  dele.
                </Texto>
              ) : null}
              {dados.atividades.map((a) => {
                const s = resumoDaAtividade(a, dados.respostas, dentro.length)
                return (
                  <Painel key={a.id} style={{ gap: 10 }}>
                    <View>
                      <Texto style={{ fontSize: 16 }}>{a.nome}</Texto>
                      <Texto tom="fraco" style={{ fontSize: 13 }}>
                        {quantasQuestoes(a.questoes.length)}
                        {a.prazo
                          ? ` · até ${new Date(`${a.prazo}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}`
                          : ''}
                      </Texto>
                    </View>
                    <View style={estilos.dupla}>
                      <View style={{ flex: 1, gap: 4 }}>
                        <Texto tom="fraco" style={{ fontSize: 12 }}>
                          Fizeram
                        </Texto>
                        <Numero style={{ fontSize: 20 }}>
                          {s.fizeram}
                          <Numero tom="fraco" style={{ fontSize: 13 }}>
                            /{s.alunos}
                          </Numero>
                        </Numero>
                        <Barra pct={s.alunos ? (100 * s.fizeram) / s.alunos : 0} cor={t.destaque} />
                      </View>
                      <View style={{ flex: 1, gap: 4 }}>
                        <Texto tom="fraco" style={{ fontSize: 12 }}>
                          Acerto médio
                        </Texto>
                        <Numero style={{ fontSize: 20 }}>
                          {s.media === null ? '—' : `${s.media}%`}
                        </Numero>
                        <Barra pct={s.media ?? 0} cor={t.verde} />
                      </View>
                    </View>
                    {s.maisErrada ? (
                      <View
                        style={[
                          estilos.engano,
                          { borderColor: t.ambarBorda, backgroundColor: t.ambarFundo }
                        ]}
                      >
                        <Texto style={{ fontSize: 14, lineHeight: 20 }}>
                          {textoDaMaisErrada(s.maisErrada)}
                        </Texto>
                      </View>
                    ) : null}
                    <TextoDeAcao
                      tom={armado === `atividade:${a.id}` ? 'vermelho' : 'medio'}
                      aoTocar={() =>
                        confirmar(
                          `atividade:${a.id}`,
                          () => void apagarAtividade(a.id).then(mudouAqui)
                        )
                      }
                    >
                      {armado === `atividade:${a.id}`
                        ? 'Toque de novo para apagar (some para os alunos)'
                        : 'Apagar atividade'}
                    </TextoDeAcao>
                  </Painel>
                )
              })}
              {dados.sets.length ? (
                <Rotulo tom="fraco" style={{ fontSize: 12 }}>
                  Sets para treinar
                </Rotulo>
              ) : null}
              {dados.sets.map((s) => (
                <SetNaTurma
                  key={s.id}
                  s={s}
                  alunos={dentro.length}
                  armado={armado === `set:${s.id}`}
                  tirar={() =>
                    confirmar(`set:${s.id}`, () => void tirarSetDaTurma(s.id).then(mudouAqui))
                  }
                />
              ))}
            </>
          ) : aba === 'alunos' ? (
            <>
              <Painel style={{ gap: 0, paddingVertical: 4 }}>
                {!desempenho.length ? (
                  <Texto tom="medio" style={{ fontSize: 15, paddingVertical: 10 }}>
                    Ninguém entrou ainda. Mande o convite (o ícone de link, lá em cima).
                  </Texto>
                ) : null}
                {desempenho.map((d) => (
                  <Linha
                    key={d.userId}
                    titulo={d.apelido}
                    sub={situacaoDoAluno(d)}
                    tomDoSub={
                      d.pct === null
                        ? 'fraco'
                        : d.pct >= 70
                          ? 'verde'
                          : d.pct >= 50
                            ? 'ambar'
                            : 'vermelho'
                    }
                    direita={
                      <Numero
                        tom={
                          d.pct === null
                            ? 'fraco'
                            : d.pct >= 70
                              ? 'verde'
                              : d.pct >= 50
                                ? 'ambar'
                                : 'vermelho'
                        }
                        style={{ fontSize: 16 }}
                      >
                        {d.pct === null ? '—' : `${d.pct}%`}
                      </Numero>
                    }
                  />
                ))}
              </Painel>
              <Rotulo tom="fraco" style={{ fontSize: 12 }}>
                Questões dos alunos
              </Rotulo>
              <Painel style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Texto style={{ fontSize: 15 }}>Alunos podem criar questões</Texto>
                    <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
                      {turma.alunos_criam
                        ? 'Pela IA deles ou escrevendo, como você.'
                        : 'Desligado até você ligar.'}
                    </Texto>
                  </View>
                  <Chave
                    ligada={!!turma.alunos_criam}
                    aoMudar={(v) => void mudar(turma.id, { alunos_criam: v })}
                    rotulo="Alunos podem criar questões"
                  />
                </View>
                {turma.alunos_criam ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Texto style={{ fontSize: 15 }}>Passam por mim antes</Texto>
                      <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
                        {turma.aprovar_questoes !== false
                          ? 'Você aprova antes de a turma ver.'
                          : 'Vão direto para o Treino da turma.'}
                      </Texto>
                    </View>
                    <Chave
                      ligada={turma.aprovar_questoes !== false}
                      aoMudar={(v) => void mudar(turma.id, { aprovar_questoes: v })}
                      rotulo="Passam por mim antes"
                    />
                  </View>
                ) : null}
                <Texto tom="fraco" style={{ fontSize: 12, lineHeight: 17 }}>
                  As aprovadas viram o Treino da turma, com o nome de quem criou. Não contam nas
                  atividades nem no ranking.
                </Texto>
              </Painel>
              {noTreino.length ? (
                <Painel style={{ gap: 0, paddingVertical: 4 }}>
                  <Rotulo tom="fraco" style={{ fontSize: 12, paddingTop: 10 }}>
                    {`Treino da turma · ${noTreino.length}`}
                  </Rotulo>
                  {noTreino.map((q) => (
                    <Linha
                      key={q.id}
                      titulo={q.nome}
                      sub={`${quantasQuestoes(q.questoes.length)} · de ${nomeDe(q.autor_id, 'um aluno que saiu')}`}
                      direita={
                        <TextoDeAcao
                          tom={armado === `treino:${q.id}` ? 'vermelho' : 'medio'}
                          aoTocar={() =>
                            confirmar(
                              `treino:${q.id}`,
                              () => void apagarQuestoes(q.id, turma.id).then(mudouAqui)
                            )
                          }
                        >
                          {armado === `treino:${q.id}` ? 'Confirmar' : 'Tirar'}
                        </TextoDeAcao>
                      }
                    />
                  ))}
                </Painel>
              ) : null}
              <Rotulo tom="fraco" style={{ fontSize: 12 }}>
                Ranking
              </Rotulo>
              <Painel style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Texto style={{ fontSize: 15 }}>Mostrar o ranking para a turma</Texto>
                    <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
                      {turma.ranking === 'desligado'
                        ? 'Desligado: só você vê os números.'
                        : 'Cada aluno vê a própria posição em destaque.'}
                    </Texto>
                  </View>
                  <Chave
                    ligada={turma.ranking !== 'desligado'}
                    aoMudar={(v) => void mudar(turma.id, { ranking: v ? 'cinco' : 'desligado' })}
                    rotulo="Mostrar o ranking para a turma"
                  />
                </View>
                {turma.ranking !== 'desligado' ? (
                  <Abas<ModoDoRanking>
                    rotulo="Quem aparece no ranking"
                    atual={turma.ranking}
                    mudar={(v) => void mudar(turma.id, { ranking: v })}
                    opcoes={[
                      { valor: 'cinco', nome: 'Só os 5 primeiros' },
                      { valor: 'todos', nome: 'A turma toda' }
                    ]}
                  />
                ) : null}
                <Texto tom="fraco" style={{ fontSize: 12, lineHeight: 17 }}>
                  Aparece o nome que cada um escolheu ao entrar (pode ser apelido).
                </Texto>
              </Painel>
            </>
          ) : (
            <>
              <Secundario
                titulo="Mandar cartões para a turma"
                icone="cartoes"
                aoTocar={() =>
                  router.push({
                    pathname: '/turmas/cartoes',
                    params: { turma: turma.id }
                  } as unknown as Href)
                }
              />
              {!dados.grupos.length ? (
                <Texto tom="medio" style={{ fontSize: 15, lineHeight: 22 }}>
                  Os alunos podem fazer cartões e mandar para a turma ou para um colega. Eles
                  aparecem aqui; você pode tirar o que não servir.
                </Texto>
              ) : (
                <Painel style={{ gap: 0, paddingVertical: 4 }}>
                  {dados.grupos.map((g) => (
                    <Linha
                      key={g.id}
                      titulo={g.nome}
                      sub={`${quantosCartoes(g.cartoes.length)} · de ${nomeDe(g.autor_id)} · ${
                        g.para_id ? `só para ${nomeDe(g.para_id)}` : 'para a turma'
                      }`}
                      direita={
                        <TextoDeAcao
                          tom={armado === `grupo:${g.id}` ? 'vermelho' : 'medio'}
                          aoTocar={() =>
                            confirmar(`grupo:${g.id}`, () => void apagarGrupo(g.id).then(mudouAqui))
                          }
                        >
                          {armado === `grupo:${g.id}` ? 'Confirmar' : 'Tirar'}
                        </TextoDeAcao>
                      }
                    />
                  ))}
                </Painel>
              )}
            </>
          )}
        </>
      )}

      {/* só depois de abrir: junto do carregando parecia a única ação */}
      {dados ? (
        <TextoDeAcao
          tom={armado === 'turma' ? 'vermelho' : 'medio'}
          aoTocar={() =>
            confirmar(
              'turma',
              () => void apagar(turma.id).then((ok) => ok && router.replace('/turmas' as Href))
            )
          }
        >
          {armado === 'turma'
            ? 'Toque de novo: apaga a turma, as atividades e as respostas'
            : 'Apagar a turma'}
        </TextoDeAcao>
      ) : null}
    </Tela>
  )
}

/** um set enviado: por parte, quantos começaram, quantos terminaram e o
 *  acerto de quem fez */
function SetNaTurma({
  s,
  alunos,
  armado,
  tirar
}: {
  s: AndamentoDoSet
  alunos: number
  armado: boolean
  tirar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  const quando = quandoChegou(s.enviado_em)
  return (
    <Painel style={{ gap: 10 }}>
      <View>
        <Texto style={{ fontSize: 16 }}>{s.titulo}</Texto>
        <Texto tom="fraco" style={{ fontSize: 13 }}>
          {`treino · ${quantasQuestoes(s.questoes)}${
            quando
              ? ` · enviado ${quando === 'hoje' || quando === 'ontem' ? quando : `em ${quando}`}`
              : ''
          }`}
        </Texto>
      </View>
      {s.partes.map((p, k) => (
        <View
          key={k}
          accessible
          accessibilityLabel={`${p.titulo}: ${p.comecaram} de ${alunos} começaram, ${p.terminaram} terminaram${
            p.pct === null ? '' : `, ${p.pct}% de acerto`
          }`}
          style={{ gap: 4 }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <Texto numberOfLines={1} style={{ flex: 1, fontSize: 14, lineHeight: 19 }}>
              {p.titulo}
            </Texto>
            <Numero
              tom={
                p.pct === null
                  ? 'fraco'
                  : p.pct >= 70
                    ? 'verde'
                    : p.pct >= 50
                      ? 'ambar'
                      : 'vermelho'
              }
              style={{ fontSize: 14 }}
            >
              {p.pct === null ? '—' : `${p.pct}%`}
            </Numero>
          </View>
          <Barra pct={alunos ? (100 * p.comecaram) / alunos : 0} cor={t.destaque} />
          <Texto tom="fraco" style={{ fontSize: 12 }}>
            {p.comecaram
              ? `${p.comecaram}/${alunos} começaram · ${p.terminaram} ${p.terminaram === 1 ? 'terminou' : 'terminaram'}`
              : 'ninguém começou ainda'}
          </Texto>
        </View>
      ))}
      <TextoDeAcao tom={armado ? 'vermelho' : 'medio'} aoTocar={tirar}>
        {armado ? 'Toque de novo para tirar (some para os alunos)' : 'Tirar da turma'}
      </TextoDeAcao>
    </Painel>
  )
}

function Barra({ pct, cor }: { pct: number; cor: string }): React.JSX.Element {
  const { t } = useTema()
  return (
    <View style={[estilos.trilho, { backgroundColor: t.trilho }]}>
      <View
        style={[
          estilos.trilho,
          { width: `${Math.max(0, Math.min(100, pct))}%`, backgroundColor: cor }
        ]}
      />
    </View>
  )
}

// ---------------- aluno ----------------

function DoAluno({ turma }: { turma: TurmaResumo }): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { sessao } = useSessao()
  const { grupos, sair, recarregar, autores } = useTurmas()
  const { abrirTreino } = useEstudo()
  const [dados, setDados] = useState<TurmaDoAluno | null>(null)
  const [falhou, setFalhou] = useState(false)
  const [armado, confirmar] = useConfirmar()
  const { sets, carregar: carregarSets } = useSetsDaTurma()
  const abrirSet = useAbrirSetDaTurma()

  const carregar = useCallback(() => {
    recarregar()
    carregarSets()
    if (turmaMudou(turma.id)) setDados(null)
    void lerTurmaDoAluno(turma.id).then((d) => {
      setFalhou(!d)
      if (d) setDados(d)
    })
  }, [turma.id, recarregar, carregarSets])
  useFocusEffect(carregar)

  if (turma.situacao === 'pedido') {
    return (
      <Tela abas={false}>
        <Topo titulo={turma.nome} />
        <Texto tom="medio">Seu pedido foi. Falta {turma.professor ?? 'o professor'} aceitar.</Texto>
      </Tela>
    )
  }

  const daTurma = grupos.filter((g) => g.turma_id === turma.id)
  const paraFazer = (dados?.atividades ?? []).filter((a) => !a.entregue)
  const feitas = (dados?.atividades ?? []).filter((a) => a.entregue)
  const setsDaqui = (sets ?? []).filter((s) => s.turma_id === turma.id)
  const fazer = (id: string): void =>
    router.push({ pathname: '/turmas/fazer', params: { id } } as unknown as Href)
  const eu = sessao?.user.id
  const noTreino = (dados?.dosAlunos ?? []).filter((q) => q.situacao === 'aprovada')
  const minhasEsperando = (dados?.dosAlunos ?? []).filter(
    (q) => q.situacao === 'esperando' && q.autor_id === eu
  )
  const autorDe = (q: QuestoesDaTurma): string =>
    q.autor_id === eu
      ? 'suas'
      : `de ${dados?.colegas.find((c) => c.user_id === q.autor_id)?.apelido ?? 'um colega'}`
  const treinar = (q: QuestoesDaTurma): void => {
    abrirTreino({ chave: q.id, titulo: q.nome, questoes: q.questoes })
    router.push('/estudar' as Href)
  }

  return (
    <Tela abas={false}>
      <Topo titulo={turma.nome} />
      <Texto tom="fraco" style={{ fontSize: 13, marginTop: -8 }}>
        {doProfessor(turma.professor)} · você aparece como {turma.apelido}
      </Texto>
      {!dados ? (
        falhou ? (
          <>
            <Texto tom="ambar">Não deu para abrir a turma. Confira a internet.</Texto>
            <Botao titulo="Tentar de novo" aoTocar={carregar} />
          </>
        ) : (
          <ActivityIndicator color={t.destaque} />
        )
      ) : (
        <>
          <Rotulo tom="fraco" style={{ fontSize: 12 }}>
            Para fazer
          </Rotulo>
          {paraFazer.length ? (
            paraFazer.map((a) => (
              <Painel key={a.id} style={{ gap: 10 }}>
                <View>
                  <Texto style={{ fontSize: 16 }}>{a.nome}</Texto>
                  <Texto tom="fraco" style={{ fontSize: 13 }}>
                    {quantasQuestoes(a.total)}
                    {a.prazo
                      ? ` · até ${new Date(`${a.prazo}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}`
                      : ''}
                  </Texto>
                </View>
                <Botao titulo="Começar" aoTocar={() => fazer(a.id)} />
              </Painel>
            ))
          ) : (
            <Texto tom="medio" style={{ fontSize: 15 }}>
              {setsDaqui.length
                ? 'Nenhuma atividade com nota agora.'
                : `Nada para fazer agora. Quando ${turma.professor ?? 'o professor'} passar uma atividade, ela aparece aqui e no seu Início.`}
            </Texto>
          )}

          {setsDaqui.length ? (
            <>
              <Rotulo tom="fraco" style={{ fontSize: 12 }}>
                Sets para treinar
              </Rotulo>
              <View style={{ gap: 6 }}>
                {setsDaqui.map((s) => (
                  <LinhaDoSetDaTurma key={s.id} s={s} semTurma aoTocar={() => abrirSet(s.id)} />
                ))}
              </View>
            </>
          ) : null}

          {feitas.length ? (
            <Painel style={{ gap: 0, paddingVertical: 4 }}>
              <Rotulo tom="fraco" style={{ fontSize: 12, paddingTop: 10 }}>
                Já feitas
              </Rotulo>
              {feitas.map((a) => (
                <Linha
                  key={a.id}
                  titulo={a.nome}
                  sub="ver a correção"
                  aoTocar={() => fazer(a.id)}
                  direita={
                    <Numero
                      tom={a.acertos / a.total >= 0.7 ? 'verde' : 'ambar'}
                      style={{ fontSize: 15 }}
                    >
                      {a.acertos}/{a.total}
                    </Numero>
                  }
                />
              ))}
            </Painel>
          ) : null}

          {dados.ranking.length ? (
            <>
              <Rotulo tom="fraco" style={{ fontSize: 12 }}>
                Ranking · todas as atividades
              </Rotulo>
              <Painel style={{ gap: 4, padding: 8 }}>
                {dados.ranking.map((r) => (
                  <View
                    key={`${r.apelido}-${r.posicao}`}
                    style={[
                      estilos.posto,
                      r.eu && {
                        backgroundColor: t.destaqueFundo,
                        borderColor: t.bordaForte,
                        borderWidth: 1
                      }
                    ]}
                  >
                    <Numero tom="fraco" style={{ width: 22, fontSize: 14 }}>
                      {r.posicao ?? '–'}
                    </Numero>
                    <Inicial nome={r.apelido} />
                    <View style={{ flex: 1 }}>
                      <Texto style={{ fontSize: 15 }}>
                        {r.apelido}
                        {r.eu ? ' (você)' : ''}
                      </Texto>
                      {r.pct !== null && r.questoes ? (
                        <Texto tom="fraco" style={{ fontSize: 12 }}>
                          em {quantasQuestoes(r.questoes)}
                        </Texto>
                      ) : null}
                    </View>
                    <Numero
                      tom={
                        r.pct === null
                          ? 'fraco'
                          : r.pct >= 70
                            ? 'verde'
                            : r.pct >= 50
                              ? 'ambar'
                              : 'vermelho'
                      }
                      style={{ fontSize: 15 }}
                    >
                      {r.pct === null ? 'ainda não fez' : `${r.pct}%`}
                    </Numero>
                  </View>
                ))}
              </Painel>
            </>
          ) : null}

          {noTreino.length || minhasEsperando.length ? (
            <Painel style={{ gap: 0, paddingVertical: 4 }}>
              <Rotulo tom="fraco" style={{ fontSize: 12, paddingTop: 10 }}>
                Treino da turma
              </Rotulo>
              {noTreino.map((q) => (
                <Linha
                  key={q.id}
                  titulo={q.nome}
                  sub={`${quantasQuestoes(q.questoes.length)} · ${autorDe(q)}`}
                  rotulo={`Treinar ${q.nome}`}
                  aoTocar={() => treinar(q)}
                />
              ))}
              {minhasEsperando.map((q) => (
                <Linha
                  key={q.id}
                  titulo={q.nome}
                  sub={`${quantasQuestoes(q.questoes.length)} · esperando ${turma.professor ?? 'o professor'}`}
                  tomDoSub="ambar"
                />
              ))}
            </Painel>
          ) : null}
          {turma.alunos_criam ? (
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push({
                  pathname: '/turmas/atividade',
                  params: { turma: turma.id }
                } as unknown as Href)
              }
              style={({ pressed }) => [
                estilos.criar,
                { borderColor: t.borda, backgroundColor: t.painel, opacity: pressed ? 0.75 : 1 }
              ]}
            >
              <Icone nome="lapis" cor={t.destaque} tamanho={18} />
              <View style={{ flex: 1 }}>
                <Texto style={{ fontSize: 15, lineHeight: 20 }}>Criar questões para a turma</Texto>
                <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
                  Mesmo jeito do professor: pela sua IA ou escrevendo
                </Texto>
              </View>
              <Icone nome="seguir" cor={t.fraco} tamanho={16} />
            </Pressable>
          ) : null}

          <Rotulo tom="fraco" style={{ fontSize: 12 }}>
            Cartões da turma
          </Rotulo>
          {daTurma.length ? (
            <Painel style={{ gap: 0, paddingVertical: 4 }}>
              {daTurma.map((g) => (
                <Linha
                  key={g.id}
                  titulo={g.nome}
                  sub={`${quantosCartoes(g.cartoes.length)} · ${
                    g.autor_id === sessao?.user.id
                      ? 'seus'
                      : `de ${autores.get(`${turma.id}:${g.autor_id}`) ?? turma.professor ?? 'alguém'}`
                  }${g.para_id ? (g.autor_id === sessao?.user.id ? ' · para um colega' : ' · só para você') : ''}`}
                  rotulo={`Estudar ${g.nome}`}
                  aoTocar={() =>
                    router.push({
                      pathname: '/revisar',
                      params: { materia: g.nome, grupo: g.id }
                    } as unknown as Href)
                  }
                />
              ))}
            </Painel>
          ) : null}
          <Secundario
            titulo="Fazer cartões para a turma"
            icone="cartoes"
            aoTocar={() =>
              router.push({
                pathname: '/turmas/cartoes',
                params: { turma: turma.id }
              } as unknown as Href)
            }
          />
        </>
      )}

      {dados ? (
        <TextoDeAcao
          tom={armado === 'sair' ? 'vermelho' : 'medio'}
          aoTocar={() =>
            confirmar(
              'sair',
              () => void sair(turma.id).then((ok) => ok && router.replace('/turmas' as Href))
            )
          }
        >
          {armado === 'sair' ? 'Toque de novo para sair da turma' : 'Sair da turma'}
        </TextoDeAcao>
      ) : null}
    </Tela>
  )
}

const estilos = StyleSheet.create({
  icone: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dupla: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  whats: {
    flex: 1,
    minHeight: 48,
    borderRadius: RAIO.medio,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10
  },
  engano: { borderWidth: 1, borderRadius: 12, padding: 10 },
  trilho: { height: 6, borderRadius: 3 },
  acao: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: 2 },
  posto: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 12 },
  criar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    borderWidth: 1,
    borderRadius: RAIO.medio,
    paddingHorizontal: 14,
    paddingVertical: 12
  }
})
