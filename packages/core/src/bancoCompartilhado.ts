/** O banco compartilhado de questões (public.questoes no Supabase): o que a
 *  IA de cada aluno gera e passa pela qualidade (privada → em teste →
 *  pública, ou retirada). As regras de qualidade ficam no banco, na migração
 *  20261207000000_banco_de_questoes.sql; aqui só o formato de ida e volta. */

import type { QuestaoDoBanco } from './banco'
import type { TipoDeObjetivo } from './catalogo'
import type { Nivel, Questao, TipoDeQuestao } from './tipos'

export type OrigemDaQuestao = 'curada' | 'prova_oficial' | 'ia_do_aluno'
export type SituacaoDaQuestao = 'privada' | 'em_teste' | 'publica' | 'retirada'
export type FormatoNoBanco = 'multipla' | 'certo_errado'

/** O mesmo que public.chave_de_texto(): sem acento, minúscula, só letras e
 *  números separados por um espaço. Junta "Matemática" e "MATEMATICA". */
const DE = 'áàâãäåéèêëíìîïóòôõöúùûüçñýÿÁÀÂÃÄÅÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑÝ'
const PARA = 'aaaaaaeeeeiiiiooooouuuucnyyAAAAAAEEEEIIIIOOOOOUUUUCNY'
const TROCA = new Map([...DE].map((c, i) => [c, PARA[i]]))
export function chaveDeTexto(t: string | null | undefined): string {
  const semAcento = [...(t ?? '')].map((c) => TROCA.get(c) ?? c).join('')
  // como no banco: primeiro tira o que não é A–Z/0–9, depois minúscula
  return semAcento
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim()
    .toLowerCase()
}

/** As áreas gerais de uma matéria do edital: o que liga uma questão de base
 *  (ex.: o nivelamento de Matemática) a matérias de nomes diferentes, como
 *  "Matemática e Raciocínio Lógico" e "Matemática e suas Tecnologias".
 *  Matemática Financeira é área própria: não recebe questão de base. */
export function areasDaMateria(nome: string): string[] {
  const k = chaveDeTexto(nome)
  if (/\bmatematica financeira\b/.test(k)) return ['matematica-financeira']
  const areas: string[] = []
  if (/\bmatematica\b/.test(k)) areas.push('matematica')
  if (/\b(logic[ao]|raciocinio)\b/.test(k)) areas.push('logica')
  if (/\b(estatistica|probabilidade)\b/.test(k)) areas.push('estatistica')
  return areas
}

/** O filtro do PostgREST (dentro de .or()) que pega as questões das matérias
 *  do edital: mesma matéria pelo nome, ou mesma área geral. */
export function filtroDasMaterias(materias: string[]): string {
  const chaves = [...new Set(materias.map(chaveDeTexto).filter(Boolean))]
  const areas = [...new Set(materias.flatMap(areasDaMateria))]
  // chaves e áreas só têm a–z, 0–9, espaço e hífen: as aspas bastam
  const partes = [`materia_chave.in.(${chaves.map((c) => `"${c}"`).join(',')})`]
  if (areas.length) partes.push(`areas.ov.{${areas.join(',')}}`)
  return partes.join(',')
}

/** Cebraspe (antigo Cespe) cobra certo/errado; as outras bancas, A–E. */
export function formatoDaBanca(banca: string | null | undefined): FormatoNoBanco {
  return /\b(cebraspe|cespe)\b/.test(chaveDeTexto(banca)) ? 'certo_errado' : 'multipla'
}

export const formatoNoBanco = (t: TipoDeQuestao): FormatoNoBanco =>
  t === 'certoErrado' ? 'certo_errado' : 'multipla'

/** De onde veio e para que serve a questão que a IA do aluno gerou */
export interface ContextoDoEnvio {
  tipo: TipoDeObjetivo
  /** a matéria do edital do aluno, com o nome do edital */
  materia: string
  banca?: string | null
  catalogoId?: string | null
  nivel?: Nivel | null
}

/** Um item do lote de public.guardar_questoes(). */
export interface QuestaoParaGuardar {
  tipo: TipoDeObjetivo
  formato: FormatoNoBanco
  materia: string
  areas: string[]
  assunto: string | null
  banca: string | null
  catalogo_id: string | null
  nivel: Nivel | null
  enunciado: string
  alternativas: Record<string, string>
  gabarito: string
  resolucao: string
  comentarios: Record<string, string> | null
  enganos: Record<string, string> | null
  conceito: string | null
  habilidade: string | null
}

const LETRAS_MULTIPLA = ['A', 'B', 'C', 'D', 'E']
const LETRAS_CERTO_ERRADO = ['C', 'E']

/** só as letras da questão, com texto */
function porLetra(
  r: Record<string, string> | undefined,
  letras: string[]
): Record<string, string> | null {
  if (!r) return null
  const saida: Record<string, string> = {}
  for (const l of letras) {
    const t = r[l]
    if (typeof t === 'string' && t.trim()) saida[l] = t.trim()
  }
  return Object.keys(saida).length ? saida : null
}

/** A questão lida da resposta da IA (lerRespostaDaIa), pronta para guardar.
 *  null quando não serve para o banco (letras fora de A–E ou C/E). */
export function paraGuardar(
  q: Questao & { enganos?: Record<string, string> },
  c: ContextoDoEnvio
): QuestaoParaGuardar | null {
  const letras = q.alternativas.map((a) => a.letra).join('')
  const formato: FormatoNoBanco | null =
    letras === 'ABCDE' ? 'multipla' : letras === 'CE' ? 'certo_errado' : null
  if (!formato) return null
  const validas = formato === 'multipla' ? LETRAS_MULTIPLA : LETRAS_CERTO_ERRADO
  if (!validas.includes(q.gabarito)) return null
  return {
    tipo: c.tipo,
    formato,
    materia: c.materia,
    areas: areasDaMateria(c.materia),
    assunto: q.topico?.trim() || null,
    banca: c.banca?.trim() || null,
    catalogo_id: c.catalogoId ?? null,
    nivel: c.nivel ?? null,
    enunciado: q.enunciado.trim(),
    alternativas: Object.fromEntries(q.alternativas.map((a) => [a.letra, a.texto.trim()])),
    gabarito: q.gabarito,
    resolucao: q.resolucao.trim(),
    comentarios: porLetra(q.comentarios, validas),
    // engano só faz sentido nas letras erradas
    enganos: porLetra(q.enganos, validas.filter((l) => l !== q.gabarito)),
    conceito: q.conceito?.trim() || null,
    habilidade: q.habilidade?.trim() || null
  }
}

/** O resultado de guardar_questoes: o id de cada uma, ou por que ficou de fora */
export type ResultadoDoEnvio = { i: number; id: string } | { i: number; erro: 'invalida' | 'retirada' }

/** As colunas que o app lê (autor_id nunca sai na API) */
export const COLUNAS_DO_BANCO =
  'id, tipo, formato, materia, materia_chave, areas, assunto, banca, catalogo_id, nivel, enunciado, ' +
  'alternativas, gabarito, resolucao, comentarios, enganos, conceito, habilidade, origem, ' +
  'situacao, respostas_n, acertos_n, criado_em'

export interface LinhaDoBanco {
  id: string
  /** null: serve a qualquer objetivo (ex.: o nivelamento) */
  tipo: TipoDeObjetivo | null
  formato: FormatoNoBanco
  materia: string
  materia_chave: string
  areas: string[]
  assunto: string | null
  banca: string | null
  catalogo_id: string | null
  nivel: Nivel | null
  enunciado: string
  alternativas: Record<string, string>
  gabarito: string
  resolucao: string
  comentarios: Record<string, string> | null
  enganos: Record<string, string> | null
  conceito: string | null
  habilidade: string | null
  origem: OrigemDaQuestao
  situacao: SituacaoDaQuestao
  respostas_n: number
  acertos_n: number
  /** quando foi guardada (as do mesmo envio têm o mesmo instante) */
  criado_em?: string
}

/** A questão do banco compartilhado como questão do app. A matéria ganha o
 *  nome que ela tem no edital do aluno: a de mesmo nome ou, se não houver, a
 *  primeira da mesma área. */
export function daLinha(l: LinhaDoBanco, materiasDoEdital: string[]): QuestaoDoBanco {
  const nome =
    materiasDoEdital.find((m) => chaveDeTexto(m) === l.materia_chave) ??
    materiasDoEdital.find((m) => areasDaMateria(m).some((a) => l.areas?.includes(a))) ??
    l.materia
  const letras = l.formato === 'certo_errado' ? LETRAS_CERTO_ERRADO : LETRAS_MULTIPLA
  return {
    id: l.id,
    materia: nome,
    enunciado: l.enunciado,
    alternativas: letras.map((letra) => ({ letra, texto: l.alternativas[letra] ?? '' })),
    gabarito: l.gabarito,
    resolucao: l.resolucao,
    comentarios: l.comentarios ?? undefined,
    enganos: l.enganos ?? undefined,
    conceito: l.conceito ?? undefined,
    topico: l.assunto ?? undefined,
    habilidade: l.habilidade ?? undefined,
    origem: l.origem,
    situacao: l.situacao,
    respondidaPor: l.respostas_n,
    acertosDeTodos: l.acertos_n,
    ...(l.criado_em ? { chegouEm: l.criado_em } : {})
  }
}
