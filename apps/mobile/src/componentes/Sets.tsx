import { ultimas, type Resposta } from '@estudaai/core/proximoPasso'
import { andamentoDoSet, quandoChegou, setsDoBanco, type SetDeQuestoes } from '@estudaai/core/sets'
import { useRouter, type Href } from 'expo-router'
import { useMemo } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useEstudo } from '../dados/Estudo'
import { useGerar } from '../dados/Gerar'
import { useTema } from '../tema/TemaProvider'
import { FONTES } from '../tema/tokens'
import { Icone } from './Icone'
import { Numero, Rotulo, Texto } from './Texto'

/** os sets do banco (cada lote do EstudaAI, cada resposta da sua IA) e a
 *  última resposta de cada questão */
export function useSets(): { sets: SetDeQuestoes[] | null; ult: Map<string, Resposta> } {
  const { banco, respostas } = useEstudo()
  const { eMinha } = useGerar()
  const sets = useMemo(() => (banco ? setsDoBanco(banco, eMinha) : null), [banco, eMinha])
  const ult = useMemo(() => ultimas(respostas ?? []), [respostas])
  return { sets, ult }
}

export const origemEscrita = (s: SetDeQuestoes): string =>
  s.origem === 'ia' ? 'da sua IA' : 'do EstudaAI'

const questoesEscrito = (n: number): string => (n === 1 ? '1 questão' : `${n} questões`)

export function useAbrirSet(): (s: SetDeQuestoes) => void {
  const router = useRouter()
  return (s) => router.push(`/set/${encodeURIComponent(s.id)}` as Href)
}

/** uma linha de set: título, NOVA se nunca respondeu, de onde veio, quando e
 *  quantas; à direita o andamento */
export function LinhaDoSet({
  s,
  ult,
  aoTocar
}: {
  s: SetDeQuestoes
  ult: Map<string, Resposta>
  aoTocar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  const a = andamentoDoSet(s, ult)
  const quando = quandoChegou(s.chegouEm)
  const acabou = a.feitas === a.total && a.total > 0
  const acerto = a.feitas ? a.certas / a.feitas : 0
  const sub = [origemEscrita(s), quando, questoesEscrito(a.total)].filter(Boolean).join(' · ')
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${s.titulo}${a.feitas ? '' : ', nova'}. ${sub}. ${
        acabou
          ? `Feito, ${Math.round(acerto * 100)}% de acerto`
          : `${a.feitas} de ${a.total} feitas`
      }`}
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.linha,
        { borderColor: t.borda, backgroundColor: t.painel, opacity: pressed ? 0.8 : 1 }
      ]}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <View style={estilos.titulo}>
          <Texto numberOfLines={1} style={{ flexShrink: 1, fontSize: 15, lineHeight: 20 }}>
            {s.titulo}
          </Texto>
          {a.feitas === 0 ? (
            <View style={[estilos.nova, { backgroundColor: t.destaqueFundo }]}>
              <Rotulo tom="destaque" style={{ fontSize: 10, letterSpacing: 1 }}>
                NOVA
              </Rotulo>
            </View>
          ) : null}
        </View>
        <Numero tom="fraco" numberOfLines={1} style={{ fontSize: 11 }}>
          {sub}
        </Numero>
        {a.feitas > 0 && !acabou ? (
          <View style={[estilos.trilho, { backgroundColor: t.trilho }]}>
            <View
              style={[
                estilos.trilho,
                { width: `${(a.feitas / a.total) * 100}%`, backgroundColor: t.destaque }
              ]}
            />
          </View>
        ) : null}
      </View>
      <Numero
        style={{
          fontSize: 12,
          color: acabou ? (acerto >= 0.7 ? t.verde : acerto >= 0.5 ? t.texto : t.vermelho) : t.medio
        }}
      >
        {acabou ? `${Math.round(acerto * 100)}%` : `${a.feitas}/${a.total}`}
      </Numero>
      <Icone nome="seguir" cor={t.fraco} tamanho={16} />
    </Pressable>
  )
}

/** um botão-pílula de filtro */
export function Chip({
  titulo,
  ligado,
  aoTocar
}: {
  titulo: string
  ligado: boolean
  aoTocar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: ligado }}
      aria-pressed={ligado}
      onPress={aoTocar}
      style={[
        estilos.chip,
        ligado
          ? { borderWidth: 1.5, borderColor: t.bordaForte, backgroundColor: t.destaqueFundo }
          : { borderColor: t.borda, backgroundColor: t.painel }
      ]}
    >
      <Texto
        numberOfLines={1}
        tom={ligado ? 'destaque' : 'texto'}
        style={{ fontSize: 13, lineHeight: 18, fontFamily: ligado ? FONTES.textoMedio : undefined }}
      >
        {titulo}
      </Texto>
    </Pressable>
  )
}

const estilos = StyleSheet.create({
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
  titulo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nova: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  trilho: { height: 4, borderRadius: 2 },
  chip: {
    minHeight: 40,
    // nome comprido corta com reticências em vez de vazar da caixa
    maxWidth: '100%',
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  }
})
