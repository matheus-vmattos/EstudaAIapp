import { lerEmLotes } from '@estudaai/core/lotes'
import {
  tipoDoLink,
  type LinkGuardado,
  type MateriaDoLink,
  type TipoDoLink
} from '@estudaai/core/links'
import { useCallback, useEffect, useState } from 'react'
import { carregarMaterias } from './materias'
import { useSessao } from './Sessao'
import { supabase } from './supabase'

/** Os links do aluno (public.links) e as matérias do objetivo (public.materias). */

interface LinhaDeLink {
  id: string
  url: string
  titulo: string
  tipo: TipoDoLink
  materia_id: string | null
  criado_em: string
}

export interface NovoLink {
  url: string
  titulo: string
  materiaId: string | null
}

interface ValorDosLinks {
  /** null enquanto carrega */
  links: LinkGuardado[] | null
  materias: MateriaDoLink[]
  erro: string | null
  recarregar: () => void
  /** devolve uma mensagem de erro, ou null se deu certo */
  guardar: (l: NovoLink, id?: string) => Promise<string | null>
  apagar: (id: string) => Promise<string | null>
}

const paraLink = (l: LinhaDeLink): LinkGuardado => ({
  id: l.id,
  url: l.url,
  titulo: l.titulo,
  tipo: l.tipo,
  materiaId: l.materia_id,
  criadoEm: l.criado_em
})

const SEM_INTERNET = 'Não deu para salvar. Confira a internet e tente de novo.'

export function useLinks(): ValorDosLinks {
  const { objetivo } = useSessao()
  const objetivoId = objetivo?.id
  const [links, setLinks] = useState<LinkGuardado[] | null>(null)
  const [materias, setMaterias] = useState<MateriaDoLink[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const [vez, setVez] = useState(0)

  useEffect(() => {
    if (!objetivoId) return
    let vale = true
    setErro(null)
    void (async () => {
      const ms = await carregarMaterias(objetivoId, objetivo?.edital)
      if (!vale) return
      if (!ms) {
        setErro('Não deu para carregar os links. Confira a internet.')
        return
      }
      const ids = ms.map((m) => m.id)
      const { data: ls, error: e2 } = await lerEmLotes((de, ate) =>
        supabase
          .from('links')
          .select('id, url, titulo, tipo, materia_id, criado_em')
          .or(
            ids.length
              ? `materia_id.is.null,materia_id.in.(${ids.join(',')})`
              : 'materia_id.is.null'
          )
          .order('criado_em', { ascending: false })
          .order('id')
          .range(de, ate)
          .returns<LinhaDeLink[]>()
      )
      if (!vale) return
      if (e2 || !ls) {
        setErro('Não deu para carregar os links. Confira a internet.')
        return
      }
      setMaterias(ms.map((m) => ({ id: m.id, nome: m.nome, peso: m.peso })))
      setLinks(ls.map(paraLink))
    })()
    return () => {
      vale = false
    }
  }, [objetivoId, objetivo?.edital, vez])

  const guardar = useCallback(async (l: NovoLink, id?: string): Promise<string | null> => {
    const linha = { url: l.url, titulo: l.titulo, tipo: tipoDoLink(l.url), materia_id: l.materiaId }
    const r = id
      ? await supabase.from('links').update(linha).eq('id', id).select().single<LinhaDeLink>()
      : await supabase.from('links').insert(linha).select().single<LinhaDeLink>()
    if (r.error || !r.data) return SEM_INTERNET
    const novo = paraLink(r.data)
    setLinks((ls) => (id ? (ls ?? []).map((x) => (x.id === id ? novo : x)) : [novo, ...(ls ?? [])]))
    return null
  }, [])

  const apagar = useCallback(async (id: string): Promise<string | null> => {
    const { error } = await supabase.from('links').delete().eq('id', id)
    if (error) return 'Não deu para apagar. Confira a internet e tente de novo.'
    setLinks((ls) => (ls ?? []).filter((x) => x.id !== id))
    return null
  }, [])

  return { links, materias, erro, recarregar: () => setVez((v) => v + 1), guardar, apagar }
}
