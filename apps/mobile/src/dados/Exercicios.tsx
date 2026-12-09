import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  conferir,
  lerExercicios,
  type ChegadaDeExercicios,
  type Exercicio,
  type ExercicioNovo,
  type ListaDeExercicios,
  type Tentativa
} from '@estudaai/core/exercicios'
import { tentativasNaFila } from '@estudaai/core/fila'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode
} from 'react'
import { novoId } from './Anotacoes'
import { useEstudo } from './Estudo'
import { useFila } from './Fila'
import { useSessao } from './Sessao'
import { supabase } from './supabase'

/** Exercícios do professor do objetivo 'escola': as listas com os
 *  exercícios e as tentativas. Abre com a cópia do aparelho e depois traz a
 *  da nuvem; responder vai pela fila (funciona sem internet). Criar, editar
 *  e apagar uma lista precisa de internet. */

/** um exercício da tela Conferir: com id, já existe na lista */
export type ExercicioEditado = ExercicioNovo & { id?: string; n?: number }

interface ValorDosExercicios {
  ativo: boolean
  /** null enquanto carrega */
  listas: ListaDeExercicios[] | null
  tentativas: Tentativa[]
  erro: string | null
  recarregar: () => void
  /** o que acabou de chegar da IA (ou a lista vazia para digitar) */
  chegada: ChegadaDeExercicios | null
  receber: (texto: string) => { ok: true } | { ok: false; erro: string }
  comecarDigitando: () => void
  esquecerChegada: () => void
  /** grava a lista; volta o id ou o erro */
  salvar: (o: {
    listaId?: string
    nome: string
    itens: ExercicioEditado[]
  }) => Promise<{ ok: true; id: string } | { ok: false; erro: string }>
  apagar: (listaId: string) => Promise<boolean>
  /** responde: volta se acertou */
  tentar: (e: Exercicio, digitada: string, segundos: number) => boolean
}

const Contexto = createContext<ValorDosExercicios | null>(null)

interface LinhaDoExercicio {
  id: string
  lista_id: string
  n: number
  enunciado: string
  resposta: string
  unidade: string | null
  dica: string | null
  de_quem: 'professor' | 'ia'
  conferido: boolean
  tentativas_de_exercicio?: {
    id: string
    digitada: string
    certa: boolean
    respondida_em: string
  }[]
}

interface LinhaDaLista {
  id: string
  nome: string
  criada_em: string
  exercicios: LinhaDoExercicio[]
}

const daLinha = (l: LinhaDoExercicio): Exercicio => ({
  id: l.id,
  listaId: l.lista_id,
  n: l.n,
  enunciado: l.enunciado,
  resposta: l.resposta,
  unidade: l.unidade,
  dica: l.dica,
  deQuem: l.de_quem,
  conferido: l.conferido
})

const paraLinha = (e: ExercicioEditado, listaId: string, n: number, id: string) => ({
  id,
  lista_id: listaId,
  n,
  enunciado: e.enunciado,
  resposta: e.resposta,
  unidade: e.unidade,
  dica: e.dica,
  de_quem: e.deQuem,
  conferido: e.conferido
})

const SEM_INTERNET = 'Não deu para salvar. Confira a internet e tente de novo.'

export function ExerciciosProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const { objetivo } = useSessao()
  const fila = useFila()
  const { enfileirar, pronta: filaPronta } = fila
  const filaAtual = useRef(fila.atual)
  filaAtual.current = fila.atual
  const { marcarDia } = useEstudo()
  const ativo = objetivo?.tipo === 'escola'
  const objetivoId = ativo ? objetivo.id : null
  const [listas, setListas] = useState<ListaDeExercicios[] | null>(null)
  const [tentativas, setTentativas] = useState<Tentativa[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const [chegada, setChegada] = useState<ChegadaDeExercicios | null>(null)
  const [vez, setVez] = useState(0)
  const carregou = useRef(false)

  // a cópia do aparelho acompanha o que está na tela
  useEffect(() => {
    if (!objetivoId || !listas || !carregou.current) return
    void AsyncStorage.setItem(
      `exercicios:${objetivoId}`,
      JSON.stringify({ listas, tentativas })
    ).catch(() => undefined)
  }, [objetivoId, listas, tentativas])

  useEffect(() => {
    let vale = true
    carregou.current = false
    setErro(null)
    if (!objetivoId || !filaPronta) {
      setListas(null)
      setTentativas([])
      return
    }
    const chave = `exercicios:${objetivoId}`
    const comAFila = (ts: Tentativa[]): Tentativa[] => {
      const ja = new Set(ts.map((t) => t.id))
      const daFila = tentativasNaFila(filaAtual.current())
        .filter((t) => !ja.has(t.id))
        .map((t) => ({
          id: t.id,
          exercicioId: t.exercicio_id,
          digitada: t.digitada,
          certa: t.certa,
          quando: t.respondida_em
        }))
      return [...ts, ...daFila]
    }
    void (async () => {
      let temCopia = false
      try {
        const texto = await AsyncStorage.getItem(chave)
        const c = texto
          ? (JSON.parse(texto) as { listas: ListaDeExercicios[]; tentativas: Tentativa[] })
          : null
        if (c && Array.isArray(c.listas) && vale) {
          temCopia = true
          setListas(c.listas)
          setTentativas(comAFila(Array.isArray(c.tentativas) ? c.tentativas : []))
        }
      } catch {
        // sem cópia: espera a nuvem
      }
      const { data, error } = await supabase
        .from('listas_de_exercicios')
        .select(
          'id, nome, criada_em, exercicios (id, lista_id, n, enunciado, resposta, unidade, dica, de_quem, conferido, tentativas_de_exercicio (id, digitada, certa, respondida_em))'
        )
        .eq('objetivo_id', objetivoId)
        .order('criada_em')
        .returns<LinhaDaLista[]>()
      if (!vale) return
      carregou.current = true
      if (error || !data) {
        if (!temCopia) {
          setListas([])
          setErro('Não deu para trazer os exercícios. Confira a internet.')
        }
        return
      }
      const novas: ListaDeExercicios[] = data.map((l) => ({
        id: l.id,
        nome: l.nome,
        criadaEm: l.criada_em,
        exercicios: [...(l.exercicios ?? [])].sort((a, b) => a.n - b.n).map(daLinha)
      }))
      const ts: Tentativa[] = data.flatMap((l) =>
        (l.exercicios ?? []).flatMap((e) =>
          (e.tentativas_de_exercicio ?? []).map((t) => ({
            id: t.id,
            exercicioId: e.id,
            digitada: t.digitada,
            certa: t.certa,
            quando: t.respondida_em
          }))
        )
      )
      setListas(novas)
      setTentativas(comAFila(ts))
    })()
    return () => {
      vale = false
    }
  }, [objetivoId, filaPronta, vez])

  const receber = useCallback((texto: string): { ok: true } | { ok: false; erro: string } => {
    const r = lerExercicios(texto)
    if (!r.ok) return r
    if (!r.chegada.prontos.length)
      return { ok: false, erro: 'Nenhum exercício veio inteiro. Peça de novo à sua IA.' }
    setChegada(r.chegada)
    return { ok: true }
  }, [])

  const salvar = useCallback<ValorDosExercicios['salvar']>(
    async ({ listaId, nome, itens }) => {
      if (!objetivoId) return { ok: false, erro: SEM_INTERNET }
      const atual = listaId ? listas?.find((l) => l.id === listaId) : undefined
      const id = atual?.id ?? novoId()
      if (!atual) {
        const { error } = await supabase
          .from('listas_de_exercicios')
          .insert({ id, objetivo_id: objetivoId, nome })
        if (error) return { ok: false, erro: SEM_INTERNET }
      } else if (atual.nome !== nome) {
        const { error } = await supabase.from('listas_de_exercicios').update({ nome }).eq('id', id)
        if (error) return { ok: false, erro: SEM_INTERNET }
      }
      // os que já existiam guardam o número; os novos vêm depois do maior
      // (renumerar trombaria na chave única lista+número)
      let maior = Math.max(0, ...(atual?.exercicios.map((e) => e.n) ?? []))
      const linhas = itens.map((e) => {
        const antigo = e.id ? atual?.exercicios.find((x) => x.id === e.id) : undefined
        return antigo ? paraLinha(e, id, antigo.n, antigo.id) : paraLinha(e, id, ++maior, novoId())
      })
      const fora = (atual?.exercicios ?? []).filter((e) => !linhas.some((l) => l.id === e.id))
      if (fora.length) {
        const { error } = await supabase
          .from('exercicios')
          .delete()
          .in(
            'id',
            fora.map((e) => e.id)
          )
        if (error) return { ok: false, erro: SEM_INTERNET }
      }
      if (linhas.length) {
        const { error } = await supabase.from('exercicios').upsert(linhas, { onConflict: 'id' })
        if (error) {
          // a lista nova sem exercícios não serve: sai também
          if (!atual) await supabase.from('listas_de_exercicios').delete().eq('id', id)
          return { ok: false, erro: SEM_INTERNET }
        }
      }
      if (fora.length) fila.descartarTentativas(fora.map((e) => e.id))
      const exercicios: Exercicio[] = linhas
        .map((l) => ({
          id: l.id,
          listaId: id,
          n: l.n,
          enunciado: l.enunciado,
          resposta: l.resposta,
          unidade: l.unidade,
          dica: l.dica,
          deQuem: l.de_quem,
          conferido: l.conferido
        }))
        .sort((a, b) => a.n - b.n)
      const lista: ListaDeExercicios = {
        id,
        nome,
        criadaEm: atual?.criadaEm ?? new Date().toISOString(),
        exercicios
      }
      carregou.current = true
      setListas((ls) =>
        atual ? (ls ?? []).map((l) => (l.id === id ? lista : l)) : [...(ls ?? []), lista]
      )
      if (fora.length) {
        const sairam = new Set(fora.map((e) => e.id))
        setTentativas((ts) => ts.filter((t) => !sairam.has(t.exercicioId)))
      }
      setChegada(null)
      return { ok: true, id }
    },
    [objetivoId, listas, fila]
  )

  const apagar = useCallback(
    async (listaId: string): Promise<boolean> => {
      const lista = listas?.find((l) => l.id === listaId)
      const { error } = await supabase.from('listas_de_exercicios').delete().eq('id', listaId)
      if (error) return false
      const ids = lista?.exercicios.map((e) => e.id) ?? []
      fila.descartarTentativas(ids)
      const sairam = new Set(ids)
      setListas((ls) => (ls ?? []).filter((l) => l.id !== listaId))
      setTentativas((ts) => ts.filter((t) => !sairam.has(t.exercicioId)))
      return true
    },
    [listas, fila]
  )

  const tentar = useCallback(
    (e: Exercicio, digitada: string, segundos: number): boolean => {
      const certa = conferir(digitada, e)
      const t: Tentativa = {
        id: novoId(),
        exercicioId: e.id,
        digitada: digitada.trim().slice(0, 200),
        certa,
        quando: new Date().toISOString()
      }
      setTentativas((ts) => [...ts, t])
      enfileirar({
        tipo: 'tentativa',
        id: t.id,
        exercicio_id: t.exercicioId,
        digitada: t.digitada,
        certa,
        segundos: Math.max(0, Math.min(86400, Math.round(segundos))),
        respondida_em: t.quando
      })
      void marcarDia()
      return certa
    },
    [enfileirar, marcarDia]
  )

  const valor: ValorDosExercicios = {
    ativo,
    listas,
    tentativas,
    erro,
    recarregar: () => setVez((v) => v + 1),
    chegada,
    receber,
    comecarDigitando: () => setChegada({ prontos: [], fora: [], deixados: [], cortada: false }),
    esquecerChegada: () => setChegada(null),
    salvar,
    apagar,
    tentar
  }
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useExercicios(): ValorDosExercicios {
  const v = useContext(Contexto)
  if (!v) throw new Error('useExercicios fora do ExerciciosProvider')
  return v
}
