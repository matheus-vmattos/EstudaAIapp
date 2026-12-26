/** Responder falando: o que a pessoa disse vira um comando, ou nada.
 *
 *  Vocabulário fechado e frase curta: "repetir", a letra ("D", "letra D",
 *  "alternativa D"), "desfazer", "conferir", "próxima", "pausar",
 *  "continuar", "terminar" (ou "concluir"), "explicar". Qualquer outra coisa (conversa no ônibus, o eco da própria
 *  voz do app) não vira nada: o app nunca marca o que a pessoa não disse.
 *
 *  Eco: o microfone fica aberto enquanto a voz lê. O que foi ouvido e está
 *  dentro do trecho que a voz lê agora é descartado, e a letra que a voz está
 *  lendo naquele instante também ("Alternativa B…" não marca a B). */

export type ComandoDeVoz =
  | { tipo: 'repetir' }
  | { tipo: 'letra'; letra: string }
  /** dois candidatos (ex.: "bê" e "dê"): pergunta antes de marcar */
  | { tipo: 'duvida'; letras: [string, string]; ouvido: string }
  | { tipo: 'desfazer' }
  | { tipo: 'conferir' }
  | { tipo: 'proxima' }
  | { tipo: 'pausar' }
  | { tipo: 'continuar' }
  /** encerra a sessão (na questão) ou fecha o Resultado */
  | { tipo: 'terminar' }
  /** depois de conferir: a explicação completa (a curta é só o começo) */
  | { tipo: 'explicar' }
  /** a questão anterior (no Resultado, a errada anterior) */
  | { tipo: 'voltar' }

export interface ContextoDaVoz {
  /** as letras da questão (A a E, ou menos) */
  letras: readonly string[]
  /** o que a voz do app leu nos últimos segundos e lê agora: o reconhecedor
   *  entrega o texto com atraso, quando a voz já pode estar no trecho seguinte */
  lendoAgora?: string
  /** as letras das alternativas lidas nesses segundos */
  letrasLidas?: readonly string[]
}

/** frase longa é conversa ou eco, não comando */
const MAX_PALAVRAS = 4
/** na mistura com a voz do app, o que sobra tirando o eco */
const MAX_NA_MISTURA = 3

export const normalizarFala = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const PALAVRAS: [Exclude<ComandoDeVoz['tipo'], 'letra' | 'duvida'>, RegExp][] = [
  ['repetir', /\b(repet\w*|repita|de novo|outra vez|le de novo)\b/],
  ['desfazer', /\b(desfaz\w*|cancel\w*|apaga)\b/],
  ['conferir', /\b(confer\w*|confere|corrig\w*|corrige)\b/],
  ['proxima', /\b(proxim[ao]|seguinte|avanc\w*)\b/],
  ['pausar', /\b(pausa\w*|parar|espera)\b/],
  ['continuar', /\b(continu\w*|segue|seguir|volt[ae] a ler)\b/],
  // depois do "continuar": "volta a ler" é continuar, não voltar
  ['voltar', /\b(voltar|volta|volte|anterior)\b/],
  ['terminar', /\b(termin\w*|encerr\w*|conclu\w*|finaliz\w*|acabei)\b/],
  ['explicar', /\b(explic\w*|expliq\w*)\b/]
]

// como o reconhecedor escreve cada letra dita sozinha
const NOME_DA_LETRA: Record<string, string> = {
  a: 'A',
  ah: 'A',
  b: 'B',
  be: 'B',
  c: 'C',
  ce: 'C',
  se: 'C',
  d: 'D',
  de: 'D',
  e: 'E',
  eh: 'E'
}

// questão de certo ou errado (letras C e E): a pessoa diz a palavra
const CERTO_OU_ERRADO: Record<string, string> = {
  certo: 'C',
  certa: 'C',
  correto: 'C',
  correta: 'C',
  verdadeiro: 'C',
  verdadeira: 'C',
  errado: 'E',
  errada: 'E',
  incorreto: 'E',
  incorreta: 'E',
  falso: 'E',
  falsa: 'E'
}
const ehCertoOuErrado = (letras: readonly string[]): boolean => letras.join('') === 'CE'
const semPergunta = (f: string): string =>
  f
    .replace(/\bcerto ou errado\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** a letra de uma frase: "letra d", "opção d" (explícitas: a voz do app só
 *  diz "Dê."), a letra sozinha ("d", "dê") ou, numa questão de certo ou
 *  errado, "certo" e "errado" (sozinhos ou com "é", "está") */
function letraDe(frase: string, ce = false): { letra: string; explicita: boolean } | null {
  if (ce) {
    const m = /^(?:(?:e|eh|esta|ta|resposta|acho que)\s+)?(\w+)$/.exec(frase)
    const l = m ? CERTO_OU_ERRADO[m[1]] : undefined
    if (l) return { letra: l, explicita: false }
  }
  const ex = /\b(letra|alternativa|opcao|resposta)\s+([a-z]{1,2})\b/.exec(frase)
  if (ex) {
    const l = NOME_DA_LETRA[ex[2]]
    // a voz do app diz só "Bê.": "letra B" (ou "opção B") é sempre a pessoa
    return l ? { letra: l, explicita: true } : null
  }
  const so = NOME_DA_LETRA[frase]
  return so ? { letra: so, explicita: false } : null
}

/** De uma ou mais transcrições (a melhor primeiro), o comando, ou null. */
export function entenderComando(
  transcricoes: readonly string[],
  ctx: ContextoDaVoz
): ComandoDeVoz | null {
  const ce = ehCertoOuErrado(ctx.letras)
  // a pergunta da voz ("Certo ou errado?") veio junto da resposta: tira a
  // pergunta; o que sobra é a pessoa (não é mais o eco dela)
  const comPergunta = transcricoes.map(normalizarFala)
  // cada transcrição com a sua versão sem a pergunta: a melhor que era só
  // a pergunta é eco, e não promove uma alternativa ("certo") no lugar dela
  const sem = ce ? comPergunta.map(semPergunta) : comPergunta
  if (!sem[0]) return null
  const respondeuColado = ce && sem[0] !== comPergunta[0]
  const frases = sem.filter(Boolean)
  const primeira = frases[0]
  // eco: o que a voz do app está dizendo agora
  const lendo = ctx.lendoAgora ? ` ${normalizarFala(ctx.lendoAgora)} ` : ''
  if (primeira.split(' ').length > MAX_PALAVRAS) return comandoNaMistura(frases, lendo, ctx)
  // a letra sozinha só é eco logo depois de a voz anunciá-la (letrasLidas);
  // o resto da leitura não conta ("de", "e" no meio do texto)
  if (lendo && !NOME_DA_LETRA[primeira] && lendo.includes(` ${primeira} `)) return null

  const letra = letraDe(primeira, ce)
  if (letra) {
    if (!ctx.letras.includes(letra.letra)) return null
    // a letra que a voz acabou de anunciar ("Dê.") é a própria voz;
    // "letra D" ou "opção D" a voz não diz, então vale
    if (!letra.explicita && !respondeuColado && ctx.letrasLidas?.includes(letra.letra)) return null
    // as outras transcrições apontam outra letra: pergunta
    const outra = frases
      .slice(1)
      .map((f) => letraDe(f, ce)?.letra)
      .find((l) => l && l !== letra.letra && ctx.letras.includes(l))
    if (outra) return { tipo: 'duvida', letras: [letra.letra, outra], ouvido: primeira }
    return { tipo: 'letra', letra: letra.letra }
  }
  for (const [tipo, re] of PALAVRAS) if (re.test(primeira)) return { tipo }
  return null
}

/** Enquanto a voz lê, o microfone ouve a voz e a pessoa juntas: a frase
 *  chega longa ("a taxa selic é definida pelo copom repetir"). Tira as
 *  palavras que a voz está lendo; se sobra pouco, procura o comando na
 *  sobra. Letra, só dita com "letra X" ou "opção X" (a letra solta, numa
 *  mistura, pode ser o artigo "a" ou o "e" da frase). Sem a voz lendo,
 *  frase longa é conversa e não vira nada. */
function comandoNaMistura(
  frases: readonly string[],
  lendo: string,
  ctx: ContextoDaVoz
): ComandoDeVoz | null {
  const frase = frases[0]
  if (!lendo) return null
  const ditas = new Set(lendo.trim().split(' '))
  const sobra = frase
    .split(' ')
    .filter((p) => !ditas.has(p))
    .join(' ')
  if (!sobra || sobra.split(' ').length > MAX_NA_MISTURA) return null
  const letra = letraNaMistura(frase, lendo, ctx)
  if (letra) {
    // as outras transcrições apontam outra letra: pergunta
    const outra = frases
      .slice(1)
      .map((f) => letraNaMistura(f, lendo, ctx)?.letra)
      .find((l) => l && l !== letra.letra)
    if (outra) return { tipo: 'duvida', letras: [letra.letra, outra], ouvido: frase }
    return { tipo: 'letra', letra: letra.letra }
  }
  // o comando inteiro ("de novo", "volta a ler") vale se não é a voz lendo,
  // mesmo que uma palavra dele ("de", "a") esteja na leitura
  for (const [tipo, re] of PALAVRAS) {
    const m = re.exec(frase)
    if (m && !lendo.includes(` ${m[0]} `)) return { tipo }
  }
  return null
}

/** "letra X" ou "opção X" numa frase misturada com a leitura */
function letraNaMistura(
  frase: string,
  lendo: string,
  ctx: ContextoDaVoz
): { letra: string; explicita: boolean } | null {
  if (ehCertoOuErrado(ctx.letras)) {
    for (const p of frase.split(' ')) {
      const l = CERTO_OU_ERRADO[p]
      if (l && !lendo.includes(` ${p} `)) return { letra: l, explicita: false }
    }
  }
  for (const m of frase.matchAll(/\b(letra|alternativa|opcao|resposta)\s+([a-z]{1,2})\b/g)) {
    if (lendo.includes(` ${m[0]} `)) continue
    const l = NOME_DA_LETRA[m[2]]
    if (!l || !ctx.letras.includes(l)) continue
    return { letra: l, explicita: true }
  }
  return null
}

/** no parcial, frase de até 2 palavras: mais que isso espera a frase final */
const MAX_NO_PARCIAL = 2

/** O comando de um resultado parcial (o reconhecedor ainda ouvindo), para
 *  agir sem esperar o silêncio do fim da frase. `esperar`: a letra solta
 *  ("de", "a", "e") pode ser o começo de outra coisa ("de novo",
 *  "alternativa"): só vale se o parcial não mudar por um instante. */
// "volta", "volte", "volta a", "volte a": podem virar "volta a ler" (continuar)
const COMECO_DE_VOLTA_A_LER = /^volt[ae](?: a)?$/

export function comandoNoParcial(
  transcricoes: readonly string[],
  ctx: ContextoDaVoz
): { comando: ComandoDeVoz; esperar: boolean } | null {
  const frase = normalizarFala(transcricoes[0] ?? '')
  if (!frase || frase.split(' ').length > MAX_NO_PARCIAL) return null
  // com as alternativas: "letra b" ou "letra d" vira dúvida, não marca
  const comando = entenderComando(transcricoes, ctx)
  if (!comando) return null
  // "volta" pode ser o começo de "volta a ler" (continuar): espera também
  const esperar =
    Object.prototype.hasOwnProperty.call(NOME_DA_LETRA, frase) || COMECO_DE_VOLTA_A_LER.test(frase)
  return { comando, esperar }
}

/** palavras que ajudam o reconhecedor (iOS e Android usam como dica) */
export const VOCABULARIO_DA_VOZ = [
  'repetir',
  'letra A',
  'letra B',
  'letra C',
  'letra D',
  'letra E',
  'desfazer',
  'conferir',
  'próxima',
  'pausar',
  'continuar',
  'terminar',
  'concluir',
  'explicar',
  'certo',
  'errado',
  'voltar'
]
