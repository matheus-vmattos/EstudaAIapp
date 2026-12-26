import { textosDeSair } from '@estudaai/core/avisoDaFila'
import { ordenarListas, situacaoDaLista } from '@estudaai/core/exercicios'
import { diasAte, type PacoteDeEdital } from '@estudaai/core/edital'
import {
  acertoGeral,
  NIVEIS_LIVRES,
  passoLivre,
  perfilDoEdital,
  situacaoDaTrilha,
  type PassoLivre,
  type PerfilLivre
} from '@estudaai/core/livre'
import {
  faltaParaANota,
  MINUTOS_POR_QUESTAO,
  notaEstimada,
  passoDaCausa,
  proximoPasso,
  sequencia,
  type Passo
} from '@estudaai/core/proximoPasso'
import { lacunas, notaPorSemana, quantoFalta } from '@estudaai/core/evolucao'
import { useRouter, type Href } from 'expo-router'
import { useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View
} from 'react-native'
import { CartaoDaFila } from '../../componentes/AvisoDaFila'
import { CartaoDoObjetivo } from '../../componentes/SemObjetivo'
import { VoceParouAqui } from '../../componentes/Continuar'
import {
  GraficoDaNota,
  Lacunas,
  NotaAindaNao,
  SemEvolucao,
  umaCasa
} from '../../componentes/Evolucao'
import { Opcao, Radio } from '../../componentes/Formulario'
import { FolhaLivre } from '../../componentes/GerarComIa'
import { Icone } from '../../componentes/Icone'
import { Botao, Painel } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto } from '../../componentes/Texto'
import { Secundario } from '../../componentes/Turmas'
import { useAtualizacao } from '../../dados/atualizacao'
import { useEstudo } from '../../dados/Estudo'
import {
  escutaDisponivel,
  mudarPreferenciaDeVoz,
  mudarResponderFalando,
  pedirMicrofone,
  prepararNoAparelho,
  reconheceNoAparelho,
  usePreferenciasDeVoz
} from '../../dados/escuta'
import { useExercicios } from '../../dados/Exercicios'
import { useFila } from '../../dados/Fila'
import { useGerar } from '../../dados/Gerar'
import { useSessao } from '../../dados/Sessao'
import type { Preferencia } from '../../tema/TemaProvider'
import { useVozEnsinada } from '../../dados/vozEnsinada'
import { useTema } from '../../tema/TemaProvider'
import { FONTES, RAIO } from '../../tema/tokens'

/** Início: uma ação óbvia (o próximo passo), a direção leve da causa raiz
 *  e o que vem depois. Tudo sai das respostas e do peso de cada matéria. */
export default function Inicio(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { objetivo } = useSessao()
  const estudo = useEstudo()
  const { banco, respostas, dispensadas } = estudo
  const [perfil, setPerfil] = useState(false)
  const gerar = useGerar()
  // por conta própria: a trilha no lugar da prova e da nota
  const livre = useMemo(() => perfilDoEdital(objetivo?.edital), [objetivo?.edital])
  const [pedirLivre, setPedirLivre] = useState(false)
  const prova = objetivo?.data_prova
  const passoDaTrilha = useMemo(
    () => (livre && banco && respostas ? passoLivre(livre, banco, respostas, { prova }) : null),
    [livre, banco, respostas, prova]
  )

  const edital =
    objetivo?.edital && 'materias' in objetivo.edital ? (objetivo.edital as PacoteDeEdital) : null
  const passos = useMemo(
    () =>
      !livre && banco && respostas && edital
        ? proximoPasso(banco, respostas, edital, { prova })
        : null,
    [livre, banco, respostas, edital, prova]
  )
  const causa = useMemo(
    () => (banco && respostas ? passoDaCausa(banco, respostas, dispensadas) : null),
    [banco, respostas, dispensadas]
  )
  const dias = objetivo?.data_prova ? diasAte(objetivo.data_prova) : null
  const nota = edital && respostas ? notaEstimada(edital, respostas) : null
  const notaDe0a10 = objetivo?.nota_minima != null && objetivo.nota_minima <= 10
  const seguidos = sequencia(estudo.dias)
  // a evolução: a nota semana a semana e as lacunas que mais tiram ponto
  const minima = notaDe0a10 ? objetivo!.nota_minima! : null
  const semanas = useMemo(
    () =>
      !livre && edital && respostas && minima !== null ? notaPorSemana(edital, respostas) : null,
    [livre, edital, respostas, minima]
  )
  const falta = useMemo(() => {
    if (!edital || nota === null || minima === null) return null
    if (nota >= minima) return `Acima do ${umaCasa(minima)}: mantenha o ritmo até a prova.`
    const f = quantoFalta(edital, nota, minima, respostas ?? [])
    const pontos = Number((minima - nota).toFixed(2))
    const texto = `Faltam ${String(pontos).replace('.', ',')} ${pontos < 2 ? 'ponto' : 'pontos'}`
    if (!f) return `${texto} para o ${umaCasa(minima)}.`
    const n = (k: number): string => (k === 1 ? '1 acerto' : `${k} acertos`)
    const [a, b] = f.materias
    return f.materias.length === 1
      ? `${texto}: na prova, ${n(a.acertos)} a mais em ${a.nome}.`
      : f.materias.length === 2
        ? `${texto}: na prova, ${n(a.acertos)} a mais em ${a.nome} e ${b.acertos} em ${b.nome}.`
        : `${texto}: na prova, ${n(f.acertos)} a mais, começando por ${a.nome} (${a.acertos}).`
  }, [edital, nota, minima, respostas])
  const asLacunas = useMemo(
    () =>
      !livre && banco && respostas && edital ? lacunas(banco, respostas, edital, 3, { prova }) : [],
    [livre, banco, respostas, edital, prova]
  )
  // sem nota ainda: o que falta para ela aparecer, depois do próximo passo
  const semNota = useMemo(
    () =>
      !livre && edital && respostas && minima !== null && nota === null
        ? faltaParaANota(edital, respostas)
        : null,
    [livre, edital, respostas, minima, nota]
  )

  const ir = (passo: Passo, ouvir: boolean): void => {
    estudo.abrir(passo, ouvir)
    router.push('/estudar')
  }
  // o treino que ficou no meio toma o lugar do próximo passo
  const parada = estudo.parada
  const paradaAqui = parada ? (
    <View
      style={[
        estilos.heroi,
        { borderColor: t.bordaForte, backgroundColor: t.painel },
        t.nome === 'escuro' ? estilos.sombraEscura : estilos.sombraClara
      ]}
    >
      <VoceParouAqui
        key={parada.id}
        s={parada}
        continuar={(ouvir) => {
          estudo.continuar(ouvir)
          router.push('/estudar')
        }}
        deixar={() => estudo.esquecerParada()}
      />
    </View>
  ) : null

  return (
    <Tela>
      <View style={estilos.topo}>
        <Rotulo tom="texto" style={estilos.marca}>
          ESTUDA<Rotulo style={estilos.marca}>AI</Rotulo>
        </Rotulo>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Perfil e configurações"
          onPress={() => setPerfil(true)}
          style={[estilos.redondo, { borderColor: t.borda, backgroundColor: t.painel }]}
        >
          <Icone nome="perfil" cor={t.medio} tamanho={20} />
        </Pressable>
      </View>

      <FaixaDeAtualizacao />
      <CartaoDaFila />
      {objetivo ? null : (
        <>
          <CartaoDoObjetivo grande />
          <SemEvolucao />
        </>
      )}

      {!objetivo ? null : objetivo.tipo === 'escola' ? (
        <InicioDaEscola seguidos={seguidos} />
      ) : livre ? (
        <>
          <View style={estilos.chips}>
            <Chip rotulo="Nível" valor={NIVEIS_LIVRES[livre.nivel].curto} brilha />
            <Chip
              rotulo="Acertos"
              valor={(() => {
                const a = respostas ? acertoGeral(respostas) : null
                return a === null ? '—' : `${Math.round(a * 100)}%`
              })()}
              tom="destaque"
            />
            <Chip rotulo="Sequência" valor={`${seguidos} d`} tom="ambar" />
          </View>
          {paradaAqui ?? (
            <HeroiLivre
              perfil={livre}
              passo={passoDaTrilha}
              erro={estudo.erroDoBanco}
              ir={ir}
              pedir={() => setPedirLivre(true)}
            />
          )}
          {livre.trilha.length && respostas ? (
            <CartaoDaTrilha
              perfil={livre}
              atual={
                passoDaTrilha?.tipo === 'questoes' || passoDaTrilha?.tipo === 'pedir'
                  ? passoDaTrilha.indice
                  : -1
              }
              etapas={situacaoDaTrilha(livre.trilha, respostas)}
            />
          ) : null}
          <Modal
            visible={pedirLivre && !gerar.recebido}
            transparent
            animationType="fade"
            onRequestClose={() => setPedirLivre(false)}
          >
            {pedirLivre ? (
              <FolhaLivre
                perfil={livre}
                etapa={
                  passoDaTrilha?.tipo === 'questoes' || passoDaTrilha?.tipo === 'pedir'
                    ? passoDaTrilha.indice
                    : undefined
                }
                fechar={() => setPedirLivre(false)}
                aoColar={() => {
                  setPedirLivre(false)
                  // a folha "Chegaram" fica em Questões
                  router.navigate('/questoes')
                  void gerar.colar()
                }}
              />
            ) : null}
          </Modal>
        </>
      ) : (
        <>
          <View style={estilos.chips}>
            <Chip
              rotulo="Prova"
              valor={dias !== null && dias >= 0 ? `${dias} d` : '—'}
              fala={dias !== null && dias >= 0 ? `faltam ${dias} dias` : undefined}
              brilha
            />
            <Chip
              rotulo="Nota"
              valor={nota !== null && notaDe0a10 ? umaCasa(nota) : '—'}
              resto={notaDe0a10 ? ` /${umaCasa(objetivo!.nota_minima!)}` : undefined}
              tom="destaque"
            />
            <Chip rotulo="Sequência" valor={`${seguidos} d`} tom="ambar" />
          </View>

          {semanas && minima !== null && nota !== null ? (
            <GraficoDaNota
              semanas={semanas}
              minima={minima}
              falta={falta}
              aoTocar={() => router.push('/evolucao' as Href)}
            />
          ) : null}

          {paradaAqui ?? (
            <View
              style={[
                estilos.heroi,
                { borderColor: t.bordaForte, backgroundColor: t.painel },
                t.nome === 'escuro' ? estilos.sombraEscura : estilos.sombraClara
              ]}
            >
              <Rotulo>Próximo passo</Rotulo>
              {!estudo.temBanco ? (
                <Texto>
                  Ainda não temos questões prontas para {objetivo?.titulo}. Por enquanto, o app
                  acompanha a contagem e o plano; as questões chegam nas próximas versões.
                </Texto>
              ) : !passos ? (
                estudo.erroDoBanco && !banco ? (
                  <>
                    <Texto>{estudo.erroDoBanco}</Texto>
                    <Botao titulo="Tentar de novo" aoTocar={estudo.recarregar} />
                  </>
                ) : (
                  <View style={estilos.carregando}>
                    <ActivityIndicator color={t.destaque} />
                    <Texto tom="medio">Preparando suas questões…</Texto>
                  </View>
                )
              ) : passos.agora ? (
                <>
                  <Text
                    accessibilityRole="header"
                    style={[estilos.tituloCompacto, { color: t.texto }]}
                  >
                    {passos.agora.titulo}
                  </Text>
                  <Numero tom="medio" style={{ lineHeight: 18 }}>
                    {passos.agora.detalhe}
                  </Numero>
                  <View style={estilos.linha}>
                    <View style={{ flex: 1 }}>
                      <Botao titulo="Ir" aoTocar={() => ir(passos.agora!, false)} />
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Ouvir no fone"
                      onPress={() => ir(passos.agora!, true)}
                      style={({ pressed }) => [
                        estilos.fone,
                        { borderColor: t.borda, opacity: pressed ? 0.7 : 1 }
                      ]}
                    >
                      <Icone nome="fone" cor={t.medio} tamanho={20} />
                    </Pressable>
                  </View>
                </>
              ) : (
                <Texto>Você respondeu todas as questões que temos. Novas chegam toda semana.</Texto>
              )}
            </View>
          )}
          {semNota ? (
            <NotaAindaNao {...semNota} aoTocar={() => router.push('/evolucao' as Href)} />
          ) : null}
          {asLacunas.length ? (
            <Lacunas lista={asLacunas} treinar={(l) => ir(l.passo, false)} />
          ) : null}
        </>
      )}

      {causa ? (
        <View style={[estilos.causa, { borderColor: t.ambarBorda, backgroundColor: t.ambarFundo }]}>
          <View style={estilos.linha}>
            <Icone nome="bussola" cor={t.ambar} tamanho={16} />
            <Rotulo tom="ambar" style={{ fontSize: 13 }}>
              A causa pode estar antes
            </Rotulo>
          </View>
          <Texto style={{ fontSize: 15, lineHeight: 22 }}>
            Você errou{' '}
            <Text style={estilos.forte}>
              {causa.sugestao.noTopico.total - causa.sugestao.noTopico.certas} de{' '}
              {causa.sugestao.noTopico.total}
            </Text>{' '}
            em {causa.sugestao.topico.nome}. Isso depende de{' '}
            <Text style={estilos.forte}>{causa.sugestao.causa.nome}</Text>
            {causa.sugestao.naCausa
              ? `, em que você acertou ${causa.sugestao.naCausa.certas} de ${causa.sugestao.naCausa.total}.`
              : ', que você ainda não treinou.'}
          </Texto>
          <View style={estilos.linha}>
            <Pressable
              accessibilityRole="button"
              onPress={() => ir(causa.passo, false)}
              style={({ pressed }) => [
                estilos.treinar,
                { borderColor: t.ambarBorda, opacity: pressed ? 0.7 : 1 }
              ]}
            >
              <Texto style={{ fontSize: 15 }}>
                Treinar {causa.passo.questoes.length * MINUTOS_POR_QUESTAO} min
              </Texto>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => void estudo.dispensar(causa.sugestao.causa.id)}
              style={({ pressed }) => [estilos.agoraNao, { opacity: pressed ? 0.6 : 1 }]}
            >
              <Texto tom="fraco" style={{ fontSize: 15 }}>
                Agora não
              </Texto>
            </Pressable>
          </View>
        </View>
      ) : null}

      <Perfil aberto={perfil} fechar={() => setPerfil(false)} />
    </Tela>
  )
}

/** exercícios do professor: o que fez, a sequência e a próxima tarefa */
function InicioDaEscola({ seguidos }: { seguidos: number }): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const ex = useExercicios()
  const listas = ex.listas
  const feitos = listas?.reduce((a, l) => a + situacaoDaLista(l, ex.tentativas).feitos, 0) ?? 0
  const deTodas = listas?.reduce(
    (a, l) => {
      const s = situacaoDaLista(l, ex.tentativas)
      const respondidos = l.exercicios.filter((e) =>
        ex.tentativas.some((x) => x.exercicioId === e.id)
      ).length
      return { certos: a.certos + s.dePrimeira, respondidos: a.respondidos + respondidos }
    },
    { certos: 0, respondidos: 0 }
  )
  const proxima = listas ? (ordenarListas(listas, ex.tentativas).porFazer[0] ?? null) : null
  const s = proxima ? situacaoDaLista(proxima, ex.tentativas) : null
  return (
    <>
      <View style={estilos.chips}>
        <Chip rotulo="Feitos" valor={listas ? String(feitos) : '—'} brilha />
        <Chip
          rotulo="De primeira"
          valor={
            deTodas?.respondidos
              ? `${Math.round((deTodas.certos / deTodas.respondidos) * 100)}%`
              : '—'
          }
          tom="destaque"
        />
        <Chip rotulo="Sequência" valor={`${seguidos} d`} tom="ambar" />
      </View>
      <View
        style={[
          estilos.heroi,
          { borderColor: t.bordaForte, backgroundColor: t.painel },
          t.nome === 'escuro' ? estilos.sombraEscura : estilos.sombraClara
        ]}
      >
        <Rotulo>Próximo passo</Rotulo>
        {!listas ? (
          <View style={estilos.carregando}>
            <ActivityIndicator color={t.destaque} />
          </View>
        ) : proxima && s ? (
          <>
            <Text accessibilityRole="header" style={[estilos.tituloDoPasso, { color: t.texto }]}>
              {proxima.nome}
            </Text>
            <Numero tom="medio" style={{ lineHeight: 18 }}>
              {s.comecada ? `${s.feitos} de ${s.total} feitos` : `${s.total} exercícios`}
            </Numero>
            <Botao
              titulo={s.comecada ? 'Continuar' : 'Começar'}
              aoTocar={() => router.push(`/exercicios/${proxima.id}` as Href)}
            />
          </>
        ) : (
          <>
            <Text accessibilityRole="header" style={[estilos.tituloDoPasso, { color: t.texto }]}>
              {listas.length ? 'Tarefa em dia!' : 'Coloque a primeira tarefa'}
            </Text>
            <Texto tom="medio" style={{ fontSize: 15, lineHeight: 22 }}>
              Chegou tarefa nova? Coloque aqui e faça no app, com correção na hora.
            </Texto>
            <Botao
              titulo="Adicionar exercícios"
              aoTocar={() =>
                router.navigate({
                  pathname: '/questoes',
                  params: { adicionar: '1' }
                } as unknown as Href)
              }
            />
          </>
        )}
      </View>
    </>
  )
}

/** o próximo passo de quem estuda por conta própria */
function HeroiLivre({
  perfil,
  passo,
  erro,
  ir,
  pedir
}: {
  perfil: PerfilLivre
  passo: PassoLivre | null
  erro: string | null
  ir: (p: Passo, ouvir: boolean) => void
  pedir: () => void
}): React.JSX.Element {
  const { t } = useTema()
  const titulo = (texto: string): React.JSX.Element => (
    <Text accessibilityRole="header" style={[estilos.tituloDoPasso, { color: t.texto }]}>
      {texto}
    </Text>
  )
  const etapa = (nome: string): string =>
    `${perfil.assunto}: ${nome[0].toLocaleLowerCase('pt-BR')}${nome.slice(1)}`
  return (
    <View
      style={[
        estilos.heroi,
        { borderColor: t.bordaForte, backgroundColor: t.painel },
        t.nome === 'escuro' ? estilos.sombraEscura : estilos.sombraClara
      ]}
    >
      <Rotulo>Próximo passo</Rotulo>
      {!passo ? (
        erro ? (
          <Texto>{erro}</Texto>
        ) : (
          <View style={estilos.carregando}>
            <ActivityIndicator color={t.destaque} />
            <Texto tom="medio">Preparando suas questões…</Texto>
          </View>
        )
      ) : passo.tipo === 'questoes' ? (
        <>
          {titulo(passo.passo.titulo)}
          <Numero tom="medio" style={{ lineHeight: 18 }}>
            {passo.passo.detalhe}
          </Numero>
          <Botao titulo="Continuar" aoTocar={() => ir(passo.passo, false)} />
          <Pressable
            accessibilityRole="button"
            onPress={() => ir(passo.passo, true)}
            style={({ pressed }) => [estilos.ouvir, { opacity: pressed ? 0.7 : 1 }]}
          >
            <Icone nome="fone" cor={t.medio} tamanho={18} />
            <Texto tom="medio" style={{ fontSize: 15 }}>
              Ouvir no fone
            </Texto>
          </Pressable>
        </>
      ) : (
        <>
          {titulo(
            passo.tipo === 'trilha'
              ? `Montar a sua trilha de ${perfil.assunto}`
              : passo.tipo === 'pedir'
                ? etapa(passo.etapa)
                : 'Trilha completa!'
          )}
          <Texto tom="medio" style={{ fontSize: 15, lineHeight: 22 }}>
            {passo.tipo === 'trilha'
              ? 'Um pedido à sua IA traz a trilha (de 4 a 8 etapas) e as 10 primeiras questões. É copiar, colar e voltar.'
              : passo.tipo === 'pedir'
                ? 'Acabaram as questões desta etapa antes de você acertar 8. Peça mais 10 à sua IA.'
                : 'Você acertou 8 ou mais em todas as etapas. A sua IA monta a próxima trilha, um passo acima.'}
          </Texto>
          <Botao
            titulo={passo.tipo === 'fim' ? 'Pedir a próxima trilha' : 'Pedir à sua IA'}
            aoTocar={pedir}
          />
        </>
      )}
    </View>
  )
}

/** as etapas da trilha: feitas, a de agora e as que vêm */
function CartaoDaTrilha({
  perfil,
  etapas,
  atual
}: {
  perfil: PerfilLivre
  etapas: { nome: string; certas: number; total: number; feita: boolean }[]
  atual: number
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <Painel style={{ gap: 10 }}>
      <Rotulo tom="fraco" style={{ fontSize: 13 }}>
        Sua trilha · {perfil.assunto}
      </Rotulo>
      {etapas.map((e, i) => {
        const agora = i === atual
        return (
          <View
            key={e.nome}
            accessible
            accessibilityLabel={`Etapa ${i + 1}: ${e.nome}. ${
              e.feita ? 'Feita' : agora ? 'Agora' : 'Ainda não'
            }${e.total ? `, ${e.certas} de ${e.total} certas` : ''}`}
            style={estilos.etapa}
          >
            <View
              style={[
                estilos.marcaDaEtapa,
                e.feita
                  ? { backgroundColor: t.verde }
                  : {
                      borderWidth: 1,
                      borderColor: agora ? t.bordaForte : t.borda,
                      backgroundColor: agora ? t.destaqueFundo : 'transparent'
                    }
              ]}
            >
              {e.feita ? (
                <Icone nome="feito" cor={t.fundo} tamanho={14} />
              ) : (
                <Numero tom={agora ? 'destaque' : 'fraco'} style={{ fontSize: 12 }}>
                  {i + 1}
                </Numero>
              )}
            </View>
            <Texto tom={e.feita || agora ? 'texto' : 'fraco'} style={{ flex: 1, fontSize: 15 }}>
              {e.nome}
            </Texto>
            <Numero tom="fraco" style={{ fontSize: 12 }}>
              {agora && !e.total ? 'agora' : e.total ? `${e.certas}/${e.total}` : ''}
            </Numero>
          </View>
        )
      })}
      <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 19 }}>
        Acertou 8, a etapa fica feita e a próxima abre. As questões vêm da sua IA, no seu nível.
      </Texto>
    </Painel>
  )
}

function Chip({
  rotulo,
  valor,
  fala,
  resto,
  tom = 'texto',
  brilha
}: {
  rotulo: string
  valor: string
  /** como o leitor de tela diz o valor ("29 d" vira "faltam 29 dias") */
  fala?: string
  resto?: string
  tom?: 'texto' | 'destaque' | 'ambar'
  brilha?: boolean
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <View
      accessible
      accessibilityLabel={`${rotulo}: ${fala ?? valor}${resto ?? ''}`}
      style={[estilos.chip, { borderColor: t.borda, backgroundColor: t.painel }]}
    >
      <Rotulo tom="fraco" style={{ fontSize: 11 }}>
        {rotulo}
      </Rotulo>
      <Numero tom={tom} brilha={brilha || tom === 'destaque'} style={{ fontSize: 20 }}>
        {valor}
        {resto ? (
          <Numero tom="fraco" style={{ fontSize: 12 }}>
            {resto}
          </Numero>
        ) : null}
      </Numero>
    </View>
  )
}

const TEMAS: { valor: Preferencia; nome: string }[] = [
  { valor: 'sistema', nome: 'Igual ao aparelho' },
  { valor: 'escuro', nome: 'Escuro' },
  { valor: 'claro', nome: 'Claro' }
]

/** Ajustes › Voz: ensinar a voz (uma vez) ou, já ensinada, refazer e apagar */
function EnsinarVoz({ abrir }: { abrir: () => void }): React.JSX.Element | null {
  const { t } = useTema()
  const { noAparelho } = usePreferenciasDeVoz()
  const { pronta, letras, comandos, mudouOReconhecimento, apagar } = useVozEnsinada(noAparelho)
  const [certeza, setCerteza] = useState(false)
  if (!pronta) return null
  if (!letras && !comandos)
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ensinar a minha voz"
        onPress={abrir}
        style={[
          estilos.compartilhar,
          { borderColor: t.bordaForte, backgroundColor: t.destaqueFundo }
        ]}
      >
        <Icone nome="microfone" cor={t.destaque} tamanho={22} />
        <View style={{ flex: 1 }}>
          <Texto style={{ fontSize: 15, lineHeight: 21 }}>Ensinar a minha voz</Texto>
          <Texto tom="medio" style={{ fontSize: 13, lineHeight: 18 }}>
            O app erra as suas letras? Diga cada uma 3 vezes. Leva cerca de 1 minuto.
          </Texto>
        </View>
        <Icone nome="seguir" cor={t.medio} tamanho={18} />
      </Pressable>
    )
  const partes = [
    letras ? `${letras} ${letras === 1 ? 'letra' : 'letras'}` : '',
    comandos ? `${comandos} ${comandos === 1 ? 'comando' : 'comandos'}` : ''
  ].filter(Boolean)
  return (
    <View
      style={[
        estilos.compartilhar,
        {
          borderColor: t.borda,
          backgroundColor: t.painel,
          flexDirection: 'column',
          alignItems: 'stretch'
        }
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Icone nome="feito" cor={t.verde} tamanho={20} />
        <View style={{ flex: 1 }}>
          <Texto style={{ fontSize: 15, lineHeight: 21 }}>
            {`Sua voz: ${partes.join(' e ')} ensinad${comandos ? 'o' : 'a'}${letras + comandos === 1 ? '' : 's'}`}
          </Texto>
          <Texto tom="medio" style={{ fontSize: 13, lineHeight: 18 }}>
            {mudouOReconhecimento
              ? 'Você mudou o reconhecimento de voz: vale refazer.'
              : 'Fica só neste celular.'}
          </Texto>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Secundario titulo="Refazer" aoTocar={abrir} />
        </View>
        <View style={{ flex: 1 }}>
          <Secundario
            titulo={certeza ? 'Apagar mesmo?' : 'Apagar'}
            aoTocar={() => {
              if (certeza) apagar()
              setCerteza(!certeza)
            }}
          />
        </View>
      </View>
    </View>
  )
}

function Perfil({ aberto, fechar }: { aberto: boolean; fechar: () => void }): React.JSX.Element {
  const { t, preferencia, mudarPreferencia } = useTema()
  const { sessao, sair, objetivo } = useSessao()
  const { compartilha, mudarCompartilha } = useGerar()
  const voz = usePreferenciasDeVoz()
  const [podeNoAparelho] = useState(reconheceNoAparelho)
  const [avisoNoAparelho, setAvisoNoAparelho] = useState<string | null>(null)
  // ao ligar Responder falando, o microfone é pedido ali mesmo: quem liga
  // sabe na hora se o celular deixa (e não só lá na questão)
  const [avisoDoMicrofone, setAvisoDoMicrofone] = useState<string | null>(null)
  const ligarResponderFalando = (v: boolean): void => {
    mudarResponderFalando(v)
    setAvisoDoMicrofone(null)
    if (!v) return
    if (!escutaDisponivel()) {
      setAvisoDoMicrofone('Este celular não reconhece voz: responda tocando.')
      return
    }
    void pedirMicrofone().then((ok) => {
      if (!ok) setAvisoDoMicrofone('Sem o microfone: libere nas configurações do celular.')
    })
  }
  // exercícios do professor nunca são compartilhados: a escolha não se aplica
  const escola = objetivo?.tipo === 'escola'
  const { contagem, tentar } = useFila()
  // sair com a fila cheia perde o que não subiu: pergunta antes
  const [confirmar, setConfirmar] = useState(false)
  const router = useRouter()
  const fecharTudo = (): void => {
    setConfirmar(false)
    fechar()
  }
  const sairAgora = (): void => {
    fecharTudo()
    void sair()
  }
  const abrir = (rota: '/termos' | '/privacidade' | '/apagar-conta' | '/ensinar-voz'): void => {
    fechar()
    router.push(rota as Href)
  }
  return (
    <Modal visible={aberto} transparent animationType="fade" onRequestClose={fecharTudo}>
      <View style={estilos.veu}>
        <Pressable accessibilityLabel="Fechar" style={{ flex: 1 }} onPress={fecharTudo} />
        {confirmar && contagem.itens ? (
          <FolhaDeSair
            textos={textosDeSair(contagem)}
            esperar={() => {
              tentar()
              fecharTudo()
            }}
            sair={sairAgora}
          />
        ) : (
          // rola: em celular pequeno, o fim da folha ficava fora da tela
          <ScrollView
            style={[
              estilos.folha,
              estilos.folhaQueRola,
              { backgroundColor: t.folha, borderColor: t.borda }
            ]}
            contentContainerStyle={estilos.dentroDaFolha}
            // a dobra pode cair entre dois itens: a barra mostra que há mais
            persistentScrollbar
          >
            <View style={[estilos.alca, { backgroundColor: t.trilho }]} />
            <Rotulo>Conta</Rotulo>
            <Texto tom="medio">{sessao?.user.email}</Texto>
            <Rotulo style={{ marginTop: 6 }}>Tema</Rotulo>
            {TEMAS.map((x) => (
              <Opcao
                key={x.valor}
                rotulo={x.nome}
                marcada={preferencia === x.valor}
                aoTocar={() => mudarPreferencia(x.valor)}
              >
                <Texto style={{ flex: 1 }}>{x.nome}</Texto>
                <Radio marcada={preferencia === x.valor} />
              </Opcao>
            ))}
            <Rotulo style={{ marginTop: 6 }}>Voz</Rotulo>
            <View
              style={[estilos.compartilhar, { borderColor: t.borda, backgroundColor: t.painel }]}
            >
              <View style={{ flex: 1 }}>
                <Texto style={{ fontSize: 15, lineHeight: 21 }}>Abrir a questão já lendo</Texto>
                <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
                  Lembra o fone ligado de uma sessão para a outra. Na questão, o botão do fone
                  continua lá: desligar numa sessão desliga só naquela.
                </Texto>
              </View>
              <Switch
                accessibilityLabel="Abrir a questão já lendo"
                value={voz.abrirLendo}
                onValueChange={(v) => mudarPreferenciaDeVoz({ abrirLendo: v })}
                trackColor={{ true: t.destaque, false: t.trilho }}
              />
            </View>
            <View
              style={[estilos.compartilhar, { borderColor: t.borda, backgroundColor: t.painel }]}
            >
              <View style={{ flex: 1 }}>
                <Texto style={{ fontSize: 15, lineHeight: 21 }}>Responder falando</Texto>
                <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
                  Liga junto “Abrir a questão já lendo”: a voz lê e o microfone escuta. Diga
                  “repetir”, a letra, “próxima”, “voltar” ou “pausar”. Usa o reconhecimento de voz
                  do celular; nada é gravado.
                </Texto>
                {avisoDoMicrofone ? (
                  <Texto tom="vermelho" style={{ fontSize: 13, lineHeight: 18, marginTop: 4 }}>
                    {avisoDoMicrofone}
                  </Texto>
                ) : null}
              </View>
              <Switch
                accessibilityLabel="Responder falando"
                value={voz.responderFalando}
                onValueChange={ligarResponderFalando}
                trackColor={{ true: t.destaque, false: t.trilho }}
              />
            </View>
            {voz.responderFalando ? (
              <View
                style={[estilos.compartilhar, { borderColor: t.borda, backgroundColor: t.painel }]}
              >
                <View style={{ flex: 1 }}>
                  <Texto style={{ fontSize: 15, lineHeight: 21 }}>Conferir sozinho em 1 s</Texto>
                  <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
                    Desligado: diga “conferir” ou toque
                  </Texto>
                </View>
                <Switch
                  accessibilityLabel="Conferir sozinho em 1 segundo depois de responder falando"
                  value={voz.conferirSozinho}
                  onValueChange={(v) => mudarPreferenciaDeVoz({ conferirSozinho: v })}
                  trackColor={{ true: t.destaque, false: t.trilho }}
                />
              </View>
            ) : null}
            {voz.responderFalando ? <EnsinarVoz abrir={() => abrir('/ensinar-voz')} /> : null}
            {voz.responderFalando && podeNoAparelho ? (
              <View
                style={[estilos.compartilhar, { borderColor: t.borda, backgroundColor: t.painel }]}
              >
                <View style={{ flex: 1 }}>
                  <Texto style={{ fontSize: 15, lineHeight: 21 }}>
                    Reconhecer no próprio celular (em teste)
                  </Texto>
                  <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
                    Funciona sem internet e pode responder mais rápido, mas pode errar mais. Se
                    piorar, desligue.
                  </Texto>
                  {avisoNoAparelho ? (
                    <Texto style={{ fontSize: 13, lineHeight: 18, marginTop: 4 }}>
                      {avisoNoAparelho}
                    </Texto>
                  ) : null}
                </View>
                <Switch
                  accessibilityLabel="Reconhecer a voz no próprio celular"
                  value={voz.noAparelho}
                  onValueChange={(v) => {
                    mudarPreferenciaDeVoz({ noAparelho: v })
                    setAvisoNoAparelho(null)
                    if (v) void prepararNoAparelho().then(setAvisoNoAparelho)
                  }}
                  trackColor={{ true: t.destaque, false: t.trilho }}
                />
              </View>
            ) : null}
            {escola ? null : <Rotulo style={{ marginTop: 6 }}>Questões da sua IA</Rotulo>}
            {escola ? null : (
              <View
                style={[estilos.compartilhar, { borderColor: t.borda, backgroundColor: t.painel }]}
              >
                <Texto style={{ flex: 1, fontSize: 15, lineHeight: 21 }}>
                  Compartilhar as que passarem na conferência, sem o seu nome, com quem estuda o
                  mesmo edital
                </Texto>
                <Switch
                  accessibilityLabel="Compartilhar as questões da sua IA com quem estuda o mesmo edital"
                  value={compartilha !== false}
                  disabled={compartilha === null}
                  onValueChange={(v) => void mudarCompartilha(v)}
                  trackColor={{ true: t.destaque, false: t.trilho }}
                />
              </View>
            )}
            <Painel style={{ padding: 0 }}>
              <Pressable
                accessibilityRole="button"
                onPress={() => (contagem.itens ? setConfirmar(true) : sairAgora())}
                style={estilos.sair}
              >
                <Texto tom="vermelho">Sair da conta</Texto>
              </Pressable>
            </Painel>
            <View style={estilos.legais}>
              <Texto tom="fraco" style={{ fontSize: 14 }} onPress={() => abrir('/termos')}>
                Termos de Uso
              </Texto>
              <Texto tom="fraco" style={{ fontSize: 14 }} onPress={() => abrir('/privacidade')}>
                Privacidade
              </Texto>
            </View>
            <Texto
              tom="vermelho"
              accessibilityRole="button"
              style={{ fontSize: 14, alignSelf: 'center', paddingVertical: 6 }}
              onPress={() => abrir('/apagar-conta')}
            >
              Apagar conta
            </Texto>
          </ScrollView>
        )}
      </View>
    </Modal>
  )
}

/** "Sair com 5 itens sem enviar?" (canvas: fila de envio, tela sair) */
function FolhaDeSair({
  textos,
  esperar,
  sair
}: {
  textos: ReturnType<typeof textosDeSair>
  esperar: () => void
  sair: () => void
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <View
      accessibilityViewIsModal
      aria-label="Sair com itens sem enviar"
      role="dialog"
      style={[estilos.folha, { backgroundColor: t.folha, borderColor: t.ambarBorda, gap: 12 }]}
    >
      <Text accessibilityRole="header" style={[estilos.tituloDeSair, { color: t.texto }]}>
        {textos.titulo}
      </Text>
      <Texto tom="medio" style={{ fontSize: 15, lineHeight: 22 }}>
        {textos.texto}
      </Texto>
      <Botao titulo="Esperar o envio" aoTocar={esperar} />
      <Pressable
        accessibilityRole="button"
        onPress={sair}
        style={({ pressed }) => [
          estilos.perder,
          { borderColor: t.borda, opacity: pressed ? 0.7 : 1 }
        ]}
      >
        <Text style={[estilos.textoPerder, { color: t.vermelho }]}>
          {textos.perder.toUpperCase()}
        </Text>
      </Pressable>
    </View>
  )
}

/** Aparece só no Android, quando saiu APK novo */
function FaixaDeAtualizacao(): React.JSX.Element | null {
  const { t } = useTema()
  const { estado, atualizar, depois } = useAtualizacao()
  if (estado === 'nada') return null
  const baixando = estado === 'baixando'
  return (
    <View style={[estilos.faixa, { borderColor: t.bordaForte, backgroundColor: t.destaqueFundo }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Texto>Nova versão do app</Texto>
        <Texto tom="fraco" style={{ fontSize: 13 }}>
          {estado === 'erro'
            ? 'Não deu para baixar. Toque em Atualizar para tentar de novo.'
            : 'Baixa e abre o instalador do Android.'}
        </Texto>
      </View>
      {baixando ? (
        <ActivityIndicator color={t.destaque} />
      ) : (
        <View style={{ alignItems: 'flex-end', gap: 10 }}>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={atualizar}>
            <Rotulo style={{ color: t.destaque }}>ATUALIZAR</Rotulo>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Depois: avisa de novo em 3 dias"
            hitSlop={8}
            onPress={depois}
          >
            <Texto tom="fraco" style={{ fontSize: 13 }}>
              Depois
            </Texto>
          </Pressable>
        </View>
      )}
    </View>
  )
}

const estilos = StyleSheet.create({
  faixa: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 14
  },
  topo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44
  },
  marca: { fontSize: 20, letterSpacing: 3 },
  redondo: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  chips: { flexDirection: 'row', gap: 8 },
  etapa: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 28 },
  marcaDaEtapa: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center'
  },
  chip: {
    flex: 1,
    minWidth: 0,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 2
  },
  heroi: { borderRadius: 22, borderWidth: 1.5, padding: 18, gap: 12 },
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
  tituloDoPasso: { fontFamily: FONTES.titulo, fontSize: 28, lineHeight: 31 },
  tituloCompacto: { fontFamily: FONTES.titulo, fontSize: 22, lineHeight: 26 },
  fone: {
    width: 52,
    height: 52,
    borderRadius: RAIO.medio,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  carregando: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54 },
  ouvir: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44
  },
  causa: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 10 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  forte: { fontFamily: FONTES.textoMedio },
  treinar: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  agoraNao: { height: 44, paddingHorizontal: 14, justifyContent: 'center' },
  depois: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1
  },
  veu: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  tituloDeSair: { fontFamily: FONTES.titulo, fontSize: 22, lineHeight: 26, letterSpacing: 0.8 },
  perder: {
    height: 48,
    borderRadius: RAIO.medio,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  textoPerder: { fontFamily: FONTES.titulo, fontSize: 15, letterSpacing: 2 },
  compartilhar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1
  },
  folha: {
    borderTopLeftRadius: RAIO.cartao,
    borderTopRightRadius: RAIO.cartao,
    borderTopWidth: 1,
    padding: 18,
    paddingBottom: 34,
    gap: 10,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center'
  },
  folhaQueRola: { padding: 0, paddingBottom: 0, flexGrow: 0, maxHeight: '90%' },
  dentroDaFolha: { padding: 18, paddingBottom: 34, gap: 10 },
  alca: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3 },
  legais: { flexDirection: 'row', justifyContent: 'center', gap: 24, paddingTop: 4 },
  sair: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 }
})
