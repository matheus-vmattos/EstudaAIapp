/** Gerar questões com a IA do aluno, no celular: o app monta o pedido, o
 *  aluno cola no Claude ou no ChatGPT, e a resposta volta (Compartilhar ›
 *  EstudaAI, ou copiar e colar). Sem custo de IA para o app.
 *
 *  O formato do JSON é o contrato entre `textoDoPedido` e `lerChegada`:
 *  mudou um, muda o outro. */

import { comoEntregar } from './entrega'
import { chaveDeTexto, formatoDaBanca, type FormatoNoBanco } from './bancoCompartilhado'
import { consertarJsonCopiado, HABILIDADES, lerQuestao } from './questoes'
import { dobrarBarrasDoLatex } from './formulas'
import { lerAula, textoDoPedidoDaLacuna, type AulaDaLacuna, type PedidoDaLacuna } from './lacuna'
import { limparTrilha, textoDoPedidoLivre, type NivelLivre } from './livre'
import type { Nivel, Questao } from './tipos'

export type ModoDoPedido = 'pacote' | 'topico'
export type NivelDoPedido = 'nivelamento' | 'prova'

/** o pacote da matéria: questões espalhadas por todos os itens do edital */
export const PACOTE = 30
export const QUANTAS_DO_TOPICO = [10, 20, 30] as const

export interface ItemDoPedido {
  /** o número do item no edital da matéria (1, 2, 3…) */
  n: number
  texto: string
  quantas: number
}

/** O pedido feito à IA, guardado no aparelho até a resposta voltar */
export interface PedidoParaIa {
  id: string
  /** a matéria com o nome do edital */
  materia: string
  banca: string | null
  formato: FormatoNoBanco
  nivel: NivelDoPedido
  itens: ItemDoPedido[]
  criadoEm: string
  /** objetivo "por conta própria": o pedido é de professor, não de banca */
  livre?: {
    paraQue: string
    nivel: NivelLivre
    /** pede também a trilha de etapas (a primeira vez, ou no fim dela) */
    pedirTrilha: boolean
    /** a trilha que acabou (para a nova continuar dela) */
    depoisDe?: string[]
  }
  /** treino da lacuna: a aula do engano + as questões que faltam */
  lacuna?: PedidoDaLacuna
}

/** Os itens do conteúdo de uma matéria, inteiros (o que vai no pedido) */
export function itensDaMateria(texto: string): string[] {
  return texto
    .split(/\.\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/)
    .map((x) => x.trim().replace(/\.$/, ''))
    .filter((x) => x.length > 2)
}

/** o item do edital que mais fala do assunto (o tópico de uma questão, ex.:
 *  "Juros compostos"), pelas palavras em comum; -1 se nenhum fala */
export function itemDoAssunto(itens: string[], assunto: string | null | undefined): number {
  const raizes = (x: string): string[] =>
    x
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4)
      .map((w) => w.slice(0, 5))
  const doAssunto = [...new Set(raizes(assunto ?? ''))]
  if (!doAssunto.length) return -1
  let melhor = -1
  let pontos = 0
  itens.forEach((x, i) => {
    const doItem = new Set(raizes(x))
    const p = doAssunto.filter((w) => doItem.has(w)).length
    if (p > pontos) {
      pontos = p
      melhor = i
    }
  })
  return melhor
}

/** "Ética e moral: conceitos, princípios…" → "Ética e moral" (para o botão) */
export function rotuloDoItem(item: string): string {
  const curto = item.split(/[:;(]/)[0].trim()
  return curto.length > 42 ? curto.slice(0, 41).trimEnd() + '…' : curto
}

/** total dividido o mais igual possível; os primeiros levam a sobra */
export function distribuir(total: number, partes: number): number[] {
  if (partes < 1) return []
  const base = Math.floor(total / partes)
  return Array.from({ length: partes }, (_, i) => base + (i < total % partes ? 1 : 0))
}

export const totalDoPedido = (p: Pick<PedidoParaIa, 'itens'>): number =>
  p.itens.reduce((s, i) => s + i.quantas, 0)

export interface OpcoesDoPedido {
  id: string
  materia: { nome: string; texto: string }
  banca: string | null
  modo: ModoDoPedido
  /** modo tópico: o índice do item (0, 1, 2…) e quantas */
  item?: number
  quantas?: number
  nivel: NivelDoPedido
  agora?: Date
}

export function novoPedido(o: OpcoesDoPedido): PedidoParaIa {
  const textos = itensDaMateria(o.materia.texto)
  let itens: ItemDoPedido[]
  if (o.modo === 'topico' && textos.length) {
    const i = Math.min(Math.max(0, o.item ?? 0), textos.length - 1)
    itens = [{ n: i + 1, texto: textos[i], quantas: o.quantas ?? QUANTAS_DO_TOPICO[0] }]
  } else if (textos.length) {
    const porItem = distribuir(PACOTE, textos.length)
    itens = textos
      .map((texto, i) => ({ n: i + 1, texto, quantas: porItem[i] }))
      .filter((i) => i.quantas > 0)
  } else {
    // matéria sem conteúdo no edital: o pedido é da matéria inteira
    itens = [
      { n: 1, texto: o.materia.nome, quantas: o.modo === 'topico' ? (o.quantas ?? 10) : PACOTE }
    ]
  }
  return {
    id: o.id,
    materia: o.materia.nome,
    banca: o.banca?.trim() || null,
    formato: formatoDaBanca(o.banca),
    nivel: o.nivel,
    itens,
    criadoEm: (o.agora ?? new Date()).toISOString()
  }
}

/** o nível do banco compartilhado */
export const nivelNoBanco = (n: NivelDoPedido): Nivel => (n === 'nivelamento' ? 'facil' : 'medio')

const ESTILO_DA_BANCA: Record<string, string> = {
  fcc: 'Estilo FCC: enunciado direto e curto; cobra a regra exata, as exceções e os prazos; alternativas parecidas entre si, com só uma certa; palavras de comando em CAIXA ALTA (NÃO, EXCETO, INCORRETA).'
}

/** O texto que o aluno cola na IA */
export function textoDoPedido(p: PedidoParaIa): string {
  if (p.livre) return textoDoPedidoLivre(p, HABILIDADES)
  if (p.lacuna) return textoDoPedidoDaLacuna(p, HABILIDADES)
  const total = totalDoPedido(p)
  const multipla = p.formato === 'multipla'
  const banca = p.banca ? `da banca ${p.banca}` : 'de concurso público'
  const estilo =
    ESTILO_DA_BANCA[chaveDeTexto(p.banca)] ??
    `Estilo ${p.banca ? `da ${p.banca}` : 'de prova de concurso'}: enunciado direto; cobra a regra exata, as exceções e os prazos; palavras de comando em CAIXA ALTA (NÃO, EXCETO, INCORRETA).`
  const nivel =
    p.nivel === 'nivelamento'
      ? 'Nível: nivelamento. Comece pelo básico de cada item e suba aos poucos até o nível da prova; as primeiras sem pegadinha.'
      : 'Nível: o da prova, como a banca cobra de verdade, com as pegadinhas de exceção e de prazo.'
  const lista =
    p.itens.length === 1
      ? `Todas sobre este item do edital (item ${p.itens[0].n}): ${p.itens[0].texto}.`
      : `Distribua assim pelos itens do edital (o número do item vai no campo "item"):\n${p.itens
          .map(
            (i) => `${i.n}. ${i.texto} — ${i.quantas} ${i.quantas === 1 ? 'questão' : 'questões'}`
          )
          .join('\n')}`
  const letras = multipla ? 'A a E' : 'C e E'
  const exemploAlternativas = multipla
    ? '"alternativas": { "A": "...", "B": "...", "C": "...", "D": "...", "E": "..." },\n      "gabarito": "D",'
    : '"alternativas": { "C": "Certo", "E": "Errado" },\n      "gabarito": "E",'
  const exemploEnganos = multipla
    ? '"enganos": { "A": "...", "B": "...", "C": "...", "E": "..." },'
    : '"enganos": { "C": "..." },'

  return `Você é um elaborador experiente de questões de concurso público.

Crie ${total} questões inéditas de ${p.materia}, ${banca}.
Formato: ${multipla ? 'múltipla escolha com 5 alternativas (A a E) e só uma correta' : 'itens para julgar CERTO (C) ou ERRADO (E)'}.
${lista}

${estilo}
${nivel}

Cada questão precisa de:
- item: o número do item do edital;
- topico: o subtema exato, em poucas palavras (ex.: "Juros compostos");
- enunciado, alternativas e gabarito;
- resolucao: o porquê do gabarito em 2 a 4 frases (a regra, o artigo ou a conta, uma etapa por linha); nunca só "a resposta é D";
- comentarios: para cada opção (${letras}), 1 frase dizendo por que está certa ou errada;
- enganos: para cada opção ERRADA, o propósito dela: o engano de quem a marca, em até 8 palavras (ex.: "aplicou juros simples onde eram compostos"); o mesmo engano, sempre com o mesmo texto; opção errada que não testa um engano claro fica de fora (não invente);
- conceito: 2 a 3 frases com a regra que a questão cobra;
- habilidade: uma destas: ${HABILIDADES.join('; ')}.

Texto simples, sem LaTeX nem Markdown: contas como "2.000 × 1,1² = 2.420", frações como "3/4", dinheiro como "R$ 1.000,00". Tudo o que a questão precisa está no enunciado (nada de "figura abaixo"). Lei ou norma citada sempre com o assunto dela (ex.: "Lei nº 9.613/1998, sobre lavagem de dinheiro"), nunca só o número.
Sem dado que muda toda semana (taxa Selic do dia, cotação, inflação do mês). Lei e norma só na redação vigente; se não tiver certeza de um detalhe (prazo, valor, percentual), troque por outro de que tem certeza.
${multipla ? 'Gabaritos espalhados entre A e E, sem padrão; alternativas numéricas em ordem crescente. ' : ''}Não repita questões.

Antes de entregar, confira CADA questão em silêncio e conserte o que falhar: resolva de novo sem olhar o gabarito (deu outra letra? corrija); só uma opção certa; refaça cada conta; nada fora do item pedido.

${comoEntregar('as questões nem o gabarito')}
{
  "pedido": "${p.id}",
  "materia": "${p.materia.replace(/"/g, "'")}",
  "questoes": [
    {
      "item": ${p.itens[0].n},
      "topico": "...",
      "enunciado": "...",
      ${exemploAlternativas}
      "resolucao": "...",
      "comentarios": { ${multipla ? '"A": "...", "B": "...", "C": "...", "D": "...", "E": "..."' : '"C": "...", "E": "..."'} },
      ${exemploEnganos}
      "conceito": "...",
      "habilidade": "${HABILIDADES[1]}"
    }
  ]
}`
}

// ---------- a volta ----------

export type QuestaoDaIa = Questao & { enganos?: Record<string, string>; item?: number }

export interface Chegada {
  pedidoId: string | null
  materia: string | null
  /** n: a posição na resposta, a partir de 1 */
  prontas: { n: number; questao: QuestaoDaIa }[]
  fora: { n: number; motivo: string }[]
  /** a resposta acabou no meio (a IA parou antes do fim) */
  cortada: boolean
  /** a trilha de etapas (só no pedido de objetivo livre que pediu) */
  trilha?: string[] | null
  /** a aula do treino da lacuna (só no pedido da lacuna) */
  aula?: AulaDaLacuna | null
}

const CAMPO = (nome: string): RegExp =>
  new RegExp(`["“”]${nome}["“”]\\s*:\\s*["“”]([^"“”]{1,120})["“”]`)

/** Os objetos da lista "questoes" (ou outra), um por um, mesmo com a resposta
 *  cortada no meio: cada objeto que fechou vale; o que não fechou fica de fora. */
export function objetosDaLista(
  texto: string,
  nome = 'questoes'
): { objetos: string[]; cortada: boolean } | null {
  const achado = new RegExp(`["“”]${nome}["“”]\\s*:\\s*\\[`).exec(texto)
  if (!achado) return null
  const objetos: string[] = []
  let i = achado.index + achado[0].length
  let inicio = -1
  let fundo = 0
  let emTexto = false
  for (; i < texto.length; i++) {
    const c = texto[i]
    if (emTexto) {
      if (c === '\\') i++
      else if (c === '"') emTexto = false
      continue
    }
    if (c === '"') emTexto = true
    else if (c === '{') {
      if (fundo === 0) inicio = i
      fundo++
    } else if (c === '}') {
      fundo--
      if (fundo === 0 && inicio >= 0) {
        objetos.push(texto.slice(inicio, i + 1))
        inicio = -1
      }
      if (fundo < 0) return { objetos, cortada: false }
    } else if (c === ']' && fundo === 0) return { objetos, cortada: false }
  }
  return { objetos, cortada: true }
}

export function lerObjeto(bruto: string): unknown {
  const json = dobrarBarrasDoLatex(bruto)
  try {
    return JSON.parse(json)
  } catch {
    return JSON.parse(consertarJsonCopiado(json))
  }
}

/** Lê a resposta da IA questão por questão: a que tem defeito fica de fora,
 *  com o motivo, e as outras valem. */
export function lerChegada(
  texto: string
): { ok: true; chegada: Chegada } | { ok: false; erro: string } {
  const lista = objetosDaLista(texto)
  const aula = lerAula(texto)
  // o treino da lacuna pode vir só com a aula (o banco já tinha as questões)
  if (!lista || (!lista.objetos.length && !aula)) {
    return { ok: false, erro: 'Não achei as questões na resposta. Copie a resposta inteira da IA.' }
  }
  const prontas: Chegada['prontas'] = []
  const fora: Chegada['fora'] = []
  for (const [i, bruto] of lista.objetos.entries()) {
    const n = i + 1
    let item: Record<string, unknown>
    try {
      item = lerObjeto(bruto) as Record<string, unknown>
    } catch {
      fora.push({ n, motivo: 'veio com o texto quebrado' })
      continue
    }
    const lida = lerQuestao(item)
    if (!lida.ok) {
      fora.push({ n, motivo: motivoCurto(lida.erro) })
      continue
    }
    const q: QuestaoDaIa = lida.questao
    const enganos = lerEnganos(item?.enganos, q)
    if (enganos) q.enganos = enganos
    const numero = Number(item?.item)
    if (Number.isInteger(numero) && numero > 0) q.item = numero
    prontas.push({ n, questao: q })
  }
  return {
    ok: true,
    chegada: {
      pedidoId: CAMPO('pedido').exec(texto)?.[1]?.trim() ?? null,
      materia: CAMPO('materia').exec(texto)?.[1]?.trim() ?? null,
      prontas,
      fora,
      cortada: lista.cortada,
      trilha: trilhaDaResposta(texto),
      aula
    }
  }
}

/** "trilha": ["...", "..."] da resposta; null se não veio (ou veio curta) */
function trilhaDaResposta(texto: string): string[] | null {
  const achado = /["“”]trilha["“”]\s*:\s*\[([^\]]*)\]/.exec(texto)
  if (!achado) return null
  const nomes = [...achado[1].matchAll(/["“”]((?:[^"“”\\]|\\.){1,120})["“”]/g)].map((m) =>
    m[1].replace(/\\(.)/g, '$1')
  )
  const trilha = limparTrilha(nomes)
  return trilha.length ? trilha : null
}

/** o motivo de lerQuestao, do jeito que aparece agrupado na folha */
function motivoCurto(erro: string): string {
  if (erro.startsWith('gabarito')) return 'sem o gabarito entre as letras'
  if (erro.startsWith('falta o enunciado')) return 'sem enunciado'
  if (erro.startsWith('falta a resolução')) return 'sem resolução'
  if (erro.includes('alternativas')) return 'com as alternativas incompletas'
  return 'veio com o texto quebrado'
}

/** o engano de cada letra errada; o resto é ignorado, nunca inventado */
function lerEnganos(e: unknown, q: Questao): Record<string, string> | undefined {
  if (!e || typeof e !== 'object' || Array.isArray(e)) return undefined
  const erradas = new Set(q.alternativas.map((a) => a.letra).filter((l) => l !== q.gabarito))
  const saida: Record<string, string> = {}
  for (const [k, v] of Object.entries(e as Record<string, unknown>)) {
    const letra = k.trim().toUpperCase()
    if (erradas.has(letra) && typeof v === 'string' && v.trim())
      saida[letra] = v.trim().slice(0, 200)
  }
  return Object.keys(saida).length ? saida : undefined
}

/** O mesmo que public.texto_da_impressao(): junta caixa e espaços, mas
 *  mantém sinais ("2 + 3" e "2 - 3" são questões diferentes). */
const textoDaImpressao = (t: string | undefined): string =>
  (t ?? '').trim().replace(/\s+/g, ' ').toLowerCase()

export function impressao(q: Pick<Questao, 'enunciado' | 'alternativas'>): string {
  const alt = (l: string): string =>
    textoDaImpressao(q.alternativas.find((a) => a.letra === l)?.texto)
  return [textoDaImpressao(q.enunciado), ...['A', 'B', 'C', 'D', 'E'].map(alt)].join('|')
}

/** "2 ficaram de fora: sem o gabarito entre as letras" — um por motivo, na
 *  ordem em que apareceram */
export function motivosAgrupados(fora: { motivo: string }[]): string[] {
  const conta = new Map<string, number>()
  for (const f of fora) conta.set(f.motivo, (conta.get(f.motivo) ?? 0) + 1)
  return [...conta].map(([m, k]) => `${k} ${k === 1 ? 'ficou' : 'ficaram'} de fora: ${m}`)
}

export interface Conferencia {
  prontas: QuestaoDaIa[]
  fora: { n: number; motivo: string }[]
  /** quantas o pedido queria */
  pedidas: number
  /** quantas faltam para fechar o pedido */
  faltam: number
  /** os itens que ficaram sem tudo o que foi pedido, com quantas faltam */
  itensQueFaltam: ItemDoPedido[]
}

/** Confere o que chegou com o que foi pedido: formato da prova, repetidas
 *  (na resposta e no que você já tem) e o que ficou faltando. */
export function conferirChegada(
  c: Chegada,
  p: PedidoParaIa,
  jaTem: Iterable<Pick<Questao, 'enunciado' | 'alternativas'>> = []
): Conferencia {
  const jaTinha = new Set([...jaTem].map(impressao))
  const vistas = new Set<string>()
  const prontas: QuestaoDaIa[] = []
  const fora = [...c.fora]
  const letras = p.formato === 'multipla' ? 'ABCDE' : 'CE'
  for (const { n, questao } of c.prontas) {
    if (questao.alternativas.map((a) => a.letra).join('') !== letras) {
      fora.push({
        n,
        motivo:
          p.formato === 'multipla'
            ? 'veio certo/errado, e a prova é de A a E'
            : 'veio de A a E, e a prova é certo/errado'
      })
      continue
    }
    const imp = impressao(questao)
    if (jaTinha.has(imp)) {
      fora.push({ n, motivo: 'igual a uma que você já tem' })
      continue
    }
    if (vistas.has(imp)) {
      fora.push({ n, motivo: 'repetida na resposta' })
      continue
    }
    vistas.add(imp)
    prontas.push(questao)
  }
  fora.sort((a, b) => a.n - b.n)
  const pedidas = totalDoPedido(p)
  const faltam = Math.max(0, pedidas - prontas.length)
  // por item: o que chegou com o número do item
  const chegou = new Map<number, number>()
  for (const q of prontas) if (q.item) chegou.set(q.item, (chegou.get(q.item) ?? 0) + 1)
  let itensQueFaltam = p.itens
    .map((i) => ({ ...i, quantas: Math.max(0, i.quantas - (chegou.get(i.n) ?? 0)) }))
    .filter((i) => i.quantas > 0)
  // as sem número e as a mais de um item tiram do total: o pedido das que
  // faltam fica com o total certo, cortando dos últimos itens
  let sobra = itensQueFaltam.reduce((s, i) => s + i.quantas, 0) - faltam
  for (let k = itensQueFaltam.length - 1; k >= 0 && sobra > 0; k--) {
    const tira = Math.min(sobra, itensQueFaltam[k].quantas)
    itensQueFaltam[k] = { ...itensQueFaltam[k], quantas: itensQueFaltam[k].quantas - tira }
    sobra -= tira
  }
  itensQueFaltam = itensQueFaltam.filter((i) => i.quantas > 0)
  return { prontas, fora, pedidas, faltam, itensQueFaltam }
}

/** O pedido das que faltaram, com os mesmos dados do primeiro */
export function pedidoDasQueFaltam(
  p: PedidoParaIa,
  conf: Conferencia,
  id: string,
  agora = new Date()
): PedidoParaIa | null {
  if (!conf.itensQueFaltam.length) return null
  return { ...p, id, itens: conf.itensQueFaltam, criadoEm: agora.toISOString() }
}

/** Qual pedido a resposta responde: pelo id que a IA devolveu; senão, o
 *  mais novo da mesma matéria; senão, o mais novo de todos. */
export function pedidoDaChegada(c: Chegada, pendentes: PedidoParaIa[]): PedidoParaIa | null {
  const porData = [...pendentes].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))
  return (
    porData.find((p) => c.pedidoId && p.id === c.pedidoId) ??
    porData.find((p) => c.materia && chaveDeTexto(p.materia) === chaveDeTexto(c.materia)) ??
    porData[0] ??
    null
  )
}

/** "dá para 2 sessões de 10" */
export function sessoesDe(prontas: number, por = 10): string {
  const n = Math.floor(prontas / por)
  if (n >= 1) return `dá para ${n} ${n === 1 ? 'sessão' : 'sessões'} de ${por}`
  return `dá para 1 sessão de ${prontas}`
}

/** A resposta parece questões geradas pelo pedido do app? (para saber, no
 *  Compartilhar, se é questão ou link) */
export const pareceChegada = (texto: string): boolean =>
  /["“”]questoes["“”]\s*:\s*\[/.test(texto) &&
  (/["“”]gabarito["“”]\s*:/.test(texto) || /["“”]aula["“”]\s*:\s*\{/.test(texto))

/** o id do pedido que a resposta traz ("pedido": "p…"), sem ler o resto */
export function pedidoDoTexto(texto: string): string | null {
  return /["“”]pedido["“”]\s*:\s*["“”](p[a-z0-9]{1,24})["“”]/.exec(texto)?.[1] ?? null
}
