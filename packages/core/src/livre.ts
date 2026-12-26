/** Objetivo "por conta própria" (idioma, reforço, curiosidade): sem edital,
 *  sem data e sem nota. A pessoa diz o assunto, para quê e o que já sabe; a
 *  IA dela monta uma trilha de etapas (no primeiro pedido, junto com as 10
 *  primeiras questões) e cada etapa vira 10 questões. Acertou 8, avança. */

import { comoEntregar } from './entrega'
import type { QuestaoDoBanco } from './banco'
import type { PacoteDeEdital } from './edital'
import { MAX_CONFIRMAR_NA_MATERIA, paraConfirmar, type OpcoesDosErros } from './erros'
import type { NivelDoPedido, PedidoParaIa } from './gerarComIa'
import { MINUTOS_POR_QUESTAO, ultimas, type Passo, type Resposta } from './proximoPasso'
import { semAcento } from './texto'

export type NivelLivre = 0 | 1 | 2

export interface PerfilLivre {
  assunto: string
  /** opcional: "atender cliente estrangeiro na loja" */
  paraQue: string
  nivel: NivelLivre
  /** estuda andando, de fone: o próximo passo oferece ouvir */
  ouvir: boolean
  /** as etapas, na ordem; vazia até a IA mandar */
  trilha: string[]
}

export const SUGESTOES_LIVRES = [
  'Inglês',
  'Espanhol',
  'Matemática básica',
  'Informática',
  'Português'
]

/** o que a pessoa já sabe: o botão do cadastro e o nome no Início */
export const NIVEIS_LIVRES: { botao: string; desc: string; nome: string; curto: string }[] = [
  { botao: 'Nada', desc: 'do zero', nome: 'Do zero', curto: 'Início' },
  { botao: 'Um pouco', desc: 'o básico', nome: 'Básico', curto: 'Básico' },
  { botao: 'Me viro', desc: 'quero mais', nome: 'Intermediário', curto: 'Médio' }
]

export const QUESTOES_DA_ETAPA = 10
/** certas (a última resposta de cada questão) para a etapa contar como feita */
export const CERTAS_PARA_AVANCAR = 8
const MIN_ETAPAS = 2
const MAX_ETAPAS = 8

const mesmo = (a: string | null | undefined, b: string): boolean =>
  !!a && semAcento(a).trim() === semAcento(b).trim()

/** a questão é desta etapa? (é pelo tópico que a trilha anda) */
export const daEtapa = (topico: string | null | undefined, etapa: string): boolean =>
  mesmo(topico, etapa)

/** o perfil guardado no edital do objetivo, se for um objetivo livre */
export function perfilDoEdital(edital: unknown): PerfilLivre | null {
  const l = (edital as { livre?: Partial<PerfilLivre> } | null)?.livre
  if (!l || typeof l.assunto !== 'string' || !l.assunto.trim()) return null
  const nivel = l.nivel === 0 || l.nivel === 1 || l.nivel === 2 ? l.nivel : 0
  return {
    assunto: l.assunto.trim(),
    paraQue: typeof l.paraQue === 'string' ? l.paraQue.trim() : '',
    nivel,
    ouvir: l.ouvir === true,
    trilha: Array.isArray(l.trilha) ? limparTrilha(l.trilha) : []
  }
}

/** O edital de um objetivo livre: uma matéria só, o assunto, com as etapas
 *  da trilha como conteúdo (é por ele que as questões se acham no banco). */
export function editalLivre(p: PerfilLivre): PacoteDeEdital {
  const assunto = p.assunto.trim()
  return {
    nome: assunto,
    banca: '',
    dataProva: '',
    materias: [{ nome: assunto, questoes: QUESTOES_DA_ETAPA, peso: 1, texto: p.trilha.join('. ') }],
    livre: { ...p, assunto, paraQue: p.paraQue.trim(), trilha: limparTrilha(p.trilha) }
  }
}

/** As etapas que a IA mandou, prontas para guardar: sem ponto no meio (o
 *  conteúdo da matéria se divide por ponto), com maiúscula, sem repetidas.
 *  Menos de 2 etapas não é trilha. */
export function limparTrilha(bruta: unknown[]): string[] {
  const vistas = new Set<string>()
  const saida: string[] = []
  for (const x of bruta) {
    if (typeof x !== 'string') continue
    let s = x
      .replace(/^\s*(etapa\s*)?\d+\s*[.)º°:-]\s*/i, '')
      .replace(/\s+/g, ' ')
      .replace(/\.(\s|$)/g, ',$1')
      .replace(/[,;:\s]+$/, '')
      .trim()
    if (s.length < 2) continue
    if (s.length > 80) s = s.slice(0, 79).trimEnd() + '…'
    s = s[0].toLocaleUpperCase('pt-BR') + s.slice(1)
    const k = semAcento(s).toLowerCase()
    if (vistas.has(k)) continue
    vistas.add(k)
    saida.push(s)
    if (saida.length === MAX_ETAPAS) break
  }
  return saida.length >= MIN_ETAPAS ? saida : []
}

export interface EtapaDaTrilha {
  nome: string
  certas: number
  total: number
  feita: boolean
}

/** Cada etapa com o que a pessoa já acertou (a última resposta de cada
 *  questão: refazer certo conta). */
export function situacaoDaTrilha(trilha: string[], respostas: Resposta[]): EtapaDaTrilha[] {
  const ult = [...ultimas(respostas).values()]
  return trilha.map((nome) => {
    const daEtapa = ult.filter((r) => mesmo(r.topico, nome))
    const certas = daEtapa.filter((r) => r.certa).length
    return { nome, certas, total: daEtapa.length, feita: certas >= CERTAS_PARA_AVANCAR }
  })
}

export type PassoLivre =
  /** ainda sem trilha: o primeiro pedido traz a trilha e as 10 primeiras */
  | { tipo: 'trilha' }
  | { tipo: 'questoes'; indice: number; etapa: string; passo: Passo }
  /** a etapa acabou sem chegar a 8 certas, ou nem tem questões: pedir mais */
  | { tipo: 'pedir'; indice: number; etapa: string }
  /** trilha inteira feita: pedir uma nova, um nível acima */
  | { tipo: 'fim' }

/** O próximo passo de quem estuda por conta própria: a primeira etapa ainda
 *  não feita. As nunca respondidas vêm antes; depois, as que errou. */
export function passoLivre(
  perfil: PerfilLivre,
  banco: QuestaoDoBanco[],
  respostas: Resposta[],
  opcoes: OpcoesDosErros = {}
): PassoLivre {
  if (!perfil.trilha.length) return { tipo: 'trilha' }
  const etapas = situacaoDaTrilha(perfil.trilha, respostas)
  const indice = etapas.findIndex((e) => !e.feita)
  if (indice < 0) return { tipo: 'fim' }
  const etapa = etapas[indice].nome
  const ult = ultimas(respostas)
  const daEtapa = banco.filter((q) => mesmo(q.topico, etapa))
  const novas = daEtapa.filter((q) => !ult.has(q.id))
  const erradas = daEtapa.filter((q) => ult.get(q.id)?.certa === false)
  // erros refeitos certo voltam noutro dia, de qualquer etapa, para confirmar
  const voltam = paraConfirmar(banco, respostas, opcoes).slice(0, MAX_CONFIRMAR_NA_MATERIA)
  const questoes = [
    ...[...novas, ...erradas].slice(0, QUESTOES_DA_ETAPA - voltam.length),
    ...voltam
  ].map((q) => q.id)
  if (!questoes.length) return { tipo: 'pedir', indice, etapa }
  const n = questoes.length
  return {
    tipo: 'questoes',
    indice,
    etapa,
    passo: {
      motivo: 'materia',
      titulo: `${perfil.assunto}: ${etapa[0].toLocaleLowerCase('pt-BR')}${etapa.slice(1)}`,
      detalhe: `${n === 1 ? '1 questão' : `${n} questões`} · ~${n * MINUTOS_POR_QUESTAO} min${perfil.ouvir ? ' · dá para fazer ouvindo' : ''}`,
      questoes
    }
  }
}

/** acerto geral (a última resposta de cada questão), ou null sem respostas */
export function acertoGeral(respostas: Resposta[]): number | null {
  const ult = [...ultimas(respostas).values()]
  return ult.length ? ult.filter((r) => r.certa).length / ult.length : null
}

export const nivelDoPedidoLivre = (n: NivelLivre): NivelDoPedido =>
  n === 2 ? 'prova' : 'nivelamento'

/** O pedido à IA. Sem trilha (ou com a trilha toda feita): a trilha nova e as
 *  10 primeiras da etapa 1, um nível acima no fim da trilha. Com trilha: 10
 *  questões da etapa. */
export function pedidoLivre(o: {
  id: string
  perfil: PerfilLivre
  /** a etapa; ausente = pedir a trilha */
  etapa?: number
  agora?: Date
}): PedidoParaIa {
  const { perfil } = o
  const temEtapa = o.etapa !== undefined && perfil.trilha[o.etapa] !== undefined
  const fim = !temEtapa && perfil.trilha.length > 0
  const nivel: NivelLivre = fim ? (Math.min(2, perfil.nivel + 1) as NivelLivre) : perfil.nivel
  return {
    id: o.id,
    materia: perfil.assunto,
    banca: null,
    formato: 'multipla',
    nivel: nivelDoPedidoLivre(nivel),
    itens: [
      {
        n: temEtapa ? o.etapa! + 1 : 1,
        texto: temEtapa ? perfil.trilha[o.etapa!] : perfil.assunto,
        quantas: QUESTOES_DA_ETAPA
      }
    ],
    livre: {
      paraQue: perfil.paraQue,
      nivel,
      pedirTrilha: !temEtapa,
      ...(fim ? { depoisDe: perfil.trilha } : {})
    },
    criadoEm: (o.agora ?? new Date()).toISOString()
  }
}

const SABE = [
  'nada ainda: está começando do zero',
  'um pouco: tem o básico',
  'se vira bem e quer avançar'
]

/** O texto que a pessoa cola na IA, para um pedido de objetivo livre */
export function textoDoPedidoLivre(p: PedidoParaIa, habilidades: readonly string[]): string {
  const l = p.livre!
  const item = p.itens[0]
  const total = p.itens.reduce((s, i) => s + i.quantas, 0)
  const materia = p.materia.replace(/"/g, "'")
  const oQue = l.pedirTrilha
    ? `Primeiro, monte uma trilha de 4 a 8 etapas, do mais básico até o objetivo dele, começando no nível que ele está.${
        l.depoisDe?.length
          ? ` Ele já terminou esta trilha, então a nova começa de onde ela parou: ${l.depoisDe.join('; ')}.`
          : ''
      } Cada etapa com um nome curto (até 6 palavras), com letra maiúscula e sem ponto final.

Depois, crie ${total} questões inéditas sobre a etapa 1 da trilha.`
    : `Crie ${total} questões inéditas sobre esta etapa da trilha dele: ${item.texto}.`
  const topico = l.pedirTrilha
    ? 'o nome da etapa 1, exatamente como está na trilha'
    : `"${item.texto.replace(/"/g, "'")}", exatamente assim`

  return `Você é um professor paciente de ${p.materia}.

Quem vai estudar: um adulto que aprende por conta própria, no celular, muitas vezes no ônibus, ouvindo a questão no fone.
O que já sabe: ${SABE[l.nivel]}.${l.paraQue ? `\nPara quê: ${l.paraQue}.` : ''}

${oQue}
Formato: múltipla escolha com 5 alternativas (A a E) e só uma correta.

Jeito das questões: enunciado curto e claro, que dá para entender só ouvindo; alternativas curtas; sem pegadinha. Ensine enquanto pergunta: a resolução explica a regra com um exemplo do dia a dia. Se o assunto for um idioma, o enunciado fica em português e o que se aprende vem no idioma (ex.: "Como se diz 'bom dia' em inglês?").

Cada questão precisa de:
- item: ${item.n};
- topico: ${topico};
- enunciado, alternativas e gabarito;
- resolucao: o porquê do gabarito em 2 a 4 frases simples;
- comentarios: para cada opção (A a E), 1 frase dizendo por que está certa ou errada;
- enganos: para cada opção ERRADA, o engano de quem a marca, em até 12 palavras;
- conceito: 2 a 3 frases com a regra que a questão ensina;
- habilidade: uma destas: ${habilidades.join('; ')}.

Texto simples, sem LaTeX nem Markdown. Tudo o que a questão precisa está no enunciado (nada de "figura abaixo"). Sem dado que muda toda semana (preço, cotação).
Gabaritos espalhados entre A e E, sem padrão; alternativas numéricas em ordem crescente. Não repita questões.

Antes de entregar, confira CADA questão em silêncio e conserte o que falhar: resolva de novo sem olhar o gabarito (deu outra letra? corrija); só uma opção certa; refaça cada conta.

${comoEntregar('as questões nem o gabarito')}
{
  "pedido": "${p.id}",
  "materia": "${materia}",${l.pedirTrilha ? '\n  "trilha": ["...", "...", "..."],' : ''}
  "questoes": [
    {
      "item": ${item.n},
      "topico": "...",
      "enunciado": "...",
      "alternativas": { "A": "...", "B": "...", "C": "...", "D": "...", "E": "..." },
      "gabarito": "B",
      "resolucao": "...",
      "comentarios": { "A": "...", "B": "...", "C": "...", "D": "...", "E": "..." },
      "enganos": { "A": "...", "C": "...", "D": "...", "E": "..." },
      "conceito": "...",
      "habilidade": "${habilidades[0]}"
    }
  ]
}`
}

/** A etapa de cada questão que chegou: a do pedido, ou a 1ª da trilha que
 *  veio junto. É ela que vai no tópico (e é pelo tópico que a trilha anda). */
export function etapaDaChegada(p: PedidoParaIa, trilhaNova: string[] | null): string | null {
  if (!p.livre) return null
  if (p.livre.pedirTrilha) return trilhaNova?.[0] ?? null
  return p.itens[0]?.texto ?? null
}

/** O pedido das que faltaram, depois que a trilha chegou: é da etapa 1, sem
 *  pedir a trilha de novo. */
export function semPedirTrilha(p: PedidoParaIa, trilha: string[]): PedidoParaIa {
  if (!p.livre?.pedirTrilha || !trilha.length) return p
  const { depoisDe: _, ...livre } = p.livre
  return {
    ...p,
    itens: p.itens.map((i) => ({ ...i, n: 1, texto: trilha[0] })),
    livre: { ...livre, pedirTrilha: false }
  }
}
