import type { QuestaoDoBanco } from './banco'
import { embaralhar } from './questoes'

/** Cada sessão vem numa ordem nova: as questões e, quando é seguro, as
 *  alternativas. A resposta que vai para a nuvem leva a letra ORIGINAL
 *  (`letraOriginal`), para as estatísticas e o padrão de erro não mudarem.
 *
 *  Alternativas ficam como estão quando:
 *  - uma cita outra ("A e B estão corretas", "todas as anteriores");
 *  - são números (a FCC sempre põe em ordem crescente);
 *  - a resolução, o conceito ou um comentário cita uma letra ("letra C",
 *    "(B)", uma D solta): o texto não é reescrito, então a ordem fica.
 *  Os comentários por letra e os enganos trocam de chave junto. */

export interface QuestaoEmbaralhada extends QuestaoDoBanco {
  /** letra na tela → letra original; ausente se as alternativas não mudaram */
  letrasOriginais?: Record<string, string>
}

const LETRAS = 'ABCDEFGHIJ'

/** alternativa que depende das outras ou da posição */
const CITA_OUTRA =
  /\b(?:todas|nenhuma|ambas)\b.{0,20}\b(?:anteriores|acima|alternativas|op[çc][õo]es)\b|\banteriores\b|\bacima\b|\b(?:alternativas?|letras?|op[çc][ãaõo]o?e?s?)\s*\(?[A-E]\)?(?![\wÀ-ú])|(?<![\wÀ-ú])[A-E]\s*(?:,|e|ou)\s*[A-E](?![\wÀ-ú])/i

/** alternativa numérica: curta e com algarismo ("R$ 1.250,00", "12,5%", "3/8") */
const NUMERICA = (t: string): boolean => /\d/.test(t) && t.replace(/\s+/g, ' ').trim().length <= 30

/** onde um texto pode citar uma letra de alternativa. Não dá para trocar
 *  com segurança ("4ª letra: E" é a letra da palavra; "intervalo (D)" é a
 *  coluna): se cita, a questão fica com as alternativas na ordem original. */
const CITACOES: RegExp[] = [
  // "letra C", "alternativa (B)", "opção D", "gabarito: E", "resposta C"
  /\b(?:[Ll]etras?|[Aa]lternativas?|[Oo]p[çc][ãa]o|[Oo]p[çc][õo]es|[Gg]abarito|[Rr]esposta)\s*:?\s*\(?[A-E](?![\wÀ-ú])/,
  // "(C)" e "C)" no começo da frase
  /\([A-E]\)/,
  /(?:^|\n|[.;:!?]\s+)\s*[A-E]\)\s/,
  // "C correta", "a C está errada"
  /(?<![\wÀ-ú])[A-E]\s*(?:-|–)?\s*(?:est[áa]\s+|[ée]\s+)?(?:[Cc]orreta|[Cc]erta|[Ii]ncorreta|[Ee]rrada)\b/,
  // B, C ou D soltas
  /(?<![\wÀ-ú°º$.\-/])[BCD](?![\wÀ-ú$°%\-/.])/
]

const citaLetra = (texto: string | undefined): boolean =>
  !!texto && CITACOES.some((re) => re.test(texto))

const trocarChaves = <T>(o: Record<string, T> | undefined, nova: Record<string, string>) =>
  o ? Object.fromEntries(Object.entries(o).map(([k, v]) => [nova[k] ?? k, v])) : o

/** a questão com as alternativas noutra ordem, ou ela mesma se não é seguro */
export function embaralharAlternativas(
  q: QuestaoDoBanco,
  aleatorio: () => number = Math.random
): QuestaoEmbaralhada {
  const alts = q.alternativas
  const n = alts.length
  if (n < 3 || alts.some((a, i) => a.letra !== LETRAS[i])) return q
  if (!alts.some((a) => a.letra === q.gabarito)) return q
  if (alts.some((a) => CITA_OUTRA.test(a.texto))) return q
  if (alts.every((a) => NUMERICA(a.texto))) return q

  if (
    citaLetra(q.resolucao) ||
    citaLetra(q.conceito) ||
    citaLetra(q.explicar) ||
    Object.values(q.comentarios ?? {}).some(citaLetra)
  )
    return q

  return comOrdem(
    q,
    embaralhar(alts, aleatorio)
      .map((a) => a.letra)
      .join('')
  )
}

/** a questão com as alternativas numa ordem dada ("CADBE": as letras
 *  originais, de cima para baixo). Ordem que não serve: a questão como é. */
export function comOrdem(q: QuestaoDoBanco, letras: string): QuestaoEmbaralhada {
  const alts = q.alternativas
  const ordem = [...letras].flatMap((l) => alts.find((a) => a.letra === l) ?? [])
  if (ordem.length !== alts.length || new Set(ordem).size !== alts.length) return q
  if (ordem.every((a, i) => a.letra === alts[i].letra)) return q
  /** letra original → letra na tela */
  const nova: Record<string, string> = {}
  ordem.forEach((a, i) => (nova[a.letra] = LETRAS[i]))
  const comentarios = trocarChaves(q.comentarios, nova)
  const enganos = trocarChaves(q.enganos, nova)

  return {
    ...q,
    alternativas: ordem.map((a, i) => ({ ...a, letra: LETRAS[i] })),
    gabarito: nova[q.gabarito],
    ...(comentarios ? { comentarios } : {}),
    ...(enganos ? { enganos } : {}),
    letrasOriginais: Object.fromEntries(Object.entries(nova).map(([o, t]) => [t, o]))
  }
}

/** a ordem das alternativas na tela, em letras originais; '' se não mudou */
export const ordemNaTela = (q: QuestaoEmbaralhada): string =>
  q.letrasOriginais ? q.alternativas.map((a) => q.letrasOriginais![a.letra]).join('') : ''

/** a letra que vai para a nuvem */
export const letraOriginal = (q: QuestaoEmbaralhada, marcada: string): string =>
  q.letrasOriginais?.[marcada] ?? marcada

/** a sessão numa ordem nova. Simulado: cada matéria continua no seu bloco
 *  (como na prova), embaralhada dentro dele. */
export function embaralharSessao(
  questoes: QuestaoDoBanco[],
  {
    emBlocos = false,
    aleatorio = Math.random
  }: { emBlocos?: boolean; aleatorio?: () => number } = {}
): QuestaoEmbaralhada[] {
  const blocos: QuestaoDoBanco[][] = []
  for (const q of questoes) {
    const ultimo = blocos[blocos.length - 1]
    if (emBlocos && ultimo && ultimo[0].materia === q.materia) ultimo.push(q)
    else if (!emBlocos && ultimo) ultimo.push(q)
    else blocos.push([q])
  }
  return blocos
    .flatMap((b) => embaralhar(b, aleatorio))
    .map((q) => embaralharAlternativas(q, aleatorio))
}
