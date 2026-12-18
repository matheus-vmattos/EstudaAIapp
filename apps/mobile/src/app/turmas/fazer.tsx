import { useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, View } from 'react-native'
import { Botao, Painel } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto } from '../../componentes/Texto'
import { Icone } from '../../componentes/Icone'
import { Topo } from '../../componentes/Turmas'
import { useEstudo } from '../../dados/Estudo'
import { abrirAtividade, type AtividadeAberta } from '../../dados/Turmas'
import { useTema } from '../../tema/TemaProvider'

/** A atividade da turma: antes de entregar, abre na mesma tela do estudo
 *  (ouvir, rascunho, letra, tesoura; a correção vem na entrega). Depois de
 *  entregar, esta tela mostra a correção, com o comentário do professor ou
 *  da IA dele. */
export default function Fazer(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()
  const { abrirAtividade: abrirNoEstudo, abrirTreino } = useEstudo()
  const [a, setA] = useState<AtividadeAberta | null>(null)
  const [falhou, setFalhou] = useState(false)
  // nas certas, a explicação fica fechada: abre com um toque
  const [abertas, setAbertas] = useState<ReadonlySet<number>>(new Set())

  useEffect(() => {
    let vale = true
    void (async () => {
      const aberta = await abrirAtividade(id)
      if (!vale) return
      if (!aberta) {
        setFalhou(true)
        return
      }
      if (!aberta.entregue) {
        abrirNoEstudo({
          id: aberta.id,
          turmaId: aberta.turma_id,
          nome: aberta.nome,
          questoes: aberta.questoes
        })
        router.replace('/estudar' as Href)
        return
      }
      setA(aberta)
    })()
    return () => {
      vale = false
    }
    // só pelo id: o router muda a cada navegação, e reabrir aqui empilhava
    // outra tela do estudo, de volta na questão 1
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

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

  // ---- a correção ----
  const acertos = a.minhas.filter((m) => m.certa).length
  // refazer é treino: a nota que vale é a da entrega
  const erradas = a.questoes.filter((_, n) => !a.minhas.find((m) => m.n === n)?.certa)
  const refazer = (qs: typeof a.questoes): void => {
    abrirTreino({ chave: `refazer-${a.id}`, titulo: a.nome, questoes: qs, embaralhar: true })
    router.push('/estudar' as Href)
  }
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
        <Texto tom="fraco" style={{ fontSize: 13 }}>
          Essa é a nota que o professor vê
        </Texto>
      </View>
      {erradas.length ? (
        <Painel style={{ gap: 10, borderColor: t.destaque }}>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            <Icone nome="desfazer" cor={t.destaque} />
            <View style={{ flex: 1 }}>
              <Texto style={{ fontSize: 15, lineHeight: 21 }}>
                {erradas.length === 1
                  ? 'Refazer a que você errou'
                  : `Refazer as ${erradas.length} que você errou`}
              </Texto>
              <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
                É treino: não muda a nota nem o que o professor vê
              </Texto>
            </View>
          </View>
          <Botao
            titulo={erradas.length === 1 ? 'Refazer a questão' : `Refazer as ${erradas.length}`}
            aoTocar={() => refazer(erradas)}
          />
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => refazer(a.questoes)}>
            <Texto tom="destaque" style={{ fontSize: 14, textAlign: 'center' }}>
              Refazer todas
            </Texto>
          </Pressable>
        </Painel>
      ) : (
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => refazer(a.questoes)}>
          <Texto tom="destaque" style={{ fontSize: 14, textAlign: 'center' }}>
            Refazer todas (é treino: a nota não muda)
          </Texto>
        </Pressable>
      )}
      {a.questoes.map((q, n) => {
        const minha = a.minhas.find((m) => m.n === n)
        const certa = !!minha?.certa
        const doEngano = (minha?.letra && q.comentarios?.[minha.letra]?.trim()) || ''
        const comentario = [doEngano, q.resolucao?.trim() ?? ''].filter(Boolean).join('\n\n')
        const explicacao = q.resolucao?.trim() ?? ''
        const aberta = abertas.has(n)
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
            {certa && explicacao ? (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: aberta }}
                hitSlop={8}
                onPress={() =>
                  setAbertas((x) => {
                    const y = new Set(x)
                    if (y.has(n)) y.delete(n)
                    else y.add(n)
                    return y
                  })
                }
              >
                <Texto tom="destaque" style={{ fontSize: 14, paddingVertical: 6 }}>
                  {aberta ? 'Fechar a explicação' : 'Ver a explicação'}
                </Texto>
              </Pressable>
            ) : null}
            {certa && aberta ? (
              <Texto tom="medio" style={{ fontSize: 14, lineHeight: 20 }}>
                {explicacao}
              </Texto>
            ) : null}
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
      <Botao
        titulo="Voltar à turma"
        aoTocar={() =>
          router.canGoBack()
            ? router.back()
            : router.replace(`/turmas/${a.turma_id}` as Href)
        }
      />
    </Tela>
  )
}
