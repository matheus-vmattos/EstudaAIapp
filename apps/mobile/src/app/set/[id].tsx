import type { PacoteDeEdital } from '@estudaai/core/edital'
import type { Passo } from '@estudaai/core/proximoPasso'
import {
  andamentoDoSet,
  ordemDaParte,
  quaisErrou,
  quaisFaltam,
  quandoChegou,
  questoesDasPartes,
  semParte,
  sortearDasPartes
} from '@estudaai/core/sets'
import { useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { useMemo, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from 'react-native'
import { FolhaGerar } from '../../componentes/GerarComIa'
import { Icone } from '../../componentes/Icone'
import { Botao } from '../../componentes/Painel'
import { DoisBotoes, FolhaModal } from '../../componentes/FolhaSimples'
import { Chip, origemEscrita, useSets } from '../../componentes/Sets'
import { FolhaDoNome, FolhaPorNumSet } from '../../componentes/SetsSeus'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto } from '../../componentes/Texto'
import { Topo } from '../../componentes/Turmas'
import { useEstudo } from '../../dados/Estudo'
import { useGerar } from '../../dados/Gerar'
import { useSessao } from '../../dados/Sessao'
import { useSetsSeus } from '../../dados/SetsSeus'
import { useTema } from '../../tema/TemaProvider'
import { semAcento } from '@estudaai/core/texto'

/** um set aberto: continuar de onde parou, refazer o que errou, pedir mais
 *  do mesmo assunto à IA e a lista das questões com o que deu em cada uma */
export default function SetAberto(): React.JSX.Element {
  const { id } = useLocalSearchParams<{ id: string }>()
  return id?.startsWith('seu:') ? <SetSeuAberto id={id.slice(4)} /> : <SetDoBanco id={id} />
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
        <Secundario titulo="Mais deste assunto" icone aoTocar={() => setPedir(true)} />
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

const QUANTAS_DO_SORTEIO: (number | null)[] = [10, 20, null]

/** um set seu (canvas, tela 7): treinar uma parte, ou misturar as partes
 *  ligadas e sortear 10, 20 ou todas (as nunca vistas primeiro) */
function SetSeuAberto({ id }: { id: string }): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const estudo = useEstudo()
  const seus = useSetsSeus()
  const { ult } = useSets()
  const [desligadas, setDesligadas] = useState<Set<string>>(new Set())
  const [quantas, setQuantas] = useState<number | null>(10)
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

  const ligadas = partes.filter((p) => !desligadas.has(p.set))
  const total = questoesDasPartes(partes).length
  const daMistura = questoesDasPartes(ligadas).length
  const n = quantas === null ? daMistura : Math.min(quantas, daMistura)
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
            Para pôr questões aqui, abra um set em Todos os sets e toque em “Pôr num set”. Ele entra
            inteiro, como uma parte.
          </Texto>
          <Botao titulo="Ver todos os sets" aoTocar={() => router.push('/sets' as Href)} />
        </View>
      ) : (
        <>
          <Rotulo tom="fraco" style={{ fontSize: 12 }}>
            Uma parte · toque nela
          </Rotulo>
          <View style={{ gap: 6 }}>
            {partes.map((p) => {
              const f = p.ids.filter((q) => ult.has(q)).length
              return (
                <View
                  key={p.set}
                  style={[estilos.parte, { borderColor: t.borda, backgroundColor: t.painel }]}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Treinar ${p.titulo}: ${p.ids.length} questões, ${f} feitas`}
                    onPress={() => abrir(ordemDaParte(p, ult), p.titulo)}
                    style={({ pressed }) => [
                      { flex: 1, minWidth: 0, gap: 2, paddingVertical: 10 },
                      { opacity: pressed ? 0.7 : 1 }
                    ]}
                  >
                    <Texto numberOfLines={1} style={{ fontSize: 15, lineHeight: 20 }}>
                      {p.titulo}
                    </Texto>
                    <Numero tom="fraco" style={{ fontSize: 11 }}>
                      {`${p.ids.length} questões · ${f}/${p.ids.length} feitas`}
                    </Numero>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Tirar ${p.titulo} deste set`}
                    onPress={() => void tirar(p.set)}
                    style={estilos.tirar}
                  >
                    <Icone nome="fechar" cor={t.fraco} tamanho={16} />
                  </Pressable>
                </View>
              )
            })}
          </View>

          <View style={[estilos.misturar, { borderColor: t.borda, backgroundColor: t.painel }]}>
            <Rotulo style={{ fontSize: 13 }}>Misturar as partes</Rotulo>
            {partes.length > 1 ? (
              <View style={estilos.chips}>
                {partes.map((p) => (
                  <Chip
                    key={p.set}
                    titulo={p.titulo}
                    ligado={!desligadas.has(p.set)}
                    aoTocar={() =>
                      setDesligadas((d) => {
                        const nd = new Set(d)
                        if (nd.has(p.set)) nd.delete(p.set)
                        else nd.add(p.set)
                        return nd
                      })
                    }
                  />
                ))}
              </View>
            ) : null}
            <View style={estilos.linha}>
              <Texto tom="medio" style={{ flex: 1, fontSize: 14 }}>
                Quantas
              </Texto>
              {QUANTAS_DO_SORTEIO.map((q) => (
                <Chip
                  key={String(q)}
                  titulo={q === null ? 'Todas' : String(q)}
                  ligado={quantas === q}
                  aoTocar={() => setQuantas(q)}
                />
              ))}
            </View>
            <Botao
              titulo={n ? `Sortear ${n} e treinar` : 'Ligue uma parte'}
              desligado={!n}
              aoTocar={() =>
                abrir(
                  sortearDasPartes(ligadas, quantas, ult),
                  ligadas.length === partes.length ? 'misturado' : `${ligadas.length} partes`
                )
              }
            />
            <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
              O sorteio pega primeiro as que você nunca viu, depois as que errou; a ordem no treino
              é embaralhada.
            </Texto>
          </View>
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
          Só o set some. As questões e as suas respostas continuam no app.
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

function Secundario({
  titulo,
  aoTocar,
  icone,
  vermelho
}: {
  titulo: string
  aoTocar: () => void
  icone?: boolean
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
      {icone ? <Icone nome="faisca" cor={t.destaque} tamanho={16} /> : null}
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
  parte: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 60,
    paddingLeft: 14,
    paddingRight: 4,
    borderRadius: 14,
    borderWidth: 1
  },
  tirar: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  misturar: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 6 },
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
