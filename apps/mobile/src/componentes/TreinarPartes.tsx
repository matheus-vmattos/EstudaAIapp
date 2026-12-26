import type { Resposta } from '@estudaai/core/proximoPasso'
import {
  andamentoDaParte,
  proximasDaParte,
  questoesDasPartes,
  sortearDasPartes,
  type ParteDoSet
} from '@estudaai/core/sets'
import { quantasQuestoes } from '@estudaai/core/turmas'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useTema } from '../tema/TemaProvider'
import { Icone } from './Icone'
import { Botao } from './Painel'
import { Chip } from './Sets'
import { Numero, Rotulo, Texto } from './Texto'

type Abrir = (questoes: string[], detalhe: string) => void

/** as partes de um set (o seu, o da turma ou a prévia): tocar numa treina só
 *  ela, continuando de onde parou. Com duas ou mais, "Tudo junto" no fim */
export function PartesDoSet({
  partes,
  ult,
  abrir,
  tirar
}: {
  partes: ParteDoSet[]
  ult: Map<string, Resposta>
  abrir: Abrir
  /** só no set seu: tirar a parte */
  tirar?: (set: string) => void
}): React.JSX.Element {
  const tudo: ParteDoSet = {
    set: 'tudo',
    titulo: 'Tudo junto',
    ids: questoesDasPartes(partes)
  }
  return (
    <>
      <Rotulo tom="fraco" style={{ fontSize: 12 }}>
        Uma parte · toque nela
      </Rotulo>
      <View style={{ gap: 6 }}>
        {partes.map((p) => (
          <LinhaDaParte
            key={p.set}
            p={p}
            sub={quantasQuestoes(p.ids.length)}
            ult={ult}
            abrir={abrir}
            tirar={tirar ? () => tirar(p.set) : undefined}
            vagaDoTirar={!!tirar}
          />
        ))}
        {partes.length > 1 ? (
          <LinhaDaParte
            p={tudo}
            sub={`misturado das ${partes.length} partes`}
            ult={ult}
            abrir={abrir}
            vagaDoTirar={!!tirar}
          />
        ) : null}
      </View>
    </>
  )
}

function LinhaDaParte({
  p,
  sub,
  ult,
  abrir,
  tirar,
  vagaDoTirar
}: {
  p: ParteDoSet
  sub: string
  ult: Map<string, Resposta>
  abrir: Abrir
  tirar?: () => void
  /** alinha os números com as linhas que têm o X */
  vagaDoTirar: boolean
}): React.JSX.Element {
  const { t } = useTema()
  const a = andamentoDaParte(p.ids, ult)
  const acabou = a.feitas === a.total
  const faltam = a.total - a.feitas
  return (
    <View style={[estilos.parte, { borderColor: t.borda, backgroundColor: t.painel }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${a.feitas && !acabou ? 'Continuar' : 'Treinar'} ${p.titulo}: ${sub}, ${
          acabou ? `feita, ${a.pct}% de acerto` : `${a.feitas} feitas`
        }`}
        onPress={() => abrir(proximasDaParte(p, ult), p.titulo)}
        style={({ pressed }) => [estilos.toque, { opacity: pressed ? 0.7 : 1 }]}
      >
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Texto numberOfLines={1} style={{ fontSize: 15, lineHeight: 20 }}>
            {p.titulo}
          </Texto>
          <Numero tom="fraco" numberOfLines={1} style={{ fontSize: 11 }}>
            {a.feitas && !acabou
              ? `${sub} · ${faltam === 1 ? 'falta 1' : `faltam ${faltam}`}`
              : sub}
          </Numero>
          {a.feitas && !acabou ? (
            <View style={[estilos.trilho, { backgroundColor: t.trilho }]}>
              <View
                style={[
                  estilos.trilho,
                  { width: `${(100 * a.feitas) / a.total}%`, backgroundColor: t.destaque }
                ]}
              />
            </View>
          ) : null}
        </View>
        <Numero
          style={{
            fontSize: 13,
            color: acabou ? (a.pct! >= 70 ? t.verde : a.pct! >= 50 ? t.texto : t.vermelho) : t.medio
          }}
        >
          {acabou ? `${a.pct}%` : `${a.feitas}/${a.total}`}
        </Numero>
        {vagaDoTirar ? null : <Icone nome="seguir" cor={t.fraco} tamanho={16} />}
      </Pressable>
      {tirar ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Tirar ${p.titulo} deste set`}
          onPress={tirar}
          style={estilos.tirar}
        >
          <Icone nome="fechar" cor={t.fraco} tamanho={16} />
        </Pressable>
      ) : vagaDoTirar ? (
        <View style={estilos.tirar} />
      ) : null}
    </View>
  )
}

const QUANTAS: (number | null)[] = [10, 20, null]

/** misturar as partes ligadas e sortear 10, 20 ou todas (as nunca vistas
 *  primeiro) */
export function MisturarPartes({
  partes,
  ult,
  abrir
}: {
  partes: ParteDoSet[]
  ult: Map<string, Resposta>
  abrir: Abrir
}): React.JSX.Element {
  const { t } = useTema()
  const [desligadas, setDesligadas] = useState<ReadonlySet<string>>(new Set())
  const [quantas, setQuantas] = useState<number | null>(10)
  const ligadas = partes.filter((p) => !desligadas.has(p.set))
  const daMistura = questoesDasPartes(ligadas).length
  const n = quantas === null ? daMistura : Math.min(quantas, daMistura)
  return (
    <View style={[estilos.misturar, { borderColor: t.borda, backgroundColor: t.painel }]}>
      <Rotulo style={{ fontSize: 13 }}>Misturar as partes</Rotulo>
      {partes.length > 1 ? (
        <View style={estilos.chips}>
          {partes.map((p) => (
            <Chip
              key={p.set}
              titulo={p.titulo}
              ligado={!desligadas.has(p.set)}
              aoTocar={() =>
                setDesligadas((d) => {
                  const nd = new Set(d)
                  if (nd.has(p.set)) nd.delete(p.set)
                  else nd.add(p.set)
                  return nd
                })
              }
            />
          ))}
        </View>
      ) : null}
      <View style={estilos.linha}>
        <Texto tom="medio" style={{ flex: 1, fontSize: 14 }}>
          Quantas
        </Texto>
        {QUANTAS.map((q) => (
          <Chip
            key={String(q)}
            titulo={q === null ? 'Todas' : String(q)}
            ligado={quantas === q}
            aoTocar={() => setQuantas(q)}
          />
        ))}
      </View>
      <Botao
        titulo={n ? `Sortear ${n} e treinar` : 'Ligue uma parte'}
        desligado={!n}
        aoTocar={() =>
          abrir(
            sortearDasPartes(ligadas, quantas, ult),
            ligadas.length === partes.length ? 'misturado' : `${ligadas.length} partes`
          )
        }
      />
      <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
        O sorteio pega primeiro as que você nunca viu, depois as que errou; a ordem no treino é
        embaralhada.
      </Texto>
    </View>
  )
}

const estilos = StyleSheet.create({
  parte: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    paddingLeft: 14,
    paddingRight: 4,
    borderRadius: 14,
    borderWidth: 1
  },
  toque: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 58,
    paddingVertical: 10,
    paddingRight: 10
  },
  trilho: { height: 4, borderRadius: 2 },
  tirar: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  misturar: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 6 }
})
