/** Turmas: o professor cria, convida, passa atividades (questões A–E) e vê
 *  o desempenho; os alunos entram pelo convite, fazem as atividades e trocam
 *  cartões. Aqui ficam as contas e os textos; quem lê e grava é o app. */

import type { CartaoDoBanco } from './cartoesDoBanco'
import { lerRespostaDaIa } from './questoes'
import type { Questao } from './tipos'

/** os cartões de um grupo têm id `turma-<grupo>#<n>`: o começo identifica o grupo
 *  (o nome não: dois grupos podem ter o mesmo) */
export const prefixoDoGrupo = (grupoId: string): string => `turma-${grupoId}#`
export type Papel = 'professor' | 'aluno'
export type ModoDoRanking = 'desligado' | 'cinco' | 'todos'

/** uma linha de minhas_turmas() */
export interface TurmaResumo {
  id: string
  nome: string
  papel: Papel
  situacao: 'pedido' | 'dentro'
  ranking: ModoDoRanking
  criada_em: string
  // professor
  codigo?: string
  convite_vence_em?: string | null
  aprovar?: boolean
  alunos?: number
  pedidos?: number
  atividades?: number
  /** questões dos alunos esperando a aprovação */
  questoes_esperando?: number
  // aluno
  apelido?: string
  professor?: string
  para_fazer?: number
  /** os sets que o professor mandou e o aluno ainda não começou (ids) */
  sets_novos?: string[]
  // os dois: alunos podem criar questões; e se passam pelo professor antes
  alunos_criam?: boolean
  aprovar_questoes?: boolean
}

export interface Membro {
  user_id: string
  apelido: string
  situacao: 'pedido' | 'dentro'
  entrou_em: string
}

export interface Atividade {
  id: string
  turma_id: string
  nome: string
  questoes: Questao[]
  prazo: string | null
  criada_em: string
}

/** questões que um aluno criou para a turma; aprovadas, são o Treino da turma */
export interface QuestoesDaTurma {
  id: string
  turma_id: string
  autor_id: string
  nome: string
  origem: 'ia' | 'escrita'
  questoes: Questao[]
  situacao: 'esperando' | 'aprovada'
  criada_em: string
}

/** quantas um aluno manda de uma vez */
export const QUESTOES_DO_ALUNO = 30

export interface RespostaDeAluno {
  atividade_id: string
  user_id: string
  n: number
  letra: string | null
  certa: boolean
}

export interface CartaoSimples {
  frente: string
  verso: string
}

export interface GrupoDeCartoes {
  id: string
  turma_id: string
  autor_id: string
  para_id: string | null
  nome: string
  cartoes: CartaoSimples[]
  criado_em: string
}

export interface LinhaDoRanking {
  posicao: number | null
  apelido: string
  pct: number | null
  /** quantas questões a % cobre (todas as atividades entregues) */
  questoes?: number
  eu: boolean
}

// ---------- convite ----------

const LETRAS_DO_CODIGO = /^[A-HJKMNP-Z2-9]{8}$/

/** "K7Q2MB3X" → "K7Q2-MB3X" */
export const codigoNaTela = (c: string): string => `${c.slice(0, 4)}-${c.slice(4)}`

/** o código de um texto colado: "k7q2-mb3x", o link inteiro, ou com espaços */
export function codigoDoTexto(texto: string): string | null {
  const t = texto.trim()
  const doLink = /[?&]codigo=([A-Za-z0-9-]+)/.exec(t)
  const bruto = (doLink ? doLink[1] : t).toUpperCase().replace(/[^A-Z0-9]/g, '')
  return LETRAS_DO_CODIGO.test(bruto) ? bruto : null
}

/** "1 cartão", "3 cartões" */
export const quantosCartoes = (n: number): string => (n === 1 ? '1 cartão' : `${n} cartões`)
export const quantasQuestoes = (n: number): string => (n === 1 ? '1 questão' : `${n} questões`)

/** "do professor" quando o banco não tem o nome (ele manda "o professor");
 *  "de Ana" com nome: "do Ana"/"do o professor" saíam errados */
export function doProfessor(nome?: string | null): string {
  const n = nome?.trim()
  return !n || /^o professor$/i.test(n) ? 'do professor' : `de ${n}`
}

export const SITE = 'https://matheus-vmattos.github.io/EstudaAIapp'

export const linkDoConvite = (codigo: string): string => `${SITE}/turmas/entrar?codigo=${codigo}`

/** a mensagem pronta para o WhatsApp */
export function mensagemDoConvite(turma: string, codigo: string): string {
  return `Entre na turma "${turma}" no EstudaAI: ${linkDoConvite(codigo)}\nOu, no app, em Início › Turmas › Entrar com convite, use o código ${codigoNaTela(codigo)}.`
}

/** "vence em 3 dias", "vence hoje", "venceu", "não vence" */
export function validadeDoConvite(venceEm: string | null | undefined, agora = new Date()): string {
  if (!venceEm) return 'não vence'
  const ms = Date.parse(venceEm) - agora.getTime()
  if (ms <= 0) return 'venceu'
  const dias = Math.floor(ms / 86_400_000)
  if (dias < 1) return 'vence hoje'
  return dias === 1 ? 'vence amanhã' : `vence em ${dias} dias`
}

/** o nome que a turma vê: "Fernanda Souza Lima" → "Fernanda L." */
export function apelidoSugerido(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean)
  if (!partes.length) return ''
  if (partes.length === 1) return partes[0].slice(0, 40)
  return `${partes[0]} ${partes[partes.length - 1][0].toUpperCase()}.`.slice(0, 40)
}

// ---------- desempenho (lado do professor) ----------

export interface MaisErrada {
  /** 0 = a primeira */
  n: number
  erros: number
  /** a letra errada que mais marcaram, e quantos */
  letra: string | null
  quantos: number
  /** o comentário dessa letra, quando a questão tem */
  engano: string | null
}

export interface ResumoDaAtividade {
  fizeram: number
  alunos: number
  /** % de acerto médio de quem entregou; null se ninguém entregou */
  media: number | null
  maisErrada: MaisErrada | null
}

export function resumoDaAtividade(
  a: Pick<Atividade, 'id' | 'questoes'>,
  respostas: RespostaDeAluno[],
  alunos: number
): ResumoDaAtividade {
  const minhas = respostas.filter((r) => r.atividade_id === a.id)
  const quem = new Set(minhas.map((r) => r.user_id))
  const fizeram = quem.size
  const media = fizeram
    ? Math.round((100 * minhas.filter((r) => r.certa).length) / (fizeram * a.questoes.length))
    : null
  let maisErrada: MaisErrada | null = null
  a.questoes.forEach((q, n) => {
    const daQuestao = minhas.filter((r) => r.n === n && !r.certa)
    if (!daQuestao.length) return
    if (maisErrada && daQuestao.length <= maisErrada.erros) return
    const porLetra = new Map<string, number>()
    for (const r of daQuestao) if (r.letra) porLetra.set(r.letra, (porLetra.get(r.letra) ?? 0) + 1)
    const [letra, quantos] = [...porLetra].sort(
      (x, y) => y[1] - x[1] || x[0].localeCompare(y[0])
    )[0] ?? [null, 0]
    maisErrada = {
      n,
      erros: daQuestao.length,
      letra,
      quantos,
      engano: (letra && q.comentarios?.[letra]?.trim()) || null
    }
  })
  return { fizeram, alunos, media, maisErrada }
}

/** "11 alunos marcaram B: multiplicaram em cruz, como na divisão." */
export function textoDaMaisErrada(m: MaisErrada): string {
  const quem = m.erros === 1 ? '1 aluno errou' : `${m.erros} alunos erraram`
  const base = `Mais errada: questão ${m.n + 1} (${quem}).`
  if (!m.letra) return base
  return `${base} ${m.quantos === 1 ? '1 marcou' : `${m.quantos} marcaram`} ${m.letra}${
    m.engano ? `: ${m.engano}` : '.'
  }`
}

export interface DesempenhoDoAluno {
  userId: string
  apelido: string
  /** % de acerto nas atividades entregues; null se não entregou nenhuma */
  pct: number | null
  entregues: number
  atividades: number
  /** as questões que errou na atividade mais recente que ele entregou */
  erradasNaUltima: { atividade: string; questoes: number[] } | null
}

export function desempenhoDosAlunos(
  membros: Membro[],
  atividades: Pick<Atividade, 'id' | 'nome' | 'questoes' | 'criada_em'>[],
  respostas: RespostaDeAluno[]
): DesempenhoDoAluno[] {
  const recentes = [...atividades].sort((a, b) => b.criada_em.localeCompare(a.criada_em))
  return membros
    .filter((m) => m.situacao === 'dentro')
    .map((m) => {
      const dele = respostas.filter((r) => r.user_id === m.user_id)
      const feitas = new Set(dele.map((r) => r.atividade_id))
      const ultima = recentes.find((a) => feitas.has(a.id))
      const erradas = ultima
        ? dele
            .filter((r) => r.atividade_id === ultima.id && !r.certa)
            .map((r) => r.n + 1)
            .sort((a, b) => a - b)
        : []
      return {
        userId: m.user_id,
        apelido: m.apelido,
        pct: dele.length
          ? Math.round((100 * dele.filter((r) => r.certa).length) / dele.length)
          : null,
        entregues: feitas.size,
        atividades: atividades.length,
        erradasNaUltima: ultima ? { atividade: ultima.nome, questoes: erradas } : null
      }
    })
    .sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1) || a.apelido.localeCompare(b.apelido, 'pt-BR'))
}

/** a linha de baixo do aluno, na lista do professor */
export function situacaoDoAluno(d: DesempenhoDoAluno): string {
  if (!d.entregues) return d.atividades ? 'ainda não fez nenhuma' : 'nenhuma atividade ainda'
  const faltam = d.atividades - d.entregues
  const e = d.erradasNaUltima
  const erros =
    e && e.questoes.length
      ? `errou ${e.questoes.length > 4 ? `${e.questoes.length} questões` : juntar(e.questoes.map(String))} em ${e.atividade}`
      : `acertou tudo em ${e?.atividade ?? 'a última'}`
  return faltam ? `${erros} · falta${faltam > 1 ? 'm' : ''} ${faltam}` : erros
}

const juntar = (xs: string[]): string =>
  xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`

// ---------- nova atividade ----------

export const QUANTAS_NA_ATIVIDADE = [5, 10, 15] as const

/** O pedido para a IA do professor (ChatGPT, Claude...): questões A–E sobre
 *  o tema, para o público dele, no formato que o app lê sozinho. */
export function pedidoDeAtividade(o: {
  tema: string
  quantidade: number
  publico: string
}): string {
  const publico = o.publico.trim() || 'estudantes'
  return `Você é um professor experiente que prepara atividades de fixação.

Crie ${o.quantidade} questões inéditas sobre "${o.tema.trim()}" para ${publico}.
- Múltipla escolha com 5 alternativas (A a E) e só uma correta.
- Linguagem adequada a esse público; enunciado curto e direto.
- Cada alternativa errada deve ser um engano comum de quem está aprendendo (ex.: multiplicar em cruz quando era para multiplicar em linha), não um absurdo.
- comentarios: para CADA letra, 1 frase dizendo por que está certa ou qual engano leva a ela.
- resolucao: o passo a passo que leva à resposta, em 2 a 4 frases.
- Frações e contas em texto simples, como no caderno: 2/3, 3², ×, ÷, √9 (o app não lê LaTeX).
- Distribua o gabarito entre as letras; alternativas numéricas em ordem crescente.

Antes de entregar, resolva cada questão de novo, do zero, e confira que só uma alternativa está certa e que as contas batem.

Responda com UM ÚNICO bloco de código json, sem texto antes ou depois, neste formato:
{
  "versao": 1,
  "tema": "${o.tema.trim().replace(/"/g, "'")}",
  "questoes": [
    {
      "enunciado": "...",
      "alternativas": { "A": "...", "B": "...", "C": "...", "D": "...", "E": "..." },
      "gabarito": "B",
      "resolucao": "...",
      "comentarios": { "A": "...", "B": "...", "C": "...", "D": "...", "E": "..." }
    }
  ]
}`
}

/** lê o que a IA do professor respondeu: só múltipla escolha A–E, até 60 */
export function lerAtividadeDaIa(
  texto: string
): { ok: true; tema: string; questoes: Questao[] } | { ok: false; erro: string } {
  const r = lerRespostaDaIa(texto)
  if (!r.ok) return r
  if (r.tipo !== 'multipla')
    return { ok: false, erro: 'A atividade precisa de questões de A a E (não certo/errado).' }
  if (r.questoes.length > 60) return { ok: false, erro: 'No máximo 60 questões por atividade.' }
  return { ok: true, tema: r.tema, questoes: r.questoes }
}

/** a questão que o professor escreveu na mão; volta o erro do primeiro campo
 *  que falta */
export function questaoEscrita(c: {
  enunciado: string
  alternativas: string[]
  gabarito: string | null
  comentario: string
}): { ok: true; questao: Questao } | { ok: false; erro: string } {
  if (!c.enunciado.trim()) return { ok: false, erro: 'Escreva o enunciado.' }
  const letras = ['A', 'B', 'C', 'D', 'E']
  const falta = letras.find((_, i) => !c.alternativas[i]?.trim())
  if (falta) return { ok: false, erro: `Escreva a alternativa ${falta}.` }
  if (!c.gabarito || !letras.includes(c.gabarito))
    return { ok: false, erro: 'Toque na letra certa para marcar o gabarito.' }
  return {
    ok: true,
    questao: {
      enunciado: c.enunciado.trim(),
      alternativas: letras.map((letra, i) => ({ letra, texto: c.alternativas[i].trim() })),
      gabarito: c.gabarito,
      resolucao: c.comentario.trim()
    }
  }
}

// ---------- cartões da turma ----------

/** os grupos recebidos viram cartões da revisão: id estável por grupo e
 *  posição (o grupo não se edita), a matéria é o nome do grupo */
export function cartoesDosGrupos(
  grupos: Pick<GrupoDeCartoes, 'id' | 'nome' | 'cartoes'>[],
  turmaDoGrupo: (id: string) => string
): CartaoDoBanco[] {
  return grupos.flatMap((g) =>
    g.cartoes
      .filter((c) => c.frente.trim() && c.verso.trim())
      .map((c, i) => ({
        id: `${prefixoDoGrupo(g.id)}${i}`,
        materia: g.nome,
        lugar: [turmaDoGrupo(g.id)],
        tipo: 'basico' as const,
        frente: c.frente.trim(),
        verso: c.verso.trim()
      }))
  )
}

/** Cartões colados de uma vez, um por linha: "pergunta = resposta" (ou com
 *  "|" ou tab). Linhas sem separador ficam de fora e são contadas. */
export function cartoesDoTexto(texto: string): { cartoes: CartaoSimples[]; fora: number } {
  const cartoes: CartaoSimples[] = []
  let fora = 0
  for (const linha of texto.split(/\r?\n/)) {
    const l = linha.trim()
    if (!l) continue
    const m = /^(.+?)\s*(?:\t|\s\|\s|\s=\s|\s—\s|\s->\s)\s*(.+)$/.exec(l)
    if (m && m[1].trim() && m[2].trim()) cartoes.push({ frente: m[1].trim(), verso: m[2].trim() })
    else fora++
  }
  return { cartoes, fora }
}

// ---------- rascunho da atividade (fica no aparelho) ----------

export type PrazoDoRascunho = 'sem' | '3' | '7'

/** o dia do prazo (AAAA-MM-DD, no fuso do aparelho), ou null sem prazo */
export function prazoEm(p: PrazoDoRascunho, agora = new Date()): string | null {
  if (p === 'sem') return null
  const d = new Date(agora)
  d.setDate(d.getDate() + Number(p))
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** A atividade que o professor está montando: fica guardada enquanto ele vai
 *  à IA (sair do app não perde nada) e é para onde o Compartilhar pode
 *  mandar as questões que chegam. */
export interface RascunhoDeAtividade {
  turmaId: string
  turmaNome: string
  nome: string
  prazo: PrazoDoRascunho
  questoes: Questao[]
  /** quando mudou (ms) */
  em: number
  /** é um aluno criando questões para a turma (não uma atividade) */
  paraATurma?: boolean
  /** alguma veio da IA (o professor vê "fez com a IA") */
  daIa?: boolean
}

/** depois disso o rascunho parado não pergunta mais "para onde" */
export const RASCUNHO_VALE_MS = 7 * 86_400_000

/** há uma atividade sendo montada (com nome ou questão), mexida nos últimos 7 dias */
export function rascunhoAberto(
  r: RascunhoDeAtividade | null | undefined,
  agora = Date.now()
): r is RascunhoDeAtividade {
  return (
    !!r &&
    typeof r.turmaId === 'string' &&
    Array.isArray(r.questoes) &&
    (r.questoes.length > 0 || !!r.nome?.trim()) &&
    agora - r.em < RASCUNHO_VALE_MS
  )
}

/** junta as que chegaram às que já estavam, até 60 (ou o limite); volta quantas entraram */
export function juntarNaAtividade(
  atual: Questao[],
  novas: Questao[],
  limite = 60
): { questoes: Questao[]; entraram: number; sobraram: number } {
  const cabem = Math.max(0, limite - atual.length)
  const entram = novas.slice(0, cabem)
  return {
    questoes: [...atual, ...entram],
    entraram: entram.length,
    sobraram: novas.length - entram.length
  }
}

/** "gabarito B · 5 comentários", "gabarito B · com resolução", "gabarito B" */
export function resumoDaQuestao(q: Questao): string {
  const comentarios = Object.values(q.comentarios ?? {}).filter((c) => c?.trim()).length
  const extra = comentarios
    ? comentarios === 1
      ? '1 comentário'
      : `${comentarios} comentários`
    : q.resolucao?.trim()
      ? 'com resolução'
      : ''
  return extra ? `gabarito ${q.gabarito} · ${extra}` : `gabarito ${q.gabarito}`
}

/** "guardada agora", "guardada há 3 min", "guardada há 2 h", "guardada há 4 dias" */
export function guardadaHa(em: number, agora = Date.now()): string {
  const min = Math.floor(Math.max(0, agora - em) / 60_000)
  if (min < 1) return 'guardada agora'
  if (min < 60) return `guardada há ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `guardada há ${h} h`
  const d = Math.floor(h / 24)
  return d === 1 ? 'guardada há 1 dia' : `guardada há ${d} dias`
}

/** a questão corrigida pelo professor: o que ele escreveu troca o que veio
 *  (enunciado, alternativas, gabarito, resolução); o resto da IA continua */
export function questaoCorrigida(original: Questao, nova: Questao): Questao {
  return {
    ...original,
    enunciado: nova.enunciado,
    alternativas: nova.alternativas,
    gabarito: nova.gabarito,
    resolucao: nova.resolucao
  }
}
