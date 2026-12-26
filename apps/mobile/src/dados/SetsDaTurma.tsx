import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  doSetDaTurma,
  doSetNaFila,
  juntarMinhas,
  type Envio,
  type QuestaoEnviada,
  type SetDaTurma
} from '@estudaai/core/setsNaTurma'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'
import { useEstudo } from './Estudo'
import { useFila } from './Fila'
import { useSessao } from './Sessao'
import { supabase } from './supabase'
import { marcarTurmaMudada, useTurmas } from './Turmas'

/** Os sets que os professores mandaram para as turmas em que a pessoa é aluna
 *  (public.sets_da_turma). A lista vem sem as questões; elas vêm ao abrir o
 *  set e ficam no aparelho, para treinar sem internet. As respostas sobem pela
 *  fila. Só busca quando uma tela pede e só para quem é aluno de alguma turma. */

interface ValorDosSetsDaTurma {
  /** null enquanto carrega */
  sets: SetDaTurma[] | null
  erro: string | null
  carregar: () => void
  /** as questões do set (do aparelho, se já tem as de agora); null: não deu */
  questoesDe: (s: SetDaTurma) => Promise<QuestaoEnviada[] | null>
  /** respondeu na tela do estudo; se a questão não é de um set, não faz nada */
  registrar: (idNaSessao: string, letra: string, certa: boolean) => void
}

const Contexto = createContext<ValorDosSetsDaTurma | null>(null)

const PREFIXO_DAS_QUESTOES = 'turmas:set:'
const chaveDasQuestoes = (id: string): string => PREFIXO_DAS_QUESTOES + id

interface Guardadas {
  em: string
  questoes: QuestaoEnviada[]
}

async function lerGuardadas(id: string): Promise<Guardadas | null> {
  try {
    const c = JSON.parse(
      (await AsyncStorage.getItem(chaveDasQuestoes(id))) ?? 'null'
    ) as Guardadas | null
    return c && Array.isArray(c.questoes) ? c : null
  } catch {
    return null
  }
}

/** o set saiu da turma: as questões dele saem do aparelho */
async function limparQuestoes(ficam: Set<string>): Promise<void> {
  const chaves = (await AsyncStorage.getAllKeys()).filter(
    (c) => c.startsWith(PREFIXO_DAS_QUESTOES) && !ficam.has(c.slice(PREFIXO_DAS_QUESTOES.length))
  )
  if (chaves.length) await AsyncStorage.multiRemove(chaves)
}

export function SetsDaTurmaProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const { sessao } = useSessao()
  const eu = sessao?.user.id ?? null
  const { turmas } = useTurmas()
  const { marcarDia } = useEstudo()
  const { enfileirar, atual } = useFila()
  const filaAtual = useRef(atual)
  filaAtual.current = atual
  const [todos, setTodos] = useState<SetDaTurma[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const chave = eu ? `turmas:sets:${eu}` : null
  const chaveRef = useRef(chave)
  chaveRef.current = chave

  /** turmas em que é aluno; null enquanto não sabe */
  const comoAluno = useMemo(
    () =>
      turmas
        ? turmas.filter((x) => x.papel === 'aluno' && x.situacao === 'dentro').map((x) => x.id)
        : null,
    [turmas]
  )
  const estuda = comoAluno ? comoAluno.length > 0 : null

  useEffect(() => {
    setTodos(null)
    setErro(null)
  }, [eu])

  // guarda a lista (com as respostas) sempre que muda
  useEffect(() => {
    if (!chave || !todos) return
    void AsyncStorage.setItem(chave, JSON.stringify(todos)).catch(() => undefined)
  }, [chave, todos])

  const carregar = useCallback(() => {
    if (!chave || !estuda) return
    void (async () => {
      let temCopia = false
      try {
        const c = JSON.parse((await AsyncStorage.getItem(chave)) ?? 'null') as SetDaTurma[] | null
        if (Array.isArray(c)) {
          temCopia = true
          if (chaveRef.current === chave) setTodos((agora) => agora ?? c)
        }
      } catch {
        // sem cópia
      }
      const { data, error } = await supabase.rpc('sets_para_mim')
      if (chaveRef.current !== chave) return
      if (error || !Array.isArray(data)) {
        if (!temCopia) setErro('Não deu para trazer os sets da turma. Confira a internet.')
        return
      }
      const daNuvem = data as SetDaTurma[]
      setErro(null)
      // o que ainda está na fila (ou acabou de subir) não some da tela
      setTodos((antes) =>
        daNuvem.map((s) => ({
          ...s,
          minhas: juntarMinhas(
            s.minhas,
            antes?.find((x) => x.id === s.id)?.minhas ?? [],
            doSetNaFila(filaAtual.current(), s.id)
          )
        }))
      )
      void limparQuestoes(new Set(daNuvem.map((s) => s.id))).catch(() => undefined)
    })()
  }, [chave, estuda])

  const questoesDe = useCallback(async (s: SetDaTurma): Promise<QuestaoEnviada[] | null> => {
    const guardadas = await lerGuardadas(s.id)
    if (guardadas?.em === s.atualizado_em) return guardadas.questoes
    const { data, error } = await supabase
      .from('sets_da_turma')
      .select('questoes')
      .eq('id', s.id)
      .maybeSingle<{ questoes: QuestaoEnviada[] }>()
    if (error || !data) return guardadas?.questoes ?? null
    void AsyncStorage.setItem(
      chaveDasQuestoes(s.id),
      JSON.stringify({ em: s.atualizado_em, questoes: data.questoes })
    ).catch(() => undefined)
    return data.questoes
  }, [])

  const registrar = useCallback(
    (idNaSessao: string, letra: string, certa: boolean) => {
      const de = doSetDaTurma(idNaSessao)
      if (!de) return
      const em = new Date().toISOString()
      setTodos((ss) =>
        ss
          ? ss.map((s) =>
              s.id === de.set
                ? { ...s, minhas: juntarMinhas(s.minhas, [{ q: de.questao, certa, em }]) }
                : s
            )
          : ss
      )
      enfileirar({
        tipo: 'do_set',
        set_id: de.set,
        questao_id: de.questao,
        letra,
        certa,
        respondida_em: em
      })
      void marcarDia()
    },
    [enfileirar, marcarDia]
  )

  // saiu da turma: o set dela some na hora
  const sets = useMemo(() => {
    if (!comoAluno) return null
    if (!comoAluno.length) return []
    const ficam = new Set(comoAluno)
    return todos?.filter((s) => ficam.has(s.turma_id)) ?? null
  }, [todos, comoAluno])

  const valor = useMemo(
    () => ({ sets, erro, carregar, questoesDe, registrar }),
    [sets, erro, carregar, questoesDe, registrar]
  )
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useSetsDaTurma(): ValorDosSetsDaTurma {
  const v = useContext(Contexto)
  if (!v) throw new Error('useSetsDaTurma fora do SetsDaTurmaProvider')
  return v
}

// ---------- o lado do professor ----------

/** em que turmas este set já está, e quando foi atualizado */
export async function ondeEstaOSet(origem: string): Promise<Map<string, string> | null> {
  const { data, error } = await supabase
    .from('sets_da_turma')
    .select('turma_id, atualizado_em')
    .eq('origem', origem)
    .returns<{ turma_id: string; atualizado_em: string }[]>()
  if (error || !data) return null
  return new Map(data.map((x) => [x.turma_id, x.atualizado_em]))
}

/** manda (ou atualiza) o set em todas as turmas escolhidas: ou vai em todas,
 *  ou em nenhuma */
export async function mandarSet(o: {
  turmas: string[]
  origem: string
  titulo: string
  envio: Envio
}): Promise<boolean> {
  const { error } = await supabase.from('sets_da_turma').upsert(
    o.turmas.map((turma_id) => ({
      turma_id,
      origem: o.origem,
      titulo: o.titulo,
      partes: o.envio.partes,
      questoes: o.envio.questoes
    })),
    { onConflict: 'turma_id,origem' }
  )
  if (!error) o.turmas.forEach(marcarTurmaMudada)
  return !error
}

export async function tirarSetDaTurma(id: string): Promise<boolean> {
  const { error } = await supabase.from('sets_da_turma').delete().eq('id', id)
  return !error
}
