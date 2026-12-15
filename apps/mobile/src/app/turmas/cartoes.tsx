import { cartoesDoTexto, type CartaoSimples } from '@estudaai/core/turmas'
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { useEffect, useState } from 'react'
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native'
import { Campo } from '../../componentes/Formulario'
import { Icone } from '../../componentes/Icone'
import { Botao, Painel } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto } from '../../componentes/Texto'
import { Abas, Secundario, Topo } from '../../componentes/Turmas'
import { useSessao } from '../../dados/Sessao'
import { lerTurmaDoAluno, lerTurmaDoProfessor, useTurmas } from '../../dados/Turmas'
import { useTema } from '../../tema/TemaProvider'
import { FONTES, RAIO } from '../../tema/tokens'

type Para = 'turma' | 'um'

/** Novo grupo de cartões (tela 3 do aluno): o nome, os cartões (um a um
 *  ou colados de uma vez) e para quem vai: a turma toda ou um colega. */
export default function NovoGrupo(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { turma: turmaId } = useLocalSearchParams<{ turma: string }>()
  const { sessao } = useSessao()
  const { turmas, mandarCartoes } = useTurmas()
  const turma = turmas?.find((x) => x.id === turmaId)
  const [nome, setNome] = useState('')
  const [cartoes, setCartoes] = useState<CartaoSimples[]>([{ frente: '', verso: '' }])
  const [para, setPara] = useState<Para>('turma')
  const [colegas, setColegas] = useState<{ user_id: string; apelido: string }[]>([])
  const [quem, setQuem] = useState<string | null>(null)
  const [colar, setColar] = useState(false)
  const [colado, setColado] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [indo, setIndo] = useState(false)

  useEffect(() => {
    if (!turma) return
    const eu = sessao?.user.id
    void (
      turma.papel === 'professor'
        ? lerTurmaDoProfessor(turma.id).then(
            (d) => d?.membros.filter((m) => m.situacao === 'dentro') ?? []
          )
        : lerTurmaDoAluno(turma.id).then((d) => d?.colegas ?? [])
    ).then((ms) => setColegas(ms.filter((m) => m.user_id !== eu)))
  }, [turma, sessao?.user.id])

  if (turmas && !turma) return <Redirect href={'/turmas' as Href} />

  const prontos = cartoes.filter((c) => c.frente.trim() && c.verso.trim())
  const mudar = (i: number, lado: keyof CartaoSimples, v: string): void => {
    setCartoes((cs) => {
      const novos = cs.map((c, j) => (j === i ? { ...c, [lado]: v } : c))
      // sempre um cartão vazio no fim, para o próximo
      const ultimo = novos[novos.length - 1]
      return ultimo.frente.trim() || ultimo.verso.trim()
        ? [...novos, { frente: '', verso: '' }].slice(0, 101)
        : novos
    })
    setErro(null)
  }
  const porColados = (): void => {
    const r = cartoesDoTexto(colado)
    if (!r.cartoes.length) {
      setErro('Escreva um cartão por linha: pergunta = resposta.')
      return
    }
    setCartoes([...prontos, ...r.cartoes, { frente: '', verso: '' }].slice(0, 101))
    setColado('')
    setColar(false)
    setErro(r.fora ? `${r.fora} linha(s) sem "=" ficaram de fora.` : null)
  }

  const mandar = async (): Promise<void> => {
    if (!turma) return
    if (!nome.trim()) return setErro('Dê um nome ao grupo, como "Frações".')
    if (!prontos.length) return setErro('Escreva pelo menos um cartão (frente e verso).')
    if (para === 'um' && !quem) return setErro('Escolha o colega.')
    setIndo(true)
    const ok = await mandarCartoes({
      turmaId: turma.id,
      paraId: para === 'um' ? quem : null,
      nome,
      cartoes: prontos.slice(0, 100)
    })
    setIndo(false)
    if (!ok) return setErro('Não deu para mandar. Confira a internet e tente de novo.')
    router.back()
  }

  return (
    <Tela abas={false}>
      <Topo titulo="Novo grupo de cartões" />
      <Texto tom="fraco" style={{ fontSize: 13, marginTop: -8 }}>
        {turma?.nome ?? '…'}
      </Texto>
      <Campo
        rotulo="Nome do grupo"
        placeholder="Frações"
        value={nome}
        onChangeText={(v) => {
          setNome(v)
          setErro(null)
        }}
        maxLength={80}
      />

      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Rotulo tom="medio" style={{ flex: 1, fontSize: 12 }}>
          {`Cartões · ${prontos.length}`}
        </Rotulo>
        <Pressable
          accessibilityRole="button"
          onPress={() => setColar((v) => !v)}
          style={estilos.link}
          hitSlop={6}
        >
          <Texto tom="destaque" style={{ fontSize: 14 }}>
            {colar ? 'Escrever um a um' : 'Colar vários de uma vez'}
          </Texto>
        </Pressable>
      </View>

      {colar ? (
        <Painel style={{ gap: 10 }}>
          <Texto tom="medio" style={{ fontSize: 14, lineHeight: 20 }}>
            Um cartão por linha: a pergunta, um =, a resposta.
          </Texto>
          <TextInput
            value={colado}
            onChangeText={setColado}
            multiline
            placeholder={'2/3 × 4/5 = 8/15\n1/2 × 3/4 = 3/8'}
            placeholderTextColor={t.fraco}
            accessibilityLabel="Cartões, um por linha"
            style={[
              estilos.colar,
              { color: t.texto, borderColor: t.borda, backgroundColor: t.painel },
              Platform.OS === 'web' && SEM_CONTORNO
            ]}
          />
          <Secundario titulo="Pôr os cartões" icone="mais" aoTocar={porColados} />
        </Painel>
      ) : (
        cartoes.map((c, i) => (
          <Painel key={i} style={{ gap: 6, padding: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Numero tom="fraco" style={{ flex: 1 }}>
                cartão {i + 1}
              </Numero>
              {cartoes.length > 1 && (c.frente || c.verso) ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Tirar o cartão ${i + 1}`}
                  onPress={() => setCartoes((cs) => cs.filter((_, j) => j !== i))}
                  hitSlop={8}
                >
                  <Icone nome="fechar" cor={t.fraco} tamanho={16} />
                </Pressable>
              ) : null}
            </View>
            <TextInput
              value={c.frente}
              onChangeText={(v) => mudar(i, 'frente', v)}
              placeholder="Frente: a pergunta"
              placeholderTextColor={t.fraco}
              accessibilityLabel={`Frente do cartão ${i + 1}`}
              multiline
              maxLength={600}
              style={[
                estilos.lado,
                { color: t.texto, borderBottomColor: t.borda },
                Platform.OS === 'web' && SEM_CONTORNO
              ]}
            />
            <TextInput
              value={c.verso}
              onChangeText={(v) => mudar(i, 'verso', v)}
              placeholder="Verso: a resposta"
              placeholderTextColor={t.fraco}
              accessibilityLabel={`Verso do cartão ${i + 1}`}
              multiline
              maxLength={1200}
              style={[
                estilos.lado,
                { color: t.medio, borderBottomColor: 'transparent' },
                Platform.OS === 'web' && SEM_CONTORNO
              ]}
            />
          </Painel>
        ))
      )}

      <Rotulo tom="medio" style={{ fontSize: 12 }}>
        Mandar para
      </Rotulo>
      <Abas<Para>
        rotulo="Mandar para"
        atual={para}
        mudar={setPara}
        opcoes={[
          { valor: 'turma', nome: 'A turma toda' },
          { valor: 'um', nome: 'Um colega' }
        ]}
      />
      {para === 'um' ? (
        colegas.length ? (
          <View style={estilos.colegas}>
            {colegas.map((m) => {
              const on = quem === m.user_id
              return (
                <Pressable
                  key={m.user_id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  aria-checked={on}
                  onPress={() => setQuem(m.user_id)}
                  style={[
                    estilos.colega,
                    on
                      ? { borderColor: t.bordaForte, backgroundColor: t.destaqueFundo }
                      : { borderColor: t.borda, backgroundColor: t.painel }
                  ]}
                >
                  <Texto tom={on ? 'destaque' : 'texto'} style={{ fontSize: 15 }}>
                    {m.apelido}
                  </Texto>
                </Pressable>
              )
            })}
          </View>
        ) : (
          <Texto tom="medio" style={{ fontSize: 14 }}>
            Ainda não há colegas na turma.
          </Texto>
        )
      ) : null}

      {erro ? <Texto tom="vermelho">{erro}</Texto> : null}
      <Botao
        titulo={
          indo
            ? 'Mandando…'
            : `Mandar ${prontos.length || ''} ${prontos.length === 1 ? 'cartão' : 'cartões'}`
        }
        desligado={indo}
        aoTocar={() => void mandar()}
      />
      <Texto tom="fraco" style={{ fontSize: 12, lineHeight: 17, textAlign: 'center' }}>
        Os cartões entram na revisão de quem recebe.{' '}
        {turma?.papel === 'aluno'
          ? `${turma.professor ?? 'O professor'} também vê e pode tirar.`
          : ''}
      </Texto>
    </Tela>
  )
}

const SEM_CONTORNO = { outlineStyle: 'none' } as object

const estilos = StyleSheet.create({
  link: { minHeight: 44, justifyContent: 'center' },
  colar: {
    minHeight: 120,
    borderWidth: 1,
    borderRadius: RAIO.medio,
    padding: 12,
    fontFamily: FONTES.texto,
    fontSize: 15,
    textAlignVertical: 'top'
  },
  lado: {
    fontFamily: FONTES.texto,
    fontSize: 16,
    minHeight: 44,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth
  },
  colegas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  colega: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1,
    justifyContent: 'center'
  }
})
