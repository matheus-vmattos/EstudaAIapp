/** Causa raiz: quando a pessoa erra muito num tópico, olha um nível abaixo
 *  (os pré-requisitos) para achar onde está a falha de verdade. Ex.: errou
 *  juros compostos → potenciação ainda não medida. Sugestão leve: no máximo
 *  uma por vez, e só com erro suficiente para não ser acaso. */

import bases from '../catalogo/bases-matematica.json'
import { semAcento } from './texto'

export interface NoDeBase {
  id: string
  nome: string
  apelidos?: string[]
  /** ids do que precisa estar firme antes */
  base: string[]
}

export interface Desempenho {
  certas: number
  total: number
}

export interface SugestaoDeCausa {
  /** o tópico onde os erros apareceram */
  topico: NoDeBase
  noTopico: Desempenho
  /** o pré-requisito para revisar */
  causa: NoDeBase
  /** null = ainda não medido */
  naCausa: Desempenho | null
  /** a frase curta para a tela */
  frase: string
}

export const MAPA_DE_BASES: NoDeBase[] = bases.nos

// a partir daqui, um tópico conta como problema
const MIN_QUESTOES = 4
const MIN_ERROS = 3
const FRACO = 0.6
const FIRME = 0.8

const limpar = (s: string): string =>
  semAcento(s)
    .replace(/[^\p{L}\p{N}º ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** o nó do mapa para um tópico escrito livre ("Desconto simples: comercial x racional") */
export function noDoTopico(topico: string, mapa: NoDeBase[] = MAPA_DE_BASES): NoDeBase | undefined {
  // o Início pergunta pelo tópico de cada questão do banco: guarda a resposta
  let achados = nosAchados.get(mapa)
  if (!achados) nosAchados.set(mapa, (achados = new Map()))
  if (!achados.has(topico)) {
    if (achados.size >= 5000) achados.clear()
    achados.set(topico, procurarNo(topico, mapa))
  }
  return achados.get(topico)
}

const nosAchados = new WeakMap<NoDeBase[], Map<string, NoDeBase | undefined>>()

function procurarNo(topico: string, mapa: NoDeBase[]): NoDeBase | undefined {
  const t = limpar(topico)
  if (!t) return undefined
  const nomes = (n: NoDeBase): string[] => [n.nome, ...(n.apelidos ?? [])].map(limpar)
  return (
    mapa.find((n) => nomes(n).includes(t)) ??
    mapa.find((n) => nomes(n).some((x) => t.startsWith(x))) ??
    mapa.find((n) => nomes(n).some((x) => x.length >= 4 && t.includes(x)))
  )
}

/** junta o desempenho por nó do mapa (tópicos fora do mapa ficam de fora) */
export function desempenhoPorNo(
  porTopico: Record<string, Desempenho>,
  mapa: NoDeBase[] = MAPA_DE_BASES
): Map<string, Desempenho> {
  const r = new Map<string, Desempenho>()
  for (const [topico, d] of Object.entries(porTopico)) {
    const no = noDoTopico(topico, mapa)
    if (!no) continue
    const a = r.get(no.id) ?? { certas: 0, total: 0 }
    r.set(no.id, { certas: a.certas + d.certas, total: a.total + d.total })
  }
  return r
}

const taxa = (d: Desempenho): number => d.certas / d.total

/** Uma sugestão (ou nenhuma). `dispensadas`: ids de causas que a pessoa já
 *  dispensou ou já revisou; não voltam a aparecer. */
export function sugerirCausaRaiz(
  porTopico: Record<string, Desempenho>,
  opcoes: { mapa?: NoDeBase[]; dispensadas?: string[] } = {}
): SugestaoDeCausa | null {
  const mapa = opcoes.mapa ?? MAPA_DE_BASES
  const fora = new Set(opcoes.dispensadas ?? [])
  const porNo = desempenhoPorNo(porTopico, mapa)
  const no = (id: string): NoDeBase | undefined => mapa.find((n) => n.id === id)

  const problemas = [...porNo.entries()]
    .filter(
      ([, d]) => d.total >= MIN_QUESTOES && d.total - d.certas >= MIN_ERROS && taxa(d) < FRACO
    )
    .sort(([, a], [, b]) => b.total - b.certas - (a.total - a.certas) || taxa(a) - taxa(b))

  for (const [id, d] of problemas) {
    const causa = descer(id, porNo, no, fora, new Set([id]))
    if (!causa) continue
    const topico = no(id)!
    const naCausa = porNo.get(causa.id) ?? null
    const erros = d.total - d.certas
    const medida = naCausa
      ? `acertou ${naCausa.certas} de ${naCausa.total}`
      : 'ainda não foi medida'
    return {
      topico,
      noTopico: d,
      causa,
      naCausa,
      frase: `Você errou ${erros} de ${d.total} em ${topico.nome}. A causa pode estar antes: ${causa.nome} (${medida}).`
    }
  }
  return null
}

/** escolhe, entre as bases do nó, a mais provável: fraca medida > nunca medida >
 *  frágil; base firme não é causa. Se a escolhida é fraca, desce mais um nível,
 *  mas lá embaixo só troca por outra fraca medida (não por um palpite). */
function descer(
  id: string,
  porNo: Map<string, Desempenho>,
  no: (id: string) => NoDeBase | undefined,
  fora: Set<string>,
  visto: Set<string>,
  nivel = 0,
  soFracas = false
): NoDeBase | null {
  const atual = no(id)
  if (!atual || nivel >= 3) return null
  const candidatas = atual.base
    .filter((b) => !visto.has(b))
    .map((b) => ({ no: no(b), d: porNo.get(b) }))
    .filter((c): c is { no: NoDeBase; d: Desempenho | undefined } => !!c.no)
    .map((c) => ({
      ...c,
      // 0 = fraca medida, 1 = nunca medida, 2 = frágil, 3 = firme
      ordem: !c.d || c.d.total < 2 ? 1 : taxa(c.d) < FRACO ? 0 : taxa(c.d) < FIRME ? 2 : 3
    }))
    .filter((c) => (soFracas ? c.ordem === 0 : c.ordem < 3))
    .sort((a, b) => a.ordem - b.ordem || (a.d ? taxa(a.d) : 1) - (b.d ? taxa(b.d) : 1))
  for (const c of candidatas) {
    visto.add(c.no.id)
    if (c.ordem === 0) {
      const maisFundo = descer(c.no.id, porNo, no, fora, visto, nivel + 1, true)
      if (maisFundo) return maisFundo
    }
    if (!fora.has(c.no.id)) return c.no
  }
  return null
}
