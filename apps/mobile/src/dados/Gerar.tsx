import AsyncStorage from '@react-native-async-storage/async-storage'
import type { QuestaoDoBanco } from '@estudaai/core/banco'
import {
  paraGuardar,
  type QuestaoParaGuardar,
  type ResultadoDoEnvio
} from '@estudaai/core/bancoCompartilhado'
import {
  conferirChegada,
  lerChegada,
  nivelNoBanco,
  pedidoDaChegada,
  pedidoDasQueFaltam,
  type Conferencia,
  type PedidoParaIa,
  type QuestaoDaIa
} from '@estudaai/core/gerarComIa'
import * as Clipboard from 'expo-clipboard'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from 'react'
import { useEstudo } from './Estudo'
import { useSessao } from './Sessao'
import { supabase } from './supabase'

/** Gerar com a sua IA: os pedidos à espera da resposta, as questões que a
 *  sua IA gerou e o que chegou por último (para a folha "Chegaram"). */

export type MotivoDaDenuncia =
  | 'Gabarito errado'
  | 'Mais de uma certa'
  | 'Enunciado confuso'
  | 'Fora do edital'
  | 'Outro'

export const MOTIVOS: MotivoDaDenuncia[] = [
  'Gabarito errado',
  'Mais de uma certa',
  'Enunciado confuso',
  'Fora do edital',
  'Outro'
]

// o enum do banco; "mais de uma certa" é gabarito errado, com o texto junto
const NO_BANCO: Record<MotivoDaDenuncia, string> = {
  'Gabarito errado': 'gabarito_errado',
  'Mais de uma certa': 'gabarito_errado',
  'Enunciado confuso': 'enunciado_confuso',
  'Fora do edital': 'fora_do_assunto',
  Outro: 'outro'
}

export type Recebido =
  | { estado: 'lendo' }
  | { estado: 'erro'; erro: string }
  | {
      estado: 'pronto'
      pedido: PedidoParaIa
      /** vieram na resposta (as boas e as de fora) */
      vieram: number
      cortada: boolean
      guardadas: QuestaoDoBanco[]
      fora: { n: number; motivo: string }[]
      /** o pedido das que faltaram (já guardado como pendente ao copiar) */
      faltam: PedidoParaIa | null
    }

interface ValorDoGerar {
  /** copia o pedido e guarda à espera da resposta */
  pedir: (p: PedidoParaIa, texto: string) => Promise<boolean>
  receber: (texto: string) => Promise<void>
  /** lê a área de transferência e recebe */
  colar: () => Promise<void>
  recebido: Recebido | null
  fecharRecebido: () => void
  /** foi a sua IA que gerou (só você vê até responder) */
  eMinha: (id: string) => boolean
  denunciar: (q: QuestaoDoBanco, motivo: MotivoDaDenuncia) => Promise<boolean>
  /** Perfil: as geradas entram em teste no banco? null enquanto carrega */
  compartilha: boolean | null
  mudarCompartilha: (sim: boolean) => Promise<boolean>
}

const Contexto = createContext<ValorDoGerar | null>(null)

const MAX_PENDENTES = 6
const LOTE = 60

const MOTIVO_DO_BANCO: Record<string, string> = {
  invalida: 'não passou na conferência do banco',
  retirada: 'já foi retirada do banco por erro',
  repetida: 'repetida'
}

function daGuardada(id: string, g: QuestaoParaGuardar): QuestaoDoBanco {
  const letras = g.formato === 'certo_errado' ? ['C', 'E'] : ['A', 'B', 'C', 'D', 'E']
  return {
    id,
    materia: g.materia,
    enunciado: g.enunciado,
    alternativas: letras.map((letra) => ({ letra, texto: g.alternativas[letra] ?? '' })),
    gabarito: g.gabarito,
    resolucao: g.resolucao,
    comentarios: g.comentarios ?? undefined,
    enganos: g.enganos ?? undefined,
    conceito: g.conceito ?? undefined,
    topico: g.assunto ?? undefined,
    habilidade: g.habilidade ?? undefined,
    origem: 'ia_do_aluno',
    situacao: 'privada',
    respondidaPor: 0,
    acertosDeTodos: 0
  }
}

export const idDoPedido = (): string =>
  `p${Date.now().toString(36)}${Math.floor(Math.random() * 1296)
    .toString(36)
    .padStart(2, '0')}`

export function GerarProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const { objetivo, sessao } = useSessao()
  const estudo = useEstudo()
  const objetivoId = objetivo?.id
  const usuario = sessao?.user.id
  const [pendentes, setPendentes] = useState<PedidoParaIa[]>([])
  const [minhas, setMinhas] = useState<string[]>([])
  const [recebido, setRecebido] = useState<Recebido | null>(null)
  const [compartilha, setCompartilha] = useState<boolean | null>(null)
  // aberto pelo Compartilhar: a resposta espera os pedidos saírem do aparelho
  const [carregado, setCarregado] = useState(false)
  const [naFila, setNaFila] = useState<string | null>(null)

  const chavePendentes = `pedidos:${objetivoId}`
  const chaveMinhas = `minhas:${objetivoId}`

  useEffect(() => {
    if (!objetivoId) return
    let vale = true
    setCarregado(false)
    void (async () => {
      try {
        const [p, m] = await Promise.all([
          AsyncStorage.getItem(`pedidos:${objetivoId}`),
          AsyncStorage.getItem(`minhas:${objetivoId}`)
        ])
        if (!vale) return
        setPendentes(p ? (JSON.parse(p) as PedidoParaIa[]) : [])
        setMinhas(m ? (JSON.parse(m) as string[]) : [])
      } catch {
        // sem nada guardado
      }
      if (vale) setCarregado(true)
    })()
    return () => {
      vale = false
    }
  }, [objetivoId])

  useEffect(() => {
    if (!usuario) return
    let vale = true
    void supabase
      .from('perfis')
      .select('compartilhar_questoes')
      .eq('user_id', usuario)
      .maybeSingle<{ compartilhar_questoes: boolean }>()
      .then(({ data }) => {
        if (vale) setCompartilha(data?.compartilhar_questoes ?? true)
      })
    return () => {
      vale = false
    }
  }, [usuario])

  const guardarPendentes = useCallback(
    (lista: PedidoParaIa[]) => {
      setPendentes(lista)
      void AsyncStorage.setItem(chavePendentes, JSON.stringify(lista)).catch(() => undefined)
    },
    [chavePendentes]
  )

  const pedir = useCallback(
    async (p: PedidoParaIa, texto: string) => {
      try {
        await Clipboard.setStringAsync(texto)
      } catch {
        return false
      }
      guardarPendentes([p, ...pendentes.filter((x) => x.id !== p.id)].slice(0, MAX_PENDENTES))
      return true
    },
    [pendentes, guardarPendentes]
  )

  const processar = useCallback(
    async (texto: string) => {
      if (!objetivo) return
      setRecebido({ estado: 'lendo' })
      const lido = lerChegada(texto)
      if (!lido.ok) {
        setRecebido({ estado: 'erro', erro: lido.erro })
        return
      }
      const pedido = pedidoDaChegada(lido.chegada, pendentes)
      if (!pedido) {
        setRecebido({
          estado: 'erro',
          erro: 'Não achei o pedido dessas questões. Toque na matéria, em Gerar com a sua IA, e peça de novo.'
        })
        return
      }
      const conf: Conferencia = conferirChegada(lido.chegada, pedido, estudo.banco ?? [])
      const ctx = {
        tipo: objetivo.tipo,
        materia: pedido.materia,
        banca: pedido.banca,
        catalogoId: objetivo.catalogo_id,
        nivel: nivelNoBanco(pedido.nivel)
      }
      const fora = [...conf.fora]
      const prontas: { q: QuestaoDaIa; g: QuestaoParaGuardar }[] = []
      conf.prontas.forEach((q) => {
        const g = paraGuardar(q, ctx)
        if (g) prontas.push({ q, g })
      })
      const guardadas: QuestaoDoBanco[] = []
      const aceitas: QuestaoDaIa[] = []
      for (let i = 0; i < prontas.length; i += LOTE) {
        const parte = prontas.slice(i, i + LOTE)
        const { data, error } = await supabase.rpc('guardar_questoes', {
          lote: parte.map((p) => p.g)
        })
        if (error) {
          setRecebido({
            estado: 'erro',
            erro: /limite/.test(error.message)
              ? 'Você chegou ao limite de questões guardadas hoje. Amanhã dá para guardar mais.'
              : 'Não deu para guardar as questões. Confira a internet e cole de novo.'
          })
          if (guardadas.length) estudo.acrescentar(guardadas)
          return
        }
        for (const r of (data ?? []) as ResultadoDoEnvio[]) {
          const p = parte[r.i]
          if (!p) continue
          if ('id' in r) {
            guardadas.push(daGuardada(r.id, p.g))
            aceitas.push(p.q)
          } else fora.push({ n: 0, motivo: MOTIVO_DO_BANCO[r.erro] ?? 'ficou de fora' })
        }
      }
      estudo.acrescentar(guardadas)
      const novasMinhas = [...new Set([...minhas, ...guardadas.map((q) => q.id)])]
      setMinhas(novasMinhas)
      void AsyncStorage.setItem(chaveMinhas, JSON.stringify(novasMinhas)).catch(() => undefined)

      // o que ainda falta, contando só as que o banco aceitou
      const depois = conferirChegada(
        {
          ...lido.chegada,
          prontas: aceitas.map((questao, k) => ({ n: k + 1, questao })),
          fora: []
        },
        pedido
      )
      const faltam = pedidoDasQueFaltam(pedido, depois, idDoPedido())
      guardarPendentes(pendentes.filter((p) => p.id !== pedido.id))
      setRecebido({
        estado: 'pronto',
        pedido,
        vieram: lido.chegada.prontas.length + lido.chegada.fora.length,
        cortada: lido.chegada.cortada,
        guardadas,
        fora,
        faltam
      })
    },
    [objetivo, pendentes, estudo, minhas, chaveMinhas, guardarPendentes]
  )

  const receber = useCallback(
    async (texto: string) => {
      if (carregado && objetivo) return processar(texto)
      setRecebido({ estado: 'lendo' })
      setNaFila(texto)
    },
    [carregado, objetivo, processar]
  )

  useEffect(() => {
    if (!naFila || !carregado || !objetivo) return
    setNaFila(null)
    void processar(naFila)
  }, [naFila, carregado, objetivo, processar])

  const colar = useCallback(async () => {
    let texto = ''
    try {
      texto = await Clipboard.getStringAsync()
    } catch {
      // sem acesso: cai no aviso abaixo
    }
    if (!texto.trim()) {
      setRecebido({
        estado: 'erro',
        erro: 'A área de transferência está vazia. Na sua IA, copie a resposta inteira e toque em colar de novo.'
      })
      return
    }
    await receber(texto)
  }, [receber])

  const minhasSet = useMemo(() => new Set(minhas), [minhas])
  const eMinha = useCallback((id: string) => minhasSet.has(id), [minhasSet])

  const denunciar = useCallback(
    async (q: QuestaoDoBanco, motivo: MotivoDaDenuncia) => {
      const { error } = await supabase.from('denuncias_de_questao').insert({
        questao_id: q.id,
        motivo: NO_BANCO[motivo],
        texto: motivo === 'Mais de uma certa' ? 'Mais de uma certa' : null
      })
      // já tinha denunciado: vale como feito
      if (error && error.code !== '23505') return false
      if (minhasSet.has(q.id) || q.situacao === 'privada') estudo.retirar(q.id)
      return true
    },
    [estudo, minhasSet]
  )

  const mudarCompartilha = useCallback(
    async (sim: boolean) => {
      if (!usuario) return false
      const antes = compartilha
      setCompartilha(sim)
      const { error } = await supabase
        .from('perfis')
        .update({ compartilhar_questoes: sim })
        .eq('user_id', usuario)
      if (error) {
        setCompartilha(antes)
        return false
      }
      return true
    },
    [usuario, compartilha]
  )

  const valor: ValorDoGerar = {
    pedir,
    receber,
    colar,
    recebido,
    fecharRecebido: () => setRecebido(null),
    eMinha,
    denunciar,
    compartilha,
    mudarCompartilha
  }
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useGerar(): ValorDoGerar {
  const v = useContext(Contexto)
  if (!v) throw new Error('useGerar fora do GerarProvider')
  return v
}
