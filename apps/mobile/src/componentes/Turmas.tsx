import AsyncStorage from '@react-native-async-storage/async-storage'
import { useRouter, type Href } from 'expo-router'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useCartoes } from '../dados/Cartoes'
import { useSessao } from '../dados/Sessao'
import { useTurmas } from '../dados/Turmas'
import { useTema } from '../tema/TemaProvider'
import { FONTES, RAIO } from '../tema/tokens'
import { Icone, type NomeDoIcone } from './Icone'
import { Botao } from './Painel'
import { Numero, Rotulo, Texto } from './Texto'

/** topo das telas de turma: voltar e o título */
export function Topo({
  titulo,
  direita
}: {
  titulo: string
  direita?: ReactNode
}): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  return (
    <View style={estilos.topo}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Voltar"
        hitSlop={6}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/' as Href))}
        style={estilos.voltar}
      >
        <Icone nome="voltar" cor={t.texto} />
      </Pressable>
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        style={[estilos.titulo, { color: t.texto }]}
      >
        {titulo.toUpperCase()}
      </Text>
      {direita}
    </View>
  )
}

/** botão de borda (o secundário) */
export function Secundario({
  titulo,
  aoTocar,
  icone,
  desligado
}: {
  titulo: string
  aoTocar: () => void
  icone?: NomeDoIcone
  desligado?: boolean
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!desligado }}
      disabled={desligado}
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.secundario,
        {
          borderColor: t.borda,
          backgroundColor: t.painel,
          opacity: desligado ? 0.45 : pressed ? 0.8 : 1
        }
      ]}
    >
      {icone ? <Icone nome={icone} cor={t.texto} tamanho={18} /> : null}
      <Texto style={{ fontSize: 15 }}>{titulo}</Texto>
    </Pressable>
  )
}

/** escolha de uma entre poucas (Atividades | Alunos | Cartões) */
export function Abas<T extends string>({
  opcoes,
  atual,
  mudar,
  rotulo
}: {
  opcoes: { valor: T; nome: string }[]
  atual: T
  mudar: (v: T) => void
  rotulo: string
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={rotulo}
      style={[estilos.abas, { borderColor: t.borda, backgroundColor: t.painel }]}
    >
      {opcoes.map((o) => {
        const on = o.valor === atual
        return (
          <Pressable
            key={o.valor}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            aria-checked={on}
            onPress={() => mudar(o.valor)}
            style={[
              estilos.aba,
              on
                ? { backgroundColor: t.destaqueFundo, borderColor: t.bordaForte }
                : { borderColor: 'transparent' }
            ]}
          >
            <Texto tom={on ? 'destaque' : 'medio'} style={{ fontSize: 14 }}>
              {o.nome}
            </Texto>
          </Pressable>
        )
      })}
    </View>
  )
}

/** uma linha que abre algo: título, linha de baixo e o que vai à direita */
export function Linha({
  titulo,
  sub,
  tomDoSub = 'fraco',
  direita,
  aoTocar,
  rotulo
}: {
  titulo: string
  sub?: string
  tomDoSub?: 'fraco' | 'ambar' | 'verde' | 'vermelho' | 'destaque' | 'medio'
  direita?: ReactNode
  aoTocar?: () => void
  rotulo?: string
}): React.JSX.Element {
  const { t } = useTema()
  const corpo = (
    <>
      <View style={{ flex: 1, gap: 2 }}>
        <Texto style={{ fontSize: 16, lineHeight: 21 }}>{titulo}</Texto>
        {sub ? (
          <Texto tom={tomDoSub} style={{ fontSize: 13, lineHeight: 18 }}>
            {sub}
          </Texto>
        ) : null}
      </View>
      {direita ?? (aoTocar ? <Icone nome="seguir" cor={t.fraco} tamanho={16} /> : null)}
    </>
  )
  if (!aoTocar) return <View style={[estilos.linha, { borderBottomColor: t.borda }]}>{corpo}</View>
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.linha,
        { borderBottomColor: t.borda, opacity: pressed ? 0.75 : 1 }
      ]}
    >
      {corpo}
    </Pressable>
  )
}

/** a bolinha com a inicial */
export function Inicial({ nome }: { nome: string }): React.JSX.Element {
  const { t } = useTema()
  return (
    <View style={[estilos.inicial, { backgroundColor: t.trilho }]}>
      <Text style={{ fontFamily: FONTES.texto, fontSize: 14, color: t.texto }}>
        {(nome.trim()[0] ?? '?').toUpperCase()}
      </Text>
    </View>
  )
}

const CHAVE_DOS_VISTOS = (eu: string): string => `turmas:vistos:${eu}`

/** Turmas no Início. No topo só quando há o que fazer (atividade, pedido
 *  para aceitar, cartões que chegaram); no resto do tempo, embaixo. Sem
 *  objetivo, o Início é das turmas: 'sempre' mostra onde estiver. */
export function CartaoDasTurmas({
  onde
}: {
  onde: 'topo' | 'baixo' | 'sempre'
}): React.JSX.Element | null {
  const { t } = useTema()
  const router = useRouter()
  const { sessao } = useSessao()
  const eu = sessao?.user.id ?? ''
  const { turmas, grupos, autores } = useTurmas()
  const { estados } = useCartoes()
  const [vistos, setVistos] = useState<Set<string> | null>(null)

  useEffect(() => {
    if (!eu) return
    void AsyncStorage.getItem(CHAVE_DOS_VISTOS(eu))
      .then((v) => setVistos(new Set(v ? (JSON.parse(v) as string[]) : [])))
      .catch(() => setVistos(new Set()))
  }, [eu])

  // cartões que chegaram e ainda não foram estudados
  const chegaram = useMemo(
    () =>
      vistos
        ? grupos.filter(
            (g) =>
              g.autor_id !== eu &&
              !vistos.has(g.id) &&
              !g.cartoes.some((_, i) => estados.has(`turma-${g.id}#${i}`))
          )
        : [],
    [grupos, eu, vistos, estados]
  )

  if (!turmas) return null
  const afazer = turmas.some(
    (x) =>
      (x.papel === 'professor' && (x.pedidos ?? 0) > 0) ||
      (x.papel === 'aluno' && (x.para_fazer ?? 0) > 0)
  )
  const temAlgo = afazer || chegaram.length > 0
  if (onde !== 'sempre' && (onde === 'topo') !== temAlgo) return null

  const depois = (id: string): void => {
    const novo = new Set(vistos ?? [])
    novo.add(id)
    setVistos(novo)
    void AsyncStorage.setItem(CHAVE_DOS_VISTOS(eu), JSON.stringify([...novo])).catch(
      () => undefined
    )
  }
  const abrir = (rota: Href | string): void => router.push(rota as Href)

  return (
    <View style={{ gap: 10 }}>
      {chegaram.slice(0, 2).map((g) => {
        const turma = turmas.find((x) => x.id === g.turma_id)
        const quem =
          autores.get(`${g.turma_id}:${g.autor_id}`) ?? turma?.professor ?? 'Alguém da turma'
        return (
          <View
            key={g.id}
            style={[estilos.aviso, { borderColor: t.bordaForte, backgroundColor: t.painel }]}
          >
            <View style={estilos.linhaDoAviso}>
              <Inicial nome={quem} />
              <View style={{ flex: 1 }}>
                <Texto style={{ fontSize: 15, lineHeight: 20 }}>
                  {quem} {g.para_id ? 'te mandou' : 'mandou para a turma'} {g.cartoes.length}{' '}
                  {g.cartoes.length === 1 ? 'cartão' : 'cartões'}
                </Texto>
                <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
                  {g.nome} · {turma?.nome ?? 'turma'}
                </Texto>
              </View>
            </View>
            <View style={estilos.linhaDoAviso}>
              <View style={{ flex: 1 }}>
                <Botao
                  titulo="Estudar agora"
                  aoTocar={() =>
                    router.push({
                      pathname: '/revisar',
                      params: { materia: g.nome, grupo: g.id }
                    } as unknown as Href)
                  }
                />
              </View>
              <Secundario titulo="Depois" aoTocar={() => depois(g.id)} />
            </View>
          </View>
        )
      })}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Abrir turmas"
        onPress={() => abrir('/turmas')}
        style={({ pressed }) => [
          estilos.cartao,
          { borderColor: t.borda, backgroundColor: t.painel, opacity: pressed ? 0.85 : 1 }
        ]}
      >
        <View style={estilos.linhaDoAviso}>
          <Icone nome="pessoas" cor={t.destaque} tamanho={20} />
          <Rotulo tom="texto" style={{ flex: 1, fontSize: 15 }}>
            Turmas
          </Rotulo>
          <Icone nome="seguir" cor={t.fraco} tamanho={16} />
        </View>
        {turmas.length ? (
          turmas.slice(0, 4).map((x) => (
            <Pressable
              key={x.id}
              accessibilityRole="button"
              accessibilityLabel={`Abrir ${x.nome}`}
              // a turma abre direto (o resto do cartão abre a lista)
              onPress={() =>
                abrir({ pathname: '/turmas/[id]', params: { id: x.id } } as unknown as Href)
              }
              style={estilos.linhaDaTurma}
            >
              <View style={{ flex: 1 }}>
                <Texto style={{ fontSize: 15, lineHeight: 20 }} numberOfLines={1}>
                  {x.nome}
                </Texto>
                <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
                  {x.papel === 'professor'
                    ? `você ensina · ${x.alunos ?? 0} ${x.alunos === 1 ? 'aluno' : 'alunos'}`
                    : x.situacao === 'pedido'
                      ? `esperando ${x.professor ?? 'o professor'} aceitar`
                      : `do ${x.professor ?? 'professor'}`}
                </Texto>
              </View>
              {x.papel === 'professor' && (x.pedidos ?? 0) > 0 ? (
                <Numero tom="ambar" style={{ fontSize: 13 }}>
                  {x.pedidos} para aceitar
                </Numero>
              ) : x.papel === 'aluno' && (x.para_fazer ?? 0) > 0 ? (
                <Numero tom="ambar" style={{ fontSize: 13 }}>
                  {x.para_fazer} para fazer
                </Numero>
              ) : null}
            </Pressable>
          ))
        ) : (
          <Texto tom="medio" style={{ fontSize: 14, lineHeight: 20 }}>
            Dê aulas ou estude em grupo: crie uma turma ou entre com o convite do professor.
          </Texto>
        )}
      </Pressable>
    </View>
  )
}

const estilos = StyleSheet.create({
  topo: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  voltar: {
    width: 44,
    height: 44,
    marginLeft: -10,
    alignItems: 'center',
    justifyContent: 'center'
  },
  titulo: { flex: 1, fontFamily: FONTES.titulo, fontSize: 20, letterSpacing: 0.8 },
  secundario: {
    minHeight: 48,
    borderRadius: RAIO.medio,
    borderWidth: 1,
    paddingHorizontal: 16,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center'
  },
  abas: { flexDirection: 'row', padding: 3, borderRadius: 14, borderWidth: 1 },
  aba: {
    flex: 1,
    minHeight: 44,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center'
  },
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth
  },
  inicial: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center'
  },
  aviso: { borderWidth: 1, borderRadius: RAIO.medio, padding: 14, gap: 12 },
  linhaDoAviso: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cartao: { borderWidth: 1, borderRadius: RAIO.medio, padding: 14, gap: 10 },
  linhaDaTurma: { flexDirection: 'row', alignItems: 'center', gap: 10 }
})
