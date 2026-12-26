/** Responder falando: o que a pessoa disse vira um comando, ou nada.
 *
 *  Vocabulário fechado e frase curta: "repetir", a letra ("D", "letra D",
 *  "alternativa D"), "desfazer", "conferir", "próxima", "pausar",
 *  "continuar", "terminar" (ou "concluir"), "explicar". Em volta do comando
 *  cabem palavras de cortesia ("eu acho que é a letra B", "pode repetir a
 *  questão"). Qualquer outra coisa (conversa no ônibus, o eco da própria
 *  voz do app) não vira nada: o app nunca marca o que a pessoa não disse.
 *
 *  O reconhecedor manda mais de uma transcrição. Vale a melhor; quando ela
 *  não é nada ("lebre"), vale a outra que é um comando claro ("letra B").
 *
 *  Eco: o microfone fica aberto enquanto a voz lê. O que foi ouvido e está
 *  dentro do trecho que a voz lê agora é descartado, e a letra que a voz está
 *  lendo naquele instante também ("Alternativa B…" não marca a B). */

import type { VozEnsinada } from './vozEnsinada'

export type ComandoDeVoz =
  | { tipo: 'repetir' }
  /** `ouvido`: a frase ensinada que virou a letra ("lebre"), para mostrar */
  | { tipo: 'letra'; letra: string; ouvido?: string }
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
  /** o que a pessoa ensinou da voz dela (core/vozEnsinada) */
  ensinada?: VozEnsinada
  /** a pergunta aberta ("B ou D?"): aceita "primeira" e "segunda" */
  duvida?: readonly [string, string]
}

/** frase longa é conversa ou eco, não comando */
const MAX_PALAVRAS = 4
/** na mistura com a voz do app, o que sobra tirando o eco */
const MAX_NA_MISTURA = 3
/** no parcial, frase de até 2 palavras: mais que isso espera a frase final */
const MAX_NO_PARCIAL = 2
/** com palavras de cortesia em volta ("eu acho que é a letra b") */
const MAX_COM_CORTESIA = 8
/** a dúvida entre duas letras olha só as primeiras transcrições: "b" e "d"
 *  soam parecidas, e mais longe na lista quase sempre há a outra */
const PARA_DUVIDA = 3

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
  ['proxima', /\b(proxim[ao]|seguinte|avanc\w*|pula|pule|pular)\b/],
  ['pausar', /\b(pausa\w*|parar|pare|espera)\b|^para$/],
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

// depois de "letra", o que o reconhecedor escreve no lugar do nome dela
const SOM_DA_LETRA: Record<string, string> = {
  ha: 'A',
  v: 'B',
  ve: 'B',
  ver: 'B',
  vem: 'B',
  bem: 'B',
  ser: 'C',
  sei: 'C',
  he: 'E',
  i: 'E'
}
// "letra p" e "letra t" não existem na questão e soam como B e como D: pergunta
const ENTRE_B_E_D = new Set(['p', 'pe', 't', 'te'])
// a letra sozinha que o reconhecedor escreveu errado: só estas procuram a
// letra nas outras transcrições ("vê" com "bê" logo atrás)
const PARECE_LETRA = new Set([...Object.keys(SOM_DA_LETRA), ...ENTRE_B_E_D])
const LETRA_SOLTA_SEGURA = new Set(['b', 'be', 'c', 'ce', 'd'])
// também são palavras comuns ("letra de música"): só valem no fim da frase
const TAMBEM_E_PALAVRA = new Set(['a', 'e', 'de', 'se', ...Object.keys(SOM_DA_LETRA)])

// em volta de um comando, não mudam o que a pessoa pediu
const CORTESIA = new Set(
  (
    'eu acho que e eh a o as os um uma de da do na no em com para pra pro por favor mim ' +
    'pode poderia quero queria vou vamos vai ir ser seria deve entao bom ok hum ah ai aqui agora ' +
    'mesmo so ne marca marcar marque coloca escolho fico acredito resposta certa correta ' +
    'questao pergunta essa esta isso ler leitura'
  ).split(' ')
)
const soCortesia = (resto: string): boolean => resto.split(' ').every((p) => !p || CORTESIA.has(p))

/** "não é a letra b", "tira a letra b": fala da letra, mas não a escolhe */
const NAO_ESCOLHE = /\b(nao (e|eh|pode|acho|sei)|tir[ae]\w*|risc\w*|elimin\w*|descart\w*)\b/

/** a voz do app diz "Resposta certa: letra Bê." e "Você marcou letra Bê.", e
 *  o reconhecedor escreve "letra b": sem isto, o eco marcava a letra */
const VOZ_DIZ_A_LETRA = /\b(resposta certa|voce marcou) letra [a-z]{1,2}\b/g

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
  if (NAO_ESCOLHE.test(frase)) return null
  const ex = /\b(letra|alternativa|opcao|resposta)\s+([a-z]{1,3})\b(.*)$/.exec(frase)
  if (ex) {
    const l = NOME_DA_LETRA[ex[2]] ?? (ex[1] === 'resposta' ? undefined : SOM_DA_LETRA[ex[2]])
    if (!l || (TAMBEM_E_PALAVRA.has(ex[2]) && !soCortesia(ex[3].trim()))) return null
    // a voz do app diz só "Bê.": "letra B" (ou "opção B") é sempre a pessoa
    return { letra: l, explicita: true }
  }
  const so = NOME_DA_LETRA[frase]
  return so ? { letra: so, explicita: false } : null
}

/** De uma ou mais transcrições (a melhor primeiro), o comando, ou null. */
export function entenderComando(
  transcricoes: readonly string[],
  ctx: ContextoDaVoz
): ComandoDeVoz | null {
  const limpas = semAVozDizendoALetra(transcricoes, ctx)
  return (
    daPergunta(limpas, ctx) ??
    duvidaEnsinada(limpas, ctx) ??
    daMelhor(limpas, ctx) ??
    somEnsinado(limpas, ctx) ??
    dasOutras(limpas, ctx)
  )
}

/** "B ou D?": quem tem as duas escritas iguais pelo celular não consegue
 *  responder com a letra; "primeira" e "segunda" sempre servem. */
function daPergunta(frases: readonly string[], ctx: ContextoDaVoz): ComandoDeVoz | null {
  const m = /^(?:e )?(?:a |o )?(?:(primeir[ao])|(segund[ao]))$/.exec(frases[0] ?? '')
  if (!m || !ctx.duvida) return null
  return { tipo: 'letra', letra: ctx.duvida[m[1] ? 0 : 1] }
}

const proprio = <T>(o: Record<string, T>, k: string): T | undefined =>
  Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined

/** a voz do app acabou de dizer esta letra ("Bê.", "Resposta certa: letra
 *  Bê")? O eco dela pode sair escrito como o som ensinado */
function vozDisseALetra(letra: string, ctx: ContextoDaVoz): boolean {
  if (ctx.letrasLidas?.includes(letra)) return true
  const lendo = ` ${normalizarFala(ctx.lendoAgora ?? '')} `
  return Object.entries(NOME_DA_LETRA).some(
    ([nome, l]) => l === letra && lendo.includes(` letra ${nome} `)
  )
}

/** a frase inteira que a pessoa ensinou, fora do que a voz está lendo */
function fraseEnsinada(frases: readonly string[], ctx: ContextoDaVoz): string | null {
  const f = frases[0]
  if (!ctx.ensinada || !f) return null
  return ` ${normalizarFala(ctx.lendoAgora ?? '')} `.includes(` ${f} `) ? null : f
}

/** ensinou que esta frase sai para duas letras: pergunta. Com a pergunta já
 *  aberta, não pergunta de novo: vale o que o celular entendeu. */
function duvidaEnsinada(frases: readonly string[], ctx: ContextoDaVoz): ComandoDeVoz | null {
  const f = fraseEnsinada(frases, ctx)
  if (!f || ctx.duvida || ehCertoOuErrado(ctx.letras)) return null
  const par = proprio(ctx.ensinada!.duvidas, f)
  if (!par || !par.every((l) => ctx.letras.includes(l))) return null
  // logo depois de a voz dizer uma das duas é eco ("Bê." também pode sair
  // escrito "lebre"); "letra b" inteiro ela não diz, então é a pessoa
  if (!letraDe(f)?.explicita && par.some((l) => vozDisseALetra(l, ctx))) return null
  return { tipo: 'duvida', letras: par, ouvido: f }
}

/** ensinou o que esta frase quer dizer ("lebre" é o B dela) */
function somEnsinado(frases: readonly string[], ctx: ContextoDaVoz): ComandoDeVoz | null {
  const f = fraseEnsinada(frases, ctx)
  const alvo = f ? proprio(ctx.ensinada!.sons, f) : undefined
  if (!f || !alvo) return null
  switch (alvo) {
    case 'A':
    case 'B':
    case 'C':
    case 'D':
    case 'E':
      if (ehCertoOuErrado(ctx.letras) || !ctx.letras.includes(alvo)) return null
      return vozDisseALetra(alvo, ctx) ? null : { tipo: 'letra', letra: alvo, ouvido: f }
    default:
      return { tipo: alvo }
  }
}

/** tira "resposta certa letra b" quando é a voz do app que diz isso */
function semAVozDizendoALetra(transcricoes: readonly string[], ctx: ContextoDaVoz): string[] {
  const lendo = normalizarFala(ctx.lendoAgora ?? '')
  return transcricoes.map((t) =>
    normalizarFala(t)
      .replace(VOZ_DIZ_A_LETRA, (tudo, inicio: string) =>
        lendo.includes(`${inicio} letra `) ? ' ' : tudo
      )
      .replace(/\s+/g, ' ')
      .trim()
  )
}

/** O que foi ouvido é a própria voz do app? (a maior parte das palavras está
 *  no que ela leu há pouco) */
export function pareceEco(ouvido: string, lendo: string): boolean {
  const palavras = normalizarFala(ouvido).split(' ').filter(Boolean)
  if (!palavras.length) return false
  const ditas = new Set(normalizarFala(lendo).split(' '))
  return palavras.filter((p) => ditas.has(p)).length / palavras.length >= 0.6
}

/** A melhor transcrição não era nada ("lebre"): procura nas outras um comando
 *  claro. Só com até 2 palavras: mais que isso é conversa ("oi tudo bem"). Letra, só com "letra X" (a solta, só quando a melhor já soava como
 *  uma). Duas letras diferentes: pergunta. */
function dasOutras(frases: readonly string[], ctx: ContextoDaVoz): ComandoDeVoz | null {
  const melhor = frases[0]
  if (!melhor || ehCertoOuErrado(ctx.letras) || melhor.split(' ').length > MAX_NO_PARCIAL)
    return null
  // a melhor foi entendida e recusada (eco, letra que não há, "não é a b")
  if (NOME_DA_LETRA[melhor] || letraDe(melhor) || NAO_ESCOLHE.test(melhor)) return null
  if (ctx.lendoAgora && pareceEco(melhor, ctx.lendoAgora)) return null
  const achados = frases
    .slice(1)
    .filter((f) => !NOME_DA_LETRA[f] || (PARECE_LETRA.has(melhor) && LETRA_SOLTA_SEGURA.has(f)))
    .map((f) => daMelhor([f], ctx))
    // encerrar a sessão, só se foi o que o celular mais entendeu
    .filter((c): c is ComandoDeVoz => !!c && c.tipo !== 'terminar' && c.tipo !== 'duvida')
  const letras = [...new Set(achados.flatMap((c) => (c.tipo === 'letra' ? [c.letra] : [])))]
  if (letras.length > 1) return { tipo: 'duvida', letras: [letras[0], letras[1]], ouvido: melhor }
  const primeiro = achados[0]
  if (primeiro) return achados.every((c) => c.tipo === primeiro.tipo) ? primeiro : null
  const som = /^(?:a )?(?:letra|alternativa|opcao) (\w+)$/.exec(melhor)?.[1]
  if (som && ENTRE_B_E_D.has(som) && ctx.letras.includes('B') && ctx.letras.includes('D'))
    return { tipo: 'duvida', letras: ['B', 'D'], ouvido: melhor }
  return null
}

/** O comando com palavras de cortesia em volta, numa frase mais longa: tudo
 *  que não é o comando tem de ser cortesia ("acho que vou repetir o prato"
 *  não é). Encerrar a sessão, só na frase curta. */
function comCortesia(frase: string, lendo: string, ctx: ContextoDaVoz): ComandoDeVoz | null {
  if (frase.split(' ').length > MAX_COM_CORTESIA || NAO_ESCOLHE.test(frase)) return null
  const vale = (m: RegExpExecArray): boolean =>
    !lendo.includes(` ${m[0]} `) && soCortesia(frase.replace(m[0], ' ').replace(/\s+/g, ' ').trim())
  const l = /\b(?:letra|alternativa|opcao)\s+([a-z]{1,3})\b/.exec(frase)
  if (l) {
    const letra = NOME_DA_LETRA[l[1]] ?? SOM_DA_LETRA[l[1]]
    return letra && ctx.letras.includes(letra) && vale(l) ? { tipo: 'letra', letra } : null
  }
  for (const [tipo, re] of PALAVRAS) {
    const m = re.exec(frase)
    if (m && tipo !== 'terminar' && vale(m)) return { tipo }
  }
  return null
}

function daMelhor(transcricoes: readonly string[], ctx: ContextoDaVoz): ComandoDeVoz | null {
  const ce = ehCertoOuErrado(ctx.letras)
  // a pergunta da voz ("Certo ou errado?") veio junto da resposta: tira a
  // pergunta; o que sobra é a pessoa (não é mais o eco dela)
  const comPergunta = transcricoes
  // cada transcrição com a sua versão sem a pergunta: a melhor que era só
  // a pergunta é eco, e não promove uma alternativa ("certo") no lugar dela
  const sem = ce ? comPergunta.map(semPergunta) : comPergunta
  if (!sem[0]) return null
  const respondeuColado = ce && sem[0] !== comPergunta[0]
  const frases = sem.filter(Boolean)
  const primeira = frases[0]
  // eco: o que a voz do app está dizendo agora
  const lendo = ctx.lendoAgora ? ` ${normalizarFala(ctx.lendoAgora)} ` : ''
  if (primeira.split(' ').length > MAX_PALAVRAS) {
    const c = comCortesia(primeira, lendo, ctx)
    if (c?.tipo !== 'letra') return c ?? comandoNaMistura(frases, lendo, ctx)
    // as outras transcrições apontam outra letra: pergunta
    const outra = frases
      .slice(1, PARA_DUVIDA)
      .map((f) => comCortesia(f, lendo, ctx))
      .find((o) => o?.tipo === 'letra' && o.letra !== c.letra)
    if (outra?.tipo === 'letra')
      return { tipo: 'duvida', letras: [c.letra, outra.letra], ouvido: primeira }
    return c
  }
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
      .slice(1, PARA_DUVIDA)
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
      .slice(1, PARA_DUVIDA)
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

// podem ser o começo de outra coisa: "volta"/"volte a" → "volta a ler"
// (continuar); "para" → "para a próxima"
const PODE_CONTINUAR = /^(?:volt[ae](?: a)?|para)$/

/** O comando de um resultado parcial (o reconhecedor ainda ouvindo), para
 *  agir sem esperar o silêncio do fim da frase. `esperar`: a letra solta
 *  ("de", "a", "e") pode ser o começo de outra coisa ("de novo",
 *  "alternativa"), e o que veio de outra transcrição ainda pode mudar: só
 *  valem se o parcial não mudar por um instante. */
export function comandoNoParcial(
  transcricoes: readonly string[],
  ctx: ContextoDaVoz
): { comando: ComandoDeVoz; esperar: boolean } | null {
  const limpas = semAVozDizendoALetra(transcricoes, ctx)
  const frase = limpas[0] ?? ''
  // o que a pessoa ensinou espera o parcial parar: pode ser só o começo
  const ensinado =
    daPergunta(limpas, ctx) ?? (daMelhor(limpas, ctx) ? null : somEnsinado(limpas, ctx))
  if (ensinado) return { comando: ensinado, esperar: true }
  // "a letra b", "é a letra b": o artigo não conta
  const nucleo = frase.replace(
    /^(?:(?:e|eh)\s+)?(?:a|na|e|eh)\s+(?=(?:letra|alternativa|opcao)\b)/,
    ''
  )
  if (!frase || nucleo.split(' ').length > MAX_NO_PARCIAL) return null
  // com as alternativas: "letra b" ou "letra d" vira dúvida, não marca
  const duvida = duvidaEnsinada(limpas, ctx)
  const certo = duvida ? null : daMelhor(limpas, ctx)
  const comando = duvida ?? certo ?? dasOutras(limpas, ctx)
  if (!comando) return null
  const esperar =
    !certo ||
    Object.prototype.hasOwnProperty.call(NOME_DA_LETRA, frase) ||
    Object.prototype.hasOwnProperty.call(SOM_DA_LETRA, nucleo.split(' ').at(-1) ?? '') ||
    PODE_CONTINUAR.test(frase)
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
  'voltar',
  'pular',
  'de novo'
]
