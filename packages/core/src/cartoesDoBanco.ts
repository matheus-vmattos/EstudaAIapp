/** Cartões prontos da caixa (os `tipo: "cartoes"` do conteudo/ do EstudaAI)
 *  e a revisão deles no celular: a fila do dia pelo peso da matéria na nota,
 *  a busca e o texto para a tela e para a voz. Só lê a caixa. */

import { State } from 'ts-fsrs'
import { paraFala } from './falar'
import { agendaNova, filaDoDia, mostrarLacuna, NOVOS_POR_DIA, revezar } from './flashcards'
import { separarFormulas } from './formulas'
import { latexParaTexto } from './latexTexto'
import { lerPacoteDeCartoes } from './pacoteDeCartoes'
import type { PacoteDeEdital } from './edital'
import { fracaoDaNota } from './plano'
import { semAcento } from './texto'
import type { Agenda, Cartao, TipoDeCartao } from './tipos'

export interface CartaoDoBanco {
  /** estável entre aberturas: "<arquivo sem .json>#<hash da frente>" */
  id: string
  materia: string
  /** o lugar no mapa, ex.: ["Sistema Financeiro Nacional", "Órgãos normativos"] */
  lugar: string[]
  tipo: TipoDeCartao
  frente: string
  verso: string
}

/** o que muda com o estudo (vai para o banco de dados) */
export interface EstadoDoCartao {
  agenda: Agenda
  /** ms; conta no limite de novos do dia */
  primeiraRevisao?: number
}

const normal = (s: string): string => semAcento(s).replace(/\s+/g, ' ').trim()

/** hash curto e estável (djb2) da frente: corrigir o verso não muda o id */
function hash(s: string): string {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0
  return h.toString(36)
}

/** os cartões de um arquivo da caixa (texto cru, com as fórmulas) */
export function cartoesDoArquivo(arquivo: string, texto: string): CartaoDoBanco[] {
  const lido = lerPacoteDeCartoes(texto)
  if (!lido.ok) return []
  const nome = arquivo.replace(/\.json$/, '')
  return lido.pacote.cartoes.map((c) => ({
    id: `${nome}#${hash(normal(c.frente))}`,
    materia: lido.pacote.materia,
    lugar: c.lugar,
    tipo: c.tipo,
    frente: c.frente,
    verso: c.verso
  }))
}

/** a mesma frente em dois arquivos (ou duas vezes no mesmo) fica uma vez só */
export function juntarCartoes(partes: CartaoDoBanco[][]): CartaoDoBanco[] {
  const vistos = new Set<string>()
  const saida: CartaoDoBanco[] = []
  for (const c of partes.flat()) {
    const chave = normal(c.frente)
    if (vistos.has(chave) || vistos.has(c.id)) continue
    vistos.add(chave)
    vistos.add(c.id)
    saida.push(c)
  }
  return saida
}

/** baixa a caixa e todos os arquivos de cartões dela */
export async function carregarCartoes(
  base: string,
  buscarTexto: (url: string) => Promise<string> = async (url) => {
    const r = await fetch(url)
    if (!r.ok) throw new Error(`${r.status} em ${url}`)
    return r.text()
  }
): Promise<CartaoDoBanco[]> {
  const caixa = JSON.parse(await buscarTexto(base + 'caixa.json')) as {
    itens?: { tipo?: string; arquivo?: string }[]
  }
  // uma correção (…-v2) aponta para o mesmo arquivo: baixa uma vez
  const arquivos = [
    ...new Set(
      (caixa.itens ?? [])
        .filter((i) => i.tipo === 'cartoes' && typeof i.arquivo === 'string')
        .map((i) => i.arquivo as string)
        .filter((a) => /^[a-z0-9-]+\.json$/.test(a))
    )
  ]
  const lidos = await Promise.allSettled(
    arquivos.map(async (a) => cartoesDoArquivo(a, await buscarTexto(base + a)))
  )
  const partes = lidos.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
  if (arquivos.length && !partes.length) throw new Error('nenhum arquivo de cartões abriu')
  return juntarCartoes(partes)
}

// ---------- a fila do dia ----------

const mesmaMateria = (a: string, b: string): boolean => normal(a) === normal(b)

/** quanto cada matéria vale na nota (0 se não está no edital) */
export function pesoDaMateria(edital: PacoteDeEdital | null, materia: string): number {
  if (!edital) return 1
  const f = fracaoDaNota(edital)
  const i = edital.materias.findIndex((m) => mesmaMateria(m.nome, materia))
  return i >= 0 ? f[i] : 0
}

const inicioDoDia = (agora: Date): number => {
  const d = new Date(agora)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** quantos novos já foram estudados hoje (o limite do dia conta todos) */
export function novosEstudadosHoje(
  estados: Map<string, EstadoDoCartao>,
  agora = new Date()
): number {
  const hoje = inicioDoDia(agora)
  let n = 0
  for (const e of estados.values()) if (e.primeiraRevisao && e.primeiraRevisao >= hoje) n++
  return n
}

/** Os novos repartidos pelo peso na nota, intercalados: a cada vaga vai a
 *  matéria com mais peso por cartão já escolhido (método de Sainte-Laguë, o mais proporcional). Dentro
 *  da matéria, a ordem do arquivo, revezando os tópicos. */
export function novosPeloPeso(
  novos: CartaoDoBanco[],
  edital: PacoteDeEdital | null,
  vagas: number
): CartaoDoBanco[] {
  const porMateria = new Map<string, CartaoDoBanco[]>()
  for (const c of novos) porMateria.set(c.materia, [...(porMateria.get(c.materia) ?? []), c])
  const filas = [...porMateria.entries()].map(([materia, cs]) => ({
    peso: pesoDaMateria(edital, materia),
    cartoes: revezar(cs, (c) => c.lugar.join('›')),
    usados: 0
  }))
  const saida: CartaoDoBanco[] = []
  while (saida.length < vagas) {
    let melhor: (typeof filas)[number] | null = null
    for (const f of filas) {
      if (f.usados >= f.cartoes.length) continue
      // matéria fora do edital (peso 0) só entra quando as outras acabarem
      if (!melhor || f.peso / (2 * f.usados + 1) > melhor.peso / (2 * melhor.usados + 1)) melhor = f
    }
    if (!melhor) break
    saida.push(melhor.cartoes[melhor.usados++])
  }
  return saida
}

export interface FilaDeCartoes {
  /** vencidos: aprendendo (o minuto chegou) e revisões de hoje */
  revisar: CartaoDoBanco[]
  /** novos de hoje, até o limite do dia, pelo peso */
  novos: CartaoDoBanco[]
}

/** O que estudar hoje. Com `incluir`, só esses cartões (uma matéria, uma
 *  busca); o limite de novos continua contando o dia todo. */
export function filaDeCartoes(
  cartoes: CartaoDoBanco[],
  estados: Map<string, EstadoDoCartao>,
  edital: PacoteDeEdital | null,
  agora = new Date(),
  incluir: ((c: CartaoDoBanco) => boolean) | null = null,
  limiteDeNovos = NOVOS_POR_DIA
): FilaDeCartoes {
  const escolhidos = incluir ? cartoes.filter(incluir) : cartoes
  const porId = new Map(escolhidos.map((c) => [c.id, c]))
  // a fila de revisão é a mesma do app de PC
  const comoCartao: Cartao[] = escolhidos
    .filter((c) => estados.has(c.id))
    .map((c, i) => ({
      id: c.id,
      assuntoId: c.lugar.join('›'),
      tipo: c.tipo,
      frente: c.frente,
      verso: c.verso,
      agenda: estados.get(c.id)!.agenda,
      criadoEm: i
    }))
  const revisar = filaDoDia(comoCartao, agora).revisar.map((c) => porId.get(c.id)!)
  const vagas = Math.max(0, limiteDeNovos - novosEstudadosHoje(estados, agora))
  const novos = novosPeloPeso(
    escolhidos.filter((c) => !estados.has(c.id) || estados.get(c.id)!.agenda.state === State.New),
    edital,
    vagas
  )
  return { revisar, novos }
}

/** a agenda de quem ainda não foi estudado */
export const estadoNovo = (agora = new Date()): EstadoDoCartao => ({ agenda: agendaNova(agora) })

/** "novo", "volta amanhã", "volta em 3 dias", "para revisar" */
export function situacao(estado: EstadoDoCartao | undefined, agora = new Date()): string {
  if (!estado || estado.agenda.state === State.New) return 'novo'
  const due = new Date(estado.agenda.due).getTime()
  const dias = Math.round((inicioDoDia(new Date(due)) - inicioDoDia(agora)) / 86400000)
  if (dias <= 0) return 'para revisar'
  if (dias === 1) return 'volta amanhã'
  return `volta em ${dias} dias`
}

// ---------- busca ----------

export interface ResultadoDaBusca {
  materias: { nome: string; total: number }[]
  cartoes: CartaoDoBanco[]
}

/** acento e maiúscula não contam; todas as palavras têm de aparecer */
export function buscarCartoes(cartoes: CartaoDoBanco[], consulta: string): ResultadoDaBusca {
  const palavras = normal(consulta).toLowerCase().split(' ').filter(Boolean)
  if (!palavras.length) return { materias: [], cartoes: [] }
  const casa = (texto: string): boolean => {
    const t = normal(texto).toLowerCase()
    return palavras.every((p) => t.includes(p))
  }
  const totais = new Map<string, number>()
  for (const c of cartoes) totais.set(c.materia, (totais.get(c.materia) ?? 0) + 1)
  return {
    materias: [...totais.entries()]
      .filter(([m]) => casa(m))
      .map(([nome, total]) => ({ nome, total })),
    cartoes: cartoes.filter((c) => casa([c.materia, ...c.lugar, c.frente, c.verso].join(' ')))
  }
}

// ---------- texto para a tela e para a voz ----------

export type Lado = 'frente' | 'verso'

/** o texto de um lado, com a lacuna resolvida (frente: [...]; verso: ==resposta==) */
export function ladoDoCartao(c: CartaoDoBanco, lado: Lado): string {
  if (c.tipo !== 'lacuna') return lado === 'frente' ? c.frente : c.verso
  const l = mostrarLacuna(c.frente)
  return lado === 'frente' ? l.frente : [l.verso, c.verso].filter(Boolean).join('\n\n')
}

export interface Trecho {
  texto: string
  negrito?: boolean
  italico?: boolean
  /** a resposta da lacuna, no verso */
  marcado?: boolean
}

/** pedaços para a tela: **negrito**, ==marcado== e fórmulas já em texto */
export function trechosParaTela(texto: string): Trecho[] {
  const plano = separarFormulas(texto)
    .map((p) =>
      typeof p === 'string' ? p : p.bloco ? `\n${latexParaTexto(p.tex)}\n` : latexParaTexto(p.tex)
    )
    .join('')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  const saida: Trecho[] = []
  const re = /\*\*(.+?)\*\*|==(.+?)==|(?<![\p{L}\p{N}*])\*([^*\s][^*]*?)\*(?![\p{L}\p{N}*])/gu
  let ultimo = 0
  for (let m = re.exec(plano); m; m = re.exec(plano)) {
    if (m.index > ultimo) saida.push({ texto: plano.slice(ultimo, m.index) })
    saida.push(
      m[1] !== undefined
        ? { texto: m[1], negrito: true }
        : m[2] !== undefined
          ? { texto: m[2], marcado: true }
          : { texto: m[3], italico: true }
    )
    ultimo = m.index + m[0].length
  }
  if (ultimo < plano.length) saida.push({ texto: plano.slice(ultimo) })
  return saida
}

/** "à" sozinho a voz lê "a": a resposta da crase precisa ser dita */
const comCrase = (s: string): string =>
  s.replace(
    /(^|[^\p{L}])(às|à)(?=$|[^\p{L}])/giu,
    (_, antes: string, a: string) => `${antes}${a.toLowerCase() === 'às' ? 'as' : 'a'}, com crase,`
  )

/** o texto que a voz lê de um lado */
export function falaDoCartao(c: CartaoDoBanco, lado: Lado): string {
  let t = ladoDoCartao(c, lado)
  if (c.tipo === 'lacuna') {
    t =
      lado === 'frente'
        ? t.replace(/\[([^\]]*)\]/g, (_, dica: string) =>
            dica === '...' ? ' lacuna ' : ` lacuna: ${comCrase(dica.split('/').join(' ou '))} `
          )
        : t.replace(/==(.+?)==/g, (_, r: string) => comCrase(r))
  }
  // itálico (*to comply*): a voz não lê o asterisco
  return paraFala(t.replace(/(?<![\p{L}\p{N}*])\*([^*\s][^*]*?)\*(?![\p{L}\p{N}*])/gu, '$1'))
}
