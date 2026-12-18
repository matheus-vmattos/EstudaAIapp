import { quantosCartoes } from '@estudaai/core/turmas'
import {
  buscarCartoes,
  filaDeCartoes,
  ladoDoCartao,
  pesoDaMateria,
  situacao,
  trechosParaTela
} from '@estudaai/core/cartoesDoBanco'
import type { PacoteDeEdital } from '@estudaai/core/edital'
import { useRouter, type Href } from 'expo-router'
import { useMemo, useState } from 'react'
import { ActivityIndicator, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native'
import { Icone } from '../../componentes/Icone'
import { Botao } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto } from '../../componentes/Texto'
import { useCartoes } from '../../dados/Cartoes'
import { useSessao } from '../../dados/Sessao'
import { useTema } from '../../tema/TemaProvider'
import { RAIO } from '../../tema/tokens'
import { PedirObjetivo } from '../../componentes/SemObjetivo'

const SEGUNDOS_POR_CARTAO = 45
const pct = (f: number): string => `${Math.round(f * 100)}%`
const semMarcas = (texto: string): string =>
  trechosParaTela(texto)
    .map((t) => t.texto)
    .join('')

/** Cartões: o que estudar hoje (pelo peso na nota), por matéria e a busca */
export default function Cartoes(): React.JSX.Element {
  const { objetivo } = useSessao()
  const { cartoes } = useCartoes()
  // sem objetivo (é opcional): só os cartões da turma; sem eles, pede aqui
  if (!objetivo && cartoes && !cartoes.length)
    return (
      <Tela>
        <PedirObjetivo para="cartoes" />
      </Tela>
    )
  return <CartoesDaAba />
}

function CartoesDaAba(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { objetivo } = useSessao()
  const { cartoes, erro, estados, tempos, recarregar } = useCartoes()
  const [busca, setBusca] = useState('')
  const edital = useMemo(() => {
    const e = objetivo?.edital as PacoteDeEdital | undefined
    return e?.materias?.length ? e : null
  }, [objetivo])

  const fila = useMemo(
    () => (cartoes ? filaDeCartoes(cartoes, estados, edital) : null),
    [cartoes, estados, edital]
  )
  const materias = useMemo(() => {
    if (!cartoes) return []
    const total = new Map<string, number>()
    for (const c of cartoes) total.set(c.materia, (total.get(c.materia) ?? 0) + 1)
    const hoje = new Map<string, number>()
    for (const c of [...(fila?.revisar ?? []), ...(fila?.novos ?? [])])
      hoje.set(c.materia, (hoje.get(c.materia) ?? 0) + 1)
    return [...total.entries()]
      .map(([nome, n]) => ({
        nome,
        total: n,
        hoje: hoje.get(nome) ?? 0,
        peso: pesoDaMateria(edital, nome)
      }))
      .sort((a, b) => b.peso - a.peso)
  }, [cartoes, fila, edital])
  const achados = useMemo(() => (cartoes ? buscarCartoes(cartoes, busca) : null), [cartoes, busca])

  const abrir = (params: Record<string, string>): void =>
    router.push({ pathname: '/revisar', params } as unknown as Href)

  const buscando = busca.trim().length > 0
  const nHoje = (fila?.revisar.length ?? 0) + (fila?.novos.length ?? 0)

  return (
    <Tela>
      <View style={estilos.topo}>
        <Rotulo tom="texto" style={{ fontSize: 20, letterSpacing: 3 }}>
          Cartões
        </Rotulo>
      </View>

      <View
        style={[
          estilos.busca,
          { borderColor: buscando ? t.bordaForte : t.borda, backgroundColor: t.painel }
        ]}
      >
        <Icone nome="busca" cor={t.fraco} tamanho={18} />
        <TextInput
          value={busca}
          onChangeText={setBusca}
          placeholder="Buscar matéria ou cartão"
          placeholderTextColor={t.fraco}
          selectionColor={t.destaque}
          accessibilityLabel="Buscar matéria ou cartão"
          autoCorrect={false}
          returnKeyType="search"
          style={[estilos.entrada, { color: t.texto }, Platform.OS === 'web' && SEM_CONTORNO]}
        />
        {buscando ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Limpar busca"
            onPress={() => setBusca('')}
            hitSlop={8}
            style={estilos.limpar}
          >
            <Icone nome="fechar" cor={t.medio} tamanho={16} />
          </Pressable>
        ) : null}
      </View>

      {!cartoes ? (
        erro ? (
          <View style={{ gap: 12 }}>
            <Texto tom="medio">{erro}</Texto>
            <Botao titulo="Tentar de novo" aoTocar={recarregar} />
          </View>
        ) : (
          <ActivityIndicator color={t.destaque} style={{ marginTop: 24 }} />
        )
      ) : !cartoes.length ? (
        <Texto tom="medio">Este objetivo ainda não tem cartões prontos.</Texto>
      ) : buscando && achados ? (
        <View style={{ gap: 8 }}>
          {achados.materias.length ? (
            <>
              <Rotulo tom="fraco" style={{ fontSize: 13 }}>
                Matérias
              </Rotulo>
              {achados.materias.map((m) => (
                <Pressable
                  key={m.nome}
                  accessibilityRole="button"
                  onPress={() => abrir({ materia: m.nome })}
                  style={[estilos.linha, { borderColor: t.borda, backgroundColor: t.painel }]}
                >
                  <Texto style={{ flex: 1 }} numberOfLines={1}>
                    {m.nome}
                  </Texto>
                  <Numero tom="destaque" style={{ fontSize: 12 }}>
                    revisar {m.total} ›
                  </Numero>
                </Pressable>
              ))}
            </>
          ) : null}
          <Rotulo tom="fraco" style={{ fontSize: 13 }}>
            {`Cartões · ${achados.cartoes.length}`}
          </Rotulo>
          {achados.cartoes.slice(0, 50).map((c) => (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              onPress={() => abrir({ cartao: c.id })}
              style={[estilos.achado, { borderColor: t.borda, backgroundColor: t.painel }]}
            >
              <Texto style={{ fontSize: 15, lineHeight: 21 }} numberOfLines={3}>
                {semMarcas(ladoDoCartao(c, 'frente'))}
              </Texto>
              <Numero tom="fraco" style={{ fontSize: 11 }}>
                {c.materia} · {situacao(estados.get(c.id))}
              </Numero>
            </Pressable>
          ))}
          {achados.cartoes.length > 50 ? (
            <Texto tom="fraco" style={{ fontSize: 13 }}>
              Mostrando 50. Escreva mais uma palavra para achar mais rápido.
            </Texto>
          ) : null}
          {!achados.materias.length && !achados.cartoes.length ? (
            <Texto tom="medio">
              Nada com “{busca.trim()}”. Tente outra palavra, como Pix ou crase.
            </Texto>
          ) : null}
        </View>
      ) : (
        <>
          <View style={[estilos.hoje, { borderColor: t.bordaForte, backgroundColor: t.painel }]}>
            <Rotulo style={{ fontSize: 13 }}>Hoje</Rotulo>
            <View style={estilos.numeros}>
              <Contagem valor={fila?.novos.length ?? 0} rotulo="novos" brilha />
              <Contagem valor={fila?.revisar.length ?? 0} rotulo="para revisar" />
              <Contagem
                valor={`~${Math.max(1, Math.round((nHoje * SEGUNDOS_POR_CARTAO) / 60))}`}
                rotulo="minutos"
              />
            </View>
            {nHoje ? (
              <>
                <Texto tom="medio" style={{ fontSize: 14, lineHeight: 20 }}>
                  Os novos vêm pelo peso na nota. Os que você errar voltam primeiro.
                </Texto>
                <Botao titulo="Revisar" aoTocar={() => abrir({})} />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => abrir({ ouvir: '1' })}
                  style={[estilos.fone, { borderColor: t.borda }]}
                >
                  <Icone nome="fone" cor={t.texto} tamanho={18} />
                  <Texto style={{ fontSize: 15 }}>
                    {tempos.auto
                      ? `Ouvir no fone · vira sozinho em ${tempos.virar} s`
                      : 'Ouvir no fone'}
                  </Texto>
                </Pressable>
              </>
            ) : (
              <Texto tom="medio">Tudo em dia por hoje. Os próximos voltam amanhã.</Texto>
            )}
          </View>

          <Rotulo tom="fraco" style={{ fontSize: 13 }}>
            {`Por matéria · ${quantosCartoes(cartoes.length)}`}
          </Rotulo>
          <View style={{ gap: 6 }}>
            {materias.map((m) => (
              <Pressable
                key={m.nome}
                accessibilityRole="button"
                accessibilityLabel={`${m.nome}: ${m.hoje} para hoje, ${quantosCartoes(m.total)}`}
                onPress={() => abrir({ materia: m.nome })}
                style={[estilos.materia, { borderColor: t.borda, backgroundColor: t.painel }]}
              >
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Texto numberOfLines={1} style={{ fontSize: 15, lineHeight: 20 }}>
                    {m.nome}
                  </Texto>
                  <Numero tom="fraco" style={{ fontSize: 11 }}>
                    {edital ? `${pct(m.peso)} da nota · ` : ''}
                    {quantosCartoes(m.total)}
                  </Numero>
                </View>
                <Numero tom={m.hoje ? 'destaque' : 'fraco'} style={{ fontSize: 12 }}>
                  {m.hoje ? `+${m.hoje} hoje` : 'em dia'}
                </Numero>
              </Pressable>
            ))}
          </View>
        </>
      )}
    </Tela>
  )
}

function Contagem({
  valor,
  rotulo,
  brilha
}: {
  valor: number | string
  rotulo: string
  brilha?: boolean
}): React.JSX.Element {
  return (
    <View>
      <Numero tom={brilha ? 'destaque' : 'texto'} style={{ fontSize: 28, lineHeight: 34 }}>
        {valor}
      </Numero>
      <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 16 }}>
        {rotulo}
      </Texto>
    </View>
  )
}

const SEM_CONTORNO = { outlineStyle: 'none' } as object

const estilos = StyleSheet.create({
  topo: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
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
  limpar: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  hoje: { borderRadius: 22, borderWidth: 1.5, padding: 18, gap: 12 },
  numeros: { flexDirection: 'row', gap: 22, alignItems: 'flex-end' },
  fone: {
    height: 50,
    borderRadius: RAIO.medio,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8
  },
  materia: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1
  },
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1
  },
  achado: { gap: 3, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1 }
})
