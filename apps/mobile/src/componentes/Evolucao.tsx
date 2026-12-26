import type { Lacuna } from '@estudaai/core/evolucao'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Svg, { Circle, Line, Polygon, Polyline, Text as SvgText } from 'react-native-svg'
import { useTema } from '../tema/TemaProvider'
import { FONTES } from '../tema/tokens'
import { Icone } from './Icone'
import { Painel } from './Painel'
import { Numero, Rotulo, Texto } from './Texto'

export const umaCasa = (n: number): string => n.toFixed(1).replace('.', ',')
const ALTURA = 70
const RODAPE = 16
const ROTULOS = ['6 sem', '5', '4', '3', '2', 'esta']

/** a nota semana a semana contra a mínima do edital (canvas: Início =
 *  como você está indo). Semanas sem estimativa ficam fora da linha. */
export function GraficoDaNota({
  semanas,
  minima,
  falta,
  aoTocar
}: {
  semanas: (number | null)[]
  minima: number
  /** a frase de baixo ("Faltam 0,1 ponto: …") */
  falta: string | null
  aoTocar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  const [largura, setLargura] = useState(0)
  const medidas = semanas.flatMap((v, i) => (v === null ? [] : [{ i, v }]))
  const primeira = medidas[0]
  const ultima = medidas[medidas.length - 1]
  const mudanca = primeira && ultima && ultima.i > primeira.i ? ultima.v - primeira.v : null
  const semanasDaMudanca = mudanca !== null ? ultima!.i - primeira!.i : 0
  // escala: da menor nota (ou 1 abaixo da mínima) até 1 acima da maior
  const vs = [...medidas.map((m) => m.v), minima]
  const baixo = Math.max(0, Math.floor(Math.min(...vs) - 0.5))
  const alto = Math.min(10, Math.ceil(Math.max(...vs) + 0.5))
  const y = (v: number): number => ALTURA - 6 - ((v - baixo) / (alto - baixo || 1)) * (ALTURA - 12)
  const x = (i: number): number => (largura * i) / Math.max(1, semanas.length - 1)
  const pontos = medidas.map((m) => `${x(m.i).toFixed(1)},${y(m.v).toFixed(1)}`).join(' ')
  const area =
    medidas.length > 1
      ? `${x(primeira!.i).toFixed(1)},${ALTURA} ${pontos} ${x(ultima!.i).toFixed(1)},${ALTURA}`
      : ''
  const resumo = ultima
    ? `Nota estimada ${umaCasa(ultima.v)}, mínima ${umaCasa(minima)}${
        mudanca !== null
          ? `; ${mudanca >= 0 ? 'subiu' : 'caiu'} ${umaCasa(Math.abs(mudanca))} em ${semanasDaMudanca} semanas`
          : ''
      }`
    : 'Nota estimada ainda sem número'

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Evolução da nota. ${resumo}. Abrir a evolução por matéria`}
      onPress={aoTocar}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
    >
      <Painel style={{ gap: 8 }}>
        <View style={estilos.linha}>
          <Rotulo tom="texto" style={{ flex: 1, fontSize: 15 }}>
            Evolução da nota
          </Rotulo>
          {mudanca !== null ? (
            <Numero tom={mudanca >= 0 ? 'verde' : 'vermelho'} style={{ fontSize: 13 }}>
              {mudanca >= 0 ? '▲' : '▼'} {umaCasa(Math.abs(mudanca))} em {semanasDaMudanca} sem
            </Numero>
          ) : null}
          <Icone nome="seguir" cor={t.fraco} tamanho={16} />
        </View>
        <View
          onLayout={(e) => setLargura(Math.round(e.nativeEvent.layout.width))}
          style={{ height: ALTURA + RODAPE }}
        >
          {largura > 0 ? (
            <Svg width={largura} height={ALTURA + RODAPE}>
              <Line
                x1={0}
                x2={largura}
                y1={y(minima)}
                y2={y(minima)}
                stroke={t.verde}
                strokeDasharray="4 4"
                strokeWidth={1}
              />
              <SvgText
                x={largura - 2}
                y={y(minima) - 5}
                textAnchor="end"
                fontFamily={FONTES.numero}
                fontSize={10}
                fill={t.verde}
              >
                {`aprova ${umaCasa(minima)}`}
              </SvgText>
              {area ? <Polygon points={area} fill={t.destaqueFundo} /> : null}
              {medidas.length > 1 ? (
                <Polyline
                  points={pontos}
                  fill="none"
                  stroke={t.destaque}
                  strokeWidth={2.2}
                  strokeLinejoin="round"
                />
              ) : null}
              {ultima ? <Circle cx={x(ultima.i)} cy={y(ultima.v)} r={4} fill={t.destaque} /> : null}
              {ROTULOS.slice(-semanas.length).map((r, i) => (
                <SvgText
                  key={r}
                  x={x(i)}
                  y={ALTURA + RODAPE - 3}
                  textAnchor={i === 0 ? 'start' : i === semanas.length - 1 ? 'end' : 'middle'}
                  fontFamily={FONTES.texto}
                  fontSize={10}
                  fill={t.fraco}
                >
                  {r}
                </SvgText>
              ))}
            </Svg>
          ) : null}
        </View>
        {!ultima ? (
          <Texto tom="medio" style={{ fontSize: 13, lineHeight: 19 }}>
            A nota aparece quando você tiver respondido matérias que somem metade da prova.
          </Texto>
        ) : falta ? (
          <Texto tom="medio" style={{ fontSize: 13, lineHeight: 19 }}>
            {falta}
          </Texto>
        ) : null}
      </Painel>
    </Pressable>
  )
}

/** antes de ter nota: uma linha com quanto da prova já foi medido e o que
 *  falta para a nota aparecer (o gráfico vazio não dizia nada) */
export function NotaAindaNao({
  medida,
  faltam,
  aoTocar
}: {
  medida: number
  faltam: { nome: string; questoes: number }[]
  aoTocar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  const pct = Math.round(medida * 100)
  const n = (k: number): string => (k === 1 ? '1 questão' : `${k} questões`)
  const iguais = faltam.length > 1 && faltam.every((f) => f.questoes === faltam[0].questoes)
  const texto = !faltam.length
    ? 'A sua nota já pode ser estimada.'
    : iguais
      ? `Aparece com mais ${n(faltam[0].questoes)} de cada: ${faltam.map((f) => f.nome).join('; ')}.`
      : `Aparece com mais ${faltam.map((f) => `${n(f.questoes)} de ${f.nome}`).join('; ')}.`
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Sua nota: ${pct}% da prova medida. ${texto} Abrir a evolução por matéria`}
      onPress={aoTocar}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
    >
      <Painel style={{ gap: 8 }}>
        <View style={estilos.linha}>
          <Rotulo tom="texto" style={{ flex: 1, fontSize: 15 }}>
            Sua nota
          </Rotulo>
          <Numero tom="destaque" style={{ fontSize: 13 }}>
            {pct}% medida
          </Numero>
          <Icone nome="seguir" cor={t.fraco} tamanho={16} />
        </View>
        <View style={{ height: 5, borderRadius: 3, backgroundColor: t.trilho }}>
          <View
            style={{
              height: 5,
              borderRadius: 3,
              width: `${pct}%`,
              backgroundColor: t.destaque
            }}
          />
        </View>
        <Texto tom="medio" style={{ fontSize: 13, lineHeight: 19 }}>
          {texto}
        </Texto>
      </Painel>
    </Pressable>
  )
}

/** as lacunas que mais tiram ponto, cada uma com TREINAR */
export function Lacunas({
  lista,
  treinar
}: {
  lista: Lacuna[]
  treinar: (l: Lacuna) => void
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <View style={{ gap: 6 }}>
      <Rotulo tom="fraco" style={{ fontSize: 13 }}>
        Lacunas · o que mais tira ponto
      </Rotulo>
      <Painel style={{ gap: 0, paddingVertical: 2 }}>
        {lista.map((l, i) => (
          <Pressable
            key={l.topico}
            accessibilityRole="button"
            accessibilityLabel={`Treinar ${l.nome}: ${l.materia}, errou ${l.erros} de ${l.total}`}
            onPress={() => treinar(l)}
            style={({ pressed }) => [
              estilos.lacuna,
              i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.borda },
              { opacity: pressed ? 0.75 : 1 }
            ]}
          >
            <Icone nome="buraco" cor={t.ambar} tamanho={18} />
            <View style={{ flex: 1, gap: 2 }}>
              <Texto style={{ fontSize: 15, lineHeight: 20 }}>{l.nome}</Texto>
              <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
                {l.materia} · errou {l.erros} de {l.total} · vale {Math.round(l.fracao * 100)}% da
                nota
              </Texto>
            </View>
            <Rotulo style={{ fontSize: 13 }}>Treinar</Rotulo>
          </Pressable>
        ))}
      </Painel>
    </View>
  )
}

/** sem objetivo (ou antes das primeiras questões): onde a evolução vai aparecer */
export function SemEvolucao(): React.JSX.Element {
  const { t } = useTema()
  return (
    <Painel style={{ gap: 10 }}>
      <View style={estilos.linha}>
        <Icone nome="sobe" cor={t.fraco} tamanho={20} />
        <Rotulo tom="medio" style={{ flex: 1, fontSize: 15 }}>
          Sua evolução
        </Rotulo>
      </View>
      <Texto tom="fraco" style={{ fontSize: 14, lineHeight: 20 }}>
        Depois das primeiras questões, aqui aparecem a sua nota semana a semana, o acerto por
        matéria e as lacunas que mais tiram ponto.
      </Texto>
      <View style={estilos.barras} importantForAccessibility="no-hide-descendants">
        {[14, 22, 18, 30, 36, 44].map((h, i) => (
          <View key={i} style={[estilos.barra, { height: h, backgroundColor: t.destaque }]} />
        ))}
      </View>
    </Painel>
  )
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lacuna: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingVertical: 8
  },
  barras: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 50, opacity: 0.35 },
  barra: { flex: 1, borderRadius: 4 }
})
