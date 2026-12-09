import type { TipoDeObjetivo } from '@estudaai/core/catalogo'
import type { PacoteDeEdital } from '@estudaai/core/edital'
import type { NivelLivre } from '@estudaai/core/livre'
import { createContext, useContext, useState, type ReactNode } from 'react'

/** O que a pessoa vai escolhendo no cadastro, até tocar em COMEÇAR */
export interface Rascunho {
  tipo: TipoDeObjetivo | null
  /** item do catálogo escolhido; null = digitado à mão */
  catalogoId: string | null
  titulo: string
  banca: string
  /** como foi digitada: DD/MM/AAAA ou vazio */
  dataProva: string
  /** como foi digitada: "6,00" ou vazio */
  notaMinima: string
  edital: PacoteDeEdital | null
  minutosPorDia: number
  /** segunda a domingo */
  dias: boolean[]
  /** "19:00" ou null */
  lembrete: string | null
  /** por conta própria (o assunto vai em `titulo`): para quê, o que já sabe
   *  e se estuda andando, de fone */
  paraQue: string
  nivel: NivelLivre
  ouvir: boolean
  /** exercícios do professor: é para uma criança (a conta é do adulto)? o
   *  nome e o ano dela e se o adulto autorizou */
  crianca: boolean
  nomeDaCrianca: string
  ano: string
  autorizo: boolean
}

export const RASCUNHO_NOVO: Rascunho = {
  tipo: null,
  catalogoId: null,
  titulo: '',
  banca: '',
  dataProva: '',
  notaMinima: '',
  edital: null,
  minutosPorDia: 60,
  dias: [true, true, true, true, true, true, false],
  lembrete: '19:00',
  paraQue: '',
  nivel: 0,
  ouvir: false,
  crianca: false,
  nomeDaCrianca: '',
  ano: '',
  autorizo: false
}

const Contexto = createContext<{
  r: Rascunho
  mudar: (parte: Partial<Rascunho>) => void
} | null>(null)

export function RascunhoProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [r, setR] = useState(RASCUNHO_NOVO)
  const mudar = (parte: Partial<Rascunho>): void => setR((atual) => ({ ...atual, ...parte }))
  return <Contexto.Provider value={{ r, mudar }}>{children}</Contexto.Provider>
}

export function useRascunho(): { r: Rascunho; mudar: (parte: Partial<Rascunho>) => void } {
  const v = useContext(Contexto)
  if (!v) throw new Error('useRascunho fora do RascunhoProvider')
  return v
}
