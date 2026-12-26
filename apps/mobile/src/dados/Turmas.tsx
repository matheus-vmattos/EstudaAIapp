import AsyncStorage from '@react-native-async-storage/async-storage'
import { lerEmLotes } from '@estudaai/core/lotes'
import type { CartaoDoBanco } from '@estudaai/core/cartoesDoBanco'
import {
  cartoesDosGrupos,
  type Atividade,
  type CartaoSimples,
  type GrupoDeCartoes,
  type LinhaDoRanking,
  type Membro,
  type ModoDoRanking,
  type QuestoesDaTurma,
  type RespostaDeAluno,
  type TurmaResumo
} from '@estudaai/core/turmas'
import type { AndamentoDoSet } from '@estudaai/core/setsNaTurma'
import type { Questao } from '@estudaai/core/tipos'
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
import { useSessao } from './Sessao'
import { depoisDaAbertura } from './ocioso'
import { supabase } from './supabase'

/** Turmas: as que a pessoa ensina e as que ela participa (o cartão do
 *  Início), os cartões que a turma mandou para ela (entram na revisão) e o
 *  convite que chegou por link antes do login. Abre com a cópia do aparelho;
 *  criar, entrar, entregar e mandar precisam de internet. */

const SEM_INTERNET = 'Não deu. Confira a internet e tente de novo.'
/** o convite que chegou pelo link antes de entrar na conta (é do aparelho) */
const CHAVE_DO_CONVITE = 'convite-pendente'

type Feito<T = true> = { ok: true; valor: T } | { ok: false; erro: string }

export interface Convite {
  turma_id: string
  nome: string
  professor: string
  aprovar: boolean
  vencido: boolean
  sou_o_professor: boolean
  situacao: 'pedido' | 'dentro' | null
}

interface ValorDasTurmas {
  /** null enquanto carrega */
  turmas: TurmaResumo[] | null
  /** os grupos de cartões das turmas em que a pessoa estuda (e os que ela fez) */
  grupos: GrupoDeCartoes[]
  cartoesDaTurma: CartaoDoBanco[]
  /** "turma:pessoa" → como a turma vê a pessoa (para dizer quem mandou) */
  autores: Map<string, string>
  erro: string | null
  recarregar: () => void
  /** busca de novo só se a última busca tem mais de `ms` (padrão 1 min) */
  atualizarSeVelho: (ms?: number) => void
  criar: (o: {
    nome: string
    aprovar: boolean
    venceDias: number | null
  }) => Promise<Feito<TurmaResumo>>
  mudar: (
    id: string,
    o: Partial<{
      nome: string
      aprovar: boolean
      ranking: ModoDoRanking
      alunos_criam: boolean
      aprovar_questoes: boolean
    }>
  ) => Promise<boolean>
  trocarConvite: (id: string, dias: number | null) => Promise<string | null>
  apagar: (id: string) => Promise<boolean>
  verConvite: (codigo: string) => Promise<Feito<Convite | null>>
  entrar: (
    codigo: string,
    apelido: string
  ) => Promise<Feito<{ turma_id: string; situacao: string }>>
  sair: (turmaId: string) => Promise<boolean>
  mandarCartoes: (o: {
    turmaId: string
    paraId: string | null
    nome: string
    cartoes: CartaoSimples[]
  }) => Promise<boolean>
  apagarGrupo: (id: string) => Promise<boolean>
  convitePendente: string | null
  guardarConvite: (codigo: string | null) => void
  /** grupos de cartões que chegaram e a pessoa deixou para depois; null carregando */
  vistos: Set<string> | null
  marcarVisto: (grupoId: string) => void
}

const Contexto = createContext<ValorDasTurmas | null>(null)

export function TurmasProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const { sessao } = useSessao()
  const eu = sessao?.user.id ?? null
  const [turmas, setTurmas] = useState<TurmaResumo[] | null>(null)
  const [grupos, setGrupos] = useState<GrupoDeCartoes[]>([])
  const [autores, setAutores] = useState<Map<string, string>>(new Map())
  const [erro, setErro] = useState<string | null>(null)
  const [vez, setVez] = useState(0)
  /** quando a última busca na nuvem começou (0: nenhuma ou falhou) */
  const buscadoEm = useRef(0)
  const [convitePendente, setConvite] = useState<string | null>(null)
  const [vistos, setVistos] = useState<Set<string> | null>(null)

  useEffect(() => {
    setVistos(null)
    if (!eu) return
    void AsyncStorage.getItem(`turmas:vistos:${eu}`)
      .then((v) => setVistos(new Set(v ? (JSON.parse(v) as string[]) : [])))
      .catch(() => setVistos(new Set()))
  }, [eu])

  const marcarVisto = useCallback(
    (grupoId: string) => {
      if (!eu) return
      setVistos((atual) => {
        const novo = new Set(atual ?? [])
        novo.add(grupoId)
        void AsyncStorage.setItem(`turmas:vistos:${eu}`, JSON.stringify([...novo])).catch(
          () => undefined
        )
        return novo
      })
    },
    [eu]
  )

  useEffect(() => {
    void AsyncStorage.getItem(CHAVE_DO_CONVITE)
      .then((c) => setConvite((agora) => agora ?? (c || null)))
      .catch(() => undefined)
  }, [])

  const guardarConvite = useCallback((codigo: string | null) => {
    setConvite(codigo)
    void (
      codigo
        ? AsyncStorage.setItem(CHAVE_DO_CONVITE, codigo)
        : AsyncStorage.removeItem(CHAVE_DO_CONVITE)
    ).catch(() => undefined)
  }, [])

  useEffect(() => {
    let vale = true
    setErro(null)
    if (!eu) {
      setTurmas(null)
      setGrupos([])
      return
    }
    const chave = `turmas:${eu}`
    void (async () => {
      let temCopia = false
      try {
        const c = JSON.parse((await AsyncStorage.getItem(chave)) ?? 'null') as {
          turmas: TurmaResumo[]
          grupos: GrupoDeCartoes[]
        } | null
        if (c && Array.isArray(c.turmas) && vale) {
          temCopia = true
          setTurmas(c.turmas)
          setGrupos(Array.isArray(c.grupos) ? c.grupos : [])
        }
      } catch {
        // sem cópia
      }
      await depoisDaAbertura()
      if (!vale) return
      buscadoEm.current = Date.now()
      const [t, g, m] = await Promise.all([
        supabase.rpc('minhas_turmas'),
        supabase
          .from('grupos_de_cartoes')
          .select('id, turma_id, autor_id, para_id, nome, cartoes, criado_em')
          .order('criado_em')
          .returns<GrupoDeCartoes[]>(),
        supabase
          .from('membros_da_turma')
          .select('turma_id, user_id, apelido')
          .eq('situacao', 'dentro')
          .returns<{ turma_id: string; user_id: string; apelido: string }[]>()
      ])
      if (!vale) return
      if (t.error || !Array.isArray(t.data)) {
        buscadoEm.current = 0
        if (!temCopia) {
          setTurmas([])
          setErro('Não deu para trazer as turmas. Confira a internet.')
        }
        return
      }
      const lista = t.data as TurmaResumo[]
      // na revisão: os da turma em que é aluno (e os que ele mesmo fez)
      const comoAluno = new Set(
        lista.filter((x) => x.papel === 'aluno' && x.situacao === 'dentro').map((x) => x.id)
      )
      const meus = (g.data ?? []).filter((x) => comoAluno.has(x.turma_id) || x.autor_id === eu)
      setTurmas(lista)
      setGrupos(meus)
      setAutores(new Map((m.data ?? []).map((x) => [`${x.turma_id}:${x.user_id}`, x.apelido])))
      void AsyncStorage.setItem(chave, JSON.stringify({ turmas: lista, grupos: meus })).catch(
        () => undefined
      )
    })()
    return () => {
      vale = false
    }
  }, [eu, vez])

  const recarregar = useCallback(() => setVez((v) => v + 1), [])
  const atualizarSeVelho = useCallback(
    (ms = 60_000) => {
      if (Date.now() - buscadoEm.current >= ms) recarregar()
    },
    [recarregar]
  )

  const cartoesDaTurma = useMemo(() => {
    const nomes = new Map((turmas ?? []).map((t) => [t.id, t.nome]))
    const daTurma = new Map(grupos.map((g) => [g.id, g.turma_id]))
    return cartoesDosGrupos(grupos, (id) => nomes.get(daTurma.get(id) ?? '') ?? 'Turma')
  }, [grupos, turmas])

  const criar = useCallback<ValorDasTurmas['criar']>(
    async ({ nome, aprovar, venceDias }) => {
      const { data, error } = await supabase
        .from('turmas')
        .insert({
          nome: nome.trim(),
          aprovar,
          convite_vence_em: venceDias
            ? new Date(Date.now() + venceDias * 86_400_000).toISOString()
            : null
        })
        .select('id, nome, codigo, convite_vence_em, aprovar, ranking, criada_em')
        .single()
      if (error || !data) return { ok: false, erro: SEM_INTERNET }
      const nova: TurmaResumo = {
        ...(data as Omit<TurmaResumo, 'papel' | 'situacao'>),
        papel: 'professor',
        situacao: 'dentro',
        alunos: 0,
        pedidos: 0,
        atividades: 0
      }
      setTurmas((ts) => [...(ts ?? []), nova])
      recarregar()
      return { ok: true, valor: nova }
    },
    [recarregar]
  )

  const mudar = useCallback<ValorDasTurmas['mudar']>(async (id, o) => {
    const { error } = await supabase.from('turmas').update(o).eq('id', id)
    if (error) return false
    setTurmas((ts) => (ts ?? []).map((t) => (t.id === id ? { ...t, ...o } : t)))
    return true
  }, [])

  const trocarConvite = useCallback<ValorDasTurmas['trocarConvite']>(async (id, dias) => {
    const { data, error } = await supabase.rpc('trocar_convite', { p_turma: id, p_dias: dias })
    if (error || typeof data !== 'string') return null
    const vence = dias ? new Date(Date.now() + dias * 86_400_000).toISOString() : null
    setTurmas((ts) =>
      (ts ?? []).map((t) => (t.id === id ? { ...t, codigo: data, convite_vence_em: vence } : t))
    )
    return data
  }, [])

  const apagar = useCallback(async (id: string) => {
    const { error } = await supabase.from('turmas').delete().eq('id', id)
    if (error) return false
    setTurmas((ts) => (ts ?? []).filter((t) => t.id !== id))
    setGrupos((gs) => gs.filter((g) => g.turma_id !== id))
    return true
  }, [])

  const verConvite = useCallback<ValorDasTurmas['verConvite']>(async (codigo) => {
    const { data, error } = await supabase.rpc('ver_convite', { p_codigo: codigo })
    if (error) return { ok: false, erro: SEM_INTERNET }
    return { ok: true, valor: (data as Convite | null) ?? null }
  }, [])

  const entrar = useCallback<ValorDasTurmas['entrar']>(
    async (codigo, apelido) => {
      const { data, error } = await supabase.rpc('entrar_na_turma', {
        p_codigo: codigo,
        p_apelido: apelido
      })
      if (error) {
        const m = error.message ?? ''
        return {
          ok: false,
          erro: m.includes('vencido')
            ? 'Este convite venceu. Peça um novo ao professor.'
            : m.includes('não existe')
              ? 'Não achei turma com esse código. Confira com o professor.'
              : m.includes('professor desta')
                ? 'Você é o professor desta turma.'
                : SEM_INTERNET
        }
      }
      recarregar()
      return { ok: true, valor: data as { turma_id: string; situacao: string } }
    },
    [recarregar]
  )

  const sair = useCallback(
    async (turmaId: string) => {
      if (!eu) return false
      const { error } = await supabase
        .from('membros_da_turma')
        .delete()
        .eq('turma_id', turmaId)
        .eq('user_id', eu)
      if (error) return false
      setTurmas((ts) => (ts ?? []).filter((t) => t.id !== turmaId))
      setGrupos((gs) => gs.filter((g) => g.turma_id !== turmaId))
      return true
    },
    [eu]
  )

  const mandarCartoes = useCallback<ValorDasTurmas['mandarCartoes']>(
    async ({ turmaId, paraId, nome, cartoes }) => {
      const { data, error } = await supabase
        .from('grupos_de_cartoes')
        .insert({ turma_id: turmaId, para_id: paraId, nome: nome.trim(), cartoes })
        .select('id, turma_id, autor_id, para_id, nome, cartoes, criado_em')
        .single()
      if (error || !data) return false
      turmasMudadas.add(turmaId)
      setGrupos((gs) => [...gs, data as GrupoDeCartoes])
      return true
    },
    []
  )

  const apagarGrupo = useCallback(async (id: string) => {
    const { error } = await supabase.from('grupos_de_cartoes').delete().eq('id', id)
    if (error) return false
    setGrupos((gs) => gs.filter((g) => g.id !== id))
    return true
  }, [])

  const valor: ValorDasTurmas = {
    turmas,
    grupos,
    cartoesDaTurma,
    autores,
    erro,
    recarregar,
    atualizarSeVelho,
    criar,
    mudar,
    trocarConvite,
    apagar,
    verConvite,
    entrar,
    sair,
    mandarCartoes,
    apagarGrupo,
    convitePendente,
    guardarConvite,
    vistos,
    marcarVisto
  }
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useTurmas(): ValorDasTurmas {
  const v = useContext(Contexto)
  if (!v) throw new Error('useTurmas fora do TurmasProvider')
  return v
}

// ---------- uma turma por dentro (cada tela lê na hora) ----------

export interface TurmaDoProfessor {
  membros: Membro[]
  atividades: Atividade[]
  respostas: RespostaDeAluno[]
  grupos: GrupoDeCartoes[]
  /** as questões que os alunos criaram (esperando e aprovadas) */
  dosAlunos: QuestoesDaTurma[]
  /** os sets que mandou, com o andamento por parte */
  sets: AndamentoDoSet[]
}

const COLUNAS_DAS_QUESTOES = 'id, turma_id, autor_id, nome, origem, questoes, situacao, criada_em'
const lerDosAlunos = (turmaId: string) =>
  supabase
    .from('questoes_da_turma')
    .select(COLUNAS_DAS_QUESTOES)
    .eq('turma_id', turmaId)
    .order('criada_em', { ascending: false })
    .returns<QuestoesDaTurma[]>()

export async function lerTurmaDoProfessor(turmaId: string): Promise<TurmaDoProfessor | null> {
  const [m, a, g, q, s] = await Promise.all([
    supabase
      .from('membros_da_turma')
      .select('user_id, apelido, situacao, entrou_em')
      .eq('turma_id', turmaId)
      .order('entrou_em')
      .returns<Membro[]>(),
    supabase
      .from('atividades_da_turma')
      .select('id, turma_id, nome, questoes, prazo, criada_em')
      .eq('turma_id', turmaId)
      .order('criada_em', { ascending: false })
      .returns<Atividade[]>(),
    supabase
      .from('grupos_de_cartoes')
      .select('id, turma_id, autor_id, para_id, nome, cartoes, criado_em')
      .eq('turma_id', turmaId)
      .order('criado_em', { ascending: false })
      .returns<GrupoDeCartoes[]>(),
    lerDosAlunos(turmaId),
    supabase.rpc('andamento_dos_sets', { p_turma: turmaId })
  ])
  if (m.error || a.error || g.error) return null
  const ids = (a.data ?? []).map((x) => x.id)
  let respostas: RespostaDeAluno[] = []
  if (ids.length) {
    // uma turma passa fácil das 1000 respostas (limite por pedido do servidor)
    const r = await lerEmLotes((de, ate) =>
      supabase
        .from('respostas_da_atividade')
        .select('atividade_id, user_id, n, letra, certa')
        .in('atividade_id', ids)
        .order('atividade_id')
        .order('user_id')
        .order('n')
        .range(de, ate)
        .returns<RespostaDeAluno[]>()
    )
    if (r.error) return null
    respostas = r.data ?? []
  }
  return {
    membros: m.data ?? [],
    atividades: a.data ?? [],
    respostas,
    grupos: g.data ?? [],
    // antes da migração das questões dos alunos, a tabela não existe: segue sem
    dosAlunos: q.error ? [] : (q.data ?? []),
    sets: s.error || !Array.isArray(s.data) ? [] : (s.data as AndamentoDoSet[])
  }
}

export interface AtividadeDoAluno {
  id: string
  nome: string
  prazo: string | null
  criada_em: string
  total: number
  entregue: boolean
  acertos: number
}

export interface TurmaDoAluno {
  atividades: AtividadeDoAluno[]
  ranking: LinhaDoRanking[]
  colegas: Membro[]
  /** o Treino da turma (aprovadas) e as suas que esperam o professor */
  dosAlunos: QuestoesDaTurma[]
}

export async function lerTurmaDoAluno(turmaId: string): Promise<TurmaDoAluno | null> {
  const [a, r, c, q] = await Promise.all([
    supabase.rpc('atividades_para_mim', { p_turma: turmaId }),
    supabase.rpc('ranking_da_turma', { p_turma: turmaId }),
    supabase
      .from('membros_da_turma')
      .select('user_id, apelido, situacao, entrou_em')
      .eq('turma_id', turmaId)
      .eq('situacao', 'dentro')
      .order('apelido')
      .returns<Membro[]>(),
    lerDosAlunos(turmaId)
  ])
  if (a.error || r.error || c.error) return null
  return {
    atividades: (a.data as AtividadeDoAluno[] | null) ?? [],
    ranking: (r.data as LinhaDoRanking[] | null) ?? [],
    colegas: c.data ?? [],
    dosAlunos: q.error ? [] : (q.data ?? [])
  }
}

export async function aceitarAluno(turmaId: string, userId: string): Promise<boolean> {
  const { error } = await supabase
    .from('membros_da_turma')
    .update({ situacao: 'dentro' })
    .eq('turma_id', turmaId)
    .eq('user_id', userId)
  return !error
}

export async function tirarAluno(turmaId: string, userId: string): Promise<boolean> {
  const { error } = await supabase
    .from('membros_da_turma')
    .delete()
    .eq('turma_id', turmaId)
    .eq('user_id', userId)
  return !error
}

/** turmas que mudaram por uma ação daqui (publicou, entregou, mandou
 *  cartões): ao voltar, a tela da turma mostra "carregando" em vez da lista
 *  velha, que parecia dizer que não tinha salvo */
const turmasMudadas = new Set<string>()
export function turmaMudou(id: string): boolean {
  return turmasMudadas.delete(id)
}
export function marcarTurmaMudada(id: string): void {
  turmasMudadas.add(id)
}

export async function criarAtividade(o: {
  turmaId: string
  nome: string
  questoes: Questao[]
  prazo: string | null
}): Promise<boolean> {
  const { error } = await supabase
    .from('atividades_da_turma')
    .insert({ turma_id: o.turmaId, nome: o.nome.trim(), questoes: o.questoes, prazo: o.prazo })
  if (!error) turmasMudadas.add(o.turmaId)
  return !error
}

/** a mesma atividade em várias turmas: ou vai em todas, ou em nenhuma */
export async function criarAtividades(o: {
  turmas: string[]
  nome: string
  questoes: Questao[]
  prazo: string | null
}): Promise<boolean> {
  const { error } = await supabase.from('atividades_da_turma').insert(
    o.turmas.map((turma_id) => ({
      turma_id,
      nome: o.nome.trim(),
      questoes: o.questoes,
      prazo: o.prazo
    }))
  )
  if (!error) o.turmas.forEach(marcarTurmaMudada)
  return !error
}

export async function apagarAtividade(id: string): Promise<boolean> {
  const { error } = await supabase.from('atividades_da_turma').delete().eq('id', id)
  return !error
}

export interface AtividadeAberta {
  id: string
  turma_id: string
  nome: string
  prazo: string | null
  entregue: boolean
  /** antes de entregar, só enunciado e alternativas */
  questoes: Questao[]
  minhas: { n: number; letra: string | null; certa: boolean }[]
}

export async function abrirAtividade(id: string): Promise<AtividadeAberta | null> {
  const { data, error } = await supabase.rpc('abrir_atividade', { p_id: id })
  if (error || !data) return null
  return data as AtividadeAberta
}

export async function entregarAtividade(
  id: string,
  letras: (string | null)[]
): Promise<AtividadeAberta | null> {
  const { data, error } = await supabase.rpc('entregar_atividade', { p_id: id, p_letras: letras })
  if (error || !data) return null
  const a = data as AtividadeAberta
  turmasMudadas.add(a.turma_id)
  return a
}

// ---------- questões que os alunos criam ----------

/** o aluno manda; volta a situação (esperando o professor ou já no treino) */
export async function mandarQuestoes(o: {
  turmaId: string
  nome: string
  origem: 'ia' | 'escrita'
  questoes: Questao[]
}): Promise<QuestoesDaTurma['situacao'] | null> {
  const { data, error } = await supabase
    .from('questoes_da_turma')
    .insert({ turma_id: o.turmaId, nome: o.nome.trim(), origem: o.origem, questoes: o.questoes })
    .select('situacao')
    .single()
  if (error || !data) return null
  turmasMudadas.add(o.turmaId)
  return (data as { situacao: QuestoesDaTurma['situacao'] }).situacao
}

export async function lerQuestoesDosAlunos(id: string): Promise<QuestoesDaTurma | null> {
  const { data, error } = await supabase
    .from('questoes_da_turma')
    .select(COLUNAS_DAS_QUESTOES)
    .eq('id', id)
    .maybeSingle()
  if (error || !data) return null
  return data as QuestoesDaTurma
}

/** o professor corrige e aprova (ou só aprova) */
export async function aprovarQuestoes(
  id: string,
  turmaId: string,
  o: { nome?: string; questoes?: Questao[] } = {}
): Promise<boolean> {
  const { error } = await supabase
    .from('questoes_da_turma')
    .update({ ...o, situacao: 'aprovada' })
    .eq('id', id)
  if (!error) turmasMudadas.add(turmaId)
  return !error
}

export async function apagarQuestoes(id: string, turmaId: string): Promise<boolean> {
  const { error } = await supabase.from('questoes_da_turma').delete().eq('id', id)
  if (!error) turmasMudadas.add(turmaId)
  return !error
}
