import { CAIXA_DO_BANESTES } from './banco'
import { lerPacoteDeEdital, type PacoteDeEdital } from './edital'
import banestesTb from '../catalogo/banestes-tb.json'
import enem from '../catalogo/enem.json'

/** Tipos de objetivo do cadastro (mesmos do enum `tipo_objetivo` do banco) */
export type TipoDeObjetivo =
  | 'enem'
  | 'concurso'
  | 'vestibular'
  | 'oab'
  | 'faculdade'
  | 'livre'
  | 'escola'

export interface ItemDoCatalogo {
  id: string
  tipo: TipoDeObjetivo
  /** como aparece na busca */
  titulo: string
  edital: PacoteDeEdital
  /** onde cada fato foi conferido */
  fontes: string[]
  /** endereço da caixa com as questões prontas (sem: ainda não há questões) */
  banco?: string
  /** outros nomes que a pessoa pode digitar na busca */
  apelidos?: string[]
}

function pacote(json: unknown): PacoteDeEdital {
  const r = lerPacoteDeEdital(JSON.stringify(json))
  if (!r.ok) throw new Error(`catálogo com edital inválido: ${r.erro}`)
  return r.pacote
}

/** Provas que o app já conhece. Começa pequeno e cresce; o que não está aqui
 *  entra pelo "colar o edital". Os arquivos ficam em `catalogo/`, no mesmo
 *  formato de edital do app de PC. */
export const CATALOGO: ItemDoCatalogo[] = [
  {
    id: 'enem',
    tipo: 'enem',
    titulo: 'ENEM',
    apelidos: ['Exame Nacional do Ensino Médio'],
    edital: pacote(enem),
    fontes: [
      'https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem (4 áreas, 180 questões objetivas e redação)'
    ]
  },
  {
    id: 'banestes-tb-2026',
    tipo: 'concurso',
    titulo: 'Banestes · Técnico Bancário',
    apelidos: ['Banco do Estado do Espírito Santo', 'TB'],
    edital: pacote(banestesTb),
    banco: CAIXA_DO_BANESTES,
    fontes: [
      'https://banestes.com.br/publicacoes_legais/editais_concurso/2026/concurso2026-banestes-edital-abertura-retificado-01_2026.pdf (capítulos 9, 11 e 12; Anexo IV)'
    ]
  }
]

/** palavras que não ajudam a achar ("banco do estado") */
const LIGACOES = new Set(['de', 'da', 'do', 'das', 'dos', 'e'])

/** busca sem acento nem caixa, por pedaços, também nos apelidos: "banestes
 *  tec" e "banco do estado" acham o Técnico Bancário */
export function buscarNoCatalogo(texto: string, tipo?: TipoDeObjetivo): ItemDoCatalogo[] {
  const limpar = (s: string): string =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
  const partes = limpar(texto)
    .split(/\s+/)
    .filter((p) => p && !LIGACOES.has(p))
  return CATALOGO.filter((i) => !tipo || i.tipo === tipo).filter((i) => {
    const alvo = limpar([i.titulo, i.edital.banca, ...(i.apelidos ?? [])].join(' '))
    return partes.every((p) => alvo.includes(p))
  })
}
