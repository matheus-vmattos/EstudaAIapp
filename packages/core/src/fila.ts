/** A fila de envio: o que a pessoa fez no aparelho (respondeu, revisou um
 *  cartão, estudou hoje) fica guardado aqui até a nuvem confirmar. Sem
 *  internet, continua estudando; quando volta, vai tudo junto, um pedido por
 *  tabela. Lógica pura: guardar no aparelho e mandar é com o app.
 *
 *  Reenviar nunca duplica: a resposta leva um id gerado no aparelho e o
 *  banco ignora o mesmo id; a revisão e o dia têm chave única no banco. */

export interface RespostaNaFila {
  tipo: 'resposta'
  id: string
  objetivo_id: string
  questao_id: string
  materia: string
  topico: string | null
  marcada: string
  certa: boolean
  segundos: number
  respondida_em: string
}

export interface RevisaoNaFila {
  tipo: 'revisao'
  objetivo_id: string
  cartao_id: string
  agenda: unknown
  primeira_revisao: string
  atualizado_em: string
}

export interface DiaNaFila {
  tipo: 'dia'
  dia: string
}

/** resposta digitada num exercício do professor */
export interface TentativaNaFila {
  tipo: 'tentativa'
  id: string
  exercicio_id: string
  digitada: string
  certa: boolean
  segundos: number
  respondida_em: string
}

/** resposta a uma questão de um set da turma (vale a última de cada questão) */
export interface RespostaDoSetNaFila {
  tipo: 'do_set'
  set_id: string
  questao_id: string
  /** a letra original (a ordem das alternativas muda a cada treino) */
  letra: string
  /** só para a tela enquanto não sobe: quem corrige é o servidor */
  certa: boolean
  respondida_em: string
}

export type ItemDaFila =
  | RespostaNaFila
  | RevisaoNaFila
  | DiaNaFila
  | TentativaNaFila
  | RespostaDoSetNaFila

const TIPOS: ItemDaFila['tipo'][] = ['resposta', 'revisao', 'dia', 'tentativa', 'do_set']

export interface Pendente {
  item: ItemDaFila
  /** muda a cada versão do item: só sai da fila a versão que foi enviada */
  n: number
  /** vezes que a conta recusou (erro de rede não conta) */
  tentativas: number
  recusado: boolean
}

export interface Fila {
  pendentes: Pendente[]
  /** o próximo `n` */
  proximo: number
}

export const FILA_VAZIA: Fila = { pendentes: [], proximo: 1 }

/** recusou isso tudo: para de tentar sozinho e avisa */
export const TENTATIVAS = 3

export function chaveDoItem(i: ItemDaFila): string {
  switch (i.tipo) {
    case 'resposta':
      return `resposta:${i.id}`
    case 'revisao':
      return `revisao:${i.objetivo_id}:${i.cartao_id}`
    case 'dia':
      return `dia:${i.dia}`
    case 'tentativa':
      return `tentativa:${i.id}`
    case 'do_set':
      return `do_set:${i.set_id}:${i.questao_id}`
  }
}

/** Põe na fila. A mesma revisão (objetivo e cartão) ou o mesmo dia troca o que
 *  já estava: vai só a última versão. */
export function enfileirar(fila: Fila, item: ItemDaFila): Fila {
  const chave = chaveDoItem(item)
  const novo: Pendente = { item, n: fila.proximo, tentativas: 0, recusado: false }
  const i = fila.pendentes.findIndex((p) => chaveDoItem(p.item) === chave)
  const pendentes =
    i < 0 ? [...fila.pendentes, novo] : fila.pendentes.map((p, j) => (j === i ? novo : p))
  return { pendentes, proximo: fila.proximo + 1 }
}

export interface Lote {
  tabela:
    | 'respostas'
    | 'revisoes_de_cartao'
    | 'dias_de_estudo'
    | 'tentativas_de_exercicio'
    | 'respostas_do_set'
  conflito: string
  /** só insere: o que já está lá fica (resposta e dia não mudam) */
  ignorar: boolean
  linhas: Record<string, unknown>[]
  /** chave@n de cada linha, na mesma ordem */
  enviados: string[]
}

const TABELAS = {
  resposta: { tabela: 'respostas', conflito: 'id', ignorar: true },
  revisao: {
    tabela: 'revisoes_de_cartao',
    conflito: 'user_id,objetivo_id,cartao_id',
    ignorar: false
  },
  dia: { tabela: 'dias_de_estudo', conflito: 'user_id,dia', ignorar: true },
  tentativa: { tabela: 'tentativas_de_exercicio', conflito: 'id', ignorar: true },
  do_set: { tabela: 'respostas_do_set', conflito: 'set_id,user_id,questao_id', ignorar: false }
} as const

const marca = (p: Pendente): string => `${chaveDoItem(p.item)}@${p.n}`

const linha = (i: ItemDaFila): Record<string, unknown> => {
  if (i.tipo === 'do_set') {
    const { tipo: _tipo, certa: _certa, ...resto } = i
    return resto
  }
  const { tipo: _tipo, ...resto } = i
  return resto
}

/** Os pedidos a fazer, um por tabela (no máximo `tamanho` linhas cada). As
 *  recusadas ficam de fora até a pessoa pedir de novo. */
export function lotes(fila: Fila, { tamanho = 500 }: { tamanho?: number } = {}): Lote[] {
  const out: Lote[] = []
  for (const tipo of TIPOS) {
    const deste = fila.pendentes.filter((p) => p.item.tipo === tipo && !p.recusado)
    for (let i = 0; i < deste.length; i += tamanho) {
      const parte = deste.slice(i, i + tamanho)
      out.push({
        ...TABELAS[tipo],
        linhas: parte.map((p) => linha(p.item)),
        enviados: parte.map(marca)
      })
    }
  }
  return out
}

/** Um a um: um lote recusado é quebrado para achar qual linha a conta não
 *  aceita, sem segurar as outras. */
export function separar(lote: Lote): Lote[] {
  return lote.linhas.map((l, i) => ({ ...lote, linhas: [l], enviados: [lote.enviados[i]!] }))
}

export type Resultado = 'ok' | 'rede' | 'recusado'

/** Como a nuvem respondeu. `status` 0 é sem conexão (o supabase-js devolve
 *  assim quando o fetch falha). Sessão vencida (401), tempo esgotado, muitos
 *  pedidos e erro do servidor passam: tenta de novo sem contar. O resto de
 *  4xx é a conta recusando aquela linha. */
export function resultado(r: { error: unknown; status: number }): Resultado {
  if (!r.error) return 'ok'
  const s = r.status
  if (s >= 400 && s < 500 && s !== 401 && s !== 408 && s !== 429) return 'recusado'
  return 'rede'
}

/** Anota o que voltou. Ok: sai da fila (só a versão enviada; se mudou
 *  enquanto ia, a nova fica). Rede: fica igual. Recusado: conta a tentativa
 *  e, na terceira, para. */
export function aposEnvio(fila: Fila, enviados: readonly string[], r: Resultado): Fila {
  if (r === 'rede' || !enviados.length) return fila
  const estes = new Set(enviados)
  const pendentes =
    r === 'ok'
      ? fila.pendentes.filter((p) => !estes.has(marca(p)))
      : fila.pendentes.map((p) => {
          if (!estes.has(marca(p))) return p
          const tentativas = p.tentativas + 1
          return { ...p, tentativas, recusado: tentativas >= TENTATIVAS }
        })
  return { ...fila, pendentes }
}

/** A pessoa tocou em TENTAR: as recusadas voltam a ir. */
export function tentarDeNovo(fila: Fila): Fila {
  if (!fila.pendentes.some((p) => p.recusado)) return fila
  return {
    ...fila,
    pendentes: fila.pendentes.map((p) =>
      p.recusado ? { ...p, tentativas: 0, recusado: false } : p
    )
  }
}

export interface Contagem {
  /** respostas às questões, aos exercícios e aos sets da turma */
  respostas: number
  revisoes: number
  /** respostas + revisões: o dia vai junto e não aparece */
  itens: number
  respostasRecusadas: number
  revisoesRecusadas: number
  recusados: number
}

export function contar(fila: Fila): Contagem {
  let respostas = 0
  let revisoes = 0
  let respostasRecusadas = 0
  let revisoesRecusadas = 0
  for (const p of fila.pendentes) {
    if (p.item.tipo === 'resposta' || p.item.tipo === 'tentativa' || p.item.tipo === 'do_set') {
      respostas++
      if (p.recusado) respostasRecusadas++
    } else if (p.item.tipo === 'revisao') {
      revisoes++
      if (p.recusado) revisoesRecusadas++
    }
  }
  return {
    respostas,
    revisoes,
    itens: respostas + revisoes,
    respostasRecusadas,
    revisoesRecusadas,
    recusados: respostasRecusadas + revisoesRecusadas
  }
}

/** Espera antes de tentar de novo sozinho: 5 s, 10 s, 20 s... até 5 min. */
export function espera(falhas: number): number {
  return Math.min(5 * 60_000, 5000 * 2 ** Math.max(0, falhas))
}

/** Lê a fila guardada; qualquer coisa estranha vira fila vazia. */
export function lerFila(texto: string | null): Fila {
  if (!texto) return FILA_VAZIA
  try {
    const f = JSON.parse(texto) as Partial<Fila>
    if (!Array.isArray(f.pendentes)) return FILA_VAZIA
    const pendentes = f.pendentes.filter(
      (p): p is Pendente =>
        !!p &&
        typeof p === 'object' &&
        !!p.item &&
        TIPOS.includes(p.item.tipo) &&
        typeof p.n === 'number'
    )
    const maior = pendentes.reduce((m, p) => Math.max(m, p.n), 0)
    const proximo = typeof f.proximo === 'number' && f.proximo > maior ? f.proximo : maior + 1
    return { pendentes, proximo }
  } catch {
    return FILA_VAZIA
  }
}

/** As da fila que ainda não vieram da nuvem, para juntar ao que carregou. */
export function respostasNaFila(fila: Fila, objetivoId: string): RespostaNaFila[] {
  return fila.pendentes.flatMap((p) =>
    p.item.tipo === 'resposta' && p.item.objetivo_id === objetivoId ? [p.item] : []
  )
}

export function revisoesNaFila(fila: Fila, objetivoId: string): RevisaoNaFila[] {
  return fila.pendentes.flatMap((p) =>
    p.item.tipo === 'revisao' && p.item.objetivo_id === objetivoId ? [p.item] : []
  )
}

export function diasNaFila(fila: Fila): string[] {
  return fila.pendentes.flatMap((p) => (p.item.tipo === 'dia' ? [p.item.dia] : []))
}

export function tentativasNaFila(fila: Fila): TentativaNaFila[] {
  return fila.pendentes.flatMap((p) => (p.item.tipo === 'tentativa' ? [p.item] : []))
}

/** Tira da fila as tentativas destes exercícios (a lista foi apagada: a nuvem
 *  recusaria, e o aviso de "não enviou" ficaria para sempre). */
export function semTentativasDe(fila: Fila, exercicios: readonly string[]): Fila {
  const fora = new Set(exercicios)
  const pendentes = fila.pendentes.filter(
    (p) => !(p.item.tipo === 'tentativa' && fora.has(p.item.exercicio_id))
  )
  return pendentes.length === fila.pendentes.length ? fila : { ...fila, pendentes }
}
