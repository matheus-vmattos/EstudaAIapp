import { evolucaoPorMateria, semanaEmNumeros } from '@estudaai/core/evolucao'
import type { PacoteDeEdital } from '@estudaai/core/edital'
import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { Painel } from '../componentes/Painel'
import { Tela } from '../componentes/Tela'
import { Numero, Rotulo, Texto } from '../componentes/Texto'
import { Topo } from '../componentes/Turmas'
import { useCartoes } from '../dados/Cartoes'
import { useEstudo } from '../dados/Estudo'
import { useSessao } from '../dados/Sessao'
import { useTema } from '../tema/TemaProvider'

const DIA = 24 * 60 * 60 * 1000
const porcento = (f: number): string =>
  `${String(Math.round(f * 1000) / 10).replace('.', ',')}% da nota`

/** Evolução por matéria (canvas "Aba Turmas e Início de evolução", tela 2):
 *  o acerto das últimas 4 semanas, a mudança contra as 4 anteriores e o peso
 *  de cada matéria; e a semana em números. */
export default function Evolucao(): React.JSX.Element {
  const { t } = useTema()
  const { objetivo } = useSessao()
  const { respostas, dias } = useEstudo()
  const { estados } = useCartoes()
  const edital =
    objetivo?.edital && 'materias' in objetivo.edital ? (objetivo.edital as PacoteDeEdital) : null
  const materias = useMemo(
    () => (edital && respostas ? evolucaoPorMateria(edital, respostas) : []),
    [edital, respostas]
  )
  const semana = useMemo(() => semanaEmNumeros(respostas ?? [], dias), [respostas, dias])
  const cartoes = useMemo(() => {
    const desde = Date.now() - 7 * DIA
    let n = 0
    for (const e of estados.values()) {
      const ultima = e.agenda.last_review ? Date.parse(e.agenda.last_review) : NaN
      if (ultima >= desde) n++
    }
    return n
  }, [estados])

  const cor = (a: number | null): string =>
    a === null ? t.fraco : a >= 0.7 ? t.verde : a >= 0.6 ? t.texto : a >= 0.5 ? t.ambar : t.vermelho
  const diferenca = semana.questoes - semana.antes

  return (
    <Tela abas={false}>
      <Topo titulo="Evolução por matéria" />
      <Texto tom="medio" style={{ fontSize: 14, lineHeight: 20 }}>
        Acerto nas últimas 4 semanas e a mudança contra as 4 anteriores.
      </Texto>
      <Painel style={{ gap: 0, paddingVertical: 4 }}>
        {materias.map((m, i) => (
          <View
            key={m.nome}
            accessible
            accessibilityLabel={`${m.nome}: ${
              m.acerto === null ? 'ainda sem medida' : `${Math.round(m.acerto * 100)}% de acerto`
            }${
              m.mudanca === null
                ? ''
                : m.mudanca === 0
                  ? ', igual'
                  : `, ${m.mudanca > 0 ? 'subiu' : 'caiu'} ${Math.abs(m.mudanca)} pontos`
            }; vale ${porcento(m.fracao)}`}
            style={[
              estilos.materia,
              i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.borda }
            ]}
          >
            <View style={estilos.linha}>
              <Texto style={{ flex: 1, fontSize: 15, lineHeight: 20 }}>{m.nome}</Texto>
              {m.mudanca !== null ? (
                <Numero
                  tom={m.mudanca > 0 ? 'verde' : m.mudanca < 0 ? 'vermelho' : 'fraco'}
                  style={{ fontSize: 12 }}
                >
                  {m.mudanca > 0 ? '▲ ' : m.mudanca < 0 ? '▼ ' : ''}
                  {m.mudanca === 0 ? 'igual' : `${Math.abs(m.mudanca)} pts`}
                </Numero>
              ) : null}
              <Numero style={{ fontSize: 15, width: 44, textAlign: 'right', color: cor(m.acerto) }}>
                {m.acerto === null ? '—' : `${Math.round(m.acerto * 100)}%`}
              </Numero>
            </View>
            <View style={estilos.linha}>
              <View style={[estilos.trilho, { backgroundColor: t.trilho }]}>
                <View
                  style={[
                    estilos.barra,
                    {
                      width: `${Math.round((m.acerto ?? 0) * 100)}%`,
                      backgroundColor: cor(m.acerto)
                    }
                  ]}
                />
              </View>
              <Texto tom="fraco" style={{ fontSize: 12, width: 92, textAlign: 'right' }}>
                {porcento(m.fracao)}
              </Texto>
            </View>
          </View>
        ))}
      </Painel>

      <Rotulo tom="fraco" style={{ fontSize: 13 }}>
        Esta semana
      </Rotulo>
      <View style={estilos.minis}>
        <Mini
          rotulo="Questões"
          valor={String(semana.questoes)}
          sub={
            diferenca === 0
              ? 'igual à anterior'
              : `${diferenca > 0 ? '▲' : '▼'} ${Math.abs(diferenca)} vs. anterior`
          }
        />
        <Mini rotulo="Dias" valor={`${semana.dias}/7`} sub="com estudo" />
        <Mini rotulo="Cartões" valor={String(cartoes)} sub="revisados" />
      </View>
    </Tela>
  )
}

function Mini({
  rotulo,
  valor,
  sub
}: {
  rotulo: string
  valor: string
  sub: string
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <View
      accessible
      accessibilityLabel={`${rotulo}: ${valor}, ${sub}`}
      style={[estilos.mini, { borderColor: t.borda, backgroundColor: t.painel }]}
    >
      <Rotulo tom="fraco" style={{ fontSize: 11 }}>
        {rotulo}
      </Rotulo>
      <Numero style={{ fontSize: 20 }}>{valor}</Numero>
      <Texto tom="fraco" style={{ fontSize: 12, lineHeight: 16 }}>
        {sub}
      </Texto>
    </View>
  )
}

const estilos = StyleSheet.create({
  materia: { paddingVertical: 10, gap: 6 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  trilho: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  barra: { height: 6, borderRadius: 3 },
  minis: { flexDirection: 'row', gap: 8 },
  mini: { flex: 1, minWidth: 0, borderRadius: 14, borderWidth: 1, padding: 10, gap: 2 }
})
