/** Depois da sessão: o resultado por assunto e o padrão nos erros; e o treino
 *  da lacuna (a aula curta da sua IA + questões só daquele engano).
 *
 *  O padrão é o mesmo engano em 2 ou mais erros. Engano é o propósito de
 *  cada alternativa errada (o campo `enganos` da questão, por letra). Sem
 *  engano marcado, ou com enganos diferentes, não há padrão: o resultado só
 *  mostra o placar. Nada de adivinhar (nenhum falso positivo). */

import { comoEntregar } from './entrega'
import type { QuestaoDoBanco } from './banco'
import type { PedidoParaIa } from './gerarComIa'
import { paraFala } from './falar'
import { consertarJsonCopiado } from './questoes'
import { semAcento } from './texto'

/** questões no treino da lacuna */
export const QUESTOES_DA_LACUNA = 6
/** erros com o mesmo engano para virar padrão */
export const MIN_PARA_PADRAO = 2
/** abaixo disso, o assunto puxou a nota para baixo */
const BOM = 0.6

/** O mesmo engano escrito do mesmo jeito: sem acento, caixa, pontuação nem
 *  espaço a mais. Só isso: "somou os denominadores" e "somou embaixo" são
 *  enganos diferentes para o app. */
export const chaveDoEngano = (t: string): string =>
  semAcento(t)
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, ' ')
    .trim()

export interface ErroNaSessao {
  /** a posição na sessão, a partir de 1 */
  n: number
  questaoId: string
  materia: string
  assunto: string
  enunciado: string
  /** '' quando ficou em branco (simulado) */
  marcada: string
  gabarito: string
  /** o texto da alternativa marcada e o da certa */
  marcou: string
  era: string
  /** o propósito da letra marcada (o engano que ela testa), se a questão tem */
  engano: string | null
  /** por que a marcada está errada, se a questão tem */
  comentario: string | null
}

export interface AssuntoNoResultado {
  nome: string
  certas: number
  total: number
  erros: ErroNaSessao[]
}

export interface PadraoDeErro {
  materia: string
  assunto: string
  /** como veio escrito no primeiro erro */
  engano: string
  erros: ErroNaSessao[]
  /** todos os erros do assunto (do padrão ou não) */
  errosNoAssunto: number
}

export interface ResultadoDaSessao {
  certas: number
  /** as respondidas; no simulado entregue, todas (em branco conta como erro) */
  total: number
  assuntos: AssuntoNoResultado[]
  padrao: PadraoDeErro | null
  /** "Bom em Média e Mediana. O que puxou para baixo: Desvio padrão." */
  resumo: string
}

const assuntoDe = (q: QuestaoDoBanco): string => q.topico?.trim() || q.materia
const textoDa = (q: QuestaoDoBanco, letra: string): string =>
  q.alternativas.find((a) => a.letra === letra)?.texto.trim() ?? letra

const juntar = (nomes: string[]): string =>
  nomes.length <= 1 ? (nomes[0] ?? '') : `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`

/** marcadas[k]: a letra da questão k, ou null se ficou sem resposta */
export function resultadoDaSessao(
  questoes: QuestaoDoBanco[],
  marcadas: (string | null)[],
  /** simulado entregue: em branco conta como erro (como no placar da prova) */
  brancoConta = false
): ResultadoDaSessao {
  const porNome = new Map<string, AssuntoNoResultado>()
  const erros: ErroNaSessao[] = []
  let certas = 0
  let total = 0
  questoes.forEach((q, k) => {
    const m = marcadas[k]
    if (!m && !brancoConta) return
    total++
    const nome = assuntoDe(q)
    const a = porNome.get(nome) ?? { nome, certas: 0, total: 0, erros: [] }
    porNome.set(nome, a)
    a.total++
    if (m && m === q.gabarito) {
      a.certas++
      certas++
      return
    }
    const engano = m ? q.enganos?.[m]?.trim() || null : null
    const e: ErroNaSessao = {
      n: k + 1,
      questaoId: q.id,
      materia: q.materia,
      assunto: nome,
      enunciado: q.enunciado,
      marcada: m ?? '',
      gabarito: q.gabarito,
      marcou: m ? textoDa(q, m) : '',
      era: textoDa(q, q.gabarito),
      engano,
      comentario: m ? q.comentarios?.[m]?.trim() || null : null
    }
    a.erros.push(e)
    erros.push(e)
  })
  const assuntos = [...porNome.values()]
  return { certas, total, assuntos, padrao: padraoDosErros(erros), resumo: resumo(assuntos) }
}

/** o mesmo engano em 2 ou mais questões; o mais repetido (empate: o primeiro) */
export function padraoDosErros(erros: ErroNaSessao[]): PadraoDeErro | null {
  const grupos = new Map<string, ErroNaSessao[]>()
  for (const e of erros) {
    if (!e.engano) continue
    const k = chaveDoEngano(e.engano)
    if (!k) continue
    grupos.set(k, [...(grupos.get(k) ?? []), e])
  }
  let melhor: ErroNaSessao[] | null = null
  for (const g of grupos.values()) {
    const questoes = new Set(g.map((e) => e.questaoId)).size
    if (questoes < MIN_PARA_PADRAO) continue
    if (!melhor || g.length > melhor.length) melhor = g
  }
  if (!melhor) return null
  const assuntos = new Set(melhor.map((e) => e.assunto))
  const materias = new Set(melhor.map((e) => e.materia))
  // de assuntos diferentes, o padrão é da matéria
  const porMateria = assuntos.size > 1 && materias.size === 1
  const assunto = porMateria ? melhor[0].materia : melhor[0].assunto
  return {
    materia: melhor[0].materia,
    assunto,
    engano: melhor[0].engano!,
    erros: melhor,
    errosNoAssunto: erros.filter((e) => (porMateria ? e.materia : e.assunto) === assunto).length
  }
}

function resumo(assuntos: AssuntoNoResultado[]): string {
  if (!assuntos.length) return ''
  if (assuntos.every((a) => a.certas === a.total)) return 'Acertou todas.'
  const taxa = (a: AssuntoNoResultado): number => a.certas / a.total
  const bons = assuntos.filter((a) => taxa(a) >= BOM).map((a) => a.nome)
  const ruins = assuntos.filter((a) => taxa(a) < BOM)
  const pior = ruins.sort((a, b) => taxa(a) - taxa(b) || b.total - a.total)[0]
  const partes: string[] = []
  if (bons.length) partes.push(`Bom em ${juntar(bons.slice(0, 2))}.`)
  if (pior) partes.push(`O que puxou para baixo: ${pior.nome}.`)
  return partes.join(' ')
}

/** "Nas 3 de Desvio padrão que você errou, o engano foi o mesmo: parou na variância." */
export function fraseDoPadrao(p: PadraoDeErro): string {
  const n = p.erros.length
  return n >= p.errosNoAssunto
    ? `Nas ${n} de ${p.assunto} que você errou, o engano foi o mesmo: ${p.engano}.`
    : `Em ${n} dos ${p.errosNoAssunto} erros de ${p.assunto}, o engano foi o mesmo: ${p.engano}.`
}

/** "marcou 16 (parou na variância) · era 4" */
export function linhaDoErro(e: ErroNaSessao, max = 36): string {
  const curto = (t: string): string => (t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t)
  if (!e.marcada) return `em branco · era ${curto(e.era)}`
  return `marcou ${curto(e.marcou)}${e.engano ? ` (${e.engano})` : ''} · era ${curto(e.era)}`
}

// ---------- o treino da lacuna ----------

const temEngano = (q: QuestaoDoBanco, chave: string): boolean =>
  Object.entries(q.enganos ?? {}).some(([l, t]) => l !== q.gabarito && chaveDoEngano(t) === chave)

/** As do banco que testam o mesmo engano (fora as da sessão), até `max` */
export function questoesDoEngano(
  banco: QuestaoDoBanco[],
  engano: string,
  fora: Iterable<string>,
  max = QUESTOES_DA_LACUNA
): string[] {
  const chave = chaveDoEngano(engano)
  const tirar = new Set(fora)
  return banco
    .filter((q) => !tirar.has(q.id) && temEngano(q, chave))
    .slice(0, max)
    .map((q) => q.id)
}

/** Os enganos que já existem no assunto, escritos como estão: a IA usa o
 *  mesmo texto quando for o mesmo engano (é assim que o padrão aparece). */
export function enganosDoAssunto(banco: QuestaoDoBanco[], assunto: string, max = 15): string[] {
  const alvo = semAcento(assunto).toLowerCase().trim()
  const vistos = new Map<string, string>()
  for (const q of banco) {
    if (semAcento(assuntoDe(q)).toLowerCase().trim() !== alvo) continue
    for (const [l, t] of Object.entries(q.enganos ?? {})) {
      const k = chaveDoEngano(t)
      if (l !== q.gabarito && k && !vistos.has(k)) vistos.set(k, t.trim())
    }
  }
  return [...vistos.values()].slice(0, max)
}

/** O que o pedido da lacuna leva além do pedido comum */
export interface PedidoDaLacuna {
  assunto: string
  engano: string
  erros: { enunciado: string; marcou: string; era: string; comentario: string | null }[]
  /** os enganos que já existem no assunto, para a IA escrever igual */
  enganos: string[]
  /** as do banco que já entram no treino (a IA completa o resto) */
  doBanco: string[]
}

export function novoPedidoDaLacuna(o: {
  id: string
  padrao: PadraoDeErro
  banca: string | null
  formato: PedidoParaIa['formato']
  banco: QuestaoDoBanco[]
  /** as da sessão: não voltam no treino */
  daSessao: string[]
  agora?: Date
}): PedidoParaIa {
  const { padrao } = o
  const doBanco = questoesDoEngano(o.banco, padrao.engano, o.daSessao)
  return {
    id: o.id,
    materia: padrao.materia,
    banca: o.banca?.trim() || null,
    formato: o.formato,
    nivel: 'prova',
    itens: [{ n: 1, texto: padrao.assunto, quantas: QUESTOES_DA_LACUNA - doBanco.length }],
    criadoEm: (o.agora ?? new Date()).toISOString(),
    lacuna: {
      assunto: padrao.assunto,
      engano: padrao.engano,
      erros: padrao.erros.slice(0, 4).map((e) => ({
        enunciado: e.enunciado.replace(/\s+/g, ' ').slice(0, 400),
        marcou: e.marcou,
        era: e.era,
        comentario: e.comentario
      })),
      enganos: enganosDoAssunto(o.banco, padrao.assunto).filter(
        (t) => chaveDoEngano(t) !== chaveDoEngano(padrao.engano)
      ),
      doBanco
    }
  }
}

const aspas = (t: string): string => t.replace(/"/g, "'")

/** O texto que o aluno cola na IA: a aula + as questões que faltam */
export function textoDoPedidoDaLacuna(p: PedidoParaIa, habilidades: readonly string[]): string {
  const l = p.lacuna!
  const k = p.itens[0]?.quantas ?? 0
  const multipla = p.formato === 'multipla'
  const banca = p.banca ? `da banca ${p.banca}` : 'de concurso público'
  const erros = l.erros
    .map(
      (e, i) =>
        `${i + 1}. ${e.enunciado}\n   Marcou: ${e.marcou} · O certo era: ${e.era}${e.comentario ? `\n   Por que está errada: ${e.comentario}` : ''}`
    )
    .join('\n')
  const outros = l.enganos.length
    ? `Nas outras opções erradas, o engano de cada uma em até 8 palavras; se for um destes, copie o texto igual: ${l.enganos.map((t) => `"${aspas(t)}"`).join('; ')}.`
    : 'Nas outras opções erradas, o engano de cada uma em até 8 palavras, sempre com o mesmo texto quando o engano se repetir.'
  const questoes = k
    ? `
2) "questoes": ${k} questões inéditas de ${p.materia} (${l.assunto}), ${banca}, ${multipla ? 'múltipla escolha com 5 alternativas (A a E) e só uma correta' : 'itens para julgar CERTO (C) ou ERRADO (E)'}, que cobram exatamente esse engano. Cada uma precisa de:
- topico: "${aspas(l.assunto)}";
- enunciado, alternativas e gabarito;
- resolucao: o porquê do gabarito em 2 a 4 frases;
- comentarios: para cada opção, 1 frase dizendo por que está certa ou errada;
- enganos: a opção errada de quem comete o engano do estudante leva exatamente o texto "${aspas(l.engano)}". ${outros} Opção errada que não testa um engano claro fica de fora de "enganos" (não invente);
- conceito: 2 a 3 frases com a regra;
- habilidade: uma destas: ${habilidades.join('; ')}.
Texto simples, sem LaTeX nem Markdown. Sem dado que muda toda semana. ${multipla ? 'Gabaritos espalhados entre A e E; alternativas numéricas em ordem crescente. ' : ''}Confira cada questão em silêncio antes de entregar: resolva de novo, refaça as contas, só uma opção certa.`
    : ''
  const exemploQuestao = multipla
    ? `{
      "topico": "${aspas(l.assunto)}",
      "enunciado": "...",
      "alternativas": { "A": "...", "B": "...", "C": "...", "D": "...", "E": "..." },
      "gabarito": "D",
      "resolucao": "...",
      "comentarios": { "A": "...", "B": "...", "C": "...", "D": "...", "E": "..." },
      "enganos": { "B": "${aspas(l.engano)}", "A": "...", "E": "..." },
      "conceito": "...",
      "habilidade": "${habilidades[1] ?? ''}"
    }`
    : `{
      "topico": "${aspas(l.assunto)}",
      "enunciado": "...",
      "alternativas": { "C": "Certo", "E": "Errado" },
      "gabarito": "E",
      "resolucao": "...",
      "comentarios": { "C": "...", "E": "..." },
      "enganos": { "C": "${aspas(l.engano)}" },
      "conceito": "...",
      "habilidade": "${habilidades[1] ?? ''}"
    }`

  return `Você é um professor de cursinho para concurso e um elaborador experiente de questões.

O estudante errou ${l.erros.length} questões de ${l.assunto} (${p.materia}) pelo mesmo engano: "${l.engano}".
As que ele errou:
${erros}

Faça ${k ? 'duas coisas' : 'uma coisa'}:
1) "aula": uma aula de 5 minutos só sobre esse engano, falando com o estudante ("você"):
- titulo: a regra em uma frase curta (ex.: "Desvio padrão é a raiz da variância");
- exemplo: os dados de um exemplo pequeno, em uma linha ("" se não precisar);
- passos: 2 a 5 passos resolvendo o exemplo, cada um com "titulo" (o que fazer) e "conta" (a conta ou a regra, curta); o último dá a resposta;
- engano: 1 ou 2 frases sobre onde o estudante parou ou o que trocou, e como a banca usa isso nas alternativas;
- teste: uma pergunta rápida para ele conferir que entendeu, com 3 opções curtas ("opcoes"), a certa entre elas ("certa"), e um retorno de 1 frase para cada opção errada ("retornos").${questoes}

Lei ou norma só na redação vigente; se não tiver certeza de um detalhe, troque por outro de que tem certeza.

${comoEntregar('a aula nem as questões')}
{
  "pedido": "${p.id}",
  "materia": "${aspas(p.materia)}",
  "aula": {
    "titulo": "...",
    "exemplo": "...",
    "passos": [{ "titulo": "...", "conta": "..." }],
    "engano": "...",
    "teste": { "pergunta": "...", "opcoes": ["...", "...", "..."], "certa": "...", "retornos": { "...": "..." } }
  },
  "questoes": [${k ? `\n    ${exemploQuestao}\n  ` : ''}]
}`
}

/** "O pedido leva: aula curta + 6 questões de Desvio padrão · o seu engano: parou na variância" */
export function descricaoDaLacuna(p: PedidoParaIa): string {
  const l = p.lacuna!
  const k = p.itens[0]?.quantas ?? 0
  return `O pedido leva: aula curta${k ? ` + ${k} ${k === 1 ? 'questão' : 'questões'}` : ''} de ${l.assunto} · o seu engano: ${l.engano}`
}

// ---------- a volta: a aula ----------

export interface AulaDaLacuna {
  titulo: string
  exemplo: string | null
  passos: { titulo: string; conta: string }[]
  engano: string | null
  teste: {
    pergunta: string
    opcoes: string[]
    certa: string
    retornos: Record<string, string>
  } | null
}

/** O objeto de um campo ("aula": { ... }), mesmo com texto em volta */
function objetoDoCampo(texto: string, nome: string): string | null {
  const achado = new RegExp(`["“”]${nome}["“”]\\s*:\\s*\\{`).exec(texto)
  if (!achado) return null
  const inicio = achado.index + achado[0].length - 1
  let fundo = 0
  let emTexto = false
  for (let i = inicio; i < texto.length; i++) {
    const c = texto[i]
    if (emTexto) {
      if (c === '\\') i++
      else if (c === '"') emTexto = false
      continue
    }
    if (c === '"') emTexto = true
    else if (c === '{') fundo++
    else if (c === '}') {
      fundo--
      if (fundo === 0) return texto.slice(inicio, i + 1)
    }
  }
  return null
}

const texto = (v: unknown, max = 300): string =>
  typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : ''

/** A aula da resposta da IA; null se não veio ou veio sem título e passos.
 *  O teste só vale com 2 a 4 opções e a certa entre elas. */
export function lerAula(resposta: string): AulaDaLacuna | null {
  const bruto = objetoDoCampo(resposta, 'aula')
  if (!bruto) return null
  let o: Record<string, unknown>
  try {
    o = JSON.parse(bruto) as Record<string, unknown>
  } catch {
    try {
      o = JSON.parse(consertarJsonCopiado(bruto)) as Record<string, unknown>
    } catch {
      return null
    }
  }
  if (!o || typeof o !== 'object') return null
  const titulo = texto(o.titulo, 120)
  const passos = (Array.isArray(o.passos) ? o.passos : [])
    .map((p) => ({
      titulo: texto((p as Record<string, unknown>)?.titulo, 160),
      conta: texto((p as Record<string, unknown>)?.conta, 160)
    }))
    .filter((p) => p.titulo)
    .slice(0, 6)
  if (!titulo || !passos.length) return null
  let teste: AulaDaLacuna['teste'] = null
  const t = o.teste as Record<string, unknown> | undefined
  if (t && typeof t === 'object') {
    const opcoes = (Array.isArray(t.opcoes) ? t.opcoes : [])
      .map((x) => texto(x, 60))
      .filter(Boolean)
    const certa = texto(t.certa, 60)
    const pergunta = texto(t.pergunta, 200)
    const unicas = new Set(opcoes)
    if (
      pergunta &&
      opcoes.length >= 2 &&
      opcoes.length <= 4 &&
      unicas.size === opcoes.length &&
      opcoes.includes(certa)
    ) {
      const retornos: Record<string, string> = {}
      const r = t.retornos as Record<string, unknown> | undefined
      if (r && typeof r === 'object')
        for (const op of opcoes) if (op !== certa && texto(r[op])) retornos[op] = texto(r[op])
      teste = { pergunta, opcoes, certa, retornos }
    }
  }
  return {
    titulo,
    exemplo: texto(o.exemplo, 200) || null,
    passos,
    engano: texto(o.engano, 400) || null,
    teste
  }
}

/** A lacuna que chegou, guardada no aparelho até ele treinar */
export interface LacunaGuardada {
  pedidoId: string
  materia: string
  assunto: string
  engano: string
  aula: AulaDaLacuna | null
  /** ids do banco, na ordem do treino */
  questoes: string[]
  criadaEm: string
  /** começou o treino: sai da aba Questões (a tela continua abrindo) */
  iniciada?: boolean
}

export function lerLacunaGuardada(t: string | null): LacunaGuardada | null {
  if (!t) return null
  try {
    const l = JSON.parse(t) as LacunaGuardada
    return l && typeof l.assunto === 'string' && Array.isArray(l.questoes) ? l : null
  } catch {
    return null
  }
}

export const ANTES_DAS_ERRADAS = 'Agora, as que você errou. Diga “próxima” para pular uma.'

/** o Resultado em voz alta: o placar, o resumo, as erradas (já em fala,
 *  de falasDasErradas), cada assunto e o padrão */
export function falasDoResultado(r: ResultadoDaSessao, erradas: readonly string[] = []): string[] {
  // "acertou" não tem gênero: "um certa", "dois certas" soavam errado
  const placar = r.certas ? `Acertou ${r.certas} de ${r.total}.` : `Nenhuma certa de ${r.total}.`
  const comeco = [placar, r.resumo]
  const fim = [
    ...r.assuntos.map((a) => `${a.nome}: ${a.certas} de ${a.total}.`),
    ...(r.padrao ? [fraseDoPadrao(r.padrao)] : []),
    'Diga "repetir" para ouvir de novo, ou "concluir".'
  ]
  return [
    ...comeco.filter(Boolean).map(paraFala),
    ...(erradas.length ? [ANTES_DAS_ERRADAS, ...erradas] : []),
    ...fim.filter(Boolean).map(paraFala)
  ]
}
