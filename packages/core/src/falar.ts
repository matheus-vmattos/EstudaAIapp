/** Leitura em voz alta: deixa o texto da questão pronto para a voz do celular
 *  (TTS), que tropeça em "art. 3º", "R$ 4.552,43", fórmulas e CAIXA ALTA.
 *  Tudo aqui é determinístico e testado; a voz em si fica no app. */

import { lerEnunciado } from './leitura'
import type { Questao } from './tipos'

// ---------- números por extenso ----------

const UNIDADES = [
  'zero',
  'um',
  'dois',
  'três',
  'quatro',
  'cinco',
  'seis',
  'sete',
  'oito',
  'nove',
  'dez',
  'onze',
  'doze',
  'treze',
  'quatorze',
  'quinze',
  'dezesseis',
  'dezessete',
  'dezoito',
  'dezenove'
]
const DEZENAS = [
  '',
  '',
  'vinte',
  'trinta',
  'quarenta',
  'cinquenta',
  'sessenta',
  'setenta',
  'oitenta',
  'noventa'
]
const CENTENAS = [
  '',
  'cento',
  'duzentos',
  'trezentos',
  'quatrocentos',
  'quinhentos',
  'seiscentos',
  'setecentos',
  'oitocentos',
  'novecentos'
]
const GRUPOS: [string, string][] = [
  ['', ''],
  ['mil', 'mil'],
  ['milhão', 'milhões'],
  ['bilhão', 'bilhões']
]

function ate999(n: number): string {
  if (n < 20) return UNIDADES[n]
  if (n < 100) {
    const d = Math.floor(n / 10)
    const u = n % 10
    return u ? `${DEZENAS[d]} e ${UNIDADES[u]}` : DEZENAS[d]
  }
  if (n === 100) return 'cem'
  const c = Math.floor(n / 100)
  const resto = n % 100
  return resto ? `${CENTENAS[c]} e ${ate999(resto)}` : CENTENAS[c]
}

/** 4552 → "quatro mil quinhentos e cinquenta e dois" (inteiros de 0 a 999 bilhões) */
export function porExtenso(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n >= 1e12) return String(n)
  if (n === 0) return 'zero'
  const grupos: number[] = []
  for (let r = n; r > 0; r = Math.floor(r / 1000)) grupos.push(r % 1000)
  const partes: { texto: string; valor: number }[] = []
  for (let i = grupos.length - 1; i >= 0; i--) {
    const g = grupos[i]
    if (!g) continue
    // "mil", não "um mil"
    const numero = i === 1 && g === 1 ? '' : ate999(g)
    const nome = i ? GRUPOS[i][g === 1 ? 0 : 1] : ''
    partes.push({ texto: [numero, nome].filter(Boolean).join(' '), valor: g })
  }
  // o "e" entra antes de um grupo menor que 100 (um milhão e mil) e, no último,
  // também antes de centena redonda (mil e duzentos); senão, sem (mil duzentos e trinta)
  return partes
    .map((p, i) => {
      const ultimo = i === partes.length - 1
      const pedeE = i > 0 && (p.valor < 100 || (ultimo && p.valor % 100 === 0))
      return pedeE ? `e ${p.texto}` : p.texto
    })
    .join(' ')
}

const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro'
]

const ORDINAIS_M = [
  '',
  'primeiro',
  'segundo',
  'terceiro',
  'quarto',
  'quinto',
  'sexto',
  'sétimo',
  'oitavo',
  'nono',
  'décimo'
]
const ORDINAIS_F = ORDINAIS_M.map((o) => o.replace(/o$/, 'a'))

/** "1.234" → 1234; "12,5" fica para decimal() */
const inteiro = (s: string): number => Number(s.replace(/\./g, ''))

/** "12,5" → "doze vírgula cinco"; "0,05" → "zero vírgula zero cinco" */
function decimal(int: string, frac: string): string {
  const zeros = frac.match(/^0*/)![0].length
  const resto = frac.slice(zeros)
  const depois = [...Array(zeros).fill('zero'), ...(resto ? [porExtenso(Number(resto))] : [])]
  return `${porExtenso(inteiro(int))} vírgula ${depois.join(' ')}`
}

function reais(int: string, cent?: string): string {
  const r = inteiro(int)
  const c = cent ? Number(cent.padEnd(2, '0').slice(0, 2)) : 0
  const pReais = r
    ? `${porExtenso(r)}${r >= 1e6 && r % 1e6 === 0 ? ' de' : ''} ${r === 1 ? 'real' : 'reais'}`
    : ''
  const pCent = c ? `${porExtenso(c)} ${c === 1 ? 'centavo' : 'centavos'}` : ''
  return [pReais, pCent].filter(Boolean).join(' e ') || 'zero real'
}

// ---------- fórmulas (LaTeX entre cifrões) ----------

/** acha o conteúdo do grupo {…} que começa em i (i aponta para "{") */
function grupo(s: string, i: number): { dentro: string; fim: number } {
  let nivel = 0
  for (let j = i; j < s.length; j++) {
    if (s[j] === '{') nivel++
    else if (s[j] === '}' && --nivel === 0) return { dentro: s.slice(i + 1, j), fim: j + 1 }
  }
  return { dentro: s.slice(i + 1), fim: s.length }
}

/** argumento de ^, _ ou comando: {…} ou um caractere */
function argumento(s: string, i: number): { dentro: string; fim: number } {
  while (s[i] === ' ') i++
  if (s[i] === '{') return grupo(s, i)
  return { dentro: s[i] ?? '', fim: i + 1 }
}

const SIMBOLOS: [RegExp, string][] = [
  // lógica e conjuntos viram o símbolo; as regras do texto corrido leem
  [/\\Leftrightarrow|\\leftrightarrow|\\iff/g, ' ↔ '],
  [/\\Rightarrow|\\rightarrow|\\to\b/g, ' → '],
  [/\\equiv/g, ' ≡ '],
  [/\\neg\s?/g, ' ~'],
  [/\\wedge/g, ' ∧ '],
  [/\\vee/g, ' ∨ '],
  [/\\cap/g, ' ∩ '],
  [/\\cup/g, ' ∪ '],
  [/\\ln\b/g, ' logaritmo natural de '],
  [/\\cdots|\\ldots|\\dots/g, ' e assim por diante '],
  [/\\sigma/g, ' sigma '],
  [/\\mu/g, ' mi '],
  [/\\Delta/g, ' delta '],
  [/\\times|\\cdot/g, ' vezes '],
  [/\\div/g, ' dividido por '],
  [/\\approx|\\cong/g, ' aproximadamente igual a '],
  [/\\leq?|≤/g, ' menor ou igual a '],
  [/\\geq?|≥/g, ' maior ou igual a '],
  [/\\neq|≠/g, ' diferente de '],
  [/\\%|%/g, ' por cento '],
  [/\\pm/g, ' mais ou menos '],
  [/=/g, ' igual a '],
  [/</g, ' menor que '],
  [/>/g, ' maior que '],
  [/\+/g, ' mais '],
  [/(?<=\S\s*)-|−/g, ' menos '],
  [/^\s*-/g, ' menos '],
  [/\(/g, ' abre parênteses '],
  [/\)/g, ' fecha parênteses ']
]

/** "M = C(1+i)^n" → "M igual a C abre parênteses um mais i fecha parênteses elevado a n" */
export function formulaParaFala(latex: string): string {
  let s = latex
    .replace(/\\qquad/g, ', ')
    .replace(/\\left|\\right|\\,|\\;|\\!|\\quad/g, ' ')
    .replace(/\{,\}/g, ',')
  let saida = ''
  let i = 0
  while (i < s.length) {
    if (s.startsWith('\\frac', i) || s.startsWith('\\dfrac', i) || s.startsWith('\\tfrac', i)) {
      const a = argumento(s, i + (s.startsWith('\\frac', i) ? 5 : 6))
      const b = argumento(s, a.fim)
      saida += ` ${formulaParaFala(a.dentro)} sobre ${formulaParaFala(b.dentro)} `
      i = b.fim
    } else if (s.startsWith('\\sqrt', i)) {
      let j = i + 5
      let indice = ''
      if (s[j] === '[') {
        const f = s.indexOf(']', j)
        indice = s.slice(j + 1, f)
        j = f + 1
      }
      const a = argumento(s, j)
      const nome =
        indice === '3'
          ? 'raiz cúbica de'
          : indice
            ? `raiz de índice ${formulaParaFala(indice)} de`
            : 'raiz quadrada de'
      saida += ` ${nome} ${formulaParaFala(a.dentro)} `
      i = a.fim
    } else if (s.startsWith('\\text', i) || s.startsWith('\\mathrm', i)) {
      const a = argumento(s, i + (s.startsWith('\\text', i) ? 5 : 7))
      saida += ` ${a.dentro} `
      i = a.fim
    } else if (s.startsWith('\\bar', i)) {
      const a = argumento(s, i + 4)
      saida += ` ${formulaParaFala(a.dentro)} barra `
      i = a.fim
    } else if (s[i] === '^') {
      const a = argumento(s, i + 1)
      const e = a.dentro.trim()
      saida +=
        e === '2' ? ' ao quadrado ' : e === '3' ? ' ao cubo ' : ` elevado a ${formulaParaFala(e)} `
      i = a.fim
    } else if (s[i] === '_') {
      const a = argumento(s, i + 1)
      saida += ` ${formulaParaFala(a.dentro)} `
      i = a.fim
    } else if (s[i] === '{' || s[i] === '}') {
      i++
    } else {
      saida += s[i]
      i++
    }
  }
  for (const [re, fala] of SIMBOLOS) saida = saida.replace(re, fala)
  return numeros(saida.replace(/\\[a-zA-Z]+/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
}

// ---------- texto corrido ----------

/** números com vírgula ou ponto de milhar viram palavras (os simples a voz lê bem) */
function numeros(t: string): string {
  return t
    .replace(/(\d{1,3}(?:\.\d{3})+|\d+),(\d+)/g, (_, a: string, b: string) => decimal(a, b))
    .replace(/\b\d{1,3}(?:\.\d{3})+\b/g, (m) => porExtenso(inteiro(m)))
    .replace(/\b\d+\b/g, (m) => (m.length <= 4 ? porExtenso(Number(m)) : m))
}

/** "XXXV" → 35; null se não é romano válido */
export function romano(r: string): number | null {
  const v: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 }
  let n = 0
  for (let i = 0; i < r.length; i++) {
    const a = v[r[i]]
    const b = v[r[i + 1]] ?? 0
    if (!a) return null
    n += a < b ? -a : a
  }
  // confere a grafia (IIII, VX não valem)
  const volta = (k: number): string =>
    [
      [100, 'C'],
      [90, 'XC'],
      [50, 'L'],
      [40, 'XL'],
      [10, 'X'],
      [9, 'IX'],
      [5, 'V'],
      [4, 'IV'],
      [1, 'I']
    ].reduce((acc, [val, sim]) => {
      while (k >= (val as number)) {
        acc += sim
        k -= val as number
      }
      return acc
    }, '')
  return n > 0 && volta(n) === r ? n : null
}

const ordinal = (n: string, fem: boolean): string => {
  const k = Number(n)
  return k >= 1 && k <= 10 ? (fem ? ORDINAIS_F : ORDINAIS_M)[k] : porExtenso(k)
}

/** as horas são femininas: "uma hora", "duas", "vinte e duas" */
const horaFalada = (h: number): string =>
  porExtenso(h)
    .replace(/\bum$/, 'uma')
    .replace(/\bdois$/, 'duas')

/** Texto pronto para a voz. Mantém frases e pontuação (a voz faz as pausas). */
export function paraFala(texto: string): string {
  let t = texto
    // marcação: sublinhado e negrito do enunciado
    .replace(/<\/?u>/g, '')
    .replace(/\*\*|__/g, '')
    // datas: 24/01/2027
    .replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (_, d: string, m: string, a: string) => {
      const mes = MESES[Number(m) - 1]
      return mes
        ? `${Number(d) === 1 ? 'primeiro' : porExtenso(Number(d))} de ${mes} de ${porExtenso(Number(a))}`
        : _
    })
    // dinheiro: "R$ 2 mil", "R$ 1,5 milhão"
    .replace(
      /R\$\s?(\d+)(?:,(\d+))?\s(mil|milhão|milhões|bilhão|bilhões)\b/g,
      (_, i: string, d: string | undefined, escala: string) =>
        `${d ? decimal(i, d) : porExtenso(Number(i))} ${escala} ${escala === 'mil' ? 'reais' : 'de reais'}`
    )
    .replace(/R\$\s?(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{1,2}))?/g, (_, i: string, c?: string) =>
      reais(i, c)
    )
    // fórmulas (depois do dinheiro, para o "R$" não abrir uma fórmula)
    .replace(/\$\$([^$]+)\$\$|\$([^$]+)\$/g, (_, a?: string, b?: string) =>
      formulaParaFala(a ?? b ?? '')
    )
    // "Lei nº 9.613/1998" → "Lei número nove mil..., de mil novecentos..."
    .replace(/\bn\.?\s?[º°](?=\s*\d)/gi, 'número')
    .replace(
      /(\d{1,3}(?:\.\d{3})*|\d+)\/(\d{4})\b/g,
      (_, n: string, a: string) => `${porExtenso(inteiro(n))}, de ${porExtenso(Number(a))}`
    )
    // artigos, parágrafos e incisos: ordinal até o nono, cardinal do 10 em diante
    .replace(
      /\barts?\.\s?(\d+)[º°o]?/gi,
      (m, n: string) =>
        `${/^arts/i.test(m) ? 'artigos' : 'artigo'} ${Number(n) <= 9 ? ordinal(n, false) : porExtenso(Number(n))}`
    )
    .replace(/§§/g, 'parágrafos')
    .replace(
      /§\s?(\d+)[º°o]?/g,
      (_, n: string) => `parágrafo ${Number(n) <= 9 ? ordinal(n, false) : porExtenso(Number(n))}`
    )
    .replace(/§\s?único/gi, 'parágrafo único')
    .replace(/\binc\.\s?/gi, 'inciso ')
    // números romanos: a voz do aparelho lê "I" e "IV" em inglês ("ai", "I've")
    .replace(
      /(^|\n)[ \t]*([IVX]{1,4})[ \t]*[.)–—-][ \t]+(?![ \t]*[VF](?:[\s,.;–—-]|$))/g,
      (m, ini: string, r: string) => (romano(r) ? `${ini}Item ${porExtenso(romano(r)!)}. ` : m)
    )
    // "inciso XXXV", "itens I e II", "afirmativas I, II e III": o romano vira número
    .replace(
      /(?<![\p{L}\d])((?:[Ii]ncisos?|[Ii]tens|[Ii]tem|[Aa]líneas?|[Aa]firmativas?|[Aa]firmaç(?:ão|ões)|[Aa]ssertivas?|[Pp]roposiç(?:ão|ões)|[Ss]entenças?|[Cc]apítulos?|[Tt]ítulos?|[Ss]eç(?:ão|ões)|[Ss]éculos?|[Aa]nexos?)\s+)([IVXLC]+(?:\s*(?:,|e|ou|a)\s*[IVXLC]+)*)(?![\p{L}\d])/gu,
      (m, palavra: string, lista: string) =>
        lista.split(/[^IVXLC]+/).every((r) => romano(r))
          ? `${palavra}${lista.replace(/[IVXLC]+/g, (r) => porExtenso(romano(r)!))}`
          : m
    )
    // "art. 37, II" (já lido como "artigo trinta e sete, II")
    .replace(
      /(\bartigos?\s[^,.;\n]{1,40}?,\s*)([IVXLC]+)(?![\p{L}\d])/gu,
      (m, antes: string, r: string) => (romano(r) ? `${antes}inciso ${porExtenso(romano(r)!)}` : m)
    )
    // listas soltas ("I e III, apenas", "II, III e IV"); só V é verdadeiro/falso
    .replace(/(?<![\p{L}\d])[IVX]+(?:\s*,\s*[IVX]+)*\s+(?:e|ou|a)\s+[IVX]+(?![\p{L}\d])/gu, (m) => {
      const rs = m.match(/[IVX]+/g)!
      return rs.every((r) => romano(r)) && !rs.every((r) => r === 'V')
        ? m.replace(/[IVX]+/g, (r) => porExtenso(romano(r)!))
        : m
    })
    // romano de duas letras ou mais, sozinho (II, IV, XXI)
    .replace(/(?<![\p{L}\d-])[IVX]{2,}(?![\p{L}\d-])/gu, (r) =>
      romano(r) ? porExtenso(romano(r)!) : r
    )
    // ordinais soltos: 1º, 2ª
    .replace(/\b(\d{1,2})\s?([º°ª])/g, (_, n: string, s: string) => ordinal(n, s === 'ª'))
    // porcentagem
    .replace(
      /(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d+))?\s?%/g,
      (_, i: string, d?: string) => `${d ? decimal(i, d) : porExtenso(inteiro(i))} por cento`
    )
    // contas escritas sem fórmula: "(1 + 0,1)^2", "24.000 ÷ 12", "2 × 2.000", "11²"
    .replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, (e: string) => {
      const n = [...e].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).join('')
      return n === '2' ? ' ao quadrado' : n === '3' ? ' ao cubo' : ` elevado a ${n}`
    })
    .replace(
      /[₀₁₂₃₄₅₆₇₈₉]+/g,
      (e: string) => ' ' + [...e].map((c) => '₀₁₂₃₄₅₆₇₈₉'.indexOf(c)).join('')
    )
    .replace(/\^\s?\(([^()]+)\)/g, ' elevado a $1')
    .replace(/\^\s?/g, ' elevado a ')
    .replace(/√\s?/g, 'raiz de ')
    .replace(/\s?÷\s?/g, ' dividido por ')
    .replace(/(\S)\s?[×·]\s?(?=\S)/g, '$1 vezes ')
    .replace(/\s?±\s?/g, ' mais ou menos ')
    .replace(/\s?≈\s?/g, ' aproximadamente ')
    .replace(/\s?≤\s?/g, ' menor ou igual a ')
    .replace(/\s?≥\s?/g, ' maior ou igual a ')
    .replace(/\s<\s/g, ' menor que ')
    .replace(/\s>\s/g, ' maior que ')
    .replace(/\s=\s/g, ' igual a ')
    .replace(/\s\+\s|(\d|\))\s?\+\s?(?=[\d(])/g, (_, a?: string) => `${a ?? ''} mais `)
    .replace(/\s−\s|(\d|\))\s-\s(?=[\d(])/g, (_, a?: string) => `${a ?? ''} menos `)
    // conjuntos e probabilidade: P(A ∪ B), P(A | B)
    .replace(/\s?∪\s?/g, ' união ')
    .replace(/\s?∩\s?/g, ' interseção ')
    .replace(/(\w)\s\|\s(?=\w)/g, '$1 dado ')
    // lógica: p → q, ~p, p ∧ q
    .replace(/\s?↔\s?/g, ' se e somente se ')
    .replace(/\s?(?:→|⇒)\s?/g, ' implica ')
    .replace(/\s?(?:⟹|⊢)\s?/g, ', logo, ')
    .replace(/\s?≡\s?/g, ' equivale a ')
    .replace(/\s?∧\s?/g, ' e ')
    .replace(/\s?∨\s?/g, ' ou ')
    .replace(/~\s?/g, 'não ')
    // horas e graus: 8h00, 8h50, 180°
    .replace(/\b(\d{1,2})h(\d{2})?\b/g, (_, h: string, m?: string) => {
      const hora = horaFalada(Number(h))
      return !m || m === '00' ? `${hora} ${h === '1' ? 'hora' : 'horas'}` : `${hora} e ${Number(m)}`
    })
    .replace(/(\d)\s?°(?![CF])/g, '$1 graus')
    // sinais: −2, -5, +1; módulo |k|
    .replace(/(^|[\s(,;:])[−-](?=\d)/g, '$1menos ')
    .replace(/(^|[\s(,;:])\+(?=\d)/g, '$1mais ')
    .replace(/\|(\w+)\|/g, 'módulo de $1')
    // frações: 1/2, p/100 (datas e leis já foram lidas acima)
    .replace(/(\w)\/(\d+)\b/g, '$1 sobre $2')
    .replace(/(\w)%|\s%(?=\s)/g, (_, a?: string) => `${a ?? ''} por cento`)
    .replace(/_/g, ' ')
    .replace(/\s?•\s?/g, '; ')
    .replace(/[✔✓✗✘]/g, '')
    // CAIXA ALTA de comando ("NÃO", "EXCETO") a voz pode soletrar: vira minúscula.
    // Siglas curtas ou com uma vogal só (IOF, IPCA, BNDES, ANPD) continuam soletradas;
    // as que se leem como palavra (SELIC, BACEN) a voz lê igual em minúscula.
    .replace(/\bNÃO\b|\b[A-ZÀ-Ý]{5,}\b/g, (p) =>
      p === 'NÃO' || (!/^[IVXLCDM]+$/.test(p) && (p.match(/[AEIOUÀ-ÖÙ-Ý]/g) ?? []).length >= 2)
        ? p.toLowerCase()
        : p
    )
  t = numeros(t)
  return t
    .replace(/[ \t]+/g, ' ')
    .replace(/\( /g, '(')
    .replace(/ ([,.;:])/g, '$1')
    .trim()
}

// ---------- a questão inteira ----------

const ROMANOS: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8 }

/** O que a voz lê, em falas separadas (entre elas, uma pausa): o texto de
 *  apoio, o enunciado, cada item e cada alternativa ("Alternativa A. …"). */
export function falasDaQuestao(q: Questao): string[] {
  const e = lerEnunciado(q.enunciado)
  const falas: string[] = []
  if (e.apoio) falas.push(`Texto de apoio. ${paraFala(e.apoio)}`)
  if (e.antes) falas.push(paraFala(e.antes))
  e.itens.forEach((it, i) => {
    const n = ROMANOS[it.marca.replace('.', '')] ?? i + 1
    const nome = it.marca === '( )' ? 'Afirmação' : 'Item'
    falas.push(`${nome} ${porExtenso(n)}. ${paraFala(it.texto)}`)
  })
  if (e.depois) falas.push(paraFala(e.depois))
  // certo ou errado: uma pergunta só, no lugar de "Alternativa C. Certo."
  if (ehCertoOuErrado(q)) falas.push(PERGUNTA_CERTO_OU_ERRADO)
  else
    for (const a of q.alternativas)
      falas.push(`Alternativa ${a.letra}. ${textoFaladoDaAlternativa(q, a.texto)}`)
  return falas.filter((f) => f.trim())
}

export const PERGUNTA_CERTO_OU_ERRADO = 'Certo ou errado?'

/** questão de certo ou errado: as letras são C e E */
export const ehCertoOuErrado = (q: Questao): boolean =>
  q.alternativas.map((a) => a.letra).join('') === 'CE'

/** quantas das falas da questão (as últimas) são alternativas lidas uma a uma */
export const alternativasFaladas = (q: Questao): number =>
  ehCertoOuErrado(q) ? 0 : q.alternativas.length

/** o texto de uma alternativa como a voz diz. Com itens I, II, III no
 *  enunciado, "I e II, apenas" fala os números */
function textoFaladoDaAlternativa(q: Questao, texto: string): string {
  const e = lerEnunciado(q.enunciado)
  const comRomanos =
    e.itens.some((it) => it.marca !== '( )' && it.marca !== '•') ||
    /(?:^|\n)\s*II\s*[.)–—-]\s/.test(q.enunciado)
  const t = comRomanos
    ? texto.replace(/\b[IVX]+\b/g, (r) => (romano(r) ? porExtenso(romano(r)!) : r))
    : texto
  return paraFala(t)
}

/** A resolução em voz: o gabarito, o porquê e, se errou, o engano da marcada */
/** a letra dita sozinha, do jeito que a voz do aparelho fala o nome dela
 *  ("A." solto sai como o artigo; "Á." sai como a letra) */
export const LETRA_FALADA: Record<string, string> = { A: 'Á', B: 'Bê', C: 'Cê', D: 'Dê', E: 'É' }
export const letraFalada = (l: string): string => LETRA_FALADA[l] ?? l

/** primeiro o resultado: "Acertou!" ou "Errou. Resposta certa: letra Cê."
 *  com o texto da certa (quem só ouve não lembra de cabeça o que era a C).
 *  Certo ou errado: "Errou. A afirmação está certa." */
export function veredito(q: Questao, marcada?: string | null): string {
  if (marcada && marcada === q.gabarito) return 'Acertou!'
  if (ehCertoOuErrado(q)) {
    const certa = `A afirmação está ${q.gabarito === 'C' ? 'certa' : 'errada'}.`
    return marcada ? `Errou. ${certa}` : certa
  }
  const alt = q.alternativas.find((a) => a.letra === q.gabarito)
  const texto = alt ? ` ${textoFaladoDaAlternativa(q, alt.texto)}` : ''
  const certa = `Resposta certa: letra ${letraFalada(q.gabarito)}.${texto}`
  return marcada ? `Errou. ${certa}` : certa
}

/** a primeira frase de um texto (a segunda junto, se a primeira é curta).
 *  Ponto depois de abreviação ("art.", "inc.") não corta: só depois de
 *  palavra de 4 letras ou mais, número ou parêntese. */
export function primeiraFrase(texto: string): string {
  const partes = texto.split(/(?<=(?:\p{Ll}{4,}|\d|\)|\s\p{Lu})[.!?])\s+(?=\p{Lu})/u)
  const um = partes[0] ?? ''
  return um.length < 50 && partes[1] ? `${um} ${partes[1]}` : um
}

/** Respondendo falando: o resultado e o começo da explicação. O resto vem
 *  com "explicar". `dica`: avisa disso (na primeira vez da sessão). */
export function falasCurtasDaResolucao(
  q: Questao,
  marcada?: string | null,
  dica = false
): string[] {
  const falas = [veredito(q, marcada), primeiraFrase(paraFala(q.resolucao))]
  if (dica) falas.push('Para ouvir tudo, diga “explicar”.')
  return falas.filter((f) => f.trim())
}

/** No fim, pela voz: cada questão errada (ou em branco, se conta), com o
 *  que marcou, a certa e a explicação inteira. `inicios`: onde cada uma
 *  começa nas falas ("próxima" pula para a seguinte). */
/** Voltou pela voz a uma questão já conferida: o número, o que marcou e o
 *  resultado com a certa. Não responde de novo; "explicar" lê o resto. */
export function falasAoVoltar(q: Questao, marcada: string, numero: number): string[] {
  return [`Questão ${numero}.`, `${marcaDita(q, marcada)} ${veredito(q, marcada)}`]
}

/** a marca de uma questão do simulado, dita depois de ler a questão */
export function marcaDita(q: Questao, marcada: string): string {
  return ehCertoOuErrado(q)
    ? `Você marcou ${marcada === 'C' ? 'certo' : 'errado'}.`
    : `Você marcou letra ${letraFalada(marcada)}.`
}

export function falasDasErradas(
  questoes: readonly Questao[],
  marcadas: readonly (string | null)[],
  brancoConta = false
): { falas: string[]; inicios: number[] } {
  const falas: string[] = []
  const inicios: number[] = []
  questoes.forEach((q, k) => {
    const m = marcadas[k] ?? null
    if (m === q.gabarito || (!m && !brancoConta)) return
    inicios.push(falas.length)
    const e = lerEnunciado(q.enunciado)
    const comeco = primeiraFrase(paraFala(e.antes || e.depois || q.enunciado))
    falas.push(`Questão ${k + 1}. ${comeco}`)
    const marcou = !m
      ? 'Ficou em branco.'
      : ehCertoOuErrado(q)
        ? `Você marcou ${m === 'C' ? 'certo' : 'errado'}.`
        : `Você marcou letra ${letraFalada(m)}.`
    falas.push(`${marcou} ${veredito(q, null)}`)
    if (q.resolucao.trim()) falas.push(paraFala(q.resolucao))
    const engano = m ? q.comentarios?.[m] : undefined
    if (engano) falas.push(paraFala(engano))
  })
  return { falas, inicios }
}

export function falasDaResolucao(q: Questao, marcada?: string | null): string[] {
  const falas = [veredito(q, marcada), paraFala(q.resolucao)]
  const engano = marcada && marcada !== q.gabarito ? q.comentarios?.[marcada] : undefined
  if (engano) falas.push(`Você marcou ${letraFalada(marcada!)}. ${paraFala(engano)}`)
  if (q.conceito) falas.push(paraFala(q.conceito))
  return falas.filter((f) => f.trim())
}

// ---------- ritmo: como a voz lê cada fala ----------

/** Um pedaço dito de uma vez pela voz do aparelho, com o silêncio depois. */
export interface Trecho {
  texto: string
  /** ms de silêncio antes do próximo trecho */
  pausaDepois: number
  /** tom da voz (1 = normal); a letra da alternativa sai um pouco acima */
  tom?: number
}

/** Silêncios que seguem a estrutura da questão: curto dentro do enunciado,
 *  longo antes da primeira alternativa (hora de pensar), médio entre elas. */
export const PAUSAS = {
  dentro: 400,
  antesDasAlternativas: 1000,
  entreAlternativas: 600,
  depoisDaLetra: 200
} as const

export const TOM_DA_LETRA = 1.12

/** Velocidades da voz, como aparecem no botão. O 1× é um pouco mais lento
 *  que a voz do aparelho (texto de concurso a 1 de verdade corre demais);
 *  as outras seguem a mesma proporção. */
export const VELOCIDADES_DA_VOZ = [0.75, 1, 1.25, 1.5, 1.75] as const
export const BASE_DA_VOZ = 0.9

/** a taxa que vai para a voz do aparelho */
export const taxaDaVoz = (v: number): number => Math.round(v * BASE_DA_VOZ * 1000) / 1000

/** as pausas acompanham a velocidade: em 1,5× ficam 1,5× mais curtas */
export const pausaNaVelocidade = (ms: number, v: number): number => Math.round(ms / v)

/** A velocidade guardada. A antiga guardava a taxa da voz (0,9 era o padrão):
 *  vai para a opção nova de taxa mais próxima. */
export function velocidadeGuardada(nova: string | null, antiga: string | null): number {
  const n = Number(nova)
  if (nova && (VELOCIDADES_DA_VOZ as readonly number[]).includes(n)) return n
  const taxa = Number(antiga)
  if (!antiga || !(taxa > 0)) return 1
  return VELOCIDADES_DA_VOZ.reduce((melhor, v) =>
    Math.abs(taxaDaVoz(v) - taxa) < Math.abs(taxaDaVoz(melhor) - taxa) ? v : melhor
  )
}

const ALTERNATIVA = /^Alternativa ([A-E])\.\s+([\s\S]*)$/

/** As falas viram trechos: "Alternativa C. texto" vira "Cê." (num tom
 *  um pouco acima, com uma pausa curta) e depois o texto. Cada fala continua
 *  sendo uma fala só para a tela (destaque e contagem), o ritmo é da voz. */
export function ritmo(falas: string[]): Trecho[][] {
  const eAlternativa = (f: string | undefined): boolean => !!f && ALTERNATIVA.test(f)
  return falas.map((fala, i) => {
    const proxima = falas[i + 1]
    const pausa = eAlternativa(proxima)
      ? eAlternativa(fala)
        ? PAUSAS.entreAlternativas
        : PAUSAS.antesDasAlternativas
      : PAUSAS.dentro
    const m = ALTERNATIVA.exec(fala)
    if (!m) return [{ texto: fala, pausaDepois: pausa }]
    return [
      { texto: `${letraFalada(m[1])}.`, pausaDepois: PAUSAS.depoisDaLetra, tom: TOM_DA_LETRA },
      { texto: m[2], pausaDepois: pausa }
    ]
  })
}
