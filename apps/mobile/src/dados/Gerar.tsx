import AsyncStorage from '@react-native-async-storage/async-storage'
import type { QuestaoDoBanco } from '@estudaai/core/banco'
import {
  COLUNAS_DO_BANCO,
  daLinha,
  paraGuardar,
  type LinhaDoBanco,
  type QuestaoParaGuardar,
  type ResultadoDoEnvio
} from '@estudaai/core/bancoCompartilhado'
import type { PacoteDeEdital } from '@estudaai/core/edital'
import { ehOPedido } from '@estudaai/core/entrega'
import { lerLacunaGuardada, QUESTOES_DA_LACUNA, type LacunaGuardada } from '@estudaai/core/lacuna'
import {
  conferirChegada,
  lerChegada,
  nivelNoBanco,
  pareceChegada,
  pedidoDoTexto,
  pedidoDaChegada,
  pedidoDasQueFaltam,
  type Conferencia,
  type PedidoParaIa,
  type QuestaoDaIa
} from '@estudaai/core/gerarComIa'
import {
  daEtapa,
  editalLivre,
  etapaDaChegada,
  perfilDoEdital,
  semPedirTrilha
} from '@estudaai/core/livre'
import * as Clipboard from 'expo-clipboard'
import { AppState, Platform } from 'react-native'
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
import { esquecerChegada } from './chegadaGuardada'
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
  receber: (texto: string, opcoes?: { arquivoApagado?: boolean }) => Promise<void>
  /** mostra um aviso na folha "Chegaram" (ex.: o arquivo não abriu) */
  avisar: (erro: string) => void
  /** o que chegou veio num arquivo, e a cópia dele já foi apagada */
  arquivoApagado: boolean
  /** lê a área de transferência e recebe */
  colar: () => Promise<void>
  recebido: Recebido | null
  fecharRecebido: () => void
  /** foi a sua IA que gerou (só você vê até responder) */
  eMinha: (id: string) => boolean
  denunciar: (q: QuestaoDoBanco, motivo: MotivoDaDenuncia) => Promise<boolean>
  /** Perfil: as geradas entram em teste no banco? null enquanto carrega */
  compartilha: boolean | null
  /** o treino da lacuna que chegou (a aula e as questões), até treinar */
  lacuna: LacunaGuardada | null
  /** começou o treino da lacuna: some o aviso da aba Questões */
  comecouLacuna: () => void
  mudarCompartilha: (sim: boolean) => Promise<boolean>
}

const Contexto = createContext<ValorDoGerar | null>(null)

const MAX_PENDENTES = 6
const MAX_RESPONDIDOS = 6
/** ao voltar da IA, o app lê a resposta copiada sozinho por este tempo */
const LER_SOZINHO_MS = 30 * 60 * 1000
/** quanto "Conferindo…" espera antes de dizer que não deu */
const ESPERA_MAXIMA_MS = 60_000
const ERRO_DEMOROU =
  'Demorou demais para conferir. Confira a internet e, na sua IA, compartilhe ou copie a resposta de novo.'
const ERRO_INESPERADO =
  'Algo deu errado ao conferir a resposta. Na sua IA, compartilhe ou copie a resposta de novo.'
const LOTE = 60

const MOTIVO_DO_BANCO: Record<string, string> = {
  invalida: 'não passou na conferência do banco',
  retirada: 'já foi retirada do banco por erro',
  repetida: 'repetida'
}

export const idDoPedido = (): string =>
  `p${Date.now().toString(36)}${Math.floor(Math.random() * 1296)
    .toString(36)
    .padStart(2, '0')}`

export function GerarProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const { objetivo, sessao, recarregar } = useSessao()
  const estudo = useEstudo()
  const objetivoId = objetivo?.id
  const usuario = sessao?.user.id
  const [pendentes, setPendentes] = useState<PedidoParaIa[]>([])
  // os últimos já respondidos: se o app reabrir no meio, a mesma resposta
  // volta a ser lida e ainda acha o seu pedido
  const [respondidos, setRespondidos] = useState<PedidoParaIa[]>([])
  const [minhas, setMinhas] = useState<string[]>([])
  const [recebido, setRecebido] = useState<Recebido | null>(null)
  const setRecebidoDeVez = setRecebido
  const [compartilha, setCompartilha] = useState<boolean | null>(null)
  // aberto pelo Compartilhar: a resposta espera os pedidos saírem do aparelho
  const [carregado, setCarregado] = useState(false)
  const [naFila, setNaFila] = useState<string | null>(null)
  const [arquivoApagado, setArquivoApagado] = useState(false)
  const [lacuna, setLacuna] = useState<LacunaGuardada | null>(null)

  const chavePendentes = `pedidos:${objetivoId}`
  const chaveMinhas = `minhas:${objetivoId}`

  useEffect(() => {
    if (!objetivoId) return
    let vale = true
    setCarregado(false)
    setLacuna(null)
    void (async () => {
      try {
        const [p, m, l, r] = await Promise.all([
          AsyncStorage.getItem(`pedidos:${objetivoId}`),
          AsyncStorage.getItem(`minhas:${objetivoId}`),
          AsyncStorage.getItem(`lacuna:${objetivoId}`),
          AsyncStorage.getItem(`respondidos:${objetivoId}`)
        ])
        if (!vale) return
        setPendentes(p ? (JSON.parse(p) as PedidoParaIa[]) : [])
        setRespondidos(r ? (JSON.parse(r) as PedidoParaIa[]) : [])
        setMinhas(m ? (JSON.parse(m) as string[]) : [])
        setLacuna(lerLacunaGuardada(l))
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

  /** tira o pedido dos pendentes, guardando-o antes entre os respondidos */
  const responder = useCallback(
    (pedido: PedidoParaIa) => {
      const r = [pedido, ...respondidos.filter((x) => x.id !== pedido.id)].slice(0, MAX_RESPONDIDOS)
      setRespondidos(r)
      void AsyncStorage.setItem(`respondidos:${objetivoId}`, JSON.stringify(r)).catch(
        () => undefined
      )
      guardarPendentes(pendentes.filter((p) => p.id !== pedido.id))
    },
    [respondidos, objetivoId, guardarPendentes, pendentes]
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

  // cada leitura tem a sua vez: a que passou do tempo (ou foi fechada) não
  // grava mais nada quando a rede enfim responde, para não pisar na nova
  const vezDaLeitura = useRef(0)
  // muda a cada leitura que começa: o relógio dos 60 s recomeça com ela
  const [leituraAtual, setLeituraAtual] = useState(0)
  const encerrarLeitura = useCallback(() => {
    vezDaLeitura.current += 1
  }, [])

  const processar = useCallback(
    async (texto: string) => {
      if (!objetivo) return
      const minhaVez = ++vezDaLeitura.current
      setLeituraAtual(minhaVez)
      const vale = () => vezDaLeitura.current === minhaVez
      const setRecebido = (r: Recebido) => {
        if (vale()) setRecebidoDeVez(r)
      }
      setRecebido({ estado: 'lendo' })
      try {
        const lido = lerChegada(texto)
        if (!lido.ok) {
          setRecebido({ estado: 'erro', erro: lido.erro })
          return
        }
        const idDaChegada = lido.chegada.pedidoId
        const pedido =
          (idDaChegada && [...pendentes, ...respondidos].find((p) => p.id === idDaChegada)) ||
          pedidoDaChegada(lido.chegada, pendentes)
        if (!pedido) {
          setRecebido({
            estado: 'erro',
            erro: 'Não achei o pedido dessas questões. Toque na matéria, em Gerar com a sua IA, e peça de novo.'
          })
          return
        }
        // por conta própria: a trilha (se pediu) vem antes, e cada questão leva o
        // nome da etapa no tópico (é por ele que a trilha anda)
        let trilhaNova: string[] | null = null
        if (pedido.livre?.pedirTrilha) {
          const perfil = perfilDoEdital(objetivo.edital)
          trilhaNova = lido.chegada.trilha ?? null
          if (!perfil || !trilhaNova) {
            setRecebido({
              estado: 'erro',
              erro: 'A resposta veio sem a trilha. No Início, toque em Pedir à sua IA e mande o pedido de novo.'
            })
            return
          }
          const { error } = await supabase
            .from('objetivos')
            .update({
              edital: editalLivre({ ...perfil, nivel: pedido.livre.nivel, trilha: trilhaNova })
            })
            .eq('id', objetivo.id)
          if (!vale()) return
          if (error) {
            setRecebido({
              estado: 'erro',
              erro: 'Não deu para guardar a sua trilha. Confira a internet e cole de novo.'
            })
            return
          }
          void recarregar()
        }
        const etapa = etapaDaChegada(pedido, trilhaNova)
        const chegada = etapa
          ? {
              ...lido.chegada,
              prontas: lido.chegada.prontas.map((p) => ({
                ...p,
                questao: { ...p.questao, topico: etapa }
              }))
            }
          : lido.chegada
        // a mesma resposta lida de novo (o app reabriu depois de guardar): as
        // dela já estão no seu banco e não contam como repetidas; o servidor
        // devolve as que já guardou
        const deNovo = !pendentes.some((p) => p.id === pedido.id)
        const conf: Conferencia = conferirChegada(
          chegada,
          pedido,
          deNovo ? [] : (estudo.banco ?? [])
        )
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
        // o banco devolve o id de cada uma: a nova ou a que já existia igual
        // (de outra pessoa, talvez com outro gabarito)
        const devolvidas: { id: string; q: QuestaoDaIa }[] = []
        for (let i = 0; i < prontas.length; i += LOTE) {
          const parte = prontas.slice(i, i + LOTE)
          const { data, error } = await supabase.rpc('guardar_questoes', {
            lote: parte.map((p) => p.g)
          })
          if (!vale()) return
          if (error) {
            setRecebido({
              estado: 'erro',
              erro: /limite/.test(error.message)
                ? 'Você chegou ao limite de questões guardadas hoje. Amanhã dá para guardar mais.'
                : 'Não deu para guardar as questões. Confira a internet e cole de novo.'
            })
            return
          }
          for (const r of (data ?? []) as ResultadoDoEnvio[]) {
            const p = parte[r.i]
            if (!p) continue
            if ('id' in r) devolvidas.push({ id: r.id, q: p.q })
            else fora.push({ n: 0, motivo: MOTIVO_DO_BANCO[r.erro] ?? 'ficou de fora' })
          }
        }
        // a questão que vale é a do banco (gabarito e resolução de quem guardou
        // primeiro), não a colada: é com ela que a resposta é contada
        const ids = [...new Set(devolvidas.map((d) => d.id))]
        const porId = new Map<string, LinhaDoBanco>()
        if (ids.length) {
          const { data: linhas, error } = await supabase
            .from('questoes')
            .select(COLUNAS_DO_BANCO)
            .in('id', ids)
            .returns<LinhaDoBanco[]>()
          if (!vale()) return
          if (error || !linhas) {
            setRecebido({
              estado: 'erro',
              erro: 'As questões foram guardadas, mas não deu para abrir agora. Confira a internet: elas aparecem quando o app recarregar.'
            })
            return
          }
          for (const l of linhas) porId.set(l.id, l)
        }
        const materias =
          (objetivo.edital as PacoteDeEdital | undefined)?.materias?.map((m) => m.nome) ?? []
        const vistas = new Set<string>()
        const guardadas: QuestaoDoBanco[] = []
        const aceitas: QuestaoDaIa[] = []
        for (const d of devolvidas) {
          const l = porId.get(d.id)
          if (!l) {
            fora.push({ n: 0, motivo: 'repetida' })
            continue
          }
          // por conta própria: a igual que já estava no banco volta com a etapa
          // de quem guardou primeiro; não conta para esta etapa e entra nas que
          // faltam (o pedido delas traz outra no lugar)
          if (etapa && !daEtapa(l.assunto, etapa)) {
            fora.push({ n: 0, motivo: 'já estava no banco, em outra etapa' })
            continue
          }
          aceitas.push(d.q)
          if (vistas.has(d.id)) continue
          vistas.add(d.id)
          guardadas.push(daLinha(l, materias))
        }
        estudo.acrescentar(guardadas)
        // sua: a que acabou de nascer privada (a que já existia é de outra pessoa)
        const suas = guardadas.filter((q) => q.situacao === 'privada').map((q) => q.id)
        const novasMinhas = [...new Set([...minhas, ...suas])]
        setMinhas(novasMinhas)
        void AsyncStorage.setItem(chaveMinhas, JSON.stringify(novasMinhas)).catch(() => undefined)

        // treino da lacuna: a aula e as questões (as do banco que já testavam o
        // engano + as que chegaram) ficam guardadas até ele treinar
        if (pedido.lacuna) {
          const nova: LacunaGuardada = {
            pedidoId: pedido.id,
            materia: pedido.materia,
            assunto: pedido.lacuna.assunto,
            engano: pedido.lacuna.engano,
            aula: lido.chegada.aula ?? null,
            questoes: [...new Set([...pedido.lacuna.doBanco, ...guardadas.map((q) => q.id)])].slice(
              0,
              QUESTOES_DA_LACUNA
            ),
            criadaEm: new Date().toISOString()
          }
          if (!nova.aula && !nova.questoes.length) {
            setRecebido({
              estado: 'erro',
              erro: 'A resposta veio sem a aula e sem questões. Copie a resposta inteira da IA e cole de novo.'
            })
            return
          }
          setLacuna(nova)
          void AsyncStorage.setItem(`lacuna:${objetivo.id}`, JSON.stringify(nova)).catch(
            () => undefined
          )
          responder(pedido)
          setRecebido({
            estado: 'pronto',
            pedido,
            vieram: lido.chegada.prontas.length + lido.chegada.fora.length,
            cortada: lido.chegada.cortada,
            guardadas,
            fora,
            faltam: null
          })
          return
        }

        // o que ainda falta, contando só as que o banco aceitou
        const depois = conferirChegada(
          {
            ...chegada,
            prontas: aceitas.map((questao, k) => ({ n: k + 1, questao })),
            fora: []
          },
          pedido
        )
        const resto = pedidoDasQueFaltam(pedido, depois, idDoPedido())
        // as que faltaram já não pedem a trilha (ela chegou)
        const faltam = resto && trilhaNova ? semPedirTrilha(resto, trilhaNova) : resto
        responder(pedido)
        setRecebido({
          estado: 'pronto',
          pedido,
          vieram: lido.chegada.prontas.length + lido.chegada.fora.length,
          cortada: lido.chegada.cortada,
          guardadas,
          fora,
          faltam
        })
      } catch {
        // nunca fica em "Conferindo…" calado: um defeito no meio vira aviso
        setRecebido({ estado: 'erro', erro: ERRO_INESPERADO })
      }
    },
    [
      objetivo,
      pendentes,
      respondidos,
      responder,
      estudo,
      minhas,
      chaveMinhas,
      recarregar,
      setRecebidoDeVez
    ]
  )

  // a leitura terminou (com as questões ou com um aviso): a resposta
  // guardada para o caso de o app reabrir no meio já não precisa ficar
  // Com as questões prontas, fica até a pessoa fechar a folha: se o app
  // reabrir antes, a mesma resposta volta (o banco devolve as que já guardou)
  const terminou =
    recebido?.estado === 'erro' || (recebido?.estado === 'pronto' && !!recebido.pedido.lacuna)
  useEffect(() => {
    if (terminou) void esquecerChegada()
  }, [terminou])

  // rede presa (o pedido não volta nem dá erro) ou a conta sem o que
  // estudar: "Conferindo…" não espera para sempre
  const lendo = recebido?.estado === 'lendo'
  useEffect(() => {
    if (!lendo) return
    // cada leitura ganha os seus 60 s: uma nova no meio recomeça o relógio,
    // e o relógio de uma leitura que já deu lugar a outra não corta a nova
    const daVez = vezDaLeitura.current
    const vez = setTimeout(() => {
      if (vezDaLeitura.current !== daVez) return
      encerrarLeitura()
      setRecebido((r) => (r?.estado === 'lendo' ? { estado: 'erro', erro: ERRO_DEMOROU } : r))
    }, ESPERA_MAXIMA_MS)
    return () => clearTimeout(vez)
  }, [lendo, leituraAtual, encerrarLeitura])

  const receber = useCallback(
    async (texto: string, opcoes?: { arquivoApagado?: boolean }) => {
      setArquivoApagado(!!opcoes?.arquivoApagado)
      if (ehOPedido(texto)) {
        setRecebido({
          estado: 'erro',
          erro: 'Isso é o pedido, não a resposta. Cole o pedido na sua IA e traga o que ela responder.'
        })
        return
      }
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

  // voltou da IA com a resposta copiada: lê sozinho, sem procurar o Colar.
  // Só com pedido à espera e só se o que está copiado é a resposta dele
  // (o "pedido" do JSON), para não ler a área de transferência à toa.
  const lidaAgora = useRef<string | null>(null)
  useEffect(() => {
    // só os pedidos da última meia hora: com um pedido velho esquecido, abrir
    // o app não fica lendo a área de transferência (o Android avisa a cada vez)
    const recentes = pendentes.filter(
      (p) => Date.now() - new Date(p.criadoEm).getTime() < LER_SOZINHO_MS
    )
    if (Platform.OS === 'web' || !recentes.length) return
    const ids = recentes.map((p) => p.id)
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado !== 'active') return
      // o Android só deixa ler com o app em foco: espera a janela voltar
      setTimeout(() => {
        void (async () => {
          const tem = await Clipboard.hasStringAsync().catch(() => false)
          if (!tem) return
          const texto = await Clipboard.getStringAsync().catch(() => '')
          const id = pedidoDoTexto(texto)
          // ainda é o pedido que o app copiou (voltou sem copiar a resposta)
          if (ehOPedido(texto)) return
          if (!id || !ids.includes(id) || lidaAgora.current === id || !pareceChegada(texto)) return
          lidaAgora.current = id
          await receber(texto)
        })()
      }, 400)
    })
    return () => sub.remove()
  }, [pendentes, receber])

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
      // denunciada sai do seu treino, seja de quem for
      estudo.retirar(q.id)
      return true
    },
    [estudo]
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

  const comecouLacuna = useCallback((): void => {
    if (!lacuna || lacuna.iniciada || !objetivo) return
    const l = { ...lacuna, iniciada: true }
    setLacuna(l)
    void AsyncStorage.setItem(`lacuna:${objetivo.id}`, JSON.stringify(l)).catch(() => undefined)
  }, [lacuna, objetivo])

  const valor: ValorDoGerar = {
    pedir,
    receber,
    colar,
    recebido,
    fecharRecebido: () => {
      void esquecerChegada()
      encerrarLeitura()
      setRecebido(null)
      setArquivoApagado(false)
    },
    avisar: (erro: string) => {
      encerrarLeitura()
      setArquivoApagado(false)
      setRecebido({ estado: 'erro', erro })
    },
    arquivoApagado,
    eMinha,
    denunciar,
    compartilha,
    mudarCompartilha,
    lacuna,
    comecouLacuna
  }
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useGerar(): ValorDoGerar {
  const v = useContext(Contexto)
  if (!v) throw new Error('useGerar fora do GerarProvider')
  return v
}
