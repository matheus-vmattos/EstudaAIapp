import AsyncStorage from '@react-native-async-storage/async-storage'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native'
import { Botao, Painel } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto, Titulo } from '../../componentes/Texto'
import { Secundario, Topo } from '../../componentes/Turmas'
import {
  abrirAtividade,
  entregarAtividade,
  useTurmas,
  type AtividadeAberta
} from '../../dados/Turmas'
import { useTema } from '../../tema/TemaProvider'
import { FONTES, RAIO } from '../../tema/tokens'

/** Fazer a atividade da turma: uma questão por vez (tocar a alternativa já
 *  passa para a próxima), entrega no fim e a correção (com o comentário do
 *  professor ou da IA dele) logo depois. As letras marcadas ficam no
 *  aparelho até entregar. */
export default function Fazer(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()
  const { recarregar } = useTurmas()
  const [a, setA] = useState<AtividadeAberta | null>(null)
  const [falhou, setFalhou] = useState(false)
  const [letras, setLetras] = useState<(string | null)[]>([])
  const [i, setI] = useState(0)
  const [entregando, setEntregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [conferir, setConferir] = useState(false)
  // veio da revisão para trocar uma resposta: marcou, volta para a revisão
  const [daRevisao, setDaRevisao] = useState(false)
  const passar = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cancelarPassar = (): void => {
    if (passar.current) clearTimeout(passar.current)
    passar.current = null
  }
  useEffect(() => cancelarPassar, [])
  const chave = `turmas:marcadas:${id}`

  useEffect(() => {
    let vale = true
    void (async () => {
      const aberta = await abrirAtividade(id)
      if (!vale) return
      if (!aberta) {
        setFalhou(true)
        return
      }
      setA(aberta)
      let guardadas: (string | null)[] = []
      try {
        guardadas = JSON.parse((await AsyncStorage.getItem(chave)) ?? '[]') as (string | null)[]
      } catch {
        // nada guardado
      }
      if (vale)
        setLetras(
          aberta.questoes.map((_, n) => (Array.isArray(guardadas) ? (guardadas[n] ?? null) : null))
        )
    })()
    return () => {
      vale = false
    }
  }, [id, chave])

  const irPara = (n: number): void => {
    cancelarPassar()
    setI(n)
  }

  const marcar = (letra: string): void => {
    cancelarPassar()
    const tirou = letras[i] === letra
    const novas = letras.map((l, n) => (n === i ? (tirou ? null : letra) : l))
    setLetras(novas)
    void AsyncStorage.setItem(chave, JSON.stringify(novas)).catch(() => undefined)
    if (tirou || !a) return
    // um toque: mostra a marca por um instante e segue sozinho
    const ultima = i === a.questoes.length - 1
    passar.current = setTimeout(() => {
      passar.current = null
      if (ultima || daRevisao) {
        setDaRevisao(false)
        setConferir(true)
      } else setI(i + 1)
    }, 450)
  }

  const entregar = async (): Promise<void> => {
    if (!a) return
    setEntregando(true)
    setErro(null)
    const r = await entregarAtividade(a.id, letras)
    setEntregando(false)
    if (!r) {
      setErro(
        'Não deu para entregar. Suas respostas estão guardadas; confira a internet e tente de novo.'
      )
      return
    }
    void AsyncStorage.removeItem(chave).catch(() => undefined)
    setA(r)
    setConferir(false)
    recarregar()
  }

  if (!a)
    return (
      <Tela abas={false}>
        <Topo titulo="Atividade" />
        {falhou ? (
          <Texto tom="ambar">Não deu para abrir a atividade. Confira a internet.</Texto>
        ) : (
          <ActivityIndicator color={t.destaque} />
        )}
      </Tela>
    )

  // ---- depois de entregar: a correção ----
  if (a.entregue) {
    const acertos = a.minhas.filter((m) => m.certa).length
    return (
      <Tela abas={false}>
        <Topo titulo={a.nome} />
        <View style={{ alignItems: 'center', gap: 4 }}>
          <Rotulo tom="fraco" style={{ fontSize: 12 }}>
            Você acertou
          </Rotulo>
          <Numero brilha style={{ fontSize: 44 }}>
            {acertos}
            <Numero tom="fraco" style={{ fontSize: 20 }}>
              /{a.questoes.length}
            </Numero>
          </Numero>
        </View>
        {a.questoes.map((q, n) => {
          const minha = a.minhas.find((m) => m.n === n)
          const certa = !!minha?.certa
          const doEngano = (minha?.letra && q.comentarios?.[minha.letra]?.trim()) || ''
          const comentario = [doEngano, q.resolucao?.trim() ?? ''].filter(Boolean).join('\n\n')
          return (
            <Painel key={n} style={{ gap: 6, borderColor: certa ? t.borda : t.ambarBorda }}>
              <Texto tom={certa ? 'verde' : 'ambar'} style={{ fontSize: 13 }}>
                {n + 1}.{' '}
                {certa
                  ? 'certa'
                  : minha?.letra
                    ? `você marcou ${minha.letra}; a certa é ${q.gabarito}`
                    : `em branco; a certa é ${q.gabarito}`}
              </Texto>
              <Texto style={{ fontSize: 15, lineHeight: 22 }}>{q.enunciado}</Texto>
              {!certa ? (
                <Texto tom="verde" style={{ fontSize: 14, lineHeight: 20 }}>
                  {q.gabarito}) {q.alternativas.find((x) => x.letra === q.gabarito)?.texto}
                </Texto>
              ) : null}
              {!certa && comentario ? (
                <Texto tom="medio" style={{ fontSize: 14, lineHeight: 20 }}>
                  {comentario}
                </Texto>
              ) : null}
            </Painel>
          )
        })}
        <Botao titulo="Voltar à turma" aoTocar={() => router.back()} />
      </Tela>
    )
  }

  // ---- conferir antes de entregar ----
  const brancas = letras.filter((l) => !l).length
  if (conferir) {
    return (
      <Tela abas={false}>
        <Topo titulo={a.nome} />
        <Titulo style={{ fontSize: 26 }}>Entregar?</Titulo>
        <Texto tom="medio">
          {brancas
            ? `Você deixou ${brancas} em branco. Depois de entregar não dá para mudar.`
            : 'Todas respondidas. Depois de entregar não dá para mudar.'}
        </Texto>
        <View style={estilos.grade}>
          {letras.map((l, n) => (
            <Pressable
              key={n}
              accessibilityRole="button"
              accessibilityLabel={`Questão ${n + 1}: ${l ?? 'em branco'}`}
              onPress={() => {
                irPara(n)
                setDaRevisao(true)
                setConferir(false)
              }}
              style={[
                estilos.quadradinho,
                {
                  borderColor: l ? t.bordaForte : t.ambarBorda,
                  backgroundColor: l ? t.destaqueFundo : t.ambarFundo
                }
              ]}
            >
              <Numero tom="fraco" style={{ fontSize: 11 }}>
                {n + 1}
              </Numero>
              <Texto style={{ fontFamily: FONTES.titulo, fontSize: 16 }}>{l ?? '–'}</Texto>
            </Pressable>
          ))}
        </View>
        {erro ? <Texto tom="vermelho">{erro}</Texto> : null}
        <Botao
          titulo={entregando ? 'Entregando…' : 'Entregar'}
          desligado={entregando}
          aoTocar={() => void entregar()}
        />
        <Secundario titulo="Voltar às questões" aoTocar={() => setConferir(false)} />
      </Tela>
    )
  }

  // ---- uma questão por vez ----
  const q = a.questoes[i]
  const ultima = i === a.questoes.length - 1
  return (
    <Tela abas={false}>
      <Topo titulo={a.nome} />
      <View style={[estilos.trilho, { backgroundColor: t.trilho }]}>
        <View
          style={[
            estilos.trilho,
            { width: `${(100 * (i + 1)) / a.questoes.length}%`, backgroundColor: t.destaque }
          ]}
        />
      </View>
      <Numero tom="fraco">
        Questão {i + 1} de {a.questoes.length}
      </Numero>
      <Texto style={{ fontSize: 18, lineHeight: 27 }}>{q.enunciado}</Texto>
      <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
        {q.alternativas.map((alt) => {
          const on = letras[i] === alt.letra
          return (
            <Pressable
              key={alt.letra}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              aria-checked={on}
              accessibilityLabel={`${alt.letra}: ${alt.texto}`}
              onPress={() => marcar(alt.letra)}
              style={({ pressed }) => [
                estilos.alternativa,
                {
                  borderColor: on ? t.bordaForte : t.borda,
                  borderWidth: on ? 1.5 : 1,
                  backgroundColor: on ? t.destaqueFundo : t.painel,
                  opacity: pressed ? 0.85 : 1
                }
              ]}
            >
              <Texto
                style={{
                  fontFamily: FONTES.titulo,
                  fontSize: 17,
                  width: 20,
                  color: on ? t.destaque : t.medio
                }}
              >
                {alt.letra}
              </Texto>
              <Texto style={{ flex: 1, fontSize: 16, lineHeight: 22 }}>{alt.texto}</Texto>
            </Pressable>
          )
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {i > 0 ? (
          <View style={{ flex: 1 }}>
            <Secundario titulo="Anterior" aoTocar={() => irPara(i - 1)} />
          </View>
        ) : null}
        <View style={{ flex: 2 }}>
          <Botao
            titulo={ultima || daRevisao ? 'Revisar e entregar' : letras[i] ? 'Próxima' : 'Pular'}
            aoTocar={() => {
              cancelarPassar()
              if (ultima || daRevisao) {
                setDaRevisao(false)
                setConferir(true)
              } else setI(i + 1)
            }}
          />
        </View>
      </View>
    </Tela>
  )
}

const estilos = StyleSheet.create({
  trilho: { height: 4, borderRadius: 2 },
  alternativa: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RAIO.medio
  },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quadradinho: {
    width: 52,
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  }
})
