import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import type { OrigemDoSet } from '@estudaai/core/sets'
import { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { Icone } from '../componentes/Icone'
import { Chip, LinhaDoSet, useAbrirSet, useSets } from '../componentes/Sets'
import {
  FolhaDoNome,
  LinhaDoSetDaTurma,
  LinhaDoSetSeu,
  useAbrirSetDaTurma,
  useAbrirSetSeu
} from '../componentes/SetsSeus'
import { Tela } from '../componentes/Tela'
import { Rotulo, Texto } from '../componentes/Texto'
import { Topo } from '../componentes/Turmas'
import { useSetsDaTurma } from '../dados/SetsDaTurma'
import { useSetsSeus } from '../dados/SetsSeus'
import { useTema } from '../tema/TemaProvider'

const SEMANA = 7 * 86_400_000

/** Todos os sets: os seus (que você montou), cada lote do EstudaAI e cada
 *  resposta da sua IA, os que chegaram por último primeiro; filtra pela
 *  origem e pela matéria */
export default function Sets(): React.JSX.Element {
  const { t } = useTema()
  const { sets, ult } = useSets()
  const abrir = useAbrirSet()
  const seus = useSetsSeus()
  const abrirSeu = useAbrirSetSeu()
  const daTurma = useSetsDaTurma()
  const { carregar } = daTurma
  useFocusEffect(useCallback(() => carregar(), [carregar]))
  const abrirDaTurma = useAbrirSetDaTurma()
  // vindo da faixa da aba Questões, já abre na matéria dela; vindo da turma do
  // professor, nos seus
  const params = useLocalSearchParams<{ materia?: string; origem?: string }>()
  const [origem, setOrigem] = useState<OrigemDoSet | 'seu' | 'turma' | null>(
    params.origem === 'seu' ? 'seu' : null
  )
  const [novo, setNovo] = useState(false)
  const [materia, setMateria] = useState<string | null>(
    typeof params.materia === 'string' && params.materia ? params.materia : null
  )

  const materias = useMemo(
    () => [...new Set((sets ?? []).map((s) => s.materia).filter((m): m is string => !!m))].sort(),
    [sets]
  )
  const vistos = useMemo(
    () =>
      origem === 'seu' || origem === 'turma'
        ? []
        : (sets ?? []).filter(
            (s) => (!origem || s.origem === origem) && (!materia || s.materia === materia)
          ),
    [sets, origem, materia]
  )
  // os seus não têm matéria: aparecem com "Toda matéria"
  // "Seus" mostra todos os seus (a matéria fica escondida e não filtra)
  const meus = origem === 'seu' ? (seus.sets ?? []) : !origem && !materia ? (seus.sets ?? []) : []
  const doProfessor = origem === 'turma' || (!origem && !materia) ? (daTurma.sets ?? []) : []
  const temDaTurma = !!daTurma.sets?.length
  const agora = Date.now()
  const daSemana = (s: { chegouEm: string | null }): boolean => {
    if (!s.chegouEm) return false
    const d = Date.parse(
      /^\d{4}-\d{2}-\d{2}$/.test(s.chegouEm) ? `${s.chegouEm}T12:00:00` : s.chegouEm
    )
    return agora - d <= SEMANA
  }
  const grupos = [
    { nome: 'Da turma', sets: [] as typeof vistos, doProfessor },
    { nome: 'Criados por você', sets: [] as typeof vistos, meus },
    { nome: 'Esta semana', sets: vistos.filter(daSemana) },
    { nome: 'Antes', sets: vistos.filter((s) => !daSemana(s)) }
  ].filter((g) => g.sets.length || g.meus?.length || g.doProfessor?.length)

  return (
    <Tela abas={false}>
      <Topo
        titulo="Todos os sets"
        direita={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Novo set"
            onPress={() => setNovo(true)}
            style={({ pressed }) => [
              estilos.novo,
              { borderColor: t.bordaForte, opacity: pressed ? 0.8 : 1 }
            ]}
          >
            <Icone nome="mais" cor={t.destaque} tamanho={14} />
            <Rotulo tom="destaque" style={{ fontSize: 11 }}>
              Novo set
            </Rotulo>
          </Pressable>
        }
      />
      <View style={estilos.chips}>
        <Chip titulo="Todos" ligado={!origem} aoTocar={() => setOrigem(null)} />
        <Chip titulo="Da sua IA" ligado={origem === 'ia'} aoTocar={() => setOrigem('ia')} />
        <Chip
          titulo="Do EstudaAI"
          ligado={origem === 'estudaai'}
          aoTocar={() => setOrigem('estudaai')}
        />
        <Chip titulo="Seus" ligado={origem === 'seu'} aoTocar={() => setOrigem('seu')} />
        {temDaTurma ? (
          <Chip titulo="Da turma" ligado={origem === 'turma'} aoTocar={() => setOrigem('turma')} />
        ) : null}
      </View>
      {materias.length > 1 && origem !== 'seu' && origem !== 'turma' ? (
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
          {origem === 'seu'
            ? (seus.erro ??
              'Você ainda não criou um set. Toque em Novo set e escolha os sets que entram nele.')
            : sets.length
              ? 'Nenhum set com esse filtro.'
              : 'Ainda não chegou nenhum set. Os da sua IA aparecem aqui assim que você trouxer a resposta.'}
        </Texto>
      ) : (
        grupos.map((g) => (
          <View key={g.nome} style={{ gap: 6 }}>
            <Rotulo tom="fraco" style={{ fontSize: 12 }}>
              {g.nome}
            </Rotulo>
            {g.doProfessor?.map((s) => (
              <LinhaDoSetDaTurma key={s.id} s={s} aoTocar={() => abrirDaTurma(s.id)} />
            ))}
            {g.meus?.map((s) => (
              <LinhaDoSetSeu key={s.id} s={s} ult={ult} aoTocar={() => abrirSeu(s)} />
            ))}
            {g.sets.map((s) => (
              <LinhaDoSet key={s.id} s={s} ult={ult} aoTocar={() => abrir(s)} />
            ))}
          </View>
        ))
      )}
      <FolhaDoNome
        visivel={novo}
        titulo="Novo set"
        rotulo="Criar"
        confirmar={async (nome) => {
          const s = await seus.criar(nome)
          if (!s) return 'Não deu para criar. Confira a internet e tente de novo.'
          abrirSeu(s)
          return null
        }}
        fechar={() => setNovo(false)}
      />
    </Tela>
  )
}

const estilos = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  linha: { flexDirection: 'row', gap: 6 },
  novo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: 18,
    borderWidth: 1
  }
})
