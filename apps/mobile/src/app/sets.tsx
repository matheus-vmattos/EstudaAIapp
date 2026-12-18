import type { OrigemDoSet } from '@estudaai/core/sets'
import { useMemo, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native'
import { Chip, LinhaDoSet, useAbrirSet, useSets } from '../componentes/Sets'
import { Tela } from '../componentes/Tela'
import { Rotulo, Texto } from '../componentes/Texto'
import { Topo } from '../componentes/Turmas'
import { useTema } from '../tema/TemaProvider'

const SEMANA = 7 * 86_400_000

/** Todos os sets: cada lote do EstudaAI e cada resposta da sua IA, os que
 *  chegaram por último primeiro; filtra pela origem e pela matéria */
export default function Sets(): React.JSX.Element {
  const { t } = useTema()
  const { sets, ult } = useSets()
  const abrir = useAbrirSet()
  const [origem, setOrigem] = useState<OrigemDoSet | null>(null)
  const [materia, setMateria] = useState<string | null>(null)

  const materias = useMemo(
    () => [...new Set((sets ?? []).map((s) => s.materia).filter((m): m is string => !!m))].sort(),
    [sets]
  )
  const vistos = useMemo(
    () =>
      (sets ?? []).filter(
        (s) => (!origem || s.origem === origem) && (!materia || s.materia === materia)
      ),
    [sets, origem, materia]
  )
  const agora = Date.now()
  const daSemana = (s: { chegouEm: string | null }): boolean => {
    if (!s.chegouEm) return false
    const d = Date.parse(
      /^\d{4}-\d{2}-\d{2}$/.test(s.chegouEm) ? `${s.chegouEm}T12:00:00` : s.chegouEm
    )
    return agora - d <= SEMANA
  }
  const grupos = [
    { nome: 'Esta semana', sets: vistos.filter(daSemana) },
    { nome: 'Antes', sets: vistos.filter((s) => !daSemana(s)) }
  ].filter((g) => g.sets.length)

  return (
    <Tela abas={false}>
      <Topo titulo="Todos os sets" />
      <View style={estilos.chips}>
        <Chip titulo="Todos" ligado={!origem} aoTocar={() => setOrigem(null)} />
        <Chip titulo="Da sua IA" ligado={origem === 'ia'} aoTocar={() => setOrigem('ia')} />
        <Chip
          titulo="Do EstudaAI"
          ligado={origem === 'estudaai'}
          aoTocar={() => setOrigem('estudaai')}
        />
      </View>
      {materias.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={estilos.linha}>
            <Chip titulo="Toda matéria" ligado={!materia} aoTocar={() => setMateria(null)} />
            {materias.map((m) => (
              <Chip key={m} titulo={m} ligado={materia === m} aoTocar={() => setMateria(m)} />
            ))}
          </View>
        </ScrollView>
      ) : null}
      {!sets ? (
        <ActivityIndicator color={t.destaque} />
      ) : !grupos.length ? (
        <Texto tom="medio">
          {sets.length
            ? 'Nenhum set com esse filtro.'
            : 'Ainda não chegou nenhum set. Os da sua IA aparecem aqui assim que você trouxer a resposta.'}
        </Texto>
      ) : (
        grupos.map((g) => (
          <View key={g.nome} style={{ gap: 6 }}>
            <Rotulo tom="fraco" style={{ fontSize: 12 }}>
              {g.nome}
            </Rotulo>
            {g.sets.map((s) => (
              <LinhaDoSet key={s.id} s={s} ult={ult} aoTocar={() => abrir(s)} />
            ))}
          </View>
        ))
      )}
    </Tela>
  )
}

const estilos = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  linha: { flexDirection: 'row', gap: 6 }
})
