import {
  MINI_SIMULADO,
  QUANTAS,
  duracaoEscrita,
  materiasDaAba,
  porqueDoTreino,
  prontasDaMateria,
  sessaoDaMateria,
  sessaoDeErros,
  simulado,
  treinosEmOrdem,
  valeEscrito,
  type MateriaDaAba
} from '@estudaai/core/abaQuestoes'
import type { PacoteDeEdital } from '@estudaai/core/edital'
import { passoLivre, perfilDoEdital } from '@estudaai/core/livre'
import { assuntosDe, filtrarQuestoes, type Situacao } from '@estudaai/core/sets'
import type { Passo } from '@estudaai/core/proximoPasso'
import { LinearGradient } from 'expo-linear-gradient'
import { useRouter, type Href } from 'expo-router'
import { useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native'
import { QuestoesDaEscola } from '../../componentes/Exercicios'
import { FolhaChegou, FolhaGerar, FolhaLivre } from '../../componentes/GerarComIa'
import { Icone } from '../../componentes/Icone'
import { Chip, LinhaDoSet, useAbrirSet, useSets } from '../../componentes/Sets'
import { Botao } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto } from '../../componentes/Texto'
import { useEstudo } from '../../dados/Estudo'
import { useGerar } from '../../dados/Gerar'
import { useSessao } from '../../dados/Sessao'
import { useTema } from '../../tema/TemaProvider'
import { FONTES, RAIO } from '../../tema/tokens'
import { PedirObjetivo } from '../../componentes/SemObjetivo'

const duasCasas = (n: number): string => n.toFixed(2).replace('.', ',')
const pct = (x: number): string => `${Math.round(x * 100)}%`

/** Questões. Exercícios do professor (objetivo 'escola') têm a aba deles. */
export default function Questoes(): React.JSX.Element {
  const { objetivo } = useSessao()
  // sem objetivo (é opcional), pede aqui: é onde ele faz falta
  if (!objetivo)
    return (
      <Tela>
        <PedirObjetivo para="questoes" />
      </Tela>
    )
  return objetivo.tipo === 'escola' ? <QuestoesDaEscola /> : <QuestoesDoEdital />
}

/** o treino do topo, gerar, os sets que chegaram (novos primeiro), montar
 *  um treino pelo filtro e os simulados. Por conta própria: o próximo treino,
 *  os erros por refazer e cada matéria do edital */
function QuestoesDoEdital(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { objetivo } = useSessao()
  const estudo = useEstudo()
  const { banco, respostas } = estudo
  const [aberta, setAberta] = useState<string | null>(null)
  const [quantas, setQuantas] = useState<number>(10)
  const [gerarDe, setGerarDe] = useState<string | null>(null)
  // por conta própria: o pedido é da etapa da trilha (ou da trilha inteira)
  const [pedirLivre, setPedirLivre] = useState(false)
  const gerar = useGerar()
  const perfil = useMemo(() => perfilDoEdital(objetivo?.edital), [objetivo?.edital])
  const etapaAtual = useMemo(() => {
    if (!perfil) return undefined
    const p = passoLivre(perfil, banco ?? [], respostas ?? [])
    return p.tipo === 'questoes' || p.tipo === 'pedir' ? p.indice : undefined
  }, [perfil, banco, respostas])

  const edital =
    objetivo?.edital && 'materias' in objetivo.edital ? (objetivo.edital as PacoteDeEdital) : null
  const notaDe0a10 = objetivo?.nota_minima != null && objetivo.nota_minima <= 10
  const materias = useMemo(
    () =>
      banco && respostas && edital ? materiasDaAba(banco, respostas, edital, notaDe0a10) : null,
    [banco, respostas, edital, notaDe0a10]
  )
  // o cartão do topo: a matéria que mais rende; "trocar" passa para a próxima
  const [vez, setVez] = useState(0)
  const ordem = useMemo(() => (materias ? treinosEmOrdem(materias) : []), [materias])
  const treino = ordem.length ? ordem[vez % ordem.length] : null
  const prontas = treino ? prontasDaMateria(treino) : null
  const sessaoDoTreino = treino ? sessaoDaMateria(treino, 10) : null
  const erros = materias?.reduce((a, m) => a + m.erros.length, 0) ?? 0
  const materia = materias?.find((m) => m.nome === aberta) ?? null
  const materiaDoGerar = edital?.materias.find((m) => m.nome === gerarDe) ?? null

  const ir = (passo: Passo | null, prova?: { minutos: number | null }): void => {
    if (!passo?.questoes.length) return
    setAberta(null)
    estudo.abrir(passo, false, prova)
    router.push('/estudar')
  }
  const abrirSimulado = (total: number): void => {
    if (!banco || !respostas || !edital) return
    const s = simulado(banco, respostas, edital, total)
    ir(s, { minutos: s.minutos })
  }

  return (
    <Tela>
      <View style={estilos.topo}>
        <Text accessibilityRole="header" style={[estilos.marca, { color: t.texto }]}>
          QUESTÕES
        </Text>
        <Numero tom="fraco" numberOfLines={1} style={{ flexShrink: 1 }}>
          {[objetivo?.titulo, objetivo?.banca].filter(Boolean).join(' · ')}
        </Numero>
      </View>

      {gerar.lacuna && !gerar.lacuna.iniciada ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Sua lacuna está pronta: ${gerar.lacuna.assunto}. Abrir`}
          onPress={() => router.push('/lacuna' as Href)}
          style={[estilos.lacuna, { borderColor: t.ambarBorda, backgroundColor: t.ambarFundo }]}
        >
          <Icone nome="bussola" cor={t.ambar} tamanho={18} />
          <View style={{ flex: 1, gap: 2 }}>
            <Texto style={{ fontFamily: FONTES.textoMedio }}>Sua lacuna está pronta</Texto>
            <Texto tom="medio" numberOfLines={1} style={{ fontSize: 13 }}>
              {gerar.lacuna.assunto} · aula de 5 min
              {gerar.lacuna.questoes.length
                ? ` + ${gerar.lacuna.questoes.length} ${gerar.lacuna.questoes.length === 1 ? 'questão' : 'questões'}`
                : ''}
            </Texto>
          </View>
          <Icone nome="seguir" cor={t.fraco} tamanho={18} />
        </Pressable>
      ) : null}

      {!estudo.temBanco && perfil ? (
        <View style={{ gap: 12 }}>
          <Texto>
            As questões de {perfil.assunto} vêm da sua IA, etapa por etapa da sua trilha. É copiar o
            pedido, colar na IA e trazer a resposta.
          </Texto>
          <Botao titulo="Pedir à sua IA" aoTocar={() => setPedirLivre(true)} />
        </View>
      ) : !estudo.temBanco ? (
        <Texto>
          Ainda não temos questões prontas para {objetivo?.titulo}. Por enquanto, o app acompanha a
          contagem e o plano; as questões chegam nas próximas versões.
        </Texto>
      ) : !materias ? (
        estudo.erroDoBanco && !banco ? (
          <View style={{ gap: 12 }}>
            <Texto>{estudo.erroDoBanco}</Texto>
            <Botao titulo="Tentar de novo" aoTocar={estudo.recarregar} />
          </View>
        ) : (
          <View style={estilos.carregando}>
            <ActivityIndicator color={t.destaque} />
            <Texto tom="medio">Preparando suas questões…</Texto>
          </View>
        )
      ) : !perfil ? (
        <TreinoDoEdital
          materias={materias}
          edital={edital}
          treino={treino}
          sessaoDoTreino={sessaoDoTreino}
          ir={ir}
          abrirSimulado={abrirSimulado}
          gerarDe={setGerarDe}
        />
      ) : (
        <>
          <View
            style={[
              estilos.heroi,
              { borderColor: t.bordaForte, backgroundColor: t.painel },
              t.nome === 'escuro' ? estilos.sombraEscura : estilos.sombraClara
            ]}
          >
            <View style={estilos.linha}>
              <Icone nome={perfil ? 'bussola' : 'feito'} cor={t.destaque} tamanho={16} />
              <Rotulo style={{ fontSize: 13 }}>
                {perfil ? 'Próximo treino' : 'Prontas para você'}
              </Rotulo>
            </View>
            {treino ? (
              <>
                <Text
                  accessibilityRole="header"
                  style={[estilos.tituloDoTreino, { color: t.texto }]}
                >
                  {treino.nome}
                </Text>
                {perfil ? null : (
                  <Texto style={{ fontSize: 15, lineHeight: 22 }}>
                    {prontas!.n} {prontas!.n === 1 ? 'questão nova' : 'questões novas'}
                    {prontas!.conferidas ? ', conferidas nas fontes' : ''}
                    {edital?.banca ? `, no estilo ${edital.banca}` : ''}.
                  </Texto>
                )}
                <Texto tom="medio" style={{ fontSize: 15, lineHeight: 22 }}>
                  {perfil
                    ? treino.acerto === null
                      ? 'Você ainda não respondeu nenhuma. Comece por aqui.'
                      : `Você acerta ${pct(treino.acerto)}.`
                    : porqueDoTreino(treino)}
                </Texto>
                <Botao
                  titulo={`Treinar ${sessaoDoTreino!.questoes.length} agora`}
                  aoTocar={() => ir(sessaoDoTreino)}
                />
                {ordem.length > 1 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Outra matéria: trocar"
                    onPress={() => setVez((v) => v + 1)}
                    style={({ pressed }) => [estilos.trocar, { opacity: pressed ? 0.7 : 1 }]}
                  >
                    <Texto tom="medio" style={{ fontSize: 14 }}>
                      Outra matéria ·{' '}
                      <Text style={{ color: t.destaque, fontFamily: FONTES.textoMedio }}>
                        trocar
                      </Text>
                    </Texto>
                  </Pressable>
                ) : null}
              </>
            ) : (
              <Texto>Você respondeu todas as questões que temos. Novas chegam toda semana.</Texto>
            )}
          </View>

          {treino || perfil ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Quer mais ou um assunto específico? Peça à sua IA"
              onPress={() => (perfil ? setPedirLivre(true) : setGerarDe(treino!.nome))}
              style={({ pressed }) => [
                estilos.linhaDeToque,
                { borderColor: t.borda, backgroundColor: t.painel, opacity: pressed ? 0.8 : 1 }
              ]}
            >
              <Icone nome="bussola" cor={t.destaque} tamanho={18} />
              <View style={{ flex: 1, gap: 2 }}>
                <Texto style={{ fontSize: 15 }}>Quer mais ou um assunto específico?</Texto>
                <Texto tom="fraco" style={{ fontSize: 13 }}>
                  Peça à sua IA{treino && !perfil ? ` · ${treino.nome}` : ''} · a grátis serve
                </Texto>
              </View>
              <Icone nome="seguir" cor={t.fraco} tamanho={16} />
            </Pressable>
          ) : null}

          {erros > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => ir(sessaoDeErros(materias))}
              style={({ pressed }) => [
                estilos.linhaDeToque,
                {
                  borderColor: t.ambarBorda,
                  backgroundColor: t.ambarFundo,
                  opacity: pressed ? 0.8 : 1
                }
              ]}
            >
              <Texto style={{ flex: 1 }}>Refazer as que errei</Texto>
              <Numero tom="ambar" style={{ fontSize: 13 }}>
                {erros}
              </Numero>
              <Icone nome="seguir" cor={t.fraco} tamanho={16} />
            </Pressable>
          ) : null}

          <View style={estilos.cabecalho}>
            <Rotulo tom="fraco" style={{ fontSize: 12 }}>
              {perfil ? 'Seu assunto' : 'Por matéria'}
            </Rotulo>
            <Rotulo tom="fraco" style={{ fontSize: 12 }}>
              {perfil ? 'Acerto' : 'Vale · acerto'}
            </Rotulo>
          </View>
          <View style={{ gap: 6 }}>
            {materias.map((m) => (
              <LinhaDaMateria
                key={m.nome}
                m={m}
                livre={!!perfil}
                aoTocar={() => {
                  setQuantas(10)
                  setAberta(m.nome)
                }}
              />
            ))}
          </View>
        </>
      )}

      <Modal
        visible={!!materia}
        transparent
        animationType="fade"
        onRequestClose={() => setAberta(null)}
      >
        {materia ? (
          <FolhaDaMateria
            m={materia}
            quantas={quantas}
            trocarQuantas={setQuantas}
            fechar={() => setAberta(null)}
            praticar={() => ir(sessaoDaMateria(materia, quantas))}
            refazer={() => ir(sessaoDeErros([materia], quantas))}
            gerar={() => {
              setAberta(null)
              if (perfil) setPedirLivre(true)
              else setGerarDe(materia.nome)
            }}
          />
        ) : null}
      </Modal>

      <Modal
        visible={pedirLivre && !!perfil && !gerar.recebido}
        transparent
        animationType="fade"
        onRequestClose={() => setPedirLivre(false)}
      >
        {perfil && pedirLivre ? (
          <FolhaLivre
            perfil={perfil}
            etapa={etapaAtual}
            fechar={() => setPedirLivre(false)}
            aoColar={() => {
              setPedirLivre(false)
              void gerar.colar()
            }}
          />
        ) : null}
      </Modal>

      <Modal
        visible={!!materiaDoGerar && !gerar.recebido}
        transparent
        animationType="fade"
        onRequestClose={() => setGerarDe(null)}
      >
        {materiaDoGerar ? (
          <FolhaGerar
            materia={materiaDoGerar}
            banca={edital?.banca || objetivo?.banca || null}
            fechar={() => setGerarDe(null)}
          />
        ) : null}
      </Modal>

      <Modal
        visible={
          !!gerar.recebido && !(gerar.recebido.estado === 'pronto' && gerar.recebido.pedido.lacuna)
        }
        transparent
        animationType="fade"
        onRequestClose={gerar.fecharRecebido}
      >
        {gerar.recebido ? (
          <FolhaChegou
            recebido={gerar.recebido}
            fechar={gerar.fecharRecebido}
            comecar={(ids, titulo) => {
              gerar.fecharRecebido()
              ir({ motivo: 'materia', titulo, detalhe: '', questoes: ids })
            }}
          />
        ) : null}
      </Modal>
    </Tela>
  )
}

const SITUACOES: { s: Situacao; nome: string }[] = [
  { s: 'novas', nome: 'Novas' },
  { s: 'errei', nome: 'Errei' },
  { s: 'nunca', nome: 'Nunca vi' },
  { s: 'todas', nome: 'Todas' }
]
const QUANTAS_DO_FILTRO = [10, 20, 30] as const

/** a aba de quem tem edital: o treino que mais rende e gerar no topo, os sets
 *  que chegaram (novos primeiro), montar um treino pelo filtro, os simulados */
function TreinoDoEdital({
  materias,
  edital,
  treino,
  sessaoDoTreino,
  ir,
  abrirSimulado,
  gerarDe
}: {
  materias: MateriaDaAba[]
  edital: PacoteDeEdital | null
  treino: MateriaDaAba | null
  sessaoDoTreino: Passo | null
  ir: (passo: Passo | null, prova?: { minutos: number | null }) => void
  abrirSimulado: (total: number) => void
  gerarDe: (materia: string) => void
}): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { banco, respostas } = useEstudo()
  const { sets, ult } = useSets()
  const abrirSet = useAbrirSet()
  const [materia, setMateria] = useState<string | null>(null)
  const [assunto, setAssunto] = useState<string | null>(null)
  const [situacao, setSituacao] = useState<Situacao | null>(null)
  const [quantas, setQuantas] = useState<number>(10)
  const [escolher, setEscolher] = useState<'materia' | 'assunto' | null>(null)

  const assuntos = useMemo(() => (banco ? assuntosDe(banco, materia) : []), [banco, materia])
  const novas = useMemo(
    () =>
      banco && respostas
        ? filtrarQuestoes(banco, respostas, { materia, assunto, situacao: 'novas' })
        : [],
    [banco, respostas, materia, assunto]
  )
  // sem novas, o filtro começa em "Nunca vi"
  const sit: Situacao = situacao ?? (novas.length ? 'novas' : 'nunca')
  const achadas = useMemo(
    () =>
      sit === 'novas'
        ? novas
        : banco && respostas
          ? filtrarQuestoes(banco, respostas, { materia, assunto, situacao: sit })
          : [],
    [sit, novas, banco, respostas, materia, assunto]
  )
  const n = Math.min(quantas, achadas.length)
  const naProva = edital?.materias.reduce((a, m) => a + m.questoes, 0) ?? 0
  const mini = Math.min(MINI_SIMULADO, naProva)
  const recentes = sets?.slice(0, 3) ?? []
  const nomeDaSituacao = SITUACOES.find((x) => x.s === sit)!.nome

  const treinarFiltro = (): void =>
    ir({
      motivo: 'materia',
      titulo: assunto ?? materia ?? 'Treino montado',
      detalhe: [assunto ? materia : null, nomeDaSituacao].filter(Boolean).join(' · '),
      questoes: achadas.slice(0, n).map((q) => q.id)
    })

  return (
    <>
      <View style={estilos.dupla}>
        {treino && sessaoDoTreino ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Treinar ${sessaoDoTreino.questoes.length}: ${treino.nome}, ${valeEscrito(treino)}`}
            onPress={() => ir(sessaoDoTreino)}
            style={({ pressed }) => [estilos.principal, { opacity: pressed ? 0.85 : 1 }]}
          >
            <LinearGradient colors={t.acao} style={StyleSheet.absoluteFill} />
            <Text style={[estilos.textoGerar, { color: t.acaoTexto }]}>
              TREINAR {sessaoDoTreino.questoes.length}
            </Text>
            <Text numberOfLines={1} style={[estilos.subPrincipal, { color: t.acaoTexto }]}>
              {treino.nome}
            </Text>
            <Text
              numberOfLines={1}
              style={[estilos.subPrincipal, { color: t.acaoTexto, opacity: 0.8 }]}
            >
              {valeEscrito(treino)}
            </Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Gerar questões com a sua IA"
          onPress={() => gerarDe(materia ?? treino?.nome ?? edital?.materias[0]?.nome ?? '')}
          style={({ pressed }) => [
            estilos.gerarTopo,
            {
              borderColor: t.bordaForte,
              backgroundColor: t.destaqueFundo,
              opacity: pressed ? 0.8 : 1
            }
          ]}
        >
          <Icone nome="faisca" cor={t.destaque} tamanho={20} />
          <Texto style={{ fontFamily: FONTES.textoMedio, fontSize: 15 }}>Gerar questões</Texto>
          <Numero tom="fraco" numberOfLines={1} style={{ fontSize: 11 }}>
            com a sua IA
          </Numero>
        </Pressable>
      </View>
      {treino ? null : (
        <Texto tom="medio">
          Você respondeu todas as questões que temos. Gere mais com a sua IA; novas também chegam
          toda semana.
        </Texto>
      )}

      {recentes.length ? (
        <View style={{ gap: 6 }}>
          <View style={estilos.cabecalho}>
            <Rotulo tom="fraco" style={{ fontSize: 12 }}>
              Chegaram · novas primeiro
            </Rotulo>
            <Pressable
              accessibilityRole="button"
              hitSlop={10}
              onPress={() => router.push('/sets' as Href)}
            >
              <Rotulo tom="destaque" style={{ fontSize: 12 }}>
                Todos os sets ›
              </Rotulo>
            </Pressable>
          </View>
          {recentes.map((s) => (
            <LinhaDoSet key={s.id} s={s} ult={ult} aoTocar={() => abrirSet(s)} />
          ))}
        </View>
      ) : null}

      <View style={[estilos.filtro, { borderColor: t.borda, backgroundColor: t.painel }]}>
        <Rotulo style={{ fontSize: 13 }}>Montar um treino</Rotulo>
        <View style={estilos.dupla}>
          <Seletor
            rotulo="Matéria"
            valor={materia ?? 'Todas'}
            aoTocar={() => setEscolher('materia')}
          />
          <Seletor
            rotulo="Assunto"
            valor={assunto ?? 'Todos'}
            aoTocar={() => setEscolher('assunto')}
            desligado={!assuntos.length}
          />
        </View>
        <View style={estilos.chips}>
          {SITUACOES.map((x) => (
            <Chip key={x.s} titulo={x.nome} ligado={sit === x.s} aoTocar={() => setSituacao(x.s)} />
          ))}
        </View>
        <View style={estilos.linha}>
          <Texto tom="medio" style={{ flex: 1, fontSize: 14 }}>
            {achadas.length === 1 ? '1 questão' : `${achadas.length} questões`}
          </Texto>
          {QUANTAS_DO_FILTRO.map((q) => (
            <Chip key={q} titulo={String(q)} ligado={quantas === q} aoTocar={() => setQuantas(q)} />
          ))}
        </View>
        <Botao
          titulo={n ? `Treinar ${n} ${n === 1 ? 'dessa' : 'dessas'}` : 'Nenhuma com esse filtro'}
          aoTocar={treinarFiltro}
          desligado={!n}
        />
      </View>

      {naProva ? (
        <View style={{ gap: 6 }}>
          <Rotulo tom="fraco" style={{ fontSize: 12 }}>
            Simulados
          </Rotulo>
          <View style={estilos.dupla}>
            <CartaoDeSimulado
              rotulo="Mini-simulado"
              titulo={`${mini} questões`}
              meta={
                edital?.duracaoMin
                  ? `${duracaoEscrita(Math.round((edital.duracaoMin * mini) / naProva))} · proporção da prova`
                  : 'proporção da prova'
              }
              aoTocar={() => abrirSimulado(MINI_SIMULADO)}
            />
            <CartaoDeSimulado
              rotulo={edital?.banca ? `Simulado ${edital.banca}` : 'Simulado completo'}
              titulo={`${naProva} questões`}
              meta={
                edital?.duracaoMin
                  ? `${duracaoEscrita(edital.duracaoMin)} · como no dia`
                  : 'a prova inteira'
              }
              aoTocar={() => abrirSimulado(naProva)}
            />
          </View>
        </View>
      ) : null}

      <Modal
        visible={!!escolher}
        transparent
        animationType="fade"
        onRequestClose={() => setEscolher(null)}
      >
        <View style={estilos.veu}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar"
            style={{ flex: 1 }}
            onPress={() => setEscolher(null)}
          />
          <View style={[estilos.folha, { backgroundColor: t.folha, borderColor: t.borda }]}>
            <View style={[estilos.alca, { backgroundColor: t.trilho }]} />
            <Rotulo style={{ fontSize: 13 }}>
              {escolher === 'materia' ? 'Matéria' : 'Assunto'}
            </Rotulo>
            <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 6 }}>
              {escolher === 'materia' ? (
                <>
                  <Opcao
                    titulo="Todas as matérias"
                    ligada={!materia}
                    aoTocar={() => {
                      setMateria(null)
                      setAssunto(null)
                      setEscolher(null)
                    }}
                  />
                  {materias.map((m) => (
                    <Opcao
                      key={m.nome}
                      titulo={m.nome}
                      meta={`${valeEscrito(m)} · ${m.acerto === null ? 'sem medida' : `acerto ${pct(m.acerto)}`}`}
                      ligada={materia === m.nome}
                      aoTocar={() => {
                        setMateria(m.nome)
                        setAssunto(null)
                        setEscolher(null)
                      }}
                    />
                  ))}
                </>
              ) : (
                <>
                  <Opcao
                    titulo="Todos os assuntos"
                    ligada={!assunto}
                    aoTocar={() => {
                      setAssunto(null)
                      setEscolher(null)
                    }}
                  />
                  {assuntos.map((a) => (
                    <Opcao
                      key={a}
                      titulo={a}
                      ligada={assunto === a}
                      aoTocar={() => {
                        setAssunto(a)
                        setEscolher(null)
                      }}
                    />
                  ))}
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  )
}

function Seletor({
  rotulo,
  valor,
  aoTocar,
  desligado
}: {
  rotulo: string
  valor: string
  aoTocar: () => void
  desligado?: boolean
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${rotulo}: ${valor}. Trocar`}
      accessibilityState={{ disabled: !!desligado }}
      disabled={desligado}
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.seletor,
        { borderColor: t.borda, opacity: desligado ? 0.5 : pressed ? 0.8 : 1 }
      ]}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Numero tom="fraco" style={{ fontSize: 10 }}>
          {rotulo.toUpperCase()}
        </Numero>
        <Texto numberOfLines={1} style={{ fontSize: 14, lineHeight: 19 }}>
          {valor}
        </Texto>
      </View>
      <Icone nome="abaixo" cor={t.fraco} tamanho={14} />
    </Pressable>
  )
}

function Opcao({
  titulo,
  meta,
  ligada,
  aoTocar
}: {
  titulo: string
  meta?: string
  ligada: boolean
  aoTocar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: ligada }}
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.linhaDeToque,
        {
          borderColor: ligada ? t.bordaForte : t.borda,
          backgroundColor: ligada ? t.destaqueFundo : t.painel,
          opacity: pressed ? 0.8 : 1
        }
      ]}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Texto tom={ligada ? 'destaque' : 'texto'} style={{ fontSize: 15, lineHeight: 20 }}>
          {titulo}
        </Texto>
        {meta ? (
          <Numero tom="fraco" style={{ fontSize: 11 }}>
            {meta}
          </Numero>
        ) : null}
      </View>
      {ligada ? <Icone nome="feito" cor={t.destaque} tamanho={16} /> : null}
    </Pressable>
  )
}

function CartaoDeSimulado({
  rotulo,
  titulo,
  meta,
  aoTocar
}: {
  rotulo: string
  titulo: string
  meta: string
  aoTocar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${rotulo}: ${titulo}, ${meta}`}
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.simulado,
        { borderColor: t.borda, backgroundColor: t.painel, opacity: pressed ? 0.8 : 1 }
      ]}
    >
      <Rotulo tom="fraco" style={{ fontSize: 12 }}>
        {rotulo}
      </Rotulo>
      <Text style={[estilos.tituloDoSimulado, { color: t.texto }]}>{titulo}</Text>
      <Numero tom="fraco" style={{ fontSize: 11 }}>
        {meta}
      </Numero>
    </Pressable>
  )
}

function LinhaDaMateria({
  m,
  aoTocar,
  livre
}: {
  m: MateriaDaAba
  aoTocar: () => void
  /** por conta própria: sem prova, sem peso */
  livre?: boolean
}): React.JSX.Element {
  const { t } = useTema()
  const cor =
    m.acerto === null ? t.ambar : m.acerto >= 0.7 ? t.verde : m.acerto >= 0.6 ? t.medio : t.vermelho
  return (
    <Pressable
      accessibilityRole="button"
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.linhaDeToque,
        { borderColor: t.borda, backgroundColor: t.painel, opacity: pressed ? 0.8 : 1 }
      ]}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Texto style={{ fontSize: 15, lineHeight: 20 }}>{m.nome}</Texto>
        <Numero tom="fraco" style={{ fontSize: 11 }}>
          {livre
            ? `${m.noBanco} ${m.noBanco === 1 ? 'questão' : 'questões'} da sua IA`
            : `${m.questoes} na prova · peso ${m.peso} · ${m.noBanco ? `${m.noBanco} no banco` : 'sem banco'}`}
        </Numero>
      </View>
      {livre ? null : (
        <Numero tom="medio" style={{ fontSize: 12 }}>
          {m.pontos !== null ? duasCasas(m.pontos) : pct(m.fracao)}
        </Numero>
      )}
      <Numero style={{ width: 52, textAlign: 'right', fontSize: 13, color: cor }}>
        {m.acerto === null ? 'medir' : pct(m.acerto)}
      </Numero>
    </Pressable>
  )
}

function FolhaDaMateria({
  m,
  quantas,
  trocarQuantas,
  fechar,
  praticar,
  refazer,
  gerar
}: {
  m: MateriaDaAba
  quantas: number
  trocarQuantas: (n: number) => void
  fechar: () => void
  praticar: () => void
  refazer: () => void
  gerar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  const disponiveis = m.livres.length + m.erros.length
  const medida =
    m.acerto === null
      ? m.feitas
        ? `${m.feitas} respondidas`
        : 'nunca medida'
      : `acerto ${pct(m.acerto)} em ${m.feitas}`
  return (
    <View style={estilos.veu}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Fechar"
        style={{ flex: 1 }}
        onPress={fechar}
      />
      <View style={[estilos.folha, { backgroundColor: t.folha, borderColor: t.borda }]}>
        <View style={[estilos.alca, { backgroundColor: t.trilho }]} />
        <Text accessibilityRole="header" style={[estilos.tituloDoTreino, { color: t.texto }]}>
          {m.nome}
        </Text>
        <Numero tom="medio" style={{ lineHeight: 19 }}>
          {`${m.questoes} questões na prova · ${valeEscrito(m)} · ${medida}`}
        </Numero>
        {m.livres.length ? (
          <>
            <Rotulo tom="fraco" style={{ fontSize: 12 }}>
              Quantas
            </Rotulo>
            <View accessibilityRole="radiogroup" style={estilos.quantas}>
              {QUANTAS.map((n) => {
                const on = quantas === n
                return (
                  <Pressable
                    key={n}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    aria-checked={on}
                    onPress={() => trocarQuantas(n)}
                    style={[
                      estilos.quanta,
                      {
                        borderColor: on ? t.bordaForte : t.borda,
                        backgroundColor: on ? t.destaqueFundo : t.painel
                      }
                    ]}
                  >
                    <Numero style={{ fontSize: 15, color: on ? t.destaque : t.texto }}>{n}</Numero>
                  </Pressable>
                )
              })}
            </View>
            <Botao
              titulo={`Praticar ${Math.min(quantas, disponiveis)} do banco`}
              aoTocar={praticar}
            />
            <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 19 }}>
              {`${m.livres.length} questões novas no banco, prontas: sem IA.`}
            </Texto>
            {m.erros.length ? (
              <Secundario titulo={`Refazer erros (${m.erros.length})`} aoTocar={refazer} />
            ) : null}
            <Secundario titulo="Gerar com a sua IA" aoTocar={gerar} icone />
          </>
        ) : (
          <>
            <View style={[estilos.aviso, { borderColor: t.borda, backgroundColor: t.painel }]}>
              <Texto tom="medio" style={{ fontSize: 15, lineHeight: 21 }}>
                {m.noBanco
                  ? `Você já viu ${m.noBanco === 1 ? 'a questão' : `as ${m.noBanco} questões`} do banco desta matéria.`
                  : 'Ainda não há questões prontas desta matéria no banco.'}
              </Texto>
            </View>
            <BotaoGerar aoTocar={gerar} />
            {m.erros.length ? (
              <Secundario titulo={`Refazer erros (${m.erros.length})`} aoTocar={refazer} />
            ) : null}
          </>
        )}
      </View>
    </View>
  )
}

function Secundario({
  titulo,
  aoTocar,
  icone
}: {
  titulo: string
  aoTocar: () => void
  icone?: boolean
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
      {icone ? <Icone nome="faisca" cor={t.destaque} tamanho={16} /> : null}
      <Texto style={{ fontSize: 15 }}>{titulo}</Texto>
    </Pressable>
  )
}

/** o botão principal com a faísca, quando o banco da matéria acabou */
function BotaoGerar({ aoTocar }: { aoTocar: () => void }): React.JSX.Element {
  const { t } = useTema()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={aoTocar}
      style={({ pressed }) => [estilos.gerar, { opacity: pressed ? 0.85 : 1 }]}
    >
      <LinearGradient colors={t.acao} style={StyleSheet.absoluteFill} />
      <Icone nome="faisca" cor={t.acaoTexto} tamanho={18} />
      <Text style={[estilos.textoGerar, { color: t.acaoTexto }]}>GERAR COM A SUA IA</Text>
    </Pressable>
  )
}

const estilos = StyleSheet.create({
  lacuna: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RAIO.medio,
    borderWidth: 1
  },
  topo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 44
  },
  marca: { fontFamily: FONTES.titulo, fontSize: 20, letterSpacing: 3 },
  carregando: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54 },
  trilho: { height: 6, borderRadius: 3 },
  heroi: { borderRadius: 22, borderWidth: 1.5, padding: 16, gap: 10 },
  sombraEscura: {
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 12 }
  },
  sombraClara: {
    shadowColor: '#282828',
    shadowOpacity: 0.12,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 10 }
  },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tituloDoTreino: { fontFamily: FONTES.titulo, fontSize: 26, lineHeight: 29 },
  dupla: { flexDirection: 'row', gap: 8 },
  simulado: {
    flex: 1,
    minWidth: 0,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 4
  },
  tituloDoSimulado: { fontFamily: FONTES.textoMedio, fontSize: 17 },
  linhaDeToque: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1
  },
  cabecalho: { flexDirection: 'row', justifyContent: 'space-between' },
  trocar: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  veu: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  folha: {
    borderTopLeftRadius: RAIO.cartao,
    borderTopRightRadius: RAIO.cartao,
    borderTopWidth: 1,
    padding: 18,
    paddingBottom: 34,
    gap: 12,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center'
  },
  alca: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3 },
  quantas: { flexDirection: 'row', gap: 8 },
  quanta: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  secundario: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center'
  },
  aviso: { borderRadius: 14, borderWidth: 1, padding: 12 },
  gerar: {
    height: 52,
    borderRadius: RAIO.medio,
    overflow: 'hidden',
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center'
  },
  textoGerar: { fontFamily: FONTES.titulo, fontSize: 16, letterSpacing: 2 },
  principal: {
    flex: 1.35,
    minHeight: 92,
    borderRadius: RAIO.medio,
    overflow: 'hidden',
    paddingHorizontal: 14,
    paddingVertical: 12,
    justifyContent: 'center',
    gap: 2
  },
  subPrincipal: { fontFamily: FONTES.textoMedio, fontSize: 12 },
  gerarTopo: {
    flex: 1,
    minHeight: 92,
    borderRadius: RAIO.medio,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4
  },
  filtro: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  seletor: {
    flex: 1,
    minWidth: 0,
    minHeight: 52,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  }
})
