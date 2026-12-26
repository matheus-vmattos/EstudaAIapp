import {
  autoria,
  buscarNotas,
  caminhoDe,
  previa,
  resumoDaMateria,
  type NoDeNota
} from '@estudaai/core/notas'
import { useRouter, type Href } from 'expo-router'
import { useMemo, useState } from 'react'
import { ActivityIndicator, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native'
import { Icone } from '../../componentes/Icone'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto } from '../../componentes/Texto'
import { useAnotacoes } from '../../dados/Anotacoes'
import { useTema } from '../../tema/TemaProvider'
import { FONTES } from '../../tema/tokens'
import { PedirObjetivo } from '../../componentes/SemObjetivo'
import { useSessao } from '../../dados/Sessao'

/** Aba Anotações: as matérias na ordem do peso na nota, o que o Claude
 *  mandou de novo e a busca em tudo. */
export default function Notas(): React.JSX.Element {
  const { objetivo } = useSessao()
  // as notas se penduram nas matérias do objetivo (que é opcional)
  if (!objetivo)
    return (
      <Tela>
        <PedirObjetivo para="notas" />
      </Tela>
    )
  return <NotasDoObjetivo />
}

function NotasDoObjetivo(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { materias, nos, erro, importando, recarregar } = useAnotacoes()
  const [buscando, setBuscando] = useState(false)
  const [busca, setBusca] = useState('')

  const porPeso = useMemo(
    () => [...materias].sort((a, b) => b.peso - a.peso || a.ordem - b.ordem),
    [materias]
  )
  // o cartão DO CLAUDE: a matéria com mais anotações novas dele
  const novidade = useMemo(() => {
    if (!nos) return null
    let total = 0
    let melhor: { materiaId: string; nome: string; novas: NoDeNota[] } | null = null
    for (const m of porPeso) {
      const novas = nos.filter(
        (n) => n.materiaId === m.id && !n.abertaEm && autoria(n) === 'claude'
      )
      total += novas.length
      if (novas.length && (!melhor || novas.length > melhor.novas.length))
        melhor = { materiaId: m.id, nome: m.nome, novas }
    }
    return melhor ? { ...melhor, total } : null
  }, [nos, porPeso])
  const achados = useMemo(() => (nos && busca ? buscarNotas(nos, busca) : []), [nos, busca])

  const abrirMateria = (id: string): void =>
    router.push({ pathname: '/anotacoes/[materia]', params: { materia: id } } as unknown as Href)
  const abrirNota = (id: string): void =>
    router.push({ pathname: '/nota/[id]', params: { id } } as unknown as Href)

  return (
    <Tela>
      <View style={estilos.topo}>
        <Rotulo tom="texto" style={{ fontSize: 20, letterSpacing: 3, flex: 1 }}>
          Anotações
        </Rotulo>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={buscando ? 'Fechar a busca' : 'Buscar nas anotações'}
          onPress={() => {
            setBuscando((b) => !b)
            setBusca('')
          }}
          style={[estilos.redondo, { borderColor: t.borda, backgroundColor: t.painel }]}
        >
          <Icone nome={buscando ? 'fechar' : 'busca'} cor={t.texto} tamanho={20} />
        </Pressable>
      </View>

      {buscando ? (
        <View style={[estilos.busca, { borderColor: t.bordaForte, backgroundColor: t.painel }]}>
          <Icone nome="busca" cor={t.fraco} tamanho={18} />
          <TextInput
            value={busca}
            onChangeText={setBusca}
            autoFocus
            placeholder="Buscar no nome ou no texto"
            placeholderTextColor={t.fraco}
            selectionColor={t.destaque}
            accessibilityLabel="Buscar no nome ou no texto"
            autoCorrect={false}
            style={[estilos.entrada, { color: t.texto }, Platform.OS === 'web' && SEM_CONTORNO]}
          />
        </View>
      ) : null}

      {erro && !nos ? (
        <View style={{ gap: 10 }}>
          <Texto tom="medio">{erro}</Texto>
          <Texto tom="destaque" onPress={recarregar}>
            Tentar de novo
          </Texto>
        </View>
      ) : !nos ? (
        <ActivityIndicator color={t.destaque} style={{ marginTop: 30 }} />
      ) : buscando ? (
        <View style={{ gap: 8 }}>
          {busca.trim().length >= 2 && !achados.length ? (
            <Texto tom="fraco">Nada com “{busca.trim()}”.</Texto>
          ) : null}
          {achados.map((n) => {
            const m = materias.find((x) => x.id === n.materiaId)
            const caminho = caminhoDe(nos, n.id)
              .slice(0, -1)
              .map((c) => c.nome)
            return (
              <Pressable
                key={n.id}
                accessibilityRole="button"
                onPress={() => abrirNota(n.id)}
                style={({ pressed }) => [
                  estilos.cartao,
                  { borderColor: t.borda, backgroundColor: t.painel, opacity: pressed ? 0.85 : 1 }
                ]}
              >
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Numero tom="fraco" style={{ fontSize: 11 }} numberOfLines={1}>
                    {[m?.nome, ...caminho].filter(Boolean).join(' / ')}
                  </Numero>
                  <Texto style={{ fontFamily: FONTES.textoMedio }}>{n.nome}</Texto>
                  {n.nota.trim() ? (
                    <Texto tom="medio" style={{ fontSize: 14, lineHeight: 20 }} numberOfLines={2}>
                      {previa(n.nota)}
                    </Texto>
                  ) : null}
                </View>
                <Icone nome="seguir" cor={t.fraco} tamanho={18} />
              </Pressable>
            )
          })}
        </View>
      ) : (
        <>
          {novidade ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => abrirMateria(novidade.materiaId)}
              style={({ pressed }) => [
                estilos.cartao,
                {
                  borderColor: t.bordaForte,
                  borderWidth: 1.5,
                  backgroundColor: t.destaqueFundo,
                  opacity: pressed ? 0.85 : 1
                }
              ]}
            >
              <Icone nome="faisca" cor={t.destaque} tamanho={20} />
              <View style={{ flex: 1, gap: 2 }}>
                <Rotulo style={{ fontSize: 13 }}>
                  {`Do EstudaAI · ${novidade.total} ${novidade.total === 1 ? 'nova' : 'novas'}`}
                </Rotulo>
                <Texto style={{ fontSize: 15, lineHeight: 20 }}>
                  {`${juntar(novidade.novas.map((n) => n.nome))}, em ${novidade.nome}`}
                </Texto>
              </View>
              <Icone nome="seguir" cor={t.fraco} tamanho={18} />
            </Pressable>
          ) : importando ? (
            <View style={[estilos.cartao, { borderColor: t.borda, backgroundColor: t.painel }]}>
              <ActivityIndicator color={t.destaque} />
              <Texto tom="medio" style={{ fontSize: 14 }}>
                Conferindo as anotações novas…
              </Texto>
            </View>
          ) : null}

          <Rotulo tom="fraco" style={{ fontSize: 13 }}>
            Matérias · na ordem do peso na nota
          </Rotulo>
          <View style={{ gap: 8 }}>
            {porPeso.map((m) => {
              const r = resumoDaMateria(nos, m.id)
              const largura = r.nos ? Math.round((100 * r.comNota) / r.nos) : 0
              const meta = r.nos
                ? `${r.nos} ${r.nos === 1 ? 'tópico' : 'tópicos'} · ${r.comNota} com nota` +
                  (r.doClaude ? ` · ${r.doClaude} do EstudaAI` : '')
                : 'nenhum tópico ainda'
              return (
                <Pressable
                  key={m.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${m.nome}, ${meta}`}
                  onPress={() => abrirMateria(m.id)}
                  style={({ pressed }) => [
                    estilos.cartao,
                    { borderColor: t.borda, backgroundColor: t.painel, opacity: pressed ? 0.85 : 1 }
                  ]}
                >
                  <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                    <Texto style={{ fontFamily: FONTES.textoMedio }}>{m.nome}</Texto>
                    <View style={[estilos.trilho, { backgroundColor: t.trilho }]}>
                      <View
                        style={[
                          estilos.trilho,
                          { width: `${largura}%`, backgroundColor: t.destaque }
                        ]}
                      />
                    </View>
                    <Numero tom="fraco" style={{ fontSize: 11 }}>
                      {meta}
                    </Numero>
                  </View>
                  <Icone nome="seguir" cor={t.fraco} tamanho={18} />
                </Pressable>
              )
            })}
          </View>
        </>
      )}
    </Tela>
  )
}

/** "a, b e mais 3" */
function juntar(nomes: string[]): string {
  if (nomes.length <= 2) return nomes.join(' e ')
  return `${nomes.slice(0, 2).join(', ')} e mais ${nomes.length - 2}`
}

const SEM_CONTORNO = { outlineStyle: 'none' } as object

const estilos = StyleSheet.create({
  topo: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8 },
  redondo: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  busca: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1
  },
  entrada: { flex: 1, minWidth: 0, fontSize: 16, height: 46 },
  cartao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1
  },
  trilho: { height: 4, borderRadius: 2 }
})
