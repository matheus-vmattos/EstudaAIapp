import AsyncStorage from '@react-native-async-storage/async-storage'
import { lerEmLotes } from '@estudaai/core/lotes'
import {
  guardarEstudo,
  juntarDias,
  juntarRespostas,
  lerEstudo,
  LIMITE_DA_COPIA,
  type RespostaComId
} from '@estudaai/core/copiaLocal'
import { diasNaFila, respostasNaFila, type RespostaNaFila } from '@estudaai/core/fila'
import { carregarBanco, juntarBanco, type QuestaoDoBanco } from '@estudaai/core/banco'
import {
  COLUNAS_DO_BANCO,
  daLinha,
  filtroDasMaterias,
  formatoDaBanca,
  type LinhaDoBanco
} from '@estudaai/core/bancoCompartilhado'
import { CATALOGO } from '@estudaai/core/catalogo'
import {
  donoDaSessao,
  guardarSessao,
  lerSessao,
  type AndamentoDaSessao,
  type SessaoParaContinuar
} from '@estudaai/core/continuar'
import type { PacoteDeEdital } from '@estudaai/core/edital'
import type { Questao } from '@estudaai/core/tipos'
import { diaLocal, type Passo } from '@estudaai/core/proximoPasso'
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
import { novoId } from './Anotacoes'
import { useFila } from './Fila'
import { useSessao } from './Sessao'
import { embaralharSessao, letraOriginal } from '@estudaai/core/embaralhar'
import { buscarJson } from './conteudo'
import { supabase } from './supabase'

/** O estudo do objetivo ativo: o banco de questões (o curado do catálogo
 *  mais as públicas do banco compartilhado), as respostas, os dias
 *  estudados e a sessão aberta agora. */

export interface SessaoDeEstudo {
  /** as do seu banco: dá para sair e continuar depois */
  id?: string
  /** voltou a um treino que ficou no meio: onde estava */
  andamento?: AndamentoDaSessao
  titulo: string
  questoes: QuestaoDoBanco[]
  /** abre já lendo em voz alta */
  ouvir: boolean
  /** simulado: sem gabarito até entregar; minutos de prova (null: sem limite) */
  prova?: { minutos: number | null }
  /** atividade da turma: como o simulado, mas quem corrige é o servidor na
   *  entrega (as questões chegam sem gabarito) e nada vai para as suas
   *  respostas */
  atividade?: { id: string; turmaId: string }
  /** Treino da turma (questões que os alunos criaram): estuda como sempre,
   *  mas nada vai para as suas respostas (não são do seu banco) */
  treino?: true
  /** o professor vendo a atividade como o aluno vai ver: sem gabarito até
   *  entregar e nada gravado (só existe com `treino`) */
  previa?: true
}

/** A sessão que acabou, para a tela de Resultado */
export interface FimDaSessao {
  titulo: string
  questoes: QuestaoDoBanco[]
  /** a letra de cada questão que valeu (conferida ou entregue); null: em branco */
  marcadas: (string | null)[]
  segundos: number
  /** simulado: em branco conta como erro */
  brancoConta?: boolean
  /** acabou com o fone ligado: o Resultado é lido em voz alta */
  ouvir?: boolean
  /** acabou porque a pessoa disse "terminar" */
  porVoz?: boolean
  /** foi uma atividade da turma (o id): as questões não estão no seu banco,
   *  a correção completa fica na tela da atividade */
  atividade?: string
  /** foi o Treino da turma: refazer abre a própria questão, não o banco */
  treino?: true
}

interface ValorDoEstudo {
  /** null enquanto carrega; [] se o objetivo não tem banco */
  banco: QuestaoDoBanco[] | null
  temBanco: boolean
  erroDoBanco: string | null
  respostas: RespostaComId[] | null
  dias: string[]
  dispensadas: string[]
  recarregar: () => void
  responder: (q: QuestaoDoBanco, marcada: string, segundos: number) => Promise<void>
  dispensar: (causaId: string) => Promise<void>
  /** as que a sua IA acabou de gerar, já guardadas no banco */
  acrescentar: (qs: QuestaoDoBanco[]) => void
  /** tirar do seu treino (denunciada) */
  retirar: (id: string) => void
  /** conta hoje na sequência (estudou cartões, por exemplo) */
  marcarDia: () => Promise<void>
  sessao: SessaoDeEstudo | null
  /** o treino que ficou no meio (vale por 2 dias) */
  parada: SessaoParaContinuar | null
  continuar: (ouvir: boolean) => void
  /** guarda no aparelho onde a sessão está (a cada resposta) */
  guardarAndamento: (a: AndamentoDaSessao) => void
  /** saiu da questão: o Início mostra o que ficou guardado */
  mostrarParada: () => void
  /** terminou (`id` da sessão) ou deixou para lá (sem id): não há o que continuar */
  esquecerParada: (id?: string) => void
  abrir: (passo: Passo, ouvir: boolean, prova?: { minutos: number | null }) => void
  /** abre a atividade da turma na mesma tela do estudo (na ordem do professor) */
  abrirAtividade: (a: { id: string; turmaId: string; nome: string; questoes: Questao[] }) => void
  /** o Treino da turma: `chave` deixa o id de cada questão estável.
   *  `previa`: o professor vê a atividade como o aluno (correção na entrega);
   *  `embaralhar`: ordem e alternativas novas (refazer as que errou) */
  abrirTreino: (a: {
    chave: string
    titulo: string
    questoes: Questao[]
    previa?: boolean
    embaralhar?: boolean
  }) => void
  /** a última sessão que terminou (só na memória) */
  fim: FimDaSessao | null
  terminar: (f: FimDaSessao) => void
}

const Contexto = createContext<ValorDoEstudo | null>(null)

interface LinhaDeResposta {
  id: string
  questao_id: string
  materia: string
  topico: string | null
  certa: boolean
  respondida_em: string
}

const paraResposta = (l: LinhaDeResposta | RespostaNaFila): RespostaComId => ({
  id: l.id,
  questaoId: l.questao_id,
  materia: l.materia,
  topico: l.topico,
  certa: l.certa,
  quando: l.respondida_em
})

export function EstudoProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const { objetivo } = useSessao()
  const fila = useFila()
  const { enfileirar, pronta: filaPronta } = fila
  const filaAtual = useRef(fila.atual)
  filaAtual.current = fila.atual
  const fonte = CATALOGO.find((c) => c.id === objetivo?.catalogo_id)?.banco
  const [curado, setCurado] = useState<QuestaoDoBanco[] | null>(null)
  const [compartilhado, setCompartilhado] = useState<QuestaoDoBanco[]>([])
  const [erroDoBanco, setErroDoBanco] = useState<string | null>(null)
  const [respostas, setRespostas] = useState<RespostaComId[] | null>(null)
  /** já leu (da cópia ou da nuvem): pode guardar a cópia */
  const [carregado, setCarregado] = useState(false)
  /** dias que a nuvem já tem ou que já foram para a fila: não manda de novo
   *  a cada resposta (era um pedido a mais por questão) */
  const diasMandados = useRef(new Set<string>())
  const [dias, setDias] = useState<string[]>([])
  const [dispensadas, setDispensadas] = useState<string[]>([])
  const [sessao, setSessao] = useState<SessaoDeEstudo | null>(null)
  const [fim, setFim] = useState<FimDaSessao | null>(null)
  const [vez, setVez] = useState(0)
  const objetivoId = objetivo?.id

  // o treino que ficou no meio. A cada resposta vai só para o aparelho; o
  // estado (que redesenha o app) muda quando a pessoa sai da questão
  const chaveDaParada = objetivoId ? `continuar:${objetivoId}` : null
  const textoDaParada = useRef<string | null>(null)
  const [guardada, setGuardada] = useState<string | null>(null)
  useEffect(() => {
    textoDaParada.current = null
    setGuardada(null)
    if (!chaveDaParada) return
    let vale = true
    void AsyncStorage.getItem(chaveDaParada)
      .then((v) => {
        // já começou outra enquanto lia: fica a nova
        if (!vale || !v || textoDaParada.current) return
        if (!donoDaSessao(v)) return AsyncStorage.removeItem(chaveDaParada)
        textoDaParada.current = v
        setGuardada(v)
      })
      .catch(() => undefined)
    return () => {
      vale = false
    }
  }, [chaveDaParada])

  // o banco: primeiro o guardado no aparelho (abre na hora), depois o novo
  useEffect(() => {
    let vale = true
    setErroDoBanco(null)
    if (!fonte) {
      setCurado([])
      return
    }
    const chave = `banco:${fonte}`
    void (async () => {
      try {
        const guardado = await AsyncStorage.getItem(chave)
        if (guardado && vale) setCurado(JSON.parse(guardado) as QuestaoDoBanco[])
      } catch {
        // sem cópia no aparelho: espera a da internet
      }
      try {
        const novo = await carregarBanco(fonte, buscarJson)
        if (!vale) return
        setCurado(novo)
        void AsyncStorage.setItem(chave, JSON.stringify(novo)).catch(() => undefined)
      } catch {
        if (vale) setErroDoBanco('Não deu para baixar as questões. Confira a internet.')
      }
    })()
    return () => {
      vale = false
    }
  }, [fonte, vez])

  // o banco compartilhado: as questões das matérias do edital (pelo nome ou
  // pela área geral), do mesmo tipo de objetivo ou de base, no formato da
  // prova. Vêm as públicas, as em teste (é respondendo que elas viram
  // públicas) e as suas privadas (o banco só mostra a privada ao autor).
  // Falhou? Fica a cópia do aparelho.
  const tipo = objetivo?.tipo
  const banca = objetivo?.banca
  const nomes = (objetivo?.edital as PacoteDeEdital | undefined)?.materias?.map((m) => m.nome)
  const nomesDoEdital = (nomes ?? []).join('|')
  useEffect(() => {
    let vale = true
    const materias = nomesDoEdital ? nomesDoEdital.split('|') : []
    if (!objetivoId || !tipo || !materias.length) {
      setCompartilhado([])
      return
    }
    const chave = `compartilhado:${objetivoId}`
    void (async () => {
      try {
        const guardado = await AsyncStorage.getItem(chave)
        if (guardado && vale) setCompartilhado(JSON.parse(guardado) as QuestaoDoBanco[])
      } catch {
        // sem cópia no aparelho
      }
      const [{ data, error }, denunciadas] = await Promise.all([
        lerEmLotes(
          (de, ate) =>
            supabase
              .from('questoes')
              .select(COLUNAS_DO_BANCO)
              // do mesmo tipo de objetivo, ou de base (serve a qualquer um)
              .or(`tipo.eq.${tipo},tipo.is.null`)
              .eq('formato', formatoDaBanca(banca))
              .or(filtroDasMaterias(materias))
              .in('situacao', ['privada', 'em_teste', 'publica'])
              .order('id')
              .range(de, ate)
              .returns<LinhaDoBanco[]>(),
          { maximo: 5000 }
        ),
        // a que você denunciou sai do seu treino
        lerEmLotes((de, ate) =>
          supabase
            .from('denuncias_de_questao')
            .select('questao_id')
            .order('questao_id')
            .range(de, ate)
            .returns<{ questao_id: string }[]>()
        )
      ])
      if (!vale || error || !data) return
      const fora = new Set(
        ((denunciadas.data ?? []) as { questao_id: string }[]).map((d) => d.questao_id)
      )
      const novo = data.filter((l) => !fora.has(l.id)).map((l) => daLinha(l, materias))
      setCompartilhado(novo)
      void AsyncStorage.setItem(chave, JSON.stringify(novo)).catch(() => undefined)
    })()
    return () => {
      vale = false
    }
  }, [objetivoId, tipo, banca, nomesDoEdital, vez])

  // a curada vem primeiro: a mesma questão nos dois fica só a curada
  const banco = useMemo(
    () => (curado === null ? null : juntarBanco([curado, compartilhado])),
    [curado, compartilhado]
  )

  const parada = useMemo(
    () => (guardada && banco ? lerSessao(guardada, banco) : null),
    [guardada, banco]
  )

  // respostas, dias e causas dispensadas: primeiro a cópia do aparelho (abre
  // na hora e sem internet), depois a nuvem. O que ainda está na fila entra
  // junto, para não sumir da tela enquanto não sobe.
  useEffect(() => {
    if (!objetivoId || !filaPronta) return
    let vale = true
    const chave = `estudo:${objetivoId}`
    setRespostas(null)
    setCarregado(false)
    // dias são da conta: trocou de objetivo (ou de conta), confere de novo
    diasMandados.current = new Set()
    void (async () => {
      const naFila = (): { r: RespostaComId[]; d: string[] } => {
        const f = filaAtual.current()
        return { r: respostasNaFila(f, objetivoId).map(paraResposta), d: diasNaFila(f) }
      }
      let copia = null
      try {
        copia = lerEstudo(await AsyncStorage.getItem(chave))
      } catch {
        // sem cópia
      }
      if (!vale) return
      if (copia) {
        const f = naFila()
        setRespostas(juntarRespostas(copia.respostas, f.r))
        setDias(juntarDias(copia.dias, f.d))
        setDispensadas(copia.dispensadas)
        setCarregado(true)
      }
      // o que está na fila agora: se subir enquanto a leitura vai, não some
      const antes = naFila()
      const [r, d, o] = await Promise.all([
        // todas: passou de 1.000, o servidor corta calado (lerEmLotes)
        lerEmLotes((de, ate) =>
          supabase
            .from('respostas')
            .select('id, questao_id, materia, topico, certa, respondida_em')
            .eq('objetivo_id', objetivoId)
            .order('respondida_em', { ascending: true })
            .order('id')
            .range(de, ate)
            .returns<LinhaDeResposta[]>()
        ),
        supabase.from('dias_de_estudo').select('dia').order('dia', { ascending: false }).limit(400),
        supabase.from('objetivos').select('causas_dispensadas').eq('id', objetivoId).maybeSingle()
      ])
      if (!vale) return
      const depois = naFila()
      // respostas e dias só crescem: junta com o que já está na tela, para não
      // perder o que foi feito (e já subiu) enquanto a leitura ia
      if (r.data || !copia) {
        const daNuvem = r.data ? r.data.map(paraResposta) : []
        setRespostas((atual) => juntarRespostas(daNuvem, antes.r, depois.r, atual ?? []))
      }
      if (d.data) for (const x of d.data as { dia: string }[]) diasMandados.current.add(x.dia)
      if (d.data || !copia) {
        const daNuvem = d.data ? (d.data as { dia: string }[]).map((x) => x.dia) : []
        setDias((atual) => juntarDias(daNuvem, antes.d, depois.d, atual))
      }
      if (o.data) setDispensadas((o.data.causas_dispensadas as string[] | undefined) ?? [])
      setCarregado(true)
    })()
    return () => {
      vale = false
    }
  }, [objetivoId, filaPronta, vez])

  // a cópia acompanha a tela (um pouco depois de mudar, para não gravar a
  // cada toque)
  useEffect(() => {
    if (!objetivoId || !carregado || !respostas) return
    const t = setTimeout(() => {
      const texto = guardarEstudo({ respostas, dias, dispensadas })
      const chave = `estudo:${objetivoId}`
      void (
        texto.length <= LIMITE_DA_COPIA
          ? AsyncStorage.setItem(chave, texto)
          : AsyncStorage.removeItem(chave)
      ).catch(() => undefined)
    }, 2000)
    return () => clearTimeout(t)
  }, [objetivoId, carregado, respostas, dias, dispensadas])

  // a fila guarda no aparelho e sobe sozinha (já, ou quando a internet voltar)
  const marcarDia = useCallback(async () => {
    const hoje = diaLocal(new Date())
    setDias((ds) => (ds.includes(hoje) ? ds : [hoje, ...ds]))
    if (diasMandados.current.has(hoje)) return
    diasMandados.current.add(hoje)
    enfileirar({ tipo: 'dia', dia: hoje })
  }, [enfileirar])

  const responder = useCallback(
    async (q: QuestaoDoBanco, marcada: string, segundos: number) => {
      if (!objetivoId) return
      const agora = new Date()
      const hoje = diaLocal(agora)
      const certa = marcada === q.gabarito
      // o id nasce aqui: reenviar a mesma resposta não duplica
      const id = novoId()
      // na tela, já; na nuvem, pela fila
      setRespostas((rs) => [
        ...(rs ?? []),
        {
          id,
          questaoId: q.id,
          materia: q.materia,
          topico: q.topico ?? null,
          certa,
          quando: agora.toISOString()
        }
      ])
      setDias((ds) => (ds.includes(hoje) ? ds : [hoje, ...ds]))
      const dia = !diasMandados.current.has(hoje)
      diasMandados.current.add(hoje)
      enfileirar(
        {
          tipo: 'resposta',
          id,
          objetivo_id: objetivoId,
          questao_id: q.id,
          materia: q.materia,
          topico: q.topico ?? null,
          // a letra original: as estatísticas e o padrão de erro não mudam
          // com a ordem embaralhada da tela
          marcada: letraOriginal(q, marcada),
          certa,
          segundos: Math.max(0, Math.min(86400, Math.round(segundos))),
          respondida_em: agora.toISOString()
        },
        ...(dia ? [{ tipo: 'dia' as const, dia: hoje }] : [])
      )
    },
    [objetivoId, enfileirar]
  )

  const dispensar = useCallback(
    async (causaId: string) => {
      if (!objetivoId) return
      const novas = [...new Set([...dispensadas, causaId])]
      setDispensadas(novas)
      await supabase.from('objetivos').update({ causas_dispensadas: novas }).eq('id', objetivoId)
    },
    [objetivoId, dispensadas]
  )

  const acrescentar = useCallback(
    (qs: QuestaoDoBanco[]) => {
      if (!qs.length) return
      setCompartilhado((atual) => {
        const ids = new Set(atual.map((q) => q.id))
        const novo = [...atual, ...qs.filter((q) => !ids.has(q.id))]
        if (objetivoId)
          void AsyncStorage.setItem(`compartilhado:${objetivoId}`, JSON.stringify(novo)).catch(
            () => undefined
          )
        return novo
      })
    },
    [objetivoId]
  )

  const retirar = useCallback(
    (id: string) => {
      setCompartilhado((atual) => {
        const novo = atual.filter((q) => q.id !== id)
        if (objetivoId)
          void AsyncStorage.setItem(`compartilhado:${objetivoId}`, JSON.stringify(novo)).catch(
            () => undefined
          )
        return novo
      })
    },
    [objetivoId]
  )

  const abrir = useCallback(
    (passo: Passo, ouvir: boolean, prova?: { minutos: number | null }) => {
      const porId = new Map((banco ?? []).map((q) => [q.id, q]))
      // cada sessão numa ordem nova (simulado: dentro de cada matéria) e,
      // quando é seguro, com as alternativas embaralhadas
      const questoes = embaralharSessao(
        passo.questoes.flatMap((id) => porId.get(id) ?? []),
        { emBlocos: !!prova }
      )
      setSessao({ id: novoId(), titulo: passo.titulo, questoes, ouvir, prova })
    },
    [banco]
  )

  const continuar = useCallback(
    (ouvir: boolean) => {
      if (!parada) return
      const { id, titulo, questoes, prova, ...andamento } = parada
      setSessao({ id, titulo, questoes, ouvir, prova, andamento })
    },
    [parada]
  )

  const esquecerParada = useCallback(
    (id?: string) => {
      if (id && donoDaSessao(textoDaParada.current)?.id !== id) return
      textoDaParada.current = null
      setGuardada(null)
      if (chaveDaParada) void AsyncStorage.removeItem(chaveDaParada).catch(() => undefined)
    },
    [chaveDaParada]
  )

  const guardarAndamento = useCallback(
    (a: AndamentoDaSessao) => {
      if (!chaveDaParada || !sessao?.id) return
      const dona = donoDaSessao(textoDaParada.current)
      // um treino curto não apaga o simulado que ficou no meio
      if (dona?.prova && !sessao.prova && dona.id !== sessao.id) return
      const texto = guardarSessao({ ...sessao, id: sessao.id, ...a })
      if (texto) {
        textoDaParada.current = texto
        void AsyncStorage.setItem(chaveDaParada, texto).catch(() => undefined)
      } else esquecerParada(sessao.id)
    },
    [chaveDaParada, sessao, esquecerParada]
  )

  const mostrarParada = useCallback(() => setGuardada(textoDaParada.current), [])

  const abrirAtividade = useCallback(
    (a: { id: string; turmaId: string; nome: string; questoes: Questao[] }) => {
      setSessao({
        titulo: a.nome,
        questoes: a.questoes.map((q, n) => ({
          ...q,
          id: `atividade-${a.id}#${n}`,
          materia: a.nome,
          // antes de entregar, só enunciado e alternativas
          gabarito: q.gabarito ?? '',
          resolucao: q.resolucao ?? ''
        })),
        ouvir: false,
        prova: { minutos: null },
        atividade: { id: a.id, turmaId: a.turmaId }
      })
    },
    []
  )

  const abrirTreino = useCallback(
    (a: {
      chave: string
      titulo: string
      questoes: Questao[]
      previa?: boolean
      embaralhar?: boolean
    }) => {
      const questoes: QuestaoDoBanco[] = a.questoes.map((q, n) => {
        // refazer uma do treino: a questão já tem o id dela
        const ja = (q as Questao & { id?: string }).id
        return {
          ...q,
          id: ja?.startsWith('treino-') ? ja : `treino-${a.chave}#${n}`,
          materia: q.materia || a.titulo,
          resolucao: q.resolucao ?? ''
        }
      })
      setSessao({
        titulo: a.titulo,
        questoes: a.embaralhar ? embaralharSessao(questoes, { emBlocos: false }) : questoes,
        ouvir: false,
        treino: true,
        // a prévia é como a atividade do aluno: a correção vem na entrega
        ...(a.previa ? { previa: true as const, prova: { minutos: null } } : {})
      })
    },
    []
  )

  const valor: ValorDoEstudo = {
    banco,
    temBanco: !!fonte || compartilhado.length > 0,
    erroDoBanco,
    respostas,
    dias,
    dispensadas,
    recarregar: () => setVez((v) => v + 1),
    responder,
    dispensar,
    acrescentar,
    retirar,
    marcarDia,
    sessao,
    parada,
    continuar,
    guardarAndamento,
    mostrarParada,
    esquecerParada,
    abrir,
    abrirAtividade,
    abrirTreino,
    fim,
    terminar: setFim
  }
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useEstudo(): ValorDoEstudo {
  const v = useContext(Contexto)
  if (!v) throw new Error('useEstudo fora do EstudoProvider')
  return v
}
