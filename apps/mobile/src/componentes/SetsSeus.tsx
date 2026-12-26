import type { Resposta } from '@estudaai/core/proximoPasso'
import {
  MAX_PARTES,
  andamentoDaParte,
  comParte,
  idDoSetSeu,
  parteDe,
  quandoChegou,
  questoesDasPartes,
  semParte,
  type OrigemDoSet,
  type SetDeQuestoes,
  type SetSeu
} from '@estudaai/core/sets'
import { idDoSetDaTurma, ultimasDoSet, type SetDaTurma } from '@estudaai/core/setsNaTurma'
import { useRouter, type Href } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native'
import { useSetsSeus } from '../dados/SetsSeus'
import { useTema } from '../tema/TemaProvider'
import { FONTES } from '../tema/tokens'
import { CampoDaFolha, DoisBotoes, EscolhaDaFolha, FolhaModal } from './FolhaSimples'
import { Icone } from './Icone'
import { Chip, origemEscrita } from './Sets'
import { Numero, Rotulo, Texto } from './Texto'

const questoesEscrito = (n: number): string => (n === 1 ? '1 questão' : `${n} questões`)
const partesEscrito = (n: number): string => (n === 1 ? '1 parte' : `${n} partes`)

export function useAbrirSetSeu(): (s: SetSeu) => void {
  const router = useRouter()
  return (s) => router.push(`/set/${encodeURIComponent(idDoSetSeu(s.id))}` as Href)
}

export function useAbrirSetDaTurma(): (id: string) => void {
  const router = useRouter()
  return (id) => router.push(`/set/${encodeURIComponent(idDoSetDaTurma(id))}` as Href)
}

/** uma linha de set seu: título, partes, questões e quantas já fez */
export function LinhaDoSetSeu({
  s,
  ult,
  aoTocar
}: {
  s: SetSeu
  ult: Map<string, Resposta>
  aoTocar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  const ids = questoesDasPartes(s.partes)
  const feitas = ids.filter((id) => ult.has(id)).length
  const sub = s.partes.length
    ? `seu · ${partesEscrito(s.partes.length)} · ${questoesEscrito(ids.length)}`
    : 'seu · vazio'
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${s.titulo}. ${sub}. ${feitas} de ${ids.length} feitas`}
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.linha,
        { borderColor: t.bordaForte, backgroundColor: t.painel, opacity: pressed ? 0.8 : 1 }
      ]}
    >
      <Icone nome="grade" cor={t.destaque} tamanho={18} />
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Texto numberOfLines={1} style={{ fontSize: 15, lineHeight: 20 }}>
          {s.titulo}
        </Texto>
        <Numero tom="fraco" numberOfLines={1} style={{ fontSize: 11 }}>
          {sub}
        </Numero>
      </View>
      {ids.length ? (
        <Numero tom="medio" style={{ fontSize: 12 }}>
          {`${feitas}/${ids.length}`}
        </Numero>
      ) : null}
      <Icone nome="seguir" cor={t.fraco} tamanho={16} />
    </Pressable>
  )
}

/** pedir o nome de um set (novo ou renomear) */
export function FolhaDoNome({
  visivel,
  titulo,
  inicial = '',
  rotulo,
  confirmar,
  fechar
}: {
  visivel: boolean
  titulo: string
  inicial?: string
  rotulo: string
  /** devolve uma mensagem de erro, ou null se deu certo */
  confirmar: (nome: string) => Promise<string | null>
  fechar: () => void
}): React.JSX.Element {
  const [nome, setNome] = useState(inicial)
  const [erro, setErro] = useState<string | null>(null)
  const [indo, setIndo] = useState(false)
  useEffect(() => {
    if (visivel) {
      setNome(inicial)
      setErro(null)
    }
  }, [visivel, inicial])
  const enviar = async (): Promise<void> => {
    if (!nome.trim() || indo) return
    setIndo(true)
    const e = await confirmar(nome.trim())
    setIndo(false)
    if (e) setErro(e)
    else fechar()
  }
  return (
    <FolhaModal visivel={visivel} fechar={fechar}>
      <Rotulo style={{ fontSize: 13 }}>{titulo}</Rotulo>
      <CampoDaFolha
        valor={nome}
        mudar={setNome}
        rotulo="Nome do set (ex.: Frações)"
        aoEnviar={() => void enviar()}
      />
      {erro ? (
        <Texto tom="vermelho" style={{ fontSize: 14 }}>
          {erro}
        </Texto>
      ) : null}
      <DoisBotoes
        sair={fechar}
        fazer={() => void enviar()}
        rotulo={rotulo}
        desligado={!nome.trim() || indo}
      />
    </FolhaModal>
  )
}

/** "Pôr num set seu": o set inteiro entra (ou sai) dos sets que você marcar */
export function FolhaPorNumSet({
  visivel,
  set,
  fechar
}: {
  visivel: boolean
  set: SetDeQuestoes
  fechar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  const seus = useSetsSeus()
  const [mexendo, setMexendo] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [novo, setNovo] = useState(false)

  const alternar = async (s: SetSeu): Promise<void> => {
    if (mexendo) return
    const dentro = s.partes.some((p) => p.set === set.id)
    if (!dentro && s.partes.length >= MAX_PARTES) {
      setErro(`Um set tem no máximo ${MAX_PARTES} partes.`)
      return
    }
    setMexendo(s.id)
    setErro(null)
    const e = await seus.mudar(s.id, {
      partes: dentro ? semParte(s.partes, set.id) : comParte(s.partes, set)
    })
    setMexendo(null)
    if (e) setErro(e)
  }

  return (
    <>
      <FolhaModal visivel={visivel && !novo} fechar={fechar}>
        <Rotulo style={{ fontSize: 13 }}>Pôr num set seu</Rotulo>
        <Texto tom="medio" style={{ fontSize: 14, lineHeight: 20 }}>
          {`“${set.titulo}” entra inteiro (${questoesEscrito(set.ids.length)}), como uma parte do set.`}
        </Texto>
        {!seus.sets ? (
          seus.erro ? (
            <Texto tom="vermelho" style={{ fontSize: 14 }}>
              {seus.erro}
            </Texto>
          ) : (
            <ActivityIndicator color={t.destaque} />
          )
        ) : (
          seus.sets.map((s) => {
            const dentro = s.partes.some((p) => p.set === set.id)
            return (
              <EscolhaDaFolha
                key={s.id}
                papel="checkbox"
                on={dentro}
                titulo={s.titulo}
                sub={s.partes.length ? partesEscrito(s.partes.length) : 'vazio'}
                ocupada={mexendo === s.id}
                aoTocar={() => void alternar(s)}
              />
            )
          })
        )}
        <Pressable
          accessibilityRole="button"
          onPress={() => setNovo(true)}
          style={({ pressed }) => [
            estilos.opcao,
            { borderColor: t.borda, borderStyle: 'dashed', opacity: pressed ? 0.8 : 1 }
          ]}
        >
          <Icone nome="mais" cor={t.destaque} tamanho={18} />
          <Texto tom="destaque" style={{ fontFamily: FONTES.textoMedio, fontSize: 15 }}>
            Novo set com este
          </Texto>
        </Pressable>
        {erro ? (
          <Texto tom="vermelho" style={{ fontSize: 14 }}>
            {erro}
          </Texto>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={fechar}
          style={[estilos.pronto, { backgroundColor: t.destaque }]}
        >
          <Texto style={{ fontFamily: FONTES.titulo, letterSpacing: 1.5, color: t.acaoTexto }}>
            PRONTO
          </Texto>
        </Pressable>
      </FolhaModal>
      <FolhaDoNome
        visivel={visivel && novo}
        titulo="Novo set"
        rotulo="Criar"
        confirmar={async (nome) =>
          (await seus.criar(nome, [parteDe(set)]))
            ? null
            : 'Não deu para criar. Confira a internet e tente de novo.'
        }
        fechar={() => setNovo(false)}
      />
    </>
  )
}

/** "Pôr outro set": dentro do set seu, marca quais sets inteiros entram */
export function FolhaPorSets({
  s,
  sets,
  fechar
}: {
  s: SetSeu
  sets: SetDeQuestoes[] | null
  fechar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  const seus = useSetsSeus()
  const [origem, setOrigem] = useState<OrigemDoSet | null>(null)
  const [mexendo, setMexendo] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const vistos = (sets ?? []).filter((x) => !origem || x.origem === origem)

  const alternar = async (x: SetDeQuestoes): Promise<void> => {
    if (mexendo) return
    const dentro = s.partes.some((p) => p.set === x.id)
    if (!dentro && s.partes.length >= MAX_PARTES) {
      setErro(`Um set tem no máximo ${MAX_PARTES} partes.`)
      return
    }
    setMexendo(x.id)
    setErro(null)
    const e = await seus.mudar(s.id, {
      partes: dentro ? semParte(s.partes, x.id) : comParte(s.partes, x)
    })
    setMexendo(null)
    if (e) setErro(e)
  }

  return (
    <FolhaModal visivel fechar={fechar}>
      <Rotulo style={{ fontSize: 13 }}>{`Pôr em “${s.titulo}”`}</Rotulo>
      <Texto tom="medio" style={{ fontSize: 14, lineHeight: 20 }}>
        Toque nos sets que entram. Cada um entra inteiro, como uma parte.
      </Texto>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Chip titulo="Todos" ligado={!origem} aoTocar={() => setOrigem(null)} />
        <Chip titulo="Da sua IA" ligado={origem === 'ia'} aoTocar={() => setOrigem('ia')} />
        <Chip
          titulo="Do EstudaAI"
          ligado={origem === 'estudaai'}
          aoTocar={() => setOrigem('estudaai')}
        />
      </View>
      {!sets ? <ActivityIndicator color={t.destaque} /> : null}
      {sets && !vistos.length ? (
        <Texto tom="medio" style={{ fontSize: 15, lineHeight: 21 }}>
          {origem === 'ia'
            ? 'Nenhum da sua IA ainda. Em Questões, toque em Gerar questões: a resposta vira um set.'
            : 'Nenhum set por aqui ainda.'}
        </Texto>
      ) : null}
      <View style={{ gap: 6 }}>
        {vistos.map((x) => (
          <EscolhaDaFolha
            key={x.id}
            papel="checkbox"
            on={s.partes.some((p) => p.set === x.id)}
            titulo={x.titulo}
            sub={[origemEscrita(x), quandoChegou(x.chegouEm), questoesEscrito(x.ids.length)]
              .filter(Boolean)
              .join(' · ')}
            ocupada={mexendo === x.id}
            aoTocar={() => void alternar(x)}
          />
        ))}
      </View>
      {erro ? (
        <Texto tom="vermelho" style={{ fontSize: 14 }}>
          {erro}
        </Texto>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={fechar}
        style={[estilos.pronto, { backgroundColor: t.destaque }]}
      >
        <Texto style={{ fontFamily: FONTES.titulo, letterSpacing: 1.5, color: t.acaoTexto }}>
          PRONTO
        </Texto>
      </Pressable>
    </FolhaModal>
  )
}

/** um set que o professor mandou: título, turma e quantas já fez */
export function LinhaDoSetDaTurma({
  s,
  semTurma,
  aoTocar
}: {
  s: SetDaTurma
  /** já está na tela da turma: não repete o nome */
  semTurma?: boolean
  aoTocar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  const a = andamentoDaParte(questoesDasPartes(s.partes), ultimasDoSet(s.minhas))
  const sub = `${semTurma ? '' : `da turma ${s.turma} · `}${partesEscrito(s.partes.length)} · ${questoesEscrito(a.total)}`
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${s.titulo}${a.feitas ? '' : ', novo'}. ${sub}. ${a.feitas} de ${a.total} feitas`}
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.linha,
        { borderColor: t.bordaForte, backgroundColor: t.painel, opacity: pressed ? 0.8 : 1 }
      ]}
    >
      <Icone nome="pessoas" cor={t.destaque} tamanho={18} />
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Texto numberOfLines={1} style={{ flexShrink: 1, fontSize: 15, lineHeight: 20 }}>
            {s.titulo}
          </Texto>
          {a.feitas ? null : (
            <View style={[estilos.novo, { backgroundColor: t.destaqueFundo }]}>
              <Rotulo tom="destaque" style={{ fontSize: 10, letterSpacing: 1 }}>
                NOVO
              </Rotulo>
            </View>
          )}
        </View>
        <Numero tom="fraco" numberOfLines={1} style={{ fontSize: 11 }}>
          {sub}
        </Numero>
      </View>
      <Numero tom="medio" style={{ fontSize: 12 }}>
        {`${a.feitas}/${a.total}`}
      </Numero>
      <Icone nome="seguir" cor={t.fraco} tamanho={16} />
    </Pressable>
  )
}

const estilos = StyleSheet.create({
  novo: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 60,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1
  },
  opcao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 54,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1
  },
  pronto: { height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }
})
