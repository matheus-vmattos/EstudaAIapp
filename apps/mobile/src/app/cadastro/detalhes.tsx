import { buscarNoCatalogo, type ItemDoCatalogo } from '@estudaai/core/catalogo'
import { diasAte } from '@estudaai/core/edital'
import { dataBrParaIso, isoParaDataBr, lerNota, mascararData } from '@estudaai/core/plano'
import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Cabecalho, Campo, Etapa, Opcao } from '../../componentes/Formulario'
import { Icone } from '../../componentes/Icone'
import { Botao } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Numero, Texto } from '../../componentes/Texto'
import { useRascunho, type Rascunho } from '../../dados/Rascunho'
import { useTema } from '../../tema/TemaProvider'
import { RAIO } from '../../tema/tokens'

const TEXTOS: Record<
  NonNullable<Rascunho['tipo']>,
  { titulo: string; nome: string; exemplo: string }
> = {
  enem: { titulo: 'ENEM', nome: '', exemplo: '' },
  concurso: {
    titulo: 'Qual concurso?',
    nome: 'Concurso e cargo',
    exemplo: 'Ex.: Prefeitura de Vitória · Analista'
  },
  vestibular: { titulo: 'Qual vestibular?', nome: 'Vestibular', exemplo: 'Ex.: Fuvest 2027' },
  oab: { titulo: 'Qual prova?', nome: 'Prova', exemplo: 'Ex.: OAB · 1ª fase' },
  faculdade: {
    titulo: 'O que você vai estudar?',
    nome: 'Curso ou matéria',
    exemplo: 'Ex.: Cálculo I · prova 1'
  }
}

function formatarNota(n: number | undefined): string {
  return n === undefined ? '' : n.toFixed(2).replace('.', ',')
}

/** etapa 2: qual prova, quando e com qual nota mínima */
export default function Detalhes(): React.JSX.Element {
  const { t } = useTema()
  const { r, mudar } = useRascunho()
  const [busca, setBusca] = useState('')
  const [manual, setManual] = useState(r.tipo !== 'concurso' || (!r.catalogoId && !!r.titulo))
  const tipo = r.tipo ?? 'concurso'
  const textos = TEXTOS[tipo]

  const iso = dataBrParaIso(r.dataProva)
  const dias = iso ? diasAte(iso) : null
  const erroData =
    r.dataProva.length === 10 && !iso
      ? 'Essa data não existe.'
      : dias !== null && dias < 0
        ? 'Essa data já passou.'
        : null
  const dataOk = r.dataProva === '' || (iso !== null && dias !== null && dias >= 0)
  const notaOk = r.notaMinima === '' || lerNota(r.notaMinima) !== null
  const pedeNota = tipo === 'concurso' || tipo === 'oab'
  const pronto = r.titulo.trim() !== '' && dataOk && notaOk

  function escolher(i: ItemDoCatalogo): void {
    mudar({
      catalogoId: i.id,
      titulo: i.titulo,
      banca: i.edital.banca,
      edital: i.edital,
      dataProva: isoParaDataBr(i.edital.dataProva),
      notaMinima: formatarNota(i.edital.notaMinima)
    })
  }

  function digitarAMao(): void {
    setManual(true)
    mudar({ catalogoId: null, titulo: '', banca: '', edital: null, dataProva: '', notaMinima: '' })
  }

  return (
    <Tela abas={false}>
      <Etapa passo={2} />
      <Cabecalho
        titulo={textos.titulo}
        texto={
          tipo === 'enem'
            ? '4 áreas, 180 questões e a redação. Ainda sem data? Deixe em branco.'
            : undefined
        }
      />

      {tipo === 'concurso' && !manual ? (
        <>
          <Campo
            rotulo="Buscar concurso"
            icone="busca"
            placeholder="banca, órgão ou cargo"
            value={busca}
            onChangeText={setBusca}
            autoCorrect={false}
          />
          <View style={{ gap: 8 }} accessibilityRole="radiogroup">
            {buscarNoCatalogo(busca, 'concurso').map((i) => {
              const questoes = i.edital.materias.reduce((a, m) => a + m.questoes, 0)
              return (
                <Opcao
                  key={i.id}
                  rotulo={i.titulo}
                  marcada={r.catalogoId === i.id}
                  aoTocar={() => escolher(i)}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={estilos.linha}>
                      <Texto style={{ flex: 1, fontSize: 17 }}>{i.titulo}</Texto>
                      <Numero tom="medio">{i.edital.banca}</Numero>
                    </View>
                    <Numero tom="fraco">
                      {questoes} questões · {i.edital.materias.length} matérias
                      {i.edital.duracaoMin ? ` · ${i.edital.duracaoMin / 60}h de prova` : ''}
                    </Numero>
                  </View>
                </Opcao>
              )
            })}
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={digitarAMao}
            style={[estilos.outro, { borderColor: t.borda }]}
          >
            <View style={[estilos.mais, { backgroundColor: t.destaqueFundo }]}>
              <Icone nome="mais" cor={t.destaque} tamanho={18} />
            </View>
            <View style={{ flex: 1 }}>
              <Texto>Meu concurso não está na lista</Texto>
              <Texto tom="fraco" style={{ fontSize: 14, lineHeight: 19 }}>
                Digite o nome; matérias e pesos entram depois, pelo edital
              </Texto>
            </View>
          </Pressable>
        </>
      ) : tipo !== 'enem' ? (
        <>
          <Campo
            rotulo={textos.nome}
            placeholder={textos.exemplo}
            value={r.titulo}
            onChangeText={(titulo) => mudar({ titulo })}
          />
          {tipo !== 'faculdade' ? (
            <Campo
              rotulo="Banca (opcional)"
              placeholder="Ex.: FCC, Cebraspe, FGV"
              value={r.banca}
              onChangeText={(banca) => mudar({ banca })}
            />
          ) : null}
        </>
      ) : null}

      {r.titulo ? (
        <>
          <View style={estilos.linha}>
            <Campo
              style={{ flex: 1 }}
              rotulo={tipo === 'faculdade' ? 'Data da próxima prova' : 'Data da prova'}
              placeholder="DD/MM/AAAA"
              value={r.dataProva}
              onChangeText={(v) => mudar({ dataProva: mascararData(v) })}
              keyboardType="number-pad"
              maxLength={10}
              erro={erroData}
            />
            {pedeNota ? (
              <Campo
                style={{ flex: 1 }}
                rotulo="Nota mínima"
                placeholder="opcional"
                value={r.notaMinima}
                onChangeText={(notaMinima) => mudar({ notaMinima })}
                keyboardType="decimal-pad"
                erro={notaOk ? null : 'Use um número, ex.: 6,00'}
              />
            ) : null}
          </View>
          <Texto tom="fraco" style={{ fontSize: 14 }}>
            {r.catalogoId && tipo === 'concurso'
              ? 'Preenchidos pelo edital. Confira e ajuste se mudou.'
              : 'Ainda sem data? Deixe em branco e preencha depois.'}
          </Texto>
        </>
      ) : null}

      <View style={{ flex: 1, minHeight: 12 }} />
      {manual && tipo === 'concurso' ? (
        <Texto
          tom="medio"
          style={{ textAlign: 'center', fontSize: 14 }}
          onPress={() => setManual(false)}
        >
          Voltar para a lista
        </Texto>
      ) : null}
      <Botao
        titulo="Continuar"
        desligado={!pronto}
        aoTocar={() => router.push('/cadastro/ritmo')}
      />
    </Tela>
  )
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  outro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: RAIO.grande,
    borderWidth: 1,
    borderStyle: 'dashed'
  },
  mais: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }
})
