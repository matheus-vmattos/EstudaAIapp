import { diasAte, type PacoteDeEdital } from './edital'

/** O ritmo que a pessoa escolheu no cadastro */
export interface Ritmo {
  minutosPorDia: number
  /** um por dia, de segunda (0) a domingo (6) */
  dias: boolean[]
}

export interface PrioridadeDoPlano {
  nome: string
  questoes: number
  /** fração da nota final (0 a 1) */
  fracao: number
  /** pontos na nota final quando a nota vai de 0 a 10; null se a prova não é assim (ENEM) */
  pontos: number | null
}

export interface PlanoInicial {
  /** null quando ainda não tem data */
  diasAteAProva: number | null
  /** horas de estudo até a prova, no ritmo escolhido; null sem data */
  horasAteAProva: number | null
  horasPorSemana: number
  materias: number
  /** da que mais vale para a que menos vale */
  prioridades: PrioridadeDoPlano[]
}

/** Quanto cada matéria vale na nota final. As matérias com o mesmo peso
 *  formam uma prova (ex.: Gerais ×1, Específicos ×2), como no app de PC. */
export function fracaoDaNota(e: PacoteDeEdital): number[] {
  const porPeso = new Map<number, number>()
  for (const m of e.materias) porPeso.set(m.peso, (porPeso.get(m.peso) ?? 0) + m.questoes)
  const somaDosPesos = [...porPeso.keys()].reduce((a, p) => a + p, 0)
  return e.materias.map((m) => {
    const daProva = porPeso.get(m.peso) ?? 0
    return daProva && somaDosPesos ? ((m.questoes / daProva) * m.peso) / somaDosPesos : 0
  })
}

/** dias de estudo entre hoje (inclusive) e a véspera da prova */
function diasDeEstudo(dias: number, ritmo: Ritmo, hoje: Date): number {
  let n = 0
  for (let i = 0; i < dias; i++) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + i)
    const segundaZero = (d.getDay() + 6) % 7
    if (ritmo.dias[segundaZero]) n++
  }
  return n
}

/** O plano que aparece no fim do cadastro: só regras, sem IA */
export function planoInicial(
  e: PacoteDeEdital,
  ritmo: Ritmo,
  opcoes: { notaDe0a10: boolean },
  hoje = new Date()
): PlanoInicial {
  const fracoes = fracaoDaNota(e)
  const dias = diasAte(e.dataProva, hoje)
  const horasPorDia = ritmo.minutosPorDia / 60
  const diasNaSemana = ritmo.dias.filter(Boolean).length
  return {
    diasAteAProva: dias,
    horasAteAProva:
      dias === null || dias < 0 ? null : Math.round(diasDeEstudo(dias, ritmo, hoje) * horasPorDia),
    horasPorSemana: Math.round(diasNaSemana * horasPorDia * 10) / 10,
    materias: e.materias.length,
    prioridades: e.materias
      .map((m, i) => ({
        nome: m.nome,
        questoes: m.questoes,
        fracao: fracoes[i],
        pontos: opcoes.notaDe0a10 ? Math.round(fracoes[i] * 1000) / 100 : null
      }))
      .sort((a, b) => b.fracao - a.fracao)
  }
}

/** "24/01/2027" → "2027-01-24"; null se a data não existe */
export function dataBrParaIso(texto: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim())
  if (!m) return null
  const [d, mes, ano] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const data = new Date(ano, mes - 1, d)
  if (data.getFullYear() !== ano || data.getMonth() !== mes - 1 || data.getDate() !== d) return null
  return `${m[3]}-${m[2]}-${m[1]}`
}

/** "2027-01-24" → "24/01/2027" ("" se vazio ou inválido) */
export function isoParaDataBr(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

/** máscara enquanto digita: "2401" → "24/01" */
export function mascararData(texto: string): string {
  const n = texto.replace(/\D/g, '').slice(0, 8)
  return [n.slice(0, 2), n.slice(2, 4), n.slice(4)].filter(Boolean).join('/')
}

/** nota mínima digitada: "6,00" → 6; null se vazio ou não é número de 0 a 1000 */
export function lerNota(texto: string): number | null {
  const n = Number(texto.trim().replace(',', '.'))
  return texto.trim() !== '' && Number.isFinite(n) && n >= 0 && n <= 1000 ? n : null
}
