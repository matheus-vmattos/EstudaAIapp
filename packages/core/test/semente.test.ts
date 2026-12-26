import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { daLinha, type LinhaDoBanco } from '../src/bancoCompartilhado'
import { HABILIDADES, lerRespostaDaIa } from '../src/questoes'

/** Portão do conteúdo curado que vai para o banco compartilhado
 *  (supabase/semente/*.json, gravado com public.semear_questoes). */

const PASTA = join(__dirname, '../../../supabase/semente')
const arquivos = readdirSync(PASTA).filter((a) => a.endsWith('.json'))
const LETRAS = ['A', 'B', 'C', 'D', 'E']

interface Semente {
  chave: string
  tipo: string | null
  formato: 'multipla' | 'certo_errado'
  materia: string
  areas: string[]
  assunto: string
  nivel: string
  enunciado: string
  alternativas: Record<string, string>
  gabarito: string
  resolucao: string
  comentarios: Record<string, string>
  enganos: Record<string, string>
  conceito: string
  habilidade: string
  fontes: string[]
}

/** "R$ 1.234,50", "0,75", "−4", "11/12", "8h36", "135 minutos" → número */
function numero(t: string): number | null {
  const s = t
    .replace(/^R\$\s/, '')
    .replace(/\s(minutos|horas|cm|m)$/, '')
    .replace('−', '-')
  let m = /^(-?\d+)\/(\d+)$/.exec(s)
  if (m) return Number(m[1]) / Number(m[2])
  m = /^(\d+)h(\d{2})$/.exec(s)
  if (m) return Number(m[1]) * 60 + Number(m[2])
  if (/^-?\d{1,3}(\.\d{3})*(,\d+)?$|^-?\d+(,\d+)?$/.test(s))
    return Number(s.replace(/\./g, '').replace(',', '.'))
  return null
}

describe.each(arquivos)('semente %s', (arquivo) => {
  const dados = JSON.parse(readFileSync(join(PASTA, arquivo), 'utf8')) as {
    fontes: string[]
    questoes: Semente[]
  }
  const qs = dados.questoes

  it('lista as fontes conferidas', () => {
    expect(dados.fontes.length).toBeGreaterThan(0)
    for (const q of qs) expect(q.fontes.length, q.chave).toBeGreaterThan(0)
  })

  it('chaves únicas e no formato do banco', () => {
    expect(new Set(qs.map((q) => q.chave)).size).toBe(qs.length)
    for (const q of qs) expect(q.chave).toMatch(/^[a-z0-9-]{3,80}$/)
  })

  it('toda questão lê no app como resposta de IA (o mesmo leitor)', () => {
    const lida = lerRespostaDaIa(JSON.stringify({ questoes: qs }))
    expect(lida.ok ? '' : lida.erro).toBe('')
    if (lida.ok) expect(lida.questoes).toHaveLength(qs.length)
  })

  it('cabe nas regras do banco (as mesmas checagens da migração)', () => {
    for (const q of qs) {
      expect(Object.keys(q.alternativas).sort(), q.chave).toEqual(
        q.formato === 'multipla' ? LETRAS : ['C', 'E']
      )
      expect(Object.keys(q.alternativas), q.chave).toContain(q.gabarito)
      for (const t of Object.values(q.alternativas)) expect(t.trim().length).toBeGreaterThan(0)
      expect(q.enunciado.length).toBeGreaterThanOrEqual(10)
      expect(q.resolucao.length).toBeGreaterThanOrEqual(10)
      for (const k of Object.keys(q.comentarios)) expect(LETRAS).toContain(k)
      expect(Object.keys(q.enganos), q.chave).not.toContain(q.gabarito)
      for (const a of q.areas) expect(a).toMatch(/^[a-z][a-z-]{1,40}$/)
      expect(['facil', 'medio', 'dificil']).toContain(q.nivel)
      expect(HABILIDADES as readonly string[]).toContain(q.habilidade)
    }
  })

  it('comenta todas as letras', () => {
    for (const q of qs) expect(Object.keys(q.comentarios).sort(), q.chave).toEqual(LETRAS)
  })

  it('sem LaTeX: o celular não desenha fórmulas', () => {
    for (const q of qs) {
      const tudo = [q.enunciado, q.resolucao, q.conceito, ...Object.values(q.alternativas)].join(
        ' '
      )
      // $ só como em R$; nada de \frac, \sqrt...
      expect(tudo, q.chave).not.toMatch(/(?<!R)\$|\\[a-z]+/)
    }
  })

  it('alternativas numéricas em ordem crescente', () => {
    let numericas = 0
    for (const q of qs) {
      const ns = LETRAS.map((l) => numero(q.alternativas[l] ?? ''))
      if (ns.some((n) => n === null)) continue
      numericas++
      const v = ns as number[]
      for (let i = 1; i < v.length; i++)
        expect(v[i], `${q.chave} ${LETRAS[i]}`).toBeGreaterThan(v[i - 1])
    }
    // o leitor de números não pode deixar questão numérica de fora sem avisar
    const esperadas: Record<string, number> = { 'nivelamento-matematica-logica.json': 28 }
    if (arquivo in esperadas) expect(numericas).toBe(esperadas[arquivo])
  })

  it('gabaritos espalhados entre A e E', () => {
    const conta = LETRAS.map((l) => qs.filter((q) => q.gabarito === l).length)
    expect(Math.max(...conta) - Math.min(...conta)).toBeLessThanOrEqual(1)
  })

  it('aparece na matéria certa dos editais do catálogo', () => {
    for (const q of qs) {
      const linha = {
        ...q,
        id: q.chave,
        materia_chave: '',
        banca: null,
        catalogo_id: null,
        origem: 'curada',
        situacao: 'publica',
        respostas_n: 0,
        acertos_n: 0
      } as unknown as LinhaDoBanco
      const banestes = daLinha(linha, [
        'Português',
        'Matemática e Raciocínio Lógico',
        'Matemática Financeira'
      ])
      expect(banestes.materia, q.chave).toBe('Matemática e Raciocínio Lógico')
    }
  })
})
