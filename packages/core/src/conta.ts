/**
 * A conta digitada no quadro de contas: "2000 × 1,1^2" → 2420.
 *
 * Um avaliador próprio, sem eval: números com vírgula decimal (o ponto
 * separa milhar), + − × ÷ ^ %, parênteses. O % segue a calculadora do
 * celular: "2000 + 10%" é 2200; sozinho, "15%" é 0,15.
 */

export type ResultadoDaConta = { ok: true; valor: number; texto: string } | { ok: false }

type Token = { tipo: 'num'; v: number } | { tipo: 'op'; v: string }

const OPERADORES: Record<string, string> = {
  '+': '+',
  '-': '-',
  '−': '-',
  '–': '-',
  '*': '*',
  '×': '*',
  x: '*',
  X: '*',
  '·': '*',
  '/': '/',
  '÷': '/',
  ':': '/',
  '^': '^',
  '%': '%',
  '(': '(',
  ')': ')',
  '[': '(',
  ']': ')'
}

/** "2.000" e "1.234,5" (milhar com ponto); "1,1" e, sem vírgula, "1.1" */
export function lerNumero(s: string): number | null {
  let limpo: string
  if (s.includes(',')) {
    if (s.indexOf(',') !== s.lastIndexOf(',')) return null
    const [inteira, decimal] = s.split(',')
    if (inteira.includes('.') && !/^\d{1,3}(\.\d{3})+$/.test(inteira)) return null
    if (decimal.includes('.')) return null
    limpo = `${inteira.replace(/\./g, '') || '0'}.${decimal}`
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) limpo = s.replace(/\./g, '')
  else if ((s.match(/\./g) ?? []).length <= 1) limpo = s.startsWith('.') ? `0${s}` : s
  else return null
  if (limpo.endsWith('.')) limpo = limpo.slice(0, -1)
  const v = Number(limpo)
  return Number.isFinite(v) ? v : null
}

function tokens(texto: string): Token[] | null {
  const saida: Token[] = []
  let k = 0
  while (k < texto.length) {
    const c = texto[k]
    if (/\s/.test(c)) {
      k++
      continue
    }
    const numero = /^(\d[\d.,]*|[.,]\d[\d.,]*)/.exec(texto.slice(k))
    if (numero) {
      const v = lerNumero(numero[0].replace(/^,/, '0,'))
      if (v === null) return null
      saida.push({ tipo: 'num', v })
      k += numero[0].length
      continue
    }
    const op = OPERADORES[c]
    if (!op) return null
    saida.push({ tipo: 'op', v: op })
    k++
  }
  return saida
}

class Leitor {
  k = 0
  constructor(private readonly ts: Token[]) {}
  private espiar(): Token | undefined {
    return this.ts[this.k]
  }
  private eOp(v: string): boolean {
    const t = this.espiar()
    return t?.tipo === 'op' && t.v === v
  }
  fim(): boolean {
    return this.k >= this.ts.length
  }

  // soma e subtração; "a + b%" é a + a·b/100, como na calculadora
  expressao(): number {
    let v = this.termo().v
    while (this.eOp('+') || this.eOp('-')) {
      const sinal = (this.ts[this.k++] as Token).v
      const d = this.termo()
      const parcela = d.porcento ? v * d.v : d.v
      v = sinal === '+' ? v + parcela : v - parcela
    }
    return v
  }

  // multiplicação e divisão; porcento = o termo é só "n%"
  private termo(): { v: number; porcento: boolean } {
    const inicio = this.k
    let v = this.unario()
    let sozinho = true
    while (this.eOp('*') || this.eOp('/')) {
      sozinho = false
      const op = (this.ts[this.k++] as Token).v
      const d = this.unario()
      if (op === '/' && d === 0) throw new Error('divisão por zero')
      v = op === '*' ? v * d : v / d
    }
    const porcento = sozinho && this.k - inicio === 2 && this.ts[inicio + 1]?.v === '%'
    return { v, porcento }
  }

  // -2^2 é -4, como no papel
  private unario(): number {
    if (this.eOp('-')) {
      this.k++
      return -this.unario()
    }
    if (this.eOp('+')) {
      this.k++
      return this.unario()
    }
    return this.potencia()
  }

  private potencia(): number {
    const base = this.posfixo()
    if (!this.eOp('^')) return base
    this.k++
    return base ** this.unario()
  }

  private posfixo(): number {
    let v = this.primario()
    while (this.eOp('%')) {
      this.k++
      v /= 100
    }
    return v
  }

  private primario(): number {
    const t = this.espiar()
    if (!t) throw new Error('faltou número')
    if (t.tipo === 'num') {
      this.k++
      return t.v
    }
    if (t.v === '(') {
      this.k++
      const v = this.expressao()
      // parêntese que ficou aberto no fim da linha conta como fechado
      if (this.eOp(')')) this.k++
      else if (!this.fim()) throw new Error('parêntese')
      return v
    }
    throw new Error('inesperado')
  }
}

/** escreve como no Brasil: 2.420 · 0,3333 · 1.795,86 */
export function escreverNumero(v: number): string {
  const casas = Math.abs(v) >= 1 ? 4 : 6
  let s = v.toFixed(casas)
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '')
  if (s === '-0') s = '0'
  const negativo = s.startsWith('-')
  const [inteira, decimal] = (negativo ? s.slice(1) : s).split('.')
  const milhar = inteira.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${negativo ? '-' : ''}${milhar}${decimal ? `,${decimal}` : ''}`
}

/** a conta da linha; o que vier depois de "=" é anotação e fica de fora */
export function fazerConta(linha: string): ResultadoDaConta {
  const conta = linha.split('=')[0]
  if (!conta.trim()) return { ok: false }
  const ts = tokens(conta)
  if (!ts?.length) return { ok: false }
  try {
    const leitor = new Leitor(ts)
    const valor = leitor.expressao()
    if (!leitor.fim() || !Number.isFinite(valor) || Math.abs(valor) >= 1e15) return { ok: false }
    return { ok: true, valor, texto: escreverNumero(valor) }
  } catch {
    return { ok: false }
  }
}
