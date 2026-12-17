/** Fórmula LaTeX em texto comum para a tela do celular (sem KaTeX):
 *  "\dfrac{J}{C \cdot t}" → "J/(C · t)", "(1+i)^{n}" → "(1+i)ⁿ".
 *  ponytail: cobre o que os cartões e questões da caixa usam; comando
 *  desconhecido perde só a barra. */

const SOBRESCRITO: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  '−': '⁻',
  '(': '⁽',
  ')': '⁾',
  n: 'ⁿ',
  i: 'ⁱ',
  t: 'ᵗ',
  k: 'ᵏ',
  x: 'ˣ'
}
const SUBSCRITO: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
  '(': '₍',
  ')': '₎',
  n: 'ₙ',
  i: 'ᵢ',
  t: 'ₜ',
  k: 'ₖ',
  x: 'ₓ',
  a: 'ₐ',
  e: 'ₑ',
  o: 'ₒ'
}

const COMANDOS: Record<string, string> = {
  cdot: '·',
  times: '×',
  div: '÷',
  approx: '≈',
  cong: '≅',
  equiv: '≡',
  neq: '≠',
  ne: '≠',
  le: '≤',
  leq: '≤',
  ge: '≥',
  geq: '≥',
  pm: '±',
  infty: '∞',
  neg: '~',
  wedge: '∧',
  vee: '∨',
  to: '→',
  rightarrow: '→',
  Rightarrow: '⇒',
  leftrightarrow: '↔',
  Leftrightarrow: '⇔',
  iff: '⇔',
  cap: '∩',
  cup: '∪',
  in: '∈',
  notin: '∉',
  subset: '⊂',
  emptyset: '∅',
  sum: 'Σ',
  prod: 'Π',
  sigma: 'σ',
  Sigma: 'Σ',
  mu: 'μ',
  lambda: 'λ',
  Delta: 'Δ',
  delta: 'δ',
  alpha: 'α',
  beta: 'β',
  pi: 'π',
  theta: 'θ',
  rho: 'ρ',
  ln: 'ln',
  log: 'log',
  cdots: '⋯',
  ldots: '…',
  dots: '…',
  '%': '%',
  ',': ' ',
  ';': ' ',
  '!': '',
  quad: '\u2003',
  qquad: '\u2003\u2003',
  left: '',
  right: '',
  displaystyle: ''
}

/** operadores entre dois termos: ganham espaço dos dois lados */
const BINARIOS = new Set([
  'cdot',
  'times',
  'div',
  'approx',
  'cong',
  'equiv',
  'neq',
  'ne',
  'le',
  'leq',
  'ge',
  'geq',
  'pm',
  'wedge',
  'vee',
  'to',
  'rightarrow',
  'Rightarrow',
  'leftrightarrow',
  'Leftrightarrow',
  'iff',
  'cap',
  'cup',
  'in',
  'notin',
  'subset'
])

function grupo(s: string, i: number): { dentro: string; fim: number } {
  let nivel = 0
  for (let j = i; j < s.length; j++) {
    if (s[j] === '{') nivel++
    else if (s[j] === '}' && --nivel === 0) return { dentro: s.slice(i + 1, j), fim: j + 1 }
  }
  return { dentro: s.slice(i + 1), fim: s.length }
}

function argumento(s: string, i: number): { dentro: string; fim: number } {
  while (s[i] === ' ') i++
  if (s[i] === '{') return grupo(s, i)
  if (s[i] === '\\') {
    const m = /^\\[a-zA-Z]+/.exec(s.slice(i))
    if (m) return { dentro: m[0], fim: i + m[0].length }
  }
  return { dentro: s[i] ?? '', fim: i + 1 }
}

/** só um termo (sem operador solto): não precisa de parênteses na fração */
const simples = (t: string): boolean =>
  /^[\p{L}\p{N},.¹²³⁰⁴-⁹ⁿ₀-₉]+$/u.test(t) || /^\(.*\)$/.test(t)
const envolver = (t: string): string => (simples(t) ? t : `(${t})`)

function indice(t: string, mapa: Record<string, string>, marca: string): string {
  const chars = [...t]
  if (chars.length && chars.every((c) => mapa[c])) return chars.map((c) => mapa[c]).join('')
  return chars.length === 1 ? `${marca}${t}` : `${marca}(${t})`
}

export function latexParaTexto(latex: string): string {
  const s = latex.replace(/\{,\}/g, ',')
  let saida = ''
  let i = 0
  while (i < s.length) {
    const c = s[i]
    if (c === '\\') {
      const m = /^\\([a-zA-Z]+|.)/.exec(s.slice(i))
      const nome = m ? m[1] : ''
      i += nome.length + 1
      if (nome === 'frac' || nome === 'dfrac' || nome === 'tfrac') {
        const a = argumento(s, i)
        const b = argumento(s, a.fim)
        saida += `${envolver(latexParaTexto(a.dentro).trim())}/${envolver(latexParaTexto(b.dentro).trim())}`
        i = b.fim
      } else if (nome === 'sqrt') {
        const a = argumento(s, i)
        saida += `√${envolver(latexParaTexto(a.dentro).trim())}`
        i = a.fim
      } else if (nome === 'text' || nome === 'mathrm' || nome === 'textbf' || nome === 'mathbf') {
        const a = argumento(s, i)
        saida += a.dentro
        i = a.fim
      } else if (nome === 'bar' || nome === 'overline') {
        const a = argumento(s, i)
        saida += `${latexParaTexto(a.dentro)}̄`
        i = a.fim
      } else {
        const simbolo = COMANDOS[nome] ?? nome
        saida += BINARIOS.has(nome) ? ` ${simbolo} ` : simbolo
        // no LaTeX, o espaço depois de um comando só separa ("\\neg p" é "~p")
        if (/^[a-zA-Z]/.test(nome)) while (s[i] === ' ') i++
      }
    } else if (c === '^' || c === '_') {
      const a = argumento(s, i + 1)
      const dentro = latexParaTexto(a.dentro).trim()
      saida += c === '^' ? indice(dentro, SOBRESCRITO, '^') : indice(dentro, SUBSCRITO, '_')
      i = a.fim
    } else if (c === '{' || c === '}') i++
    else {
      saida += c
      i++
    }
  }
  return saida.replace(/[ \t]+/g, ' ').trim()
}
