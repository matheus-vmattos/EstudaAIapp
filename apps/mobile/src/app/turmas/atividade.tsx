import {
  lerAtividadeDaIa,
  pedidoDeAtividade,
  questaoEscrita,
  QUANTAS_NA_ATIVIDADE
} from '@estudaai/core/turmas'
import type { Questao } from '@estudaai/core/tipos'
import * as Clipboard from 'expo-clipboard'
import * as Linking from 'expo-linking'
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { useState } from 'react'
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native'
import { Campo } from '../../componentes/Formulario'
import { IAS } from '../../componentes/GerarComIa'
import { Icone } from '../../componentes/Icone'
import { Botao, Painel } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto } from '../../componentes/Texto'
import { Abas, Secundario, Topo } from '../../componentes/Turmas'
import { criarAtividade, useTurmas } from '../../dados/Turmas'
import { useTema } from '../../tema/TemaProvider'
import { FONTES, RAIO } from '../../tema/tokens'

type Modo = 'ia' | 'escrever'
type Prazo = 'sem' | '3' | '7'
const LETRAS = ['A', 'B', 'C', 'D', 'E']

const prazoEm = (p: Prazo): string | null => {
  if (p === 'sem') return null
  const d = new Date(Date.now() + Number(p) * 86_400_000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Nova atividade (tela 3 do professor): gerar com a IA dele ou escrever as
 *  questões; ver o que entrou e publicar para a turma. */
export default function NovaAtividade(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { turma: turmaId } = useLocalSearchParams<{ turma: string }>()
  const { turmas, recarregar } = useTurmas()
  const turma = turmas?.find((x) => x.id === turmaId && x.papel === 'professor')
  const [nome, setNome] = useState('')
  const [prazo, setPrazo] = useState<Prazo>('7')
  const [questoes, setQuestoes] = useState<Questao[]>([])
  const [modo, setModo] = useState<Modo>('ia')
  const [erro, setErro] = useState<string | null>(null)
  const [indo, setIndo] = useState(false)

  if (turmas && !turma) return <Redirect href={'/turmas' as Href} />

  const publicar = async (): Promise<void> => {
    if (!turma) return
    if (!nome.trim()) {
      setErro('Dê um nome à atividade.')
      return
    }
    setIndo(true)
    const ok = await criarAtividade({ turmaId: turma.id, nome, questoes, prazo: prazoEm(prazo) })
    setIndo(false)
    if (!ok) {
      setErro('Não deu para publicar. Confira a internet e tente de novo.')
      return
    }
    recarregar()
    router.back()
  }

  return (
    <Tela abas={false}>
      <Topo titulo="Nova atividade" />
      <Texto tom="fraco" style={{ fontSize: 13, marginTop: -8 }}>
        para {turma?.nome ?? '…'}
      </Texto>
      <Campo
        rotulo="Nome da atividade"
        placeholder="Multiplicação de frações"
        value={nome}
        onChangeText={(v) => {
          setNome(v)
          setErro(null)
        }}
        maxLength={120}
      />
      <View style={{ gap: 6 }}>
        <Rotulo tom="medio" style={{ fontSize: 12 }}>
          Prazo
        </Rotulo>
        <Abas<Prazo>
          rotulo="Prazo"
          atual={prazo}
          mudar={setPrazo}
          opcoes={[
            { valor: 'sem', nome: 'Sem prazo' },
            { valor: '3', nome: 'Em 3 dias' },
            { valor: '7', nome: 'Em 7 dias' }
          ]}
        />
      </View>

      {questoes.length ? (
        <Painel style={{ gap: 6 }}>
          <Rotulo tom="fraco" style={{ fontSize: 12 }}>
            {questoes.length === 1 ? '1 questão' : `${questoes.length} questões`}
          </Rotulo>
          {questoes.map((q, i) => (
            <View key={i} style={[estilos.questao, { borderBottomColor: t.borda }]}>
              <Numero tom="fraco" style={{ width: 22, fontSize: 13 }}>
                {i + 1}.
              </Numero>
              <View style={{ flex: 1 }}>
                <Texto style={{ fontSize: 14, lineHeight: 20 }} numberOfLines={2}>
                  {q.enunciado}
                </Texto>
                <Texto tom="verde" style={{ fontSize: 12 }}>
                  certa: {q.gabarito}) {q.alternativas.find((a) => a.letra === q.gabarito)?.texto}
                </Texto>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Tirar a questão ${i + 1}`}
                hitSlop={6}
                onPress={() => setQuestoes((qs) => qs.filter((_, j) => j !== i))}
                style={estilos.tirar}
              >
                <Icone nome="fechar" cor={t.fraco} tamanho={18} />
              </Pressable>
            </View>
          ))}
        </Painel>
      ) : null}

      <Rotulo tom="medio" style={{ fontSize: 12 }}>
        {questoes.length ? 'Pôr mais questões' : 'As questões'}
      </Rotulo>
      <Abas<Modo>
        rotulo="Como pôr as questões"
        atual={modo}
        mudar={setModo}
        opcoes={[
          { valor: 'ia', nome: 'Gerar com a sua IA' },
          { valor: 'escrever', nome: 'Escrever' }
        ]}
      />
      {modo === 'ia' ? (
        <GerarComIa
          temaInicial={nome}
          aoChegar={(qs, tema) => {
            setQuestoes((atual) => [...atual, ...qs].slice(0, 60))
            if (!nome.trim() && tema) setNome(tema)
          }}
        />
      ) : (
        <EscreverQuestao aoPor={(q) => setQuestoes((atual) => [...atual, q].slice(0, 60))} />
      )}

      {erro ? <Texto tom="vermelho">{erro}</Texto> : null}
      <Botao
        titulo={
          indo
            ? 'Publicando…'
            : questoes.length
              ? `Publicar ${questoes.length} ${questoes.length === 1 ? 'questão' : 'questões'}`
              : 'Publicar'
        }
        desligado={indo || !questoes.length}
        aoTocar={() => void publicar()}
      />
      <Texto tom="fraco" style={{ fontSize: 12, lineHeight: 17, textAlign: 'center' }}>
        A turma toda recebe. O gabarito só aparece para o aluno depois que ele entrega.
      </Texto>
    </Tela>
  )
}

function GerarComIa({
  temaInicial,
  aoChegar
}: {
  temaInicial: string
  aoChegar: (q: Questao[], tema: string) => void
}): React.JSX.Element {
  const { t } = useTema()
  const [tema, setTema] = useState('')
  const [publico, setPublico] = useState('')
  const [quantas, setQuantas] = useState<number>(10)
  const [copiado, setCopiado] = useState(false)
  const [colado, setColado] = useState('')
  const [aviso, setAviso] = useState<{ tom: 'verde' | 'vermelho'; texto: string } | null>(null)
  const temaFinal = tema.trim() || temaInicial.trim()

  const copiar = async (): Promise<void> => {
    if (!temaFinal) {
      setAviso({ tom: 'vermelho', texto: 'Escreva o tema (ou o nome da atividade) primeiro.' })
      return
    }
    await Clipboard.setStringAsync(
      pedidoDeAtividade({ tema: temaFinal, quantidade: quantas, publico })
    )
    setCopiado(true)
    setAviso(null)
  }
  const ler = (texto: string): void => {
    const r = lerAtividadeDaIa(texto)
    if (!r.ok) {
      setAviso({ tom: 'vermelho', texto: r.erro })
      return
    }
    aoChegar(r.questoes, r.tema)
    setColado('')
    setAviso({
      tom: 'verde',
      texto: `${r.questoes.length === 1 ? 'Entrou 1 questão' : `Entraram ${r.questoes.length} questões`}. Confira a lista acima e publique.`
    })
  }

  return (
    <Painel style={{ gap: 12 }}>
      <Campo
        rotulo="Tema"
        placeholder={temaInicial || 'Multiplicação de frações'}
        value={tema}
        onChangeText={setTema}
        maxLength={200}
      />
      <Campo
        rotulo="Para quem"
        placeholder="alunos do 8º ano"
        value={publico}
        onChangeText={setPublico}
        maxLength={120}
      />
      <Abas<string>
        rotulo="Quantas questões"
        atual={String(quantas)}
        mudar={(v) => setQuantas(Number(v))}
        opcoes={QUANTAS_NA_ATIVIDADE.map((n) => ({ valor: String(n), nome: `${n} questões` }))}
      />
      <Secundario
        titulo={copiado ? 'Pedido copiado' : '1. Copiar o pedido'}
        icone={copiado ? 'feito' : 'copiar'}
        aoTocar={() => void copiar()}
      />
      {copiado ? (
        <>
          <Texto tom="medio" style={{ fontSize: 14, lineHeight: 20 }}>
            2. Abra a sua IA, cole o pedido e envie (a conta grátis serve).
          </Texto>
          <View style={estilos.dupla}>
            {IAS.map((ia) => (
              <View key={ia.url} style={{ flex: 1 }}>
                <Secundario titulo={ia.nome} aoTocar={() => void Linking.openURL(ia.url)} />
              </View>
            ))}
          </View>
          <Texto tom="medio" style={{ fontSize: 14, lineHeight: 20 }}>
            3. Copie a resposta inteira da IA e volte aqui.
          </Texto>
          <Botao
            titulo="Colar a resposta"
            aoTocar={() =>
              void Clipboard.getStringAsync()
                .then(ler)
                .catch(() =>
                  setAviso({ tom: 'vermelho', texto: 'Não deu para ler. Cole no campo abaixo.' })
                )
            }
          />
          <TextInput
            value={colado}
            onChangeText={(v) => {
              setColado(v)
              if (v.trim().length > 40) ler(v)
            }}
            multiline
            placeholder="ou cole a resposta aqui"
            placeholderTextColor={t.fraco}
            accessibilityLabel="Resposta da IA"
            style={[
              estilos.colar,
              { color: t.texto, borderColor: t.borda, backgroundColor: t.painel },
              Platform.OS === 'web' && SEM_CONTORNO
            ]}
          />
        </>
      ) : null}
      {aviso ? (
        <Texto tom={aviso.tom} style={{ fontSize: 14, lineHeight: 20 }}>
          {aviso.texto}
        </Texto>
      ) : null}
    </Painel>
  )
}

function EscreverQuestao({ aoPor }: { aoPor: (q: Questao) => void }): React.JSX.Element {
  const { t } = useTema()
  const [enunciado, setEnunciado] = useState('')
  const [alts, setAlts] = useState(['', '', '', '', ''])
  const [gabarito, setGabarito] = useState<string | null>(null)
  const [comentario, setComentario] = useState('')
  const [erro, setErro] = useState<string | null>(null)

  const por = (): void => {
    const r = questaoEscrita({ enunciado, alternativas: alts, gabarito, comentario })
    if (!r.ok) {
      setErro(r.erro)
      return
    }
    aoPor(r.questao)
    setEnunciado('')
    setAlts(['', '', '', '', ''])
    setGabarito(null)
    setComentario('')
    setErro(null)
  }

  return (
    <Painel style={{ gap: 10 }}>
      <Campo
        rotulo="Enunciado"
        placeholder="Quanto é 2/3 × 4/5?"
        value={enunciado}
        onChangeText={setEnunciado}
        multiline
        maxLength={3000}
      />
      <Rotulo tom="medio" style={{ fontSize: 12 }}>
        Alternativas · toque na letra certa
      </Rotulo>
      {LETRAS.map((l, i) => {
        const certa = gabarito === l
        return (
          <View key={l} style={estilos.alternativa}>
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: certa }}
              aria-checked={certa}
              accessibilityLabel={`Marcar ${l} como a certa`}
              onPress={() => setGabarito(l)}
              style={[
                estilos.letra,
                certa
                  ? { backgroundColor: t.verde, borderColor: t.verde }
                  : { borderColor: t.borda, backgroundColor: t.painel }
              ]}
            >
              <Texto style={{ fontFamily: FONTES.titulo, color: certa ? '#05230F' : t.medio }}>
                {l}
              </Texto>
            </Pressable>
            <TextInput
              value={alts[i]}
              onChangeText={(v) => setAlts((a) => a.map((x, j) => (j === i ? v : x)))}
              placeholder={`alternativa ${l}`}
              placeholderTextColor={t.fraco}
              accessibilityLabel={`Alternativa ${l}`}
              maxLength={500}
              style={[
                estilos.campoDaAlternativa,
                {
                  color: t.texto,
                  borderColor: certa ? t.verde : t.borda,
                  backgroundColor: t.painel
                },
                Platform.OS === 'web' && SEM_CONTORNO
              ]}
            />
          </View>
        )
      })}
      <Campo
        rotulo="Comentário (opcional)"
        placeholder="por que é essa; o aluno vê depois de entregar"
        value={comentario}
        onChangeText={setComentario}
        multiline
        maxLength={1000}
      />
      {erro ? (
        <Texto tom="vermelho" style={{ fontSize: 14 }}>
          {erro}
        </Texto>
      ) : null}
      <Secundario titulo="Pôr na atividade" icone="mais" aoTocar={por} />
    </Painel>
  )
}

const SEM_CONTORNO = { outlineStyle: 'none' } as object

const estilos = StyleSheet.create({
  questao: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'flex-start',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth
  },
  tirar: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginTop: -8 },
  dupla: { flexDirection: 'row', gap: 8 },
  colar: {
    minHeight: 80,
    borderWidth: 1,
    borderRadius: RAIO.medio,
    padding: 12,
    fontFamily: FONTES.texto,
    fontSize: 14,
    textAlignVertical: 'top'
  },
  alternativa: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  letra: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center'
  },
  campoDaAlternativa: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontFamily: FONTES.texto,
    fontSize: 15
  }
})
