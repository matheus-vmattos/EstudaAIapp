import { buscarNoCatalogo, type ItemDoCatalogo } from '@estudaai/core/catalogo'
import { diasAte } from '@estudaai/core/edital'
import { ANOS } from '@estudaai/core/exercicios'
import { NIVEIS_LIVRES, SUGESTOES_LIVRES, type NivelLivre } from '@estudaai/core/livre'
import { dataBrParaIso, isoParaDataBr, lerNota, mascararData } from '@estudaai/core/plano'
import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Cabecalho, Campo, Chave, Etapa, Opcao } from '../../componentes/Formulario'
import { Icone } from '../../componentes/Icone'
import { Botao } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto } from '../../componentes/Texto'
import { useRascunho, type Rascunho } from '../../dados/Rascunho'
import { useTema } from '../../tema/TemaProvider'
import { RAIO } from '../../tema/tokens'

const TEXTOS: Record<
  Exclude<NonNullable<Rascunho['tipo']>, 'livre' | 'escola'>,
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

/** etapa 2: qual prova (ou, por conta própria, o que quer aprender) */
export default function Detalhes(): React.JSX.Element {
  const { r } = useRascunho()
  return r.tipo === 'livre' ? (
    <PorContaPropria />
  ) : r.tipo === 'escola' ? (
    <QuemVaiEstudar />
  ) : (
    <DaProva />
  )
}

/** exercícios do professor: quem vai estudar. Criança (menos de 12): a conta
 *  é do adulto, que autoriza (LGPD, art. 14); só o nome e o ano ficam. */
function QuemVaiEstudar(): React.JSX.Element {
  const { t } = useTema()
  const { r, mudar } = useRascunho()
  const pronto = !r.crianca || (r.nomeDaCrianca.trim() !== '' && r.ano.trim() !== '' && r.autorizo)
  const quem = [
    { crianca: false, nome: 'Eu mesmo', desc: 'Tenho 12 anos ou mais' },
    {
      crianca: true,
      nome: 'Uma criança',
      desc: 'Filho, filha ou aluno com menos de 12 anos. A conta fica no nome do adulto.'
    }
  ]
  const nome = r.nomeDaCrianca.trim() || 'a criança'
  return (
    <Tela abas={false}>
      <Etapa passo={2} />
      <Rotulo tom="medio" style={{ fontSize: 12, marginTop: 8 }}>
        Antes de começar
      </Rotulo>
      <Cabecalho titulo="Quem vai estudar?" />
      <View style={{ gap: 10 }} accessibilityRole="radiogroup">
        {quem.map((q) => (
          <Opcao
            key={q.nome}
            rotulo={q.nome}
            marcada={r.crianca === q.crianca}
            aoTocar={() => mudar({ crianca: q.crianca })}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Texto style={{ fontSize: 17 }}>{q.nome}</Texto>
              <Texto tom="fraco" style={{ fontSize: 14, lineHeight: 19 }}>
                {q.desc}
              </Texto>
            </View>
          </Opcao>
        ))}
      </View>
      {r.crianca ? (
        <>
          <View style={estilos.linha}>
            <Campo
              rotulo="Nome"
              placeholder="Ex.: Gabriel"
              value={r.nomeDaCrianca}
              onChangeText={(nomeDaCrianca) => mudar({ nomeDaCrianca })}
              maxLength={40}
              style={{ flex: 3 }}
            />
            <Campo
              rotulo="Ano"
              placeholder="Ex.: 4º ano"
              value={r.ano}
              onChangeText={(ano) => mudar({ ano })}
              maxLength={20}
              style={{ flex: 2 }}
            />
          </View>
          <View style={estilos.sugestoes}>
            {ANOS.map((a) => {
              const on = r.ano.trim() === a
              return (
                <Pressable
                  key={a}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => mudar({ ano: a })}
                  style={({ pressed }) => [
                    estilos.sugestao,
                    {
                      borderColor: on ? t.bordaForte : t.borda,
                      backgroundColor: on ? t.destaqueFundo : 'transparent',
                      opacity: pressed ? 0.8 : 1
                    }
                  ]}
                >
                  <Texto style={{ fontSize: 14, color: on ? t.destaque : t.medio }}>{a}</Texto>
                </Pressable>
              )
            })}
          </View>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: r.autorizo }}
            aria-checked={r.autorizo}
            accessibilityLabel={`Sou mãe, pai ou responsável por ${nome} e autorizo`}
            onPress={() => mudar({ autorizo: !r.autorizo })}
            style={[estilos.autoriza, { borderColor: t.borda, backgroundColor: t.painel }]}
          >
            <View
              style={[
                estilos.caixinha,
                r.autorizo
                  ? { borderColor: t.verde, backgroundColor: t.verde }
                  : { borderColor: t.fraco }
              ]}
            >
              {r.autorizo ? (
                <Icone
                  nome="feito"
                  cor={t.nome === 'escuro' ? '#02161A' : '#FFFFFF'}
                  tamanho={14}
                />
              ) : null}
            </View>
            <Texto style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>
              Sou mãe, pai ou responsável por {nome} e autorizo o app a guardar o que {nome} estudar
              nesta conta, que é minha.{' '}
              <Texto
                tom="destaque"
                style={{ fontSize: 14, lineHeight: 20 }}
                accessibilityRole="link"
                onPress={() => router.push('/privacidade')}
              >
                Como cuidamos dos dados
              </Texto>
            </Texto>
          </Pressable>
          <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 19 }}>
            Na conta de criança: letra maior, sem compartilhar e sem links para fora. Só o nome e o
            ano ficam guardados.
          </Texto>
        </>
      ) : null}
      <View style={{ flex: 1, minHeight: 12 }} />
      <Botao
        titulo="Continuar"
        desligado={!pronto}
        aoTocar={() => router.push('/cadastro/ritmo')}
      />
    </Tela>
  )
}

/** por conta própria: o assunto, para quê, o que já sabe e se estuda de fone */
function PorContaPropria(): React.JSX.Element {
  const { t } = useTema()
  const { r, mudar } = useRascunho()
  const pronto = r.titulo.trim() !== ''
  return (
    <Tela abas={false}>
      <Etapa passo={2} />
      <Cabecalho titulo="O que você quer aprender?" />
      <View style={{ gap: 8 }}>
        <Campo
          rotulo="Assunto"
          placeholder="Ex.: Inglês, Excel, frações"
          value={r.titulo}
          onChangeText={(titulo) => mudar({ titulo })}
          maxLength={60}
        />
        <View style={estilos.sugestoes}>
          {SUGESTOES_LIVRES.map((s) => {
            const on = r.titulo.trim() === s
            return (
              <Pressable
                key={s}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => mudar({ titulo: s })}
                style={({ pressed }) => [
                  estilos.sugestao,
                  {
                    borderColor: on ? t.bordaForte : t.borda,
                    backgroundColor: on ? t.destaqueFundo : 'transparent',
                    opacity: pressed ? 0.8 : 1
                  }
                ]}
              >
                <Texto style={{ fontSize: 14, color: on ? t.destaque : t.medio }}>{s}</Texto>
              </Pressable>
            )
          })}
        </View>
      </View>
      <Campo
        rotulo="Para quê? (opcional)"
        placeholder="Ex.: atender cliente estrangeiro na loja"
        value={r.paraQue}
        onChangeText={(paraQue) => mudar({ paraQue })}
        maxLength={120}
      />
      <View style={{ gap: 6 }}>
        <Rotulo tom="medio" style={{ fontSize: 12 }}>
          Você já sabe
        </Rotulo>
        <View style={estilos.linha} accessibilityRole="radiogroup">
          {NIVEIS_LIVRES.map((n, i) => (
            <View key={n.botao} style={{ flex: 1 }}>
              <Opcao
                rotulo={`${n.botao}: ${n.desc}`}
                marcada={r.nivel === i}
                aoTocar={() => mudar({ nivel: i as NivelLivre })}
              >
                <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                  <Texto style={{ fontSize: 15, color: r.nivel === i ? t.destaque : t.texto }}>
                    {n.botao}
                  </Texto>
                  <Texto tom="fraco" style={{ fontSize: 12, lineHeight: 16 }}>
                    {n.desc}
                  </Texto>
                </View>
              </Opcao>
            </View>
          ))}
        </View>
      </View>
      <View style={[estilos.fone, { borderColor: t.borda, backgroundColor: t.painel }]}>
        <Icone nome="fone" cor={t.destaque} tamanho={22} />
        <View style={{ flex: 1, gap: 2 }}>
          <Texto style={{ fontSize: 16 }}>Estudo andando, de fone</Texto>
          <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
            A voz lê a questão e a resolução. Dá para ligar e desligar na hora.
          </Texto>
        </View>
        <Chave
          ligada={r.ouvir}
          aoMudar={(ouvir) => mudar({ ouvir })}
          rotulo="Estudo andando, de fone"
        />
      </View>
      <View style={{ flex: 1, minHeight: 12 }} />
      <Botao
        titulo="Continuar"
        desligado={!pronto}
        aoTocar={() => router.push('/cadastro/ritmo')}
      />
    </Tela>
  )
}

/** qual prova, quando e com qual nota mínima */
function DaProva(): React.JSX.Element {
  const { t } = useTema()
  const { r, mudar } = useRascunho()
  const [busca, setBusca] = useState('')
  const [manual, setManual] = useState(r.tipo !== 'concurso' || (!r.catalogoId && !!r.titulo))
  const tipo = r.tipo === 'livre' || r.tipo === 'escola' || !r.tipo ? 'concurso' : r.tipo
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
  sugestoes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sugestao: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1
  },
  fone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: RAIO.grande,
    borderWidth: 1
  },
  outro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: RAIO.grande,
    borderWidth: 1,
    borderStyle: 'dashed'
  },
  mais: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  autoriza: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 14,
    borderRadius: RAIO.grande,
    borderWidth: 1
  },
  caixinha: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1
  }
})
