import { useRouter, type Href } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { Campo, Chave } from '../../componentes/Formulario'
import { Botao, Painel } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Texto } from '../../componentes/Texto'
import { Topo } from '../../componentes/Turmas'
import { useTurmas } from '../../dados/Turmas'

/** Nova turma (tela 2): o nome e quem entra. O convite aparece na turma,
 *  logo depois de criar. */
export default function NovaTurma(): React.JSX.Element {
  const router = useRouter()
  const { criar } = useTurmas()
  const [nome, setNome] = useState('')
  const [aprovar, setAprovar] = useState(true)
  const [vence, setVence] = useState(true)
  const [indo, setIndo] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const salvar = async (): Promise<void> => {
    if (!nome.trim()) {
      setErro('Dê um nome à turma, como "Matemática · 8º B".')
      return
    }
    setIndo(true)
    const r = await criar({ nome, aprovar, venceDias: vence ? 7 : null })
    setIndo(false)
    if (!r.ok) {
      setErro(r.erro)
      return
    }
    router.replace({
      pathname: '/turmas/[id]',
      params: { id: r.valor.id, convite: '1' }
    } as unknown as Href)
  }

  return (
    <Tela abas={false}>
      <Topo titulo="Nova turma" />
      <Campo
        rotulo="Nome da turma"
        placeholder="Matemática · 8º B"
        value={nome}
        onChangeText={(v) => {
          setNome(v)
          setErro(null)
        }}
        maxLength={80}
        autoFocus
        erro={erro}
        returnKeyType="done"
        onSubmitEditing={() => void salvar()}
      />
      <Painel style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Texto style={{ fontSize: 15 }}>Eu aprovo quem entra</Texto>
            <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
              {aprovar
                ? 'Cada pedido aparece para você aceitar.'
                : 'Quem tiver o convite entra direto.'}
            </Texto>
          </View>
          <Chave ligada={aprovar} aoMudar={setAprovar} rotulo="Eu aprovo quem entra" />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Texto style={{ fontSize: 15 }}>Convite vence em 7 dias</Texto>
            <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
              {vence ? 'Depois você gera outro na turma.' : 'O convite vale até você trocar.'}
            </Texto>
          </View>
          <Chave ligada={vence} aoMudar={setVence} rotulo="Convite vence em 7 dias" />
        </View>
      </Painel>
      <Botao
        titulo={indo ? 'Criando…' : 'Criar turma'}
        desligado={indo}
        aoTocar={() => void salvar()}
      />
    </Tela>
  )
}
