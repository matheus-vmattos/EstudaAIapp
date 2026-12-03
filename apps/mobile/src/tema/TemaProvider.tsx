import AsyncStorage from '@react-native-async-storage/async-storage'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useColorScheme } from 'react-native'
import { TEMAS, type NomeDoTema, type Tokens } from './tokens'

/** 'sistema' segue o claro/escuro do aparelho */
export type Preferencia = NomeDoTema | 'sistema'

interface Contexto {
  t: Tokens
  preferencia: Preferencia
  mudarPreferencia: (p: Preferencia) => void
}

const CHAVE = 'estudaai:tema'
const TemaContexto = createContext<Contexto | null>(null)

export function TemaProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const sistema = useColorScheme()
  const [preferencia, setPreferencia] = useState<Preferencia>('sistema')

  useEffect(() => {
    AsyncStorage.getItem(CHAVE)
      .then((v) => {
        if (v === 'escuro' || v === 'claro' || v === 'sistema') setPreferencia(v)
      })
      .catch(() => undefined)
  }, [])

  const valor = useMemo<Contexto>(() => {
    const nome: NomeDoTema =
      preferencia === 'sistema' ? (sistema === 'light' ? 'claro' : 'escuro') : preferencia
    return {
      t: TEMAS[nome],
      preferencia,
      mudarPreferencia: (p) => {
        setPreferencia(p)
        AsyncStorage.setItem(CHAVE, p).catch(() => undefined)
      }
    }
  }, [preferencia, sistema])

  return <TemaContexto.Provider value={valor}>{children}</TemaContexto.Provider>
}

export function useTema(): Contexto {
  const c = useContext(TemaContexto)
  if (!c) throw new Error('useTema fora do TemaProvider')
  return c
}
