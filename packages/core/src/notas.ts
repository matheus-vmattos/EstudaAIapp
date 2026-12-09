/**
 * A aba Anotações do app: a árvore matéria › assunto › tópico (tabela
 * topicos, com a anotação em `nota`), o que chega do Claude pela caixa
 * (conteudo/ do EstudaAI: o mapa do edital e as anotações) e o texto da
 * anotação em blocos para a tela.
 *
 * Regra do Claude: a anotação é "do Claude" enquanto o texto for igual ao
 * que ele pôs (`notaDoClaude`). Assim, uma versão corrigida pode chegar e
 * trocar o texto. Editou, é sua: ele não mexe mais.
 */

import { lerPacoteDeAnotacoes } from './anotacoesDoClaude'
import { lerEstrutura, type NoDoTexto } from './estrutura'
import { separarFormulas } from './formulas'
import { latexParaTexto } from './latexTexto'
import { semAcento } from './texto'

/** linha de public.topicos */
export interface NoDeNota {
  id: string
  materiaId: string
  /** null = assunto (a camada logo abaixo da matéria) */
  paiId: string | null
  nome: string
  nota: string
  notaDoClaude: string | null
  ordem: number
  /** quando foi aberta pela primeira vez (ISO); null = nunca */
  abertaEm: string | null
}

export interface MateriaDasNotas {
  id: string
  nome: string
}

export type Autoria = 'sua' | 'claude' | 'vazia'

export function autoria(n: Pick<NoDeNota, 'nota' | 'notaDoClaude'>): Autoria {
  const t = n.nota.trim()
  if (!t) return 'vazia'
  return n.notaDoClaude !== null && t === n.notaDoClaude.trim() ? 'claude' : 'sua'
}

const igual = (a: string, b: string): boolean =>
  semAcento(a).replace(/\s+/g, ' ').trim() === semAcento(b).replace(/\s+/g, ' ').trim()

const naOrdem = (a: NoDeNota, b: NoDeNota): number =>
  a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt-BR')

export function filhosDe(nos: NoDeNota[], materiaId: string, paiId: string | null): NoDeNota[] {
  return nos.filter((n) => n.materiaId === materiaId && n.paiId === paiId).sort(naOrdem)
}

/** os filhos de cada pai da matéria, já na ordem, numa passada só (a árvore
 *  pedia filhosDe a cada nó: com 5.000 tópicos, 25 milhões de comparações) */
function filhosPorPai(nos: NoDeNota[], materiaId: string): Map<string | null, NoDeNota[]> {
  const porPai = new Map<string | null, NoDeNota[]>()
  for (const n of nos) {
    if (n.materiaId !== materiaId) continue
    const irmaos = porPai.get(n.paiId)
    if (irmaos) irmaos.push(n)
    else porPai.set(n.paiId, [n])
  }
  for (const irmaos of porPai.values()) irmaos.sort(naOrdem)
  return porPai
}

export interface LinhaDaArvore {
  no: NoDeNota
  /** 0 = assunto */
  nivel: number
  filhos: number
  aberto: boolean
}

/** a árvore da matéria em linhas, descendo só nos nós abertos */
export function linhasDaArvore(
  nos: NoDeNota[],
  materiaId: string,
  abertos: ReadonlySet<string>
): LinhaDaArvore[] {
  const porPai = filhosPorPai(nos, materiaId)
  const saida: LinhaDaArvore[] = []
  const vistos = new Set<string>()
  const descer = (paiId: string | null, nivel: number): void => {
    for (const no of porPai.get(paiId) ?? []) {
      if (vistos.has(no.id)) continue
      vistos.add(no.id)
      const filhos = porPai.get(no.id)?.length ?? 0
      const aberto = filhos > 0 && abertos.has(no.id)
      saida.push({ no, nivel, filhos, aberto })
      if (aberto) descer(no.id, nivel + 1)
    }
  }
  descer(null, 0)
  return saida
}

/** o nó e tudo o que está dentro dele (para apagar, e para não mover um nó
 *  para dentro dele mesmo) */
export function comDescendentes(nos: NoDeNota[], id: string): Set<string> {
  const porPai = new Map<string, string[]>()
  for (const n of nos)
    if (n.paiId) {
      const irmaos = porPai.get(n.paiId)
      if (irmaos) irmaos.push(n.id)
      else porPai.set(n.paiId, [n.id])
    }
  const dentro = new Set([id])
  const fila = [id]
  for (let i = 0; i < fila.length; i++)
    for (const filho of porPai.get(fila[i]) ?? [])
      if (!dentro.has(filho)) {
        dentro.add(filho)
        fila.push(filho)
      }
  return dentro
}

/** o caminho até o nó, do assunto para baixo */
export function caminhoDe(nos: NoDeNota[], id: string): NoDeNota[] {
  const porId = new Map(nos.map((n) => [n.id, n]))
  const saida: NoDeNota[] = []
  for (let n = porId.get(id); n && saida.length < 50; n = n.paiId ? porId.get(n.paiId) : undefined)
    saida.unshift(n)
  return saida
}

export interface ResumoDaMateria {
  nos: number
  comNota: number
  doClaude: number
  /** do Claude e nunca abertas */
  novas: number
}

export function resumoDaMateria(nos: NoDeNota[], materiaId: string): ResumoDaMateria {
  const r: ResumoDaMateria = { nos: 0, comNota: 0, doClaude: 0, novas: 0 }
  for (const n of nos) {
    if (n.materiaId !== materiaId) continue
    r.nos++
    const a = autoria(n)
    if (a !== 'vazia') r.comNota++
    if (a === 'claude') {
      r.doClaude++
      if (!n.abertaEm) r.novas++
    }
  }
  return r
}

// ---------- o que chega do Claude ----------

export interface NotaDoClaude {
  materia: string
  /** o lugar abaixo da matéria: ["Juros compostos", "Montante"] */
  lugar: string[]
  texto: string
}

export interface ConteudoDoClaude {
  /** o mapa: as raízes são matérias */
  estrutura: NoDoTexto[]
  /** na ordem da caixa: a mais nova vale para o mesmo lugar */
  notas: NotaDoClaude[]
}

/** baixa da caixa os mapas (`estrutura`) e as anotações (`anotacoes`);
 *  arquivo que não abre fica de fora */
export async function carregarConteudoDoClaude(
  base: string,
  buscarTexto: (url: string) => Promise<string> = async (url) => {
    const r = await fetch(url)
    if (!r.ok) throw new Error(`${r.status} em ${url}`)
    return r.text()
  }
): Promise<ConteudoDoClaude> {
  const caixa = JSON.parse(await buscarTexto(base + 'caixa.json')) as {
    itens?: { tipo?: string; arquivo?: string }[]
  }
  const itens = (caixa.itens ?? []).filter(
    (i): i is { tipo: string; arquivo: string } =>
      (i.tipo === 'estrutura' || i.tipo === 'anotacoes') &&
      typeof i.arquivo === 'string' &&
      /^[a-z0-9-]+\.(json|txt)$/.test(i.arquivo)
  )
  // a mesma correção pode apontar para o mesmo arquivo: baixa uma vez
  const arquivos = [...new Set(itens.map((i) => i.arquivo))]
  const lidos = new Map<string, string>()
  await Promise.all(
    arquivos.map(async (a) => {
      try {
        lidos.set(a, await buscarTexto(base + a))
      } catch {
        // fica de fora
      }
    })
  )
  const conteudo: ConteudoDoClaude = { estrutura: [], notas: [] }
  const usados = new Set<string>()
  for (const i of itens) {
    const texto = lidos.get(i.arquivo)
    if (texto === undefined || usados.has(i.arquivo)) continue
    usados.add(i.arquivo)
    if (i.tipo === 'estrutura') conteudo.estrutura.push(...lerEstrutura(texto))
    else {
      const p = lerPacoteDeAnotacoes(texto)
      if (p.ok)
        conteudo.notas.push(
          ...p.pacote.notas.map((n) => ({
            materia: p.pacote.materia,
            lugar: n.lugar,
            texto: n.texto
          }))
        )
    }
  }
  return conteudo
}

export interface PlanoDeImportacao {
  /** na ordem: o de cima antes do de dentro */
  criar: NoDeNota[]
  /** anotações do Claude que mudaram (só as que você não editou) */
  atualizar: { id: string; nota: string; notaDoClaude: string }[]
}

/** O que falta criar ou corrigir para a árvore ter o mapa e as anotações
 *  do Claude. Nunca mexe numa anotação sua; nunca duplica um nó (mesmo
 *  nome, sem ligar para acento e maiúscula, sob o mesmo pai). */
/** O id de um lugar importado: sai sempre igual para a mesma matéria, o
 *  mesmo pai e o mesmo nome (sem ligar para acento e maiúscula). Dois
 *  aparelhos importando juntos chegam ao mesmo id, e o banco fica com um só. */
export function idDoLugar(materiaId: string, paiId: string | null, nome: string): string {
  const chave = `${materiaId}|${paiId ?? ''}|${semAcento(nome).replace(/\s+/g, ' ').trim()}`
  // dois hashes de 53 bits (cyrb53) com sementes diferentes: 106 bits
  const cyrb53 = (semente: number): string => {
    let h1 = 0xdeadbeef ^ semente
    let h2 = 0x41c6ce57 ^ semente
    for (let i = 0; i < chave.length; i++) {
      const c = chave.charCodeAt(i)
      h1 = Math.imul(h1 ^ c, 2654435761)
      h2 = Math.imul(h2 ^ c, 1597334677)
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')
  }
  const h = cyrb53(1) + cyrb53(2)
  // formato de uuid (versão 8: "do próprio sistema"), variante RFC
  const variante = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16)
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-${variante}${h.slice(17, 20)}-${h.slice(20, 32)}`
}

export function planoDeImportacao(
  nos: NoDeNota[],
  materias: MateriaDasNotas[],
  conteudo: ConteudoDoClaude,
  novoId: (materiaId: string, paiId: string | null, nome: string) => string = idDoLugar
): PlanoDeImportacao {
  const todos = [...nos]
  const criar: NoDeNota[] = []
  const novaNota = new Map<string, string>()

  const achar = (materiaId: string, paiId: string | null, nome: string): NoDeNota | undefined =>
    todos.find((n) => n.materiaId === materiaId && n.paiId === paiId && igual(n.nome, nome))
  const garantir = (materiaId: string, paiId: string | null, nome: string): NoDeNota => {
    const ja = achar(materiaId, paiId, nome)
    if (ja) return ja
    const irmaos = todos.filter((n) => n.materiaId === materiaId && n.paiId === paiId)
    const no: NoDeNota = {
      id: novoId(materiaId, paiId, nome),
      materiaId,
      paiId,
      nome: nome.trim().slice(0, 300),
      nota: '',
      notaDoClaude: null,
      ordem: irmaos.length ? Math.max(...irmaos.map((n) => n.ordem)) + 1 : 0,
      abertaEm: null
    }
    todos.push(no)
    criar.push(no)
    return no
  }
  const materiaDe = (nome: string): MateriaDasNotas | undefined =>
    materias.find((m) => igual(m.nome, nome))

  // o mapa: só os lugares (anotação vazia)
  for (const raiz of conteudo.estrutura) {
    const m = materiaDe(raiz.nome)
    if (!m) continue
    const descer = (filhos: NoDoTexto[], paiId: string | null): void => {
      for (const f of filhos) descer(f.filhos, garantir(m.id, paiId, f.nome).id)
    }
    descer(raiz.filhos, null)
  }

  // as anotações: a última para o mesmo lugar é a que vale
  for (const n of conteudo.notas) {
    const m = materiaDe(n.materia)
    if (!m || !n.lugar.length || !n.texto.trim()) continue
    let no: NoDeNota | null = null
    for (const nome of n.lugar) no = garantir(m.id, no ? no.id : null, nome)
    novaNota.set(no!.id, n.texto.trim())
  }

  const atualizar: PlanoDeImportacao['atualizar'] = []
  for (const [id, texto] of novaNota) {
    const no = todos.find((x) => x.id === id)!
    if (criar.includes(no)) {
      no.nota = texto
      no.notaDoClaude = texto
      continue
    }
    // sua (editada) fica como está; vazia ou ainda do Claude recebe a nova
    if (autoria(no) === 'sua') continue
    if (no.nota.trim() === texto && no.notaDoClaude?.trim() === texto) continue
    atualizar.push({ id, nota: texto, notaDoClaude: texto })
  }
  return { criar, atualizar }
}

// ---------- o texto da anotação na tela ----------

export type Bloco =
  | { tipo: 'titulo'; texto: string }
  /** marca: "•" ou o número da lista ("1.") */
  | { tipo: 'item'; texto: string; marca: string }
  | { tipo: 'pegadinha'; texto: string }
  | { tipo: 'formula'; texto: string }
  | { tipo: 'paragrafo'; texto: string }
  /** cabecalho vazio se a tabela não tem a linha |---| */
  | { tipo: 'tabela'; cabecalho: string[]; linhas: string[][] }

const SEPARADOR_DA_TABELA = /^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?$/

/** "| a | b |" → ["a", "b"] */
const celulas = (linha: string): string[] =>
  linha
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => textoComFormulas(c.trim()))

/** O Markdown das anotações em blocos: "## título", "- item" e "1. item",
 *  "> citação" (a PEGADINHA do Claude), "$$fórmula$$" sozinha na linha,
 *  tabela "| a | b |" e parágrafos
 *  (cada linha do parágrafo fica na sua linha: é assim que o Claude escreve,
 *  um fato por linha).
 *  As fórmulas viram texto (como nos cartões); o negrito fica para
 *  `trechosParaTela`. */
export function blocosDaNota(texto: string): Bloco[] {
  const blocos: Bloco[] = []
  let paragrafo: string[] = []
  let citacao: string[] = []
  let tabela: string[] = []
  const fecharTabela = (): void => {
    if (!tabela.length) return
    const temCabecalho = tabela.length > 1 && SEPARADOR_DA_TABELA.test(tabela[1])
    const linhas = tabela.filter((l) => !SEPARADOR_DA_TABELA.test(l)).map(celulas)
    blocos.push(
      temCabecalho
        ? { tipo: 'tabela', cabecalho: linhas[0], linhas: linhas.slice(1) }
        : { tipo: 'tabela', cabecalho: [], linhas }
    )
    tabela = []
  }
  const fechar = (): void => {
    if (paragrafo.length) blocos.push({ tipo: 'paragrafo', texto: paragrafo.join('\n') })
    if (citacao.length) blocos.push({ tipo: 'pegadinha', texto: citacao.join(' ') })
    fecharTabela()
    paragrafo = []
    citacao = []
  }
  for (const bruta of texto.replace(/\r\n?/g, '\n').split('\n')) {
    const linha = bruta.trim()
    if (!linha) {
      fechar()
      continue
    }
    if (linha.startsWith('|')) {
      if (!tabela.length) fechar()
      tabela.push(linha)
      continue
    }
    fecharTabela()
    const titulo = /^#{1,6}\s+(.*)$/.exec(linha)
    const item = /^([-*•+]|\d+[.)])\s+(.*)$/.exec(linha)
    const cita = /^>\s?(.*)$/.exec(linha)
    const formula = /^\$\$([^$]+)\$\$$/.exec(linha)
    if (titulo) {
      fechar()
      blocos.push({ tipo: 'titulo', texto: textoComFormulas(titulo[1]) })
    } else if (formula) {
      fechar()
      blocos.push({ tipo: 'formula', texto: latexParaTexto(formula[1].trim()) })
    } else if (item) {
      fechar()
      const marca = /^\d/.test(item[1]) ? item[1].replace(')', '.') : '•'
      blocos.push({ tipo: 'item', texto: textoComFormulas(item[2]), marca })
    } else if (cita) {
      if (paragrafo.length) {
        blocos.push({ tipo: 'paragrafo', texto: paragrafo.join('\n') })
        paragrafo = []
      }
      citacao.push(textoComFormulas(cita[1]))
    } else {
      if (citacao.length) fechar()
      paragrafo.push(textoComFormulas(linha))
    }
  }
  fechar()
  return blocos
}

/** fórmulas na linha viram texto ($M = C(1+i)^n$ → M = C(1+i)ⁿ) */
export function textoComFormulas(texto: string): string {
  return separarFormulas(texto)
    .map((p) => (typeof p === 'string' ? p : latexParaTexto(p.tex)))
    .join('')
}

/** as fórmulas do texto como vão aparecer (a prévia da edição) */
export function formulasDoTexto(texto: string): string[] {
  return separarFormulas(texto).flatMap((p) =>
    typeof p === 'string' ? [] : [latexParaTexto(p.tex)]
  )
}

/** busca sem acento no nome e no texto; o nome vem primeiro */
export function buscarNotas(nos: NoDeNota[], consulta: string, limite = 40): NoDeNota[] {
  const q = semAcento(consulta).trim()
  if (q.length < 2) return []
  const peloNome = nos.filter((n) => semAcento(n.nome).includes(q))
  const peloTexto = nos.filter((n) => !peloNome.includes(n) && semAcento(n.nota).includes(q))
  return [...peloNome, ...peloTexto].slice(0, limite)
}

/** o começo do texto, para mostrar na lista (sem Markdown) */
export function previa(nota: string, tamanho = 90): string {
  const plano = blocosDaNota(nota)
    .map((b) =>
      b.tipo === 'tabela' ? [b.cabecalho, ...b.linhas].map((l) => l.join(' ')).join(' · ') : b.texto
    )
    .join(' · ')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/==(.+?)==/g, '$1')
    .replace(/(?<![\p{L}\p{N}*])\*([^*\s][^*]*?)\*(?![\p{L}\p{N}*])/gu, '$1')
    .replace(/\s+/g, ' ')
    .trim()
  return plano.length > tamanho ? `${plano.slice(0, tamanho - 1).trimEnd()}…` : plano
}
