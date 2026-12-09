/** Exercícios do professor (canvas "Gabriel · exercícios do professor"): a
 *  tarefa da escola entra no app (foto ou texto pela IA da pessoa, ou
 *  digitada um por um), um adulto confere e a criança responde digitando,
 *  com correção na hora e uma dica quando erra. Tudo fica só com o dono:
 *  nunca vai para o banco compartilhado de questões. */

import type { PacoteDeEdital } from './edital'
import { lerObjeto, objetosDaLista } from './gerarComIa'
import { semAcento } from './texto'

export interface Crianca {
  nome: string
  /** "4º ano" */
  ano: string
  /** quando o adulto marcou a autorização (LGPD, art. 14) */
  autorizadoEm: string
}

/** guardado no edital do objetivo 'escola'; crianca null: a própria pessoa */
export interface PerfilEscola {
  crianca: Crianca | null
}

export type DeQuem = 'professor' | 'ia'

export interface ExercicioNovo {
  enunciado: string
  /** uma ou mais respostas aceitas, separadas por "|" */
  resposta: string
  unidade: string | null
  dica: string | null
  /** da folha (ou digitada por quem cadastrou) ou da IA */
  deQuem: DeQuem
  /** a da IA fica marcada até um adulto conferir */
  conferido: boolean
}

export interface Exercicio extends ExercicioNovo {
  id: string
  listaId: string
  n: number
}

export interface ListaDeExercicios {
  id: string
  nome: string
  criadaEm: string
  exercicios: Exercicio[]
}

export interface Tentativa {
  id: string
  exercicioId: string
  digitada: string
  certa: boolean
  quando: string
}

export const MAX_EXERCICIOS = 30
const LIMITES = { enunciado: 3000, resposta: 200, unidade: 40, dica: 1000, nome: 120 }

/** os anos do fundamental para a escolha rápida (dá para digitar outro) */
export const ANOS = ['1º ano', '2º ano', '3º ano', '4º ano', '5º ano', '6º ano', '7º ano']

// ---------- o objetivo ----------

export function perfilEscola(edital: unknown): PerfilEscola | null {
  const e = (edital as { escola?: { crianca?: Partial<Crianca> | null } } | null)?.escola
  if (!e || typeof e !== 'object') return null
  const c = e.crianca
  if (
    c &&
    typeof c.nome === 'string' &&
    c.nome.trim() &&
    typeof c.ano === 'string' &&
    typeof c.autorizadoEm === 'string'
  )
    return { crianca: { nome: c.nome.trim(), ano: c.ano.trim(), autorizadoEm: c.autorizadoEm } }
  return { crianca: null }
}

export const ehCrianca = (edital: unknown): boolean => !!perfilEscola(edital)?.crianca

/** "Gabriel · 4º ano"; sem criança, "Tarefa da escola" */
export function tituloDaEscola(c: Pick<Crianca, 'nome' | 'ano'> | null): string {
  if (!c) return 'Tarefa da escola'
  return [c.nome.trim(), c.ano.trim()].filter(Boolean).join(' · ')
}

/** O edital do objetivo 'escola': sem matérias (as listas são do dono e não
 *  puxam o banco compartilhado), só o perfil. */
export function editalEscola(p: PerfilEscola): PacoteDeEdital {
  return {
    nome: tituloDaEscola(p.crianca),
    banca: '',
    dataProva: '',
    materias: [],
    escola: p
  }
}

// ---------- conferir a resposta ----------

const normal = (s: string): string =>
  semAcento(s)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.!]+$/, '')
    .trim()

/** um número escrito do jeito brasileiro: "63", "1.000", "2,5", "-3" */
export function comoNumero(s: string): number | null {
  const t = s.replace(/\s/g, '')
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'))
  if (/^-?\d+(,\d+)?$/.test(t)) return Number(t.replace(',', '.'))
  if (/^-?\d+\.\d+$/.test(t)) return Number(t)
  return null
}

export function respostasAceitas(resposta: string): string[] {
  return resposta
    .split('|')
    .map((r) => r.trim())
    .filter(Boolean)
}

const ehNumerica = (r: string): boolean => comoNumero(r) !== null

/** o número de "63 figurinhas", "R$ 5,00" ou "63": só quando há um número só */
function numeroDoDigitado(d: string): number | null {
  const direto = comoNumero(d)
  if (direto !== null) return direto
  const achados = d.match(/-?\d[\d.,]*/g)
  if (!achados || achados.length !== 1) return null
  return comoNumero(achados[0]!.replace(/[.,]$/, ''))
}

/** Acertou? Número vale pelo valor (63 = 63,0 = "63 figurinhas"); palavra,
 *  sem ligar para acento, maiúscula e espaço. */
export function conferir(
  digitada: string,
  e: Pick<ExercicioNovo, 'resposta' | 'unidade'>
): boolean {
  let d = digitada.trim()
  if (!d) return false
  const unidade = e.unidade?.trim()
  if (unidade && normal(d).endsWith(` ${normal(unidade)}`))
    d = d.slice(0, d.length - unidade.length).trim()
  for (const certa of respostasAceitas(e.resposta)) {
    const n = comoNumero(certa)
    if (n !== null) {
      const m = numeroDoDigitado(d)
      if (m !== null && Math.abs(m - n) < 1e-9) return true
    } else if (normal(d) === normal(certa)) return true
  }
  return false
}

/** o teclado da resposta: só números (com vírgula e com o sinal de menos
 *  quando a resposta tem) ou letras */
export function tecladoDe(e: Pick<ExercicioNovo, 'resposta'>): {
  tipo: 'numeros' | 'letras'
  virgula: boolean
  menos: boolean
} {
  const aceitas = respostasAceitas(e.resposta)
  if (aceitas.length && aceitas.some(ehNumerica)) {
    const nums = aceitas.filter(ehNumerica)
    return {
      tipo: 'numeros',
      virgula: nums.some((r) => !Number.isInteger(comoNumero(r)!) || /,/.test(r)),
      menos: nums.some((r) => comoNumero(r)! < 0)
    }
  }
  return { tipo: 'letras', virgula: false, menos: false }
}

/** As teclas do teclado de números, de 3 em 3: 1–9, apagar, 0 e, quando
 *  precisa, a vírgula e o menos (vazio: espaço sem tecla). */
export function teclasDe(t: { virgula: boolean; menos: boolean }): string[] {
  const teclas = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'apagar', '0']
  if (t.virgula) teclas.push(',')
  if (t.menos) teclas.push('menos')
  while (teclas.length % 3) teclas.push('')
  return teclas
}

/** O que fica digitado depois de uma tecla. O menos troca o sinal (vai
 *  sempre na frente); a vírgula entra uma vez só. */
export function digitar(atual: string, tecla: string, max = 12): string {
  if (tecla === 'apagar') return atual.slice(0, -1)
  if (tecla === 'menos') return atual.startsWith('-') ? atual.slice(1) : `-${atual}`.slice(0, max)
  if (tecla === ',' && atual.includes(',')) return atual
  return (atual + tecla).slice(0, max)
}

/** a resposta para mostrar: a primeira aceita */
export const respostaPrincipal = (e: Pick<ExercicioNovo, 'resposta'>): string =>
  respostasAceitas(e.resposta)[0] ?? ''

// ---------- andamento ----------

export interface SituacaoDaLista {
  total: number
  /** com uma tentativa certa */
  feitos: number
  /** certos na primeira tentativa (a "nota" da lista) */
  dePrimeira: number
  comecada: boolean
  terminada: boolean
  /** posição (0...) do primeiro ainda não acertado; null se terminou */
  proximo: number | null
}

export function situacaoDaLista(
  lista: ListaDeExercicios,
  tentativas: readonly Tentativa[]
): SituacaoDaLista {
  const porExercicio = new Map<string, Tentativa[]>()
  for (const t of tentativas) {
    const l = porExercicio.get(t.exercicioId)
    if (l) l.push(t)
    else porExercicio.set(t.exercicioId, [t])
  }
  let feitos = 0
  let dePrimeira = 0
  let comecada = false
  let proximo: number | null = null
  lista.exercicios.forEach((e, i) => {
    const ts = (porExercicio.get(e.id) ?? []).sort((a, b) => a.quando.localeCompare(b.quando))
    if (ts.length) comecada = true
    if (ts[0]?.certa) dePrimeira++
    if (ts.some((t) => t.certa)) feitos++
    else if (proximo === null) proximo = i
  })
  const total = lista.exercicios.length
  return { total, feitos, dePrimeira, comecada, terminada: total > 0 && feitos === total, proximo }
}

/** a nota da lista: "9/10" */
export const notaDaLista = (s: SituacaoDaLista): string => `${s.dePrimeira}/${s.total}`

/** as listas por fazer primeiro (a mais nova antes), depois as feitas */
export function ordenarListas(
  listas: readonly ListaDeExercicios[],
  tentativas: readonly Tentativa[]
): { porFazer: ListaDeExercicios[]; feitas: ListaDeExercicios[] } {
  const novas = [...listas].sort((a, b) => b.criadaEm.localeCompare(a.criadaEm))
  const porFazer: ListaDeExercicios[] = []
  const feitas: ListaDeExercicios[] = []
  for (const l of novas) (situacaoDaLista(l, tentativas).terminada ? feitas : porFazer).push(l)
  return { porFazer, feitas }
}

/** nome sugerido: "Tarefa de 9/12" */
export function nomePadrao(hoje = new Date()): string {
  return `Tarefa de ${hoje.getDate()}/${hoje.getMonth() + 1}`
}

/** "Matemática · tarefa de 9/12" → "MATEMÁTICA" (o cabeçalho da questão) */
export const cabecalhoDaLista = (nome: string): string =>
  (nome.split('·')[0] ?? nome).trim().toUpperCase()

// ---------- um exercício ----------

const texto = (v: unknown): string =>
  typeof v === 'string'
    ? v.trim()
    : typeof v === 'number' && Number.isFinite(v)
      ? String(v).replace('.', ',')
      : Array.isArray(v)
        ? v
            .map((x) => texto(x))
            .filter(Boolean)
            .join('|')
        : ''

/** Confere um exercício (da IA ou digitado). Volta o motivo, se não serve. */
export function validarExercicio(
  e: Pick<ExercicioNovo, 'enunciado' | 'resposta'> & Partial<ExercicioNovo>
): { ok: true; exercicio: ExercicioNovo } | { ok: false; motivo: string } {
  const enunciado = e.enunciado.trim()
  const resposta = respostasAceitas(e.resposta).join('|')
  const unidade = e.unidade?.trim() || null
  const dica = e.dica?.trim() || null
  if (enunciado.length < 3) return { ok: false, motivo: 'sem a pergunta' }
  if (enunciado.length > LIMITES.enunciado) return { ok: false, motivo: 'pergunta longa demais' }
  if (!resposta) return { ok: false, motivo: 'sem a resposta' }
  if (resposta.length > LIMITES.resposta) return { ok: false, motivo: 'resposta longa demais' }
  if (unidade && unidade.length > LIMITES.unidade)
    return { ok: false, motivo: 'unidade longa demais' }
  const deQuem: DeQuem = e.deQuem === 'ia' ? 'ia' : 'professor'
  return {
    ok: true,
    exercicio: {
      enunciado,
      resposta,
      unidade,
      dica: dica ? dica.slice(0, LIMITES.dica) : null,
      deQuem,
      conferido: deQuem === 'professor' || e.conferido === true
    }
  }
}

export const nomeValido = (nome: string): string | null => {
  const n = nome.trim()
  return n.length >= 1 && n.length <= LIMITES.nome ? n : null
}

// ---------- o pedido à IA e o que volta ----------

export type FonteDosExercicios = 'foto' | 'texto'

/** O pedido que a pessoa leva para a IA dela junto com a foto ou o texto. */
export function pedidoDeExercicios(o: { fonte: FonteDosExercicios; ano: string | null }): string {
  const quem = o.ano ? `um aluno do ${o.ano} do ensino fundamental` : 'um aluno'
  const deOnde =
    o.fonte === 'foto'
      ? 'Junto com esta mensagem vai a foto da folha de exercícios que o professor passou.'
      : 'Logo abaixo desta mensagem está o texto dos exercícios que o professor passou.'
  return [
    'Você vai me ajudar a passar a tarefa da escola para o app EstudaAI, onde ela vai ser feita com correção na hora.',
    deOnde,
    `Quem vai fazer: ${quem}.`,
    '',
    'Para cada exercício, na ordem da folha:',
    '1. "enunciado": copie a pergunta inteira, do jeito que está. Se ela depende de um desenho ou de uma tabela, escreva em palavras o que é preciso para responder. Exercício com itens (a, b, c) vira um exercício para cada item.',
    '2. "resposta": curta, só o número ou a palavra (sem a conta). Se a folha já traz a resposta ou o gabarito, use a da folha e marque "da_folha": true. Se não traz, resolva com cuidado, confira a conta e marque "da_folha": false. Se mais de um jeito de escrever estiver certo, separe com | (ex.: "63|sessenta e três").',
    '3. "unidade": a palavra que vem depois do número na resposta (ex.: "figurinhas", "cm", "reais"), ou "" se não tiver.',
    `4. "dica": uma dica curta para quando errar, como um professor paciente falaria com ${quem}: ajuda a pensar no caminho, sem dar a resposta.`,
    '',
    `No máximo ${MAX_EXERCICIOS} exercícios. Deixe de fora o que não dá para responder com um número ou uma palavra (desenhar, ligar com setas, escrever um texto) e diga quais em "fora".`,
    '',
    'Responda só com este JSON, num bloco de código:',
    '```json',
    '{"exercicios": [{"enunciado": "...", "resposta": "...", "unidade": "", "dica": "...", "da_folha": true}], "fora": ["..."]}',
    '```'
  ].join('\n')
}

export interface ChegadaDeExercicios {
  prontos: ExercicioNovo[]
  fora: { n: number; motivo: string }[]
  /** o que a própria IA disse que deixou de fora */
  deixados: string[]
  cortada: boolean
}

export const pareceExercicios = (t: string): boolean => /["“”]exercicios["“”]\s*:\s*\[/.test(t)

/** Lê a resposta da IA exercício por exercício: o que tem defeito fica de
 *  fora, com o motivo, e os outros valem. */
export function lerExercicios(
  bruto: string
): { ok: true; chegada: ChegadaDeExercicios } | { ok: false; erro: string } {
  const lista = objetosDaLista(bruto, 'exercicios')
  if (!lista || !lista.objetos.length)
    return {
      ok: false,
      erro: 'Não achei os exercícios na resposta. Copie a resposta inteira da IA.'
    }
  const prontos: ExercicioNovo[] = []
  const fora: ChegadaDeExercicios['fora'] = []
  for (const [i, b] of lista.objetos.entries()) {
    const n = i + 1
    if (prontos.length >= MAX_EXERCICIOS) {
      fora.push({ n, motivo: `passou de ${MAX_EXERCICIOS}` })
      continue
    }
    let item: Record<string, unknown>
    try {
      item = lerObjeto(b) as Record<string, unknown>
    } catch {
      fora.push({ n, motivo: 'veio com o texto quebrado' })
      continue
    }
    const v = validarExercicio({
      enunciado: texto(item?.enunciado),
      resposta: texto(item?.resposta),
      unidade: texto(item?.unidade) || null,
      dica: texto(item?.dica) || null,
      // sem dizer, conta como da IA: fica marcada até alguém conferir
      deQuem: item?.da_folha === true ? 'professor' : 'ia'
    })
    if (v.ok) prontos.push(v.exercicio)
    else fora.push({ n, motivo: v.motivo })
  }
  return {
    ok: true,
    chegada: { prontos, fora, deixados: deixadosDaResposta(bruto), cortada: lista.cortada }
  }
}

function deixadosDaResposta(t: string): string[] {
  const m = /["“”]fora["“”]\s*:\s*(\[[^\]]*\])/.exec(t)
  if (!m) return []
  try {
    const v = JSON.parse(m[1]!) as unknown
    return Array.isArray(v)
      ? v
          .filter((x): x is string => typeof x === 'string' && !!x.trim())
          .map((x) => x.trim().slice(0, 200))
          .slice(0, 20)
      : []
  } catch {
    return []
  }
}
