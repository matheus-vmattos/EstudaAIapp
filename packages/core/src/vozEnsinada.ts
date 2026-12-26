/** Ensinar a minha voz: a pessoa diz cada letra algumas vezes e o app aprende
 *  o que o celular DELA escreve ("lebre" quando ela diz "letra B"). Não é o
 *  som que se aprende, é o texto do reconhecedor.
 *
 *  Guarda as amostras (o texto, nunca o áudio) e tira delas o que vale. Uma
 *  frase que já é um comando nunca troca de sentido; a que serviu para duas
 *  letras vira pergunta ("B ou D?"), não chute. */
import { entenderComando, normalizarFala, type ComandoDeVoz } from './comandoDeVoz'

export const LETRAS_A_ENSINAR = ['A', 'B', 'C', 'D', 'E'] as const
export const COMANDOS_A_ENSINAR = ['repetir', 'proxima', 'voltar', 'pausar', 'continuar'] as const
export type LetraEnsinada = (typeof LETRAS_A_ENSINAR)[number]
export type AlvoDaVoz = LetraEnsinada | (typeof COMANDOS_A_ENSINAR)[number]

/** quantas vezes dizer cada um */
export const VEZES_DA_LETRA = 3
export const VEZES_DO_COMANDO = 2

/** o que o celular escreveu em cada vez (as transcrições, a melhor primeiro) */
export type AmostrasDaVoz = Partial<Record<AlvoDaVoz, string[][]>>

export interface VozEnsinada {
  /** a frase que o celular escreve → o que a pessoa disse */
  sons: Record<string, AlvoDaVoz>
  /** a frase que serviu para duas letras → pergunta */
  duvidas: Record<string, [string, string]>
}

const ehLetra = (a: AlvoDaVoz): a is LetraEnsinada =>
  (LETRAS_A_ENSINAR as readonly string[]).includes(a)

/** como mostrar: "letra B", "próxima" */
export const nomeDoAlvo = (a: AlvoDaVoz): string =>
  ehLetra(a) ? `letra ${a}` : a === 'proxima' ? 'próxima' : a

const CTX = { letras: LETRAS_A_ENSINAR }
/** um som maior que isto é conversa, não uma letra */
const MAX_PALAVRAS_DO_SOM = 3
// comuns demais numa conversa, ou o começo de outra fala ("letra" vem antes
// de "letra B"): nunca viram letra nem comando
const NAO_ENSINA = new Set(
  (
    'sim nao oi ola ok ta e o a os as um uma que eu voce tudo isso bom ai aqui ' +
    'letra alternativa opcao resposta questao'
  ).split(' ')
)
const NAO_ENSINA_FRASE = new Set(['tudo bem', 'bom dia', 'boa tarde', 'boa noite', 'a letra'])

const ensinavel = (f: string): boolean =>
  !!f &&
  f.split(' ').length <= MAX_PALAVRAS_DO_SOM &&
  !NAO_ENSINA.has(f) &&
  !NAO_ENSINA_FRASE.has(f) &&
  !/^nao\b/.test(f)

const bate = (c: ComandoDeVoz | null, a: AlvoDaVoz): boolean =>
  !!c && (ehLetra(a) ? c.tipo === 'letra' && c.letra === a : c.tipo === a)

export type ResultadoDaAmostra =
  /** o app já entendia */
  | 'certo'
  /** o app não entendia: aprendeu */
  | 'aprendeu'
  /** saiu igual a outra letra: vai perguntar */
  | 'duvida'
  /** não dá para usar (conversa, barulho, outro comando): diga de novo */
  | 'nao'

/** O que fazer com o que o celular escreveu quando a pessoa disse `alvo`. */
export function avaliarAmostra(alvo: AlvoDaVoz, frases: readonly string[]): ResultadoDaAmostra {
  const melhor = normalizarFala(frases[0] ?? '')
  if (!melhor) return 'nao'
  const so = entenderComando([melhor], CTX)
  if (bate(so, alvo))
    return entenderComando(frases, CTX)?.tipo === 'duvida' && ehLetra(alvo) ? 'duvida' : 'certo'
  if (so?.tipo === 'letra') return ehLetra(alvo) ? 'duvida' : 'nao'
  // "letra p" sozinha já pergunta "B ou D?": ensinada, é uma das duas
  if (so?.tipo === 'duvida') return so.letras.includes(alvo) ? 'aprendeu' : 'nao'
  if (so) return 'nao'
  if (ensinavel(melhor)) return 'aprendeu'
  return bate(entenderComando(frases, CTX), alvo) ? 'certo' : 'nao'
}

/** com que letra esta vez se confundiu (para mostrar na hora) */
export function confundiuCom(alvo: AlvoDaVoz, frases: readonly string[]): string | null {
  const c = entenderComando(frases, CTX)
  if (c?.tipo === 'letra') return c.letra === alvo ? null : c.letra
  return c?.tipo === 'duvida' ? (c.letras.find((l) => l !== alvo) ?? null) : null
}

/** Três "letra B" seguidas chegam numa frase só: separa em vezes. */
export function vezesNaFala(frases: readonly string[]): { frases: string[]; vezes: number } {
  const limpas = frases.map(normalizarFala).filter(Boolean)
  const m = /^(.+?)(?: \1)+$/.exec(limpas[0] ?? '')
  if (!m) return { frases: limpas, vezes: 1 }
  return { frases: [m[1]], vezes: Math.round((limpas[0].length + 1) / (m[1].length + 1)) }
}

/** O que as amostras ensinam. */
export function aprender(amostras: AmostrasDaVoz): VozEnsinada {
  const sons: VozEnsinada['sons'] = {}
  const duvidas: VozEnsinada['duvidas'] = {}
  const donos = new Map<string, Set<AlvoDaVoz>>()
  for (const [a, vezes] of Object.entries(amostras) as [AlvoDaVoz, string[][]][])
    for (const frases of vezes) {
      const f = normalizarFala(frases[0] ?? '')
      const r = avaliarAmostra(a, frases)
      if (r !== 'aprendeu' && r !== 'duvida') continue
      const quem = donos.get(f) ?? new Set<AlvoDaVoz>()
      // "letra b" dita como D: a B continua dona dela também
      const c = entenderComando([f], CTX)
      if (c?.tipo === 'letra') quem.add(c.letra as LetraEnsinada)
      quem.add(a)
      donos.set(f, quem)
    }
  for (const [f, quem] of donos) {
    const lista = [...quem]
    if (lista.length === 1) {
      // a dúvida veio só das outras transcrições: o app já pergunta
      if (!entenderComando([f], CTX) || entenderComando([f], CTX)?.tipo === 'duvida')
        sons[f] = lista[0]
    } else if (lista.length === 2 && lista.every(ehLetra)) {
      const [x, y] = [...lista].sort()
      duvidas[f] = [x, y]
    }
    // três letras, ou letra e comando: não dá para saber; fica sem aprender
  }
  return { sons, duvidas }
}

export interface ResumoDoAlvo {
  alvo: AlvoDaVoz
  total: number
  /** o app já entendia */
  certas: number
  /** as frases que passaram a valer */
  aprendidas: string[]
  /** vezes que saíram iguais a outra letra, e qual */
  confusas: number
  comQuem: string[]
}

/** O que mostrar no fim: como cada letra ficou depois de aprender. */
export function resumoDaVoz(amostras: AmostrasDaVoz): ResumoDoAlvo[] {
  const ensinada = aprender(amostras)
  const ordem: readonly AlvoDaVoz[] = [...LETRAS_A_ENSINAR, ...COMANDOS_A_ENSINAR]
  return ordem.flatMap((alvo) => {
    const vezes = amostras[alvo]
    if (!vezes?.length) return []
    const r: ResumoDoAlvo = {
      alvo,
      total: vezes.length,
      certas: 0,
      aprendidas: [],
      confusas: 0,
      comQuem: []
    }
    for (const frases of vezes) {
      const c = entenderComando(frases, { ...CTX, ensinada })
      const f = normalizarFala(frases[0])
      if (bate(c, alvo)) {
        if (ensinada.sons[f] === alvo) r.aprendidas.push(f)
        else r.certas++
      } else if (c?.tipo === 'duvida') {
        r.confusas++
        for (const l of c.letras) if (l !== alvo && !r.comQuem.includes(l)) r.comQuem.push(l)
      }
    }
    return [r]
  })
}

/** Lê o que está guardado no aparelho; qualquer coisa estranha é ignorada. */
export function lerAmostras(texto: string | null): AmostrasDaVoz {
  if (!texto) return {}
  let v: unknown
  try {
    v = JSON.parse(texto)
  } catch {
    return {}
  }
  if (!v || typeof v !== 'object') return {}
  const r: AmostrasDaVoz = {}
  for (const a of [...LETRAS_A_ENSINAR, ...COMANDOS_A_ENSINAR]) {
    const lista = (v as Record<string, unknown>)[a]
    if (!Array.isArray(lista)) continue
    const boas = lista.filter(
      (x): x is string[] => Array.isArray(x) && !!x.length && x.every((s) => typeof s === 'string')
    )
    if (boas.length) r[a] = boas
  }
  return r
}
