import { useRouter, type Href } from 'expo-router'
import { useMemo, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useCartoes } from '../dados/Cartoes'
import { useSessao } from '../dados/Sessao'
import { useTurmas } from '../dados/Turmas'
import { prefixoDoGrupo, type GrupoDeCartoes, type TurmaResumo } from '@estudaai/core/turmas'
import { useTema } from '../tema/TemaProvider'
import { FONTES, RAIO } from '../tema/tokens'
import { Icone, type NomeDoIcone } from './Icone'
import { Botao } from './Painel'
import { Texto } from './Texto'

/** topo das telas de turma: voltar e o título (aberta por link, sem nada
 *  atrás, o Voltar leva à aba Turmas) */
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
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/turmas' as Href))}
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

/** sets que o professor mandou e o aluno ainda não abriu */
export const setsNaoAbertos = (x: TurmaResumo, vistos: Set<string> | null): number =>
  vistos ? (x.sets_novos ?? []).filter((id) => !vistos.has(id)).length : 0

/** cartões que chegaram de outra pessoa e ainda não foram estudados nem
 *  deixados para depois; e quanto espera a pessoa nas turmas (o número da aba:
 *  pedidos para aceitar, atividades para fazer, sets que chegaram e ainda não
 *  abriu e esses cartões) */
export function useEsperando(): { chegaram: GrupoDeCartoes[]; total: number } {
  const { sessao } = useSessao()
  const eu = sessao?.user.id ?? ''
  const { turmas, grupos, vistos } = useTurmas()
  const { estados } = useCartoes()
  return useMemo(() => {
    const chegaram = vistos
      ? grupos.filter(
          (g) =>
            g.autor_id !== eu &&
            !vistos.has(g.id) &&
            !g.cartoes.some((_, i) => estados.has(`${prefixoDoGrupo(g.id)}${i}`))
        )
      : []
    const nasTurmas = (turmas ?? []).reduce(
      (n, x) =>
        n +
        (x.papel === 'professor' ? (x.pedidos ?? 0) : 0) +
        (x.papel === 'aluno' && x.situacao !== 'pedido'
          ? (x.para_fazer ?? 0) + setsNaoAbertos(x, vistos)
          : 0),
      0
    )
    return { chegaram, total: nasTurmas + chegaram.length }
  }, [turmas, grupos, vistos, estados, eu])
}

/** "Fernanda te mandou 4 cartões": estudar agora ou deixar para depois */
export function AvisosQueChegaram(): React.JSX.Element | null {
  const { t } = useTema()
  const router = useRouter()
  const { turmas, autores, marcarVisto } = useTurmas()
  const { chegaram } = useEsperando()
  if (!chegaram.length) return null
  return (
    <View style={{ gap: 10 }}>
      {chegaram.map((g) => {
        const turma = turmas?.find((x) => x.id === g.turma_id)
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
              <Secundario titulo="Depois" aoTocar={() => marcarVisto(g.id)} />
            </View>
          </View>
        )
      })}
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
  linhaDoAviso: { flexDirection: 'row', alignItems: 'center', gap: 10 }
})
