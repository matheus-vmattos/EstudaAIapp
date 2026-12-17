import { BlurView } from 'expo-blur'
import { ehCrianca, pareceExercicios } from '@estudaai/core/exercicios'
import { pareceChegada } from '@estudaai/core/gerarComIa'
import { linkDoCompartilhado } from '@estudaai/core/links'
import { juntarNaAtividade, lerAtividadeDaIa, QUESTOES_DO_ALUNO } from '@estudaai/core/turmas'
import { Tabs, useRouter, type Href } from 'expo-router'
import { useShareIntentContext } from 'expo-share-intent'
import { useCallback, useEffect, useState } from 'react'
import { Platform, StyleSheet } from 'react-native'
import { FolhaDaChegada, type Chegada, type Destino } from '../../componentes/FolhaDaChegada'
import { Icone, type NomeDoIcone } from '../../componentes/Icone'
import { useEsperando } from '../../componentes/Turmas'
import { lerEApagar } from '../../dados/arquivoCompartilhado'
import { useExercicios } from '../../dados/Exercicios'
import { useGerar } from '../../dados/Gerar'
import {
  guardarRascunho,
  marcarChegada,
  rascunhoAbertoAgora
} from '../../dados/rascunhoDaAtividade'
import { useSessao } from '../../dados/Sessao'
import { useTema } from '../../tema/TemaProvider'
import { FONTES } from '../../tema/tokens'

const ABAS: { nome: string; titulo: string; icone: NomeDoIcone }[] = [
  { nome: 'index', titulo: 'Início', icone: 'inicio' },
  { nome: 'notas', titulo: 'Notas', icone: 'notas' },
  { nome: 'questoes', titulo: 'Questões', icone: 'questoes' },
  { nome: 'cartoes', titulo: 'Cartões', icone: 'cartoes' },
  { nome: 'turmas', titulo: 'Turmas', icone: 'pessoas' },
  { nome: 'links', titulo: 'Links', icone: 'links' }
]

/** chegou algo compartilhado de outro app: a resposta da IA com as questões
 *  vai para Questões (a folha "Chegaram") ou, se há uma atividade de turma
 *  sendo montada, a pessoa escolhe para onde; um link abre Links já com ele.
 *  Fica nas abas, então só age depois do login (o compartilhado espera). */
function useCompartilhado(): {
  chegada: Chegada | null
  escolher: (d: Destino) => void
  fechar: () => void
} {
  const router = useRouter()
  const { receber, avisar } = useGerar()
  const exercicios = useExercicios()
  const { objetivo } = useSessao()
  const crianca = !!objetivo && ehCrianca(objetivo.edital)
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntentContext()
  const [chegada, setChegada] = useState<Chegada | null>(null)
  // as questões da IA: com uma atividade aberta, pergunta para onde vão
  const daIa = useCallback(
    async (texto: string, arquivoApagado?: boolean): Promise<void> => {
      const rascunho = await rascunhoAbertoAgora()
      const lida = rascunho ? lerAtividadeDaIa(texto) : null
      if (rascunho && lida?.ok) {
        setChegada({
          texto,
          arquivoApagado,
          quantas: lida.questoes.length,
          tema: lida.tema,
          rascunho
        })
        return
      }
      router.navigate('/questoes')
      void receber(texto, arquivoApagado ? { arquivoApagado } : undefined)
    },
    [router, receber]
  )
  useEffect(() => {
    if (!hasShareIntent) return
    // o arquivo que a IA criou: lê, apaga a cópia e segue como texto
    if (!shareIntent.text && shareIntent.files?.length) {
      const arquivos = shareIntent.files
      resetShareIntent()
      void lerEApagar(arquivos).then((lido) => {
        if (!lido) return
        if ('erro' in lido) {
          router.navigate('/questoes')
          avisar(lido.erro)
          return
        }
        if (exercicios.ativo && pareceExercicios(lido.texto)) {
          const r = exercicios.receber(lido.texto)
          router.navigate(
            (r.ok
              ? '/exercicios/conferir'
              : { pathname: '/questoes', params: { erro: r.erro } }) as Href
          )
          return
        }
        void daIa(lido.texto, lido.apagado)
      })
      return
    }
    const texto = shareIntent.text ?? ''
    // os exercícios do professor que a IA passou a limpo: vão para Conferir
    if (exercicios.ativo && pareceExercicios(texto)) {
      resetShareIntent()
      const r = exercicios.receber(texto)
      router.navigate(
        (r.ok
          ? '/exercicios/conferir'
          : { pathname: '/questoes', params: { erro: r.erro } }) as Href
      )
      return
    }
    // conta de criança: sem links (nem os que chegam de outro app)
    if (exercicios.ativo && crianca) {
      resetShareIntent()
      return
    }
    if (pareceChegada(texto)) {
      resetShareIntent()
      void daIa(texto)
      return
    }
    const achado = linkDoCompartilhado(
      shareIntent.webUrl ?? null,
      shareIntent.text ?? null,
      shareIntent.meta?.title ?? null
    )
    resetShareIntent()
    if (achado)
      router.navigate({
        pathname: '/links',
        params: { novo: achado.url, nome: achado.nome }
      } as unknown as Href)
  }, [hasShareIntent, shareIntent, resetShareIntent, router, daIa, avisar, exercicios, crianca])

  const escolher = (d: Destino): void => {
    const c = chegada
    setChegada(null)
    if (!c) return
    if (d === 'minhas') {
      router.navigate('/questoes')
      void receber(c.texto, c.arquivoApagado ? { arquivoApagado: true } : undefined)
      return
    }
    const lida = lerAtividadeDaIa(c.texto)
    if (!lida.ok) return
    const r = juntarNaAtividade(
      c.rascunho.questoes,
      lida.questoes,
      c.rascunho.paraATurma ? QUESTOES_DO_ALUNO : 60
    )
    void (async () => {
      await guardarRascunho({
        ...c.rascunho,
        nome: c.rascunho.nome.trim() ? c.rascunho.nome : lida.tema,
        questoes: r.questoes,
        em: Date.now(),
        daIa: true
      })
      await marcarChegada(c.rascunho.turmaId, r.entraram)
      router.navigate({
        pathname: '/turmas/atividade',
        params: { turma: c.rascunho.turmaId }
      } as unknown as Href)
    })()
  }
  return { chegada, escolher, fechar: () => setChegada(null) }
}

export default function LayoutDasAbas(): React.JSX.Element {
  const { t } = useTema()
  const { objetivo } = useSessao()
  // conta de criança: sem links para fora
  const semLinks = !!objetivo && ehCrianca(objetivo.edital)
  const compartilhado = useCompartilhado()
  // o que espera a pessoa nas turmas: o número na aba
  const { total: esperando } = useEsperando()
  return (
    <>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: t.destaque,
          tabBarInactiveTintColor: t.fraco,
          // 6 abas: o rótulo cabe inteiro num celular de 360 de largura
          tabBarLabelStyle: { fontFamily: FONTES.titulo, fontSize: 11, letterSpacing: 0.4 },
          tabBarBadgeStyle: {
            backgroundColor: t.ambar,
            color: t.fundo,
            fontFamily: FONTES.titulo,
            fontSize: 11
          },
          tabBarStyle: {
            position: 'absolute',
            backgroundColor: t.barra,
            borderTopColor: t.borda,
            // na web não há área segura embaixo: dá altura para o rótulo não cortar
            ...(Platform.OS === 'web' ? { height: 64, paddingTop: 6, paddingBottom: 8 } : {})
          },
          tabBarBackground: () => (
            <BlurView
              intensity={30}
              tint={t.nome === 'escuro' ? 'dark' : 'light'}
              style={StyleSheet.absoluteFill}
            />
          ),
          sceneStyle: { backgroundColor: t.fundo }
        }}
      >
        {ABAS.map((a) => (
          <Tabs.Screen
            key={a.nome}
            name={a.nome}
            options={{
              ...(a.nome === 'links' && semLinks ? { href: null } : {}),
              title: a.titulo.toUpperCase(),
              ...(a.nome === 'turmas' && esperando
                ? { tabBarBadge: esperando > 9 ? '9+' : esperando }
                : {}),
              tabBarAccessibilityLabel:
                a.nome === 'turmas' && esperando
                  ? `${a.titulo}, ${esperando} ${esperando === 1 ? 'coisa espera' : 'coisas esperam'} você`
                  : a.titulo,
              tabBarIcon: ({ color }) => <Icone nome={a.icone} cor={color} />
            }}
          />
        ))}
      </Tabs>
      <FolhaDaChegada
        chegada={compartilhado.chegada}
        escolher={compartilhado.escolher}
        fechar={compartilhado.fechar}
      />
    </>
  )
}
