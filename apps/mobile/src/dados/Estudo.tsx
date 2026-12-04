import AsyncStorage from '@react-native-async-storage/async-storage'
import { carregarBanco, type QuestaoDoBanco } from '@estudaai/core/banco'
import { CATALOGO } from '@estudaai/core/catalogo'
import { diaLocal, type Passo, type Resposta } from '@estudaai/core/proximoPasso'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { useSessao } from './Sessao'
import { supabase } from './supabase'

/** O estudo do objetivo ativo: o banco de questões (do catálogo), as
 *  respostas, os dias estudados e a sessão aberta agora. */

export interface SessaoDeEstudo {
  titulo: string
  questoes: QuestaoDoBanco[]
  /** abre já lendo em voz alta */
  ouvir: boolean
}

interface ValorDoEstudo {
  /** null enquanto carrega; [] se o objetivo não tem banco */
  banco: QuestaoDoBanco[] | null
  temBanco: boolean
  erroDoBanco: string | null
  respostas: Resposta[] | null
  dias: string[]
  dispensadas: string[]
  recarregar: () => void
  responder: (q: QuestaoDoBanco, marcada: string, segundos: number) => Promise<void>
  dispensar: (causaId: string) => Promise<void>
  /** conta hoje na sequência (estudou cartões, por exemplo) */
  marcarDia: () => Promise<void>
  sessao: SessaoDeEstudo | null
  abrir: (passo: Passo, ouvir: boolean) => void
}

const Contexto = createContext<ValorDoEstudo | null>(null)

interface LinhaDeResposta {
  questao_id: string
  materia: string
  topico: string | null
  certa: boolean
  respondida_em: string
}

const paraResposta = (l: LinhaDeResposta): Resposta => ({
  questaoId: l.questao_id,
  materia: l.materia,
  topico: l.topico,
  certa: l.certa,
  quando: l.respondida_em
})

export function EstudoProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const { objetivo } = useSessao()
  const fonte = CATALOGO.find((c) => c.id === objetivo?.catalogo_id)?.banco
  const [banco, setBanco] = useState<QuestaoDoBanco[] | null>(null)
  const [erroDoBanco, setErroDoBanco] = useState<string | null>(null)
  const [respostas, setRespostas] = useState<Resposta[] | null>(null)
  const [dias, setDias] = useState<string[]>([])
  const [dispensadas, setDispensadas] = useState<string[]>([])
  const [sessao, setSessao] = useState<SessaoDeEstudo | null>(null)
  const [vez, setVez] = useState(0)
  const objetivoId = objetivo?.id

  // o banco: primeiro o guardado no aparelho (abre na hora), depois o novo
  useEffect(() => {
    let vale = true
    setErroDoBanco(null)
    if (!fonte) {
      setBanco([])
      return
    }
    const chave = `banco:${fonte}`
    void (async () => {
      try {
        const guardado = await AsyncStorage.getItem(chave)
        if (guardado && vale) setBanco(JSON.parse(guardado) as QuestaoDoBanco[])
      } catch {
        // sem cópia no aparelho: espera a da internet
      }
      try {
        const novo = await carregarBanco(fonte)
        if (!vale) return
        setBanco(novo)
        void AsyncStorage.setItem(chave, JSON.stringify(novo)).catch(() => undefined)
      } catch {
        if (vale) setErroDoBanco('Não deu para baixar as questões. Confira a internet.')
      }
    })()
    return () => {
      vale = false
    }
  }, [fonte, vez])

  useEffect(() => {
    if (!objetivoId) return
    let vale = true
    setRespostas(null)
    void (async () => {
      const [r, d, o] = await Promise.all([
        supabase
          .from('respostas')
          .select('questao_id, materia, topico, certa, respondida_em')
          .eq('objetivo_id', objetivoId)
          .order('respondida_em', { ascending: true })
          .limit(10000)
          .returns<LinhaDeResposta[]>(),
        supabase.from('dias_de_estudo').select('dia').order('dia', { ascending: false }).limit(400),
        supabase.from('objetivos').select('causas_dispensadas').eq('id', objetivoId).maybeSingle()
      ])
      if (!vale) return
      setRespostas((r.data ?? []).map(paraResposta))
      setDias((d.data ?? []).map((x: { dia: string }) => x.dia))
      setDispensadas((o.data?.causas_dispensadas as string[] | undefined) ?? [])
    })()
    return () => {
      vale = false
    }
  }, [objetivoId, vez])

  const marcarDia = useCallback(async () => {
    const hoje = diaLocal(new Date())
    setDias((ds) => (ds.includes(hoje) ? ds : [hoje, ...ds]))
    await supabase
      .from('dias_de_estudo')
      .upsert({ dia: hoje }, { onConflict: 'user_id,dia', ignoreDuplicates: true })
  }, [])

  const responder = useCallback(
    async (q: QuestaoDoBanco, marcada: string, segundos: number) => {
      if (!objetivoId) return
      const agora = new Date()
      const certa = marcada === q.gabarito
      // na tela, já; no banco, em seguida
      setRespostas((rs) => [
        ...(rs ?? []),
        {
          questaoId: q.id,
          materia: q.materia,
          topico: q.topico ?? null,
          certa,
          quando: agora.toISOString()
        }
      ])
      await Promise.all([
        supabase.from('respostas').insert({
          objetivo_id: objetivoId,
          questao_id: q.id,
          materia: q.materia,
          topico: q.topico ?? null,
          marcada,
          certa,
          segundos: Math.max(0, Math.min(86400, Math.round(segundos)))
        }),
        marcarDia()
      ])
    },
    [objetivoId, marcarDia]
  )

  const dispensar = useCallback(
    async (causaId: string) => {
      if (!objetivoId) return
      const novas = [...new Set([...dispensadas, causaId])]
      setDispensadas(novas)
      await supabase.from('objetivos').update({ causas_dispensadas: novas }).eq('id', objetivoId)
    },
    [objetivoId, dispensadas]
  )

  const abrir = useCallback(
    (passo: Passo, ouvir: boolean) => {
      const porId = new Map((banco ?? []).map((q) => [q.id, q]))
      const questoes = passo.questoes.flatMap((id) => porId.get(id) ?? [])
      setSessao({ titulo: passo.titulo, questoes, ouvir })
    },
    [banco]
  )

  const valor: ValorDoEstudo = {
    banco,
    temBanco: !!fonte,
    erroDoBanco,
    respostas,
    dias,
    dispensadas,
    recarregar: () => setVez((v) => v + 1),
    responder,
    dispensar,
    marcarDia,
    sessao,
    abrir
  }
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useEstudo(): ValorDoEstudo {
  const v = useContext(Contexto)
  if (!v) throw new Error('useEstudo fora do EstudoProvider')
  return v
}
