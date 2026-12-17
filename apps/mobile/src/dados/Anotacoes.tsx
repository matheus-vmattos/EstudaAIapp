import AsyncStorage from '@react-native-async-storage/async-storage'
import { lerEmLotes } from '@estudaai/core/lotes'
import { CATALOGO } from '@estudaai/core/catalogo'
import {
  carregarConteudoDoClaude,
  comDescendentes,
  planoDeImportacao,
  type NoDeNota
} from '@estudaai/core/notas'
import { File } from 'expo-file-system'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'
import { Platform } from 'react-native'
import { carregarMaterias, type MateriaDoObjetivo } from './materias'
import { useSessao } from './Sessao'
import { buscarTexto } from './conteudo'
import { depoisDaAbertura } from './ocioso'
import { supabase } from './supabase'

/** A aba Anotações: a árvore matéria › assunto › tópico (public.topicos), o
 *  que o Claude publica na caixa (o mapa do edital e as anotações dele,
 *  importados aqui) e os áudios gravados (public.audios + bucket "audios",
 *  em audios/<user_id>/<id>.<ext>). */

export interface AudioDaNota {
  id: string
  topicoId: string
  caminho: string
  duracaoMs: number
  criadoEm: string
}

/** 90000 → "1:30" */
export const tempo = (ms: number): string => {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** até 5 minutos; o banco aceita até 5 min 30 s (folga do relógio) */
export const MAX_GRAVACAO_MS = 5 * 60 * 1000

interface Guardado {
  materias: MateriaDoObjetivo[]
  nos: NoDeNota[]
  audios: AudioDaNota[]
}

interface ValorDasAnotacoes {
  materias: MateriaDoObjetivo[]
  /** null enquanto carrega pela primeira vez */
  nos: NoDeNota[] | null
  audios: AudioDaNota[]
  erro: string | null
  /** baixando o que o Claude publicou */
  importando: boolean
  recarregar: () => void
  /** todas devolvem uma mensagem de erro, ou null se deu certo */
  criar: (materiaId: string, paiId: string | null, nome: string) => Promise<string | null>
  renomear: (id: string, nome: string) => Promise<string | null>
  mover: (id: string, paiId: string | null) => Promise<string | null>
  apagar: (id: string) => Promise<string | null>
  salvarNota: (id: string, texto: string) => Promise<string | null>
  marcarAberta: (id: string) => void
  guardarAudio: (topicoId: string, uri: string, duracaoMs: number) => Promise<string | null>
  apagarAudio: (a: AudioDaNota) => Promise<string | null>
  /** endereço temporário (1 h) para tocar */
  enderecoDoAudio: (a: AudioDaNota) => Promise<string | null>
}

const Contexto = createContext<ValorDasAnotacoes | null>(null)

const SEM_INTERNET = 'Não deu para salvar. Confira a internet e tente de novo.'
const LOTE = 200

interface LinhaDeTopico {
  id: string
  materia_id: string
  pai_id: string | null
  nome: string
  nota: string
  nota_do_claude: string | null
  ordem: number
  aberta_em: string | null
}

interface LinhaDeAudio {
  id: string
  topico_id: string
  caminho: string
  duracao_ms: number
  criado_em: string
}

const paraNo = (l: LinhaDeTopico): NoDeNota => ({
  id: l.id,
  materiaId: l.materia_id,
  paiId: l.pai_id,
  nome: l.nome,
  nota: l.nota,
  notaDoClaude: l.nota_do_claude,
  ordem: l.ordem,
  abertaEm: l.aberta_em
})

const paraLinha = (n: NoDeNota): LinhaDeTopico => ({
  id: n.id,
  materia_id: n.materiaId,
  pai_id: n.paiId,
  nome: n.nome,
  nota: n.nota,
  nota_do_claude: n.notaDoClaude,
  ordem: n.ordem,
  aberta_em: n.abertaEm
})

const paraAudio = (l: LinhaDeAudio): AudioDaNota => ({
  id: l.id,
  topicoId: l.topico_id,
  caminho: l.caminho,
  duracaoMs: l.duracao_ms,
  criadoEm: l.criado_em
})

/** uuid v4 (o id nasce no aparelho: o plano de importação liga pai e filho
 *  antes de ir para o banco) */
export function novoId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto
  if (c?.randomUUID) return c.randomUUID()
  const h = '0123456789abcdef'
  let s = ''
  for (let i = 0; i < 36; i++) {
    if (i === 8 || i === 13 || i === 18 || i === 23) s += '-'
    else if (i === 14) s += '4'
    else if (i === 19) s += h[8 + Math.floor(Math.random() * 4)]
    else s += h[Math.floor(Math.random() * 16)]
  }
  return s
}

/** o arquivo gravado, em bytes, e o tipo que o bucket aceita */
async function lerGravacao(
  uri: string
): Promise<{ bytes: ArrayBuffer; tipo: string; ext: string }> {
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob()
    const tipo = (blob.type.split(';')[0] || 'audio/webm').trim()
    const ext = tipo === 'audio/mp4' ? 'm4a' : tipo === 'audio/ogg' ? 'ogg' : 'webm'
    return { bytes: await blob.arrayBuffer(), tipo, ext }
  }
  return { bytes: await new File(uri).arrayBuffer(), tipo: 'audio/mp4', ext: 'm4a' }
}

/** apaga do Storage os arquivos do usuário (os áudios); usado ao apagar a
 *  conta. Devolve false se algum ficou. */
export async function apagarArquivosDaConta(uid: string): Promise<boolean> {
  const bucket = supabase.storage.from('audios')
  for (let volta = 0; volta < 50; volta++) {
    const { data, error } = await bucket.list(uid, { limit: 1000 })
    if (error) return false
    if (!data?.length) return true
    const { error: e2 } = await bucket.remove(data.map((f) => `${uid}/${f.name}`))
    if (e2) return false
  }
  return false
}

export function AnotacoesProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const { sessao, objetivo } = useSessao()
  const uid = sessao?.user.id
  const objetivoId = objetivo?.id
  const edital = objetivo?.edital
  const fonte = CATALOGO.find((c) => c.id === objetivo?.catalogo_id)?.banco
  const [materias, setMaterias] = useState<MateriaDoObjetivo[]>([])
  const [nos, setNos] = useState<NoDeNota[] | null>(null)
  const [audios, setAudios] = useState<AudioDaNota[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const [importando, setImportando] = useState(false)
  const [vez, setVez] = useState(0)
  // o estado mais novo, para as ações não dependerem de re-render
  const atual = useRef<Guardado>({ materias: [], nos: [], audios: [] })
  const chave = objetivoId ? `notas:${objetivoId}` : null

  const publicar = useCallback(
    (g: Partial<Guardado>) => {
      atual.current = { ...atual.current, ...g }
      if (g.materias) setMaterias(g.materias)
      if (g.nos) setNos(g.nos)
      if (g.audios) setAudios(g.audios)
      if (chave)
        void AsyncStorage.setItem(chave, JSON.stringify(atual.current)).catch(() => undefined)
    },
    [chave]
  )

  useEffect(() => {
    // trocou a conta ou o objetivo: nada do anterior fica à vista
    atual.current = { materias: [], nos: [], audios: [] }
    setMaterias([])
    setNos(null)
    setAudios([])
    setErro(null)
    setImportando(false)
    if (!objetivoId || !chave || !uid) return
    let vale = true
    void (async () => {
      // primeiro a cópia do aparelho
      try {
        const g = await AsyncStorage.getItem(chave)
        if (g && vale) {
          const lido = JSON.parse(g) as Guardado
          atual.current = lido
          setMaterias(lido.materias)
          setNos(lido.nos)
          setAudios(lido.audios)
        }
      } catch {
        // sem cópia: espera a da internet
      }
      await depoisDaAbertura()
      if (!vale) return
      const ms = await carregarMaterias(objetivoId, edital)
      if (!vale) return
      if (!ms) {
        setErro('Não deu para carregar as anotações. Confira a internet.')
        return
      }
      const ids = ms.map((m) => m.id)
      const [ts, as] = await Promise.all([
        ids.length
          ? lerEmLotes((de, ate) =>
              supabase
                .from('topicos')
                .select(
                  'id, materia_id, pai_id, nome, nota, nota_do_claude, ordem, aberta_em, atualizado_em'
                )
                .in('materia_id', ids)
                .order('id')
                .range(de, ate)
                .returns<(LinhaDeTopico & { atualizado_em: string })[]>()
            )
          : Promise.resolve({
              data: [] as (LinhaDeTopico & { atualizado_em: string })[],
              error: null
            }),
        lerEmLotes((de, ate) =>
          supabase
            .from('audios')
            .select('id, topico_id, caminho, duracao_ms, criado_em')
            .not('topico_id', 'is', null)
            .order('criado_em')
            .order('id')
            .range(de, ate)
            .returns<LinhaDeAudio[]>()
        )
      ])
      if (!vale) return
      if (ts.error || !ts.data || as.error || !as.data) {
        setErro('Não deu para carregar as anotações. Confira a internet.')
        return
      }
      const lista = ts.data.map(paraNo)
      const versao = new Map(ts.data.map((l) => [l.id, l.atualizado_em]))
      const minhas = new Set(lista.map((n) => n.id))
      publicar({
        materias: ms,
        nos: lista,
        audios: as.data.map(paraAudio).filter((a) => minhas.has(a.topicoId))
      })

      // o que o Claude publicou: o mapa e as anotações dele
      if (!fonte) return
      setImportando(true)
      try {
        const conteudo = await carregarConteudoDoClaude(fonte, buscarTexto)
        if (!vale) return
        // o id de cada lugar sai do próprio lugar (idDoLugar): dois aparelhos
        // importando juntos geram os mesmos ids, e o banco guarda um só
        const plano = planoDeImportacao(lista, ms, conteudo)
        const criados: NoDeNota[] = []
        const mudados = new Map<string, NoDeNota>()
        for (let i = 0; i < plano.criar.length; i += LOTE) {
          const lote = plano.criar.slice(i, i + LOTE)
          const { data, error } = await supabase
            .from('topicos')
            .upsert(lote.map(paraLinha), { onConflict: 'id', ignoreDuplicates: true })
            .select('id')
            .returns<{ id: string }[]>()
          if (error || !vale) break
          const entraram = new Set((data ?? []).map((l) => l.id))
          criados.push(...lote.filter((n) => entraram.has(n.id)))
        }
        for (const a of plano.atualizar) {
          const lida = versao.get(a.id)
          if (!vale) break
          if (!lida) continue
          // só se ninguém mexeu desde a leitura (você pode ter editado em
          // outro aparelho): senão fica para a próxima vez
          const { data, error } = await supabase
            .from('topicos')
            .update({ nota: a.nota, nota_do_claude: a.notaDoClaude })
            .eq('id', a.id)
            .eq('atualizado_em', lida)
            .select('id, materia_id, pai_id, nome, nota, nota_do_claude, ordem, aberta_em')
            .returns<LinhaDeTopico[]>()
          if (error || !data?.[0]) continue
          mudados.set(a.id, paraNo(data[0]))
        }
        // junta no estado de agora: o que você fez durante a importação fica
        if (vale && (criados.length || mudados.size)) {
          const agora = atual.current.nos
          const ids = new Set(agora.map((n) => n.id))
          const novos = criados.filter((n) => !ids.has(n.id))
          const existem = new Set([...ids, ...novos.map((n) => n.id)])
          publicar({
            nos: [
              ...agora.map((n) => mudados.get(n.id) ?? n),
              ...novos.filter((n) => !n.paiId || existem.has(n.paiId))
            ]
          })
        }
      } catch {
        // sem a caixa agora: fica o que já tem
      } finally {
        if (vale) setImportando(false)
      }
    })()
    return () => {
      vale = false
    }
  }, [objetivoId, uid, chave, edital, fonte, vez, publicar])

  const criar = useCallback(
    async (materiaId: string, paiId: string | null, nome: string): Promise<string | null> => {
      const limpo = nome.trim().slice(0, 300)
      if (!limpo) return 'Dê um nome.'
      const irmaos = atual.current.nos.filter((n) => n.materiaId === materiaId && n.paiId === paiId)
      const no: NoDeNota = {
        id: novoId(),
        materiaId,
        paiId,
        nome: limpo,
        nota: '',
        notaDoClaude: null,
        ordem: irmaos.length ? Math.max(...irmaos.map((n) => n.ordem)) + 1 : 0,
        abertaEm: null
      }
      const { error } = await supabase.from('topicos').insert(paraLinha(no))
      if (error) return SEM_INTERNET
      publicar({ nos: [...atual.current.nos, no] })
      return null
    },
    [publicar]
  )

  const mudar = useCallback(
    async (id: string, campos: Partial<LinhaDeTopico>): Promise<string | null> => {
      const { data, error } = await supabase
        .from('topicos')
        .update(campos)
        .eq('id', id)
        .select('id, materia_id, pai_id, nome, nota, nota_do_claude, ordem, aberta_em')
        .returns<LinhaDeTopico[]>()
      if (error || !data?.[0]) return SEM_INTERNET
      const novo = paraNo(data[0])
      publicar({ nos: atual.current.nos.map((n) => (n.id === id ? novo : n)) })
      return null
    },
    [publicar]
  )

  const renomear = useCallback(
    (id: string, nome: string): Promise<string | null> => {
      const limpo = nome.trim().slice(0, 300)
      return limpo ? mudar(id, { nome: limpo }) : Promise.resolve('Dê um nome.')
    },
    [mudar]
  )

  const mover = useCallback(
    (id: string, paiId: string | null): Promise<string | null> => {
      const todos = atual.current.nos
      if (paiId && comDescendentes(todos, id).has(paiId))
        return Promise.resolve('Não dá para mover para dentro dele mesmo.')
      const no = todos.find((n) => n.id === id)
      const irmaos = todos.filter(
        (n) => n.materiaId === no?.materiaId && n.paiId === paiId && n.id !== id
      )
      const ordem = irmaos.length ? Math.max(...irmaos.map((n) => n.ordem)) + 1 : 0
      return mudar(id, { pai_id: paiId, ordem })
    },
    [mudar]
  )

  const apagar = useCallback(
    async (id: string): Promise<string | null> => {
      const dentro = comDescendentes(atual.current.nos, id)
      const deles = atual.current.audios.filter((a) => dentro.has(a.topicoId))
      // os arquivos primeiro: a linha sem arquivo não serve; o arquivo sem linha ficaria perdido
      if (deles.length) {
        const { error } = await supabase.storage.from('audios').remove(deles.map((a) => a.caminho))
        if (error) return 'Não deu para apagar. Confira a internet e tente de novo.'
      }
      const { error } = await supabase.from('topicos').delete().eq('id', id)
      if (error) return 'Não deu para apagar. Confira a internet e tente de novo.'
      publicar({
        nos: atual.current.nos.filter((n) => !dentro.has(n.id)),
        audios: atual.current.audios.filter((a) => !dentro.has(a.topicoId))
      })
      return null
    },
    [publicar]
  )

  const salvarNota = useCallback(
    (id: string, texto: string): Promise<string | null> => mudar(id, { nota: texto }),
    [mudar]
  )

  const marcarAberta = useCallback(
    (id: string) => {
      const no = atual.current.nos.find((n) => n.id === id)
      if (!no || no.abertaEm) return
      const agora = new Date().toISOString()
      publicar({ nos: atual.current.nos.map((n) => (n.id === id ? { ...n, abertaEm: agora } : n)) })
      void supabase.from('topicos').update({ aberta_em: agora }).eq('id', id).then()
    },
    [publicar]
  )

  const guardarAudio = useCallback(
    async (topicoId: string, uri: string, duracaoMs: number): Promise<string | null> => {
      if (!uid) return SEM_INTERNET
      let arquivo: Awaited<ReturnType<typeof lerGravacao>>
      try {
        arquivo = await lerGravacao(uri)
      } catch {
        return 'Não deu para ler a gravação. Tente gravar de novo.'
      }
      const id = novoId()
      const caminho = `${uid}/${id}.${arquivo.ext}`
      const bucket = supabase.storage.from('audios')
      const envio = await bucket.upload(caminho, arquivo.bytes, { contentType: arquivo.tipo })
      if (envio.error) return SEM_INTERNET
      const duracao = Math.max(0, Math.min(MAX_GRAVACAO_MS, Math.round(duracaoMs)))
      const { data, error } = await supabase
        .from('audios')
        .insert({ id, topico_id: topicoId, caminho, duracao_ms: duracao })
        .select('id, topico_id, caminho, duracao_ms, criado_em')
        .single<LinhaDeAudio>()
      if (error || !data) {
        void bucket.remove([caminho])
        return SEM_INTERNET
      }
      publicar({ audios: [...atual.current.audios, paraAudio(data)] })
      return null
    },
    [uid, publicar]
  )

  const apagarAudio = useCallback(
    async (a: AudioDaNota): Promise<string | null> => {
      const { error } = await supabase.storage.from('audios').remove([a.caminho])
      if (error) return 'Não deu para apagar. Confira a internet e tente de novo.'
      const { error: e2 } = await supabase.from('audios').delete().eq('id', a.id)
      if (e2) return 'Não deu para apagar. Confira a internet e tente de novo.'
      publicar({ audios: atual.current.audios.filter((x) => x.id !== a.id) })
      return null
    },
    [publicar]
  )

  const enderecoDoAudio = useCallback(async (a: AudioDaNota): Promise<string | null> => {
    const { data, error } = await supabase.storage.from('audios').createSignedUrl(a.caminho, 3600)
    return error || !data ? null : data.signedUrl
  }, [])

  const valor = useMemo<ValorDasAnotacoes>(
    () => ({
      materias,
      nos,
      audios,
      erro,
      importando,
      recarregar: () => setVez((v) => v + 1),
      criar,
      renomear,
      mover,
      apagar,
      salvarNota,
      marcarAberta,
      guardarAudio,
      apagarAudio,
      enderecoDoAudio
    }),
    [
      materias,
      nos,
      audios,
      erro,
      importando,
      criar,
      renomear,
      mover,
      apagar,
      salvarNota,
      marcarAberta,
      guardarAudio,
      apagarAudio,
      enderecoDoAudio
    ]
  )
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useAnotacoes(): ValorDasAnotacoes {
  const v = useContext(Contexto)
  if (!v) throw new Error('useAnotacoes fora do AnotacoesProvider')
  return v
}
