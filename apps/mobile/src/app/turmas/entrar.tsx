import { apelidoSugerido, codigoDoTexto, codigoNaTela } from '@estudaai/core/turmas'
import * as Clipboard from 'expo-clipboard'
import { useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { Campo } from '../../componentes/Formulario'
import { Icone } from '../../componentes/Icone'
import { Botao, Painel } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Rotulo, Texto, Titulo } from '../../componentes/Texto'
import { Secundario, Topo } from '../../componentes/Turmas'
import { useSessao } from '../../dados/Sessao'
import { useTurmas, type Convite } from '../../dados/Turmas'
import { supabase } from '../../dados/supabase'
import { useTema } from '../../tema/TemaProvider'

/** Entrar com convite (lado do aluno, tela 1): o código (ou o link), quem
 *  convidou, como a turma vai te ver e o que o professor vê. */
export default function Entrar(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const params = useLocalSearchParams<{ codigo?: string }>()
  const { sessao } = useSessao()
  const { verConvite, entrar, guardarConvite } = useTurmas()
  const [texto, setTexto] = useState(params.codigo ?? '')
  const [convite, setConvite] = useState<Convite | null>(null)
  const [olhando, setOlhando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [apelido, setApelido] = useState('')
  const [indo, setIndo] = useState(false)
  const [feito, setFeito] = useState<'pedido' | null>(null)
  const codigo = codigoDoTexto(texto)

  // o convite do link já foi usado: não abre de novo
  useEffect(() => {
    guardarConvite(null)
  }, [guardarConvite])

  // o nome do perfil vira a sugestão de apelido
  useEffect(() => {
    const id = sessao?.user.id
    if (!id) return
    void supabase
      .from('perfis')
      .select('nome')
      .eq('user_id', id)
      .maybeSingle()
      .then(({ data }) => {
        const nome = (data as { nome?: string } | null)?.nome ?? ''
        setApelido((a) => a || apelidoSugerido(nome))
      })
  }, [sessao?.user.id])

  // código completo: busca a turma
  useEffect(() => {
    setConvite(null)
    setErro(null)
    if (!codigo) return
    let vale = true
    setOlhando(true)
    void verConvite(codigo).then((r) => {
      if (!vale) return
      setOlhando(false)
      if (!r.ok) setErro(r.erro)
      else if (!r.valor) setErro('Não achei turma com esse código. Confira com o professor.')
      else setConvite(r.valor)
    })
    return () => {
      vale = false
    }
  }, [codigo, verConvite])

  const pedir = async (): Promise<void> => {
    if (!codigo || !convite) return
    if (!apelido.trim()) {
      setErro('Escreva como a turma vai te ver.')
      return
    }
    setIndo(true)
    const r = await entrar(codigo, apelido)
    setIndo(false)
    if (!r.ok) {
      setErro(r.erro)
      return
    }
    if (r.valor.situacao === 'dentro') router.replace(`/turmas/${r.valor.turma_id}` as Href)
    else setFeito('pedido')
  }

  if (feito) {
    return (
      <Tela abas={false}>
        <Topo titulo="Entrar com convite" />
        <View style={{ gap: 14, marginTop: 30, alignItems: 'center' }}>
          <Icone nome="feito" cor={t.verde} tamanho={44} />
          <Titulo style={{ fontSize: 26, textAlign: 'center' }}>Pedido enviado</Titulo>
          <Texto tom="medio" style={{ textAlign: 'center' }}>
            Quando {convite?.professor ?? 'o professor'} aceitar, {convite?.nome} aparece no seu
            Início, com as atividades.
          </Texto>
        </View>
        <Botao titulo="Voltar ao Início" aoTocar={() => router.replace('/' as Href)} />
      </Tela>
    )
  }

  return (
    <Tela abas={false}>
      <Topo titulo="Entrar com convite" />
      <Campo
        rotulo="Código ou link do convite"
        placeholder="K7Q2-MB3X"
        value={texto}
        onChangeText={setTexto}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={300}
        autoFocus={!params.codigo}
      />
      {!convite ? (
        <Secundario
          titulo="Colar o que o professor mandou"
          icone="colar"
          aoTocar={() => void Clipboard.getStringAsync().then((c) => c && setTexto(c))}
        />
      ) : null}
      {olhando ? <ActivityIndicator color={t.destaque} /> : null}
      {erro ? <Texto tom="vermelho">{erro}</Texto> : null}
      {!codigo && texto.trim().length >= 8 && !erro ? (
        <Texto tom="ambar" style={{ fontSize: 14 }}>
          O código tem 8 letras e números, como {codigoNaTela('K7Q2MB3X')}.
        </Texto>
      ) : null}

      {convite ? (
        convite.sou_o_professor ? (
          <Painel>
            <Texto>Você é o professor de {convite.nome}. Mande este convite para os alunos.</Texto>
            <Botao
              titulo="Abrir a turma"
              aoTocar={() => router.replace(`/turmas/${convite.turma_id}` as Href)}
            />
          </Painel>
        ) : convite.situacao === 'dentro' ? (
          <Painel>
            <Texto>Você já está em {convite.nome}.</Texto>
            <Botao
              titulo="Abrir a turma"
              aoTocar={() => router.replace(`/turmas/${convite.turma_id}` as Href)}
            />
          </Painel>
        ) : convite.situacao === 'pedido' ? (
          <Painel>
            <Texto>
              Seu pedido para {convite.nome} já foi. Falta {convite.professor} aceitar.
            </Texto>
          </Painel>
        ) : convite.vencido ? (
          <Painel>
            <Texto tom="ambar">Este convite venceu. Peça um novo a {convite.professor}.</Texto>
          </Painel>
        ) : (
          <>
            <View style={{ gap: 4, alignItems: 'center', marginTop: 6 }}>
              <Texto tom="medio">{convite.professor} convidou você para</Texto>
              <Titulo style={{ fontSize: 28, textAlign: 'center' }}>{convite.nome}</Titulo>
            </View>
            <Campo
              rotulo="Como a turma vai te ver"
              placeholder="Seu nome ou apelido"
              value={apelido}
              onChangeText={setApelido}
              maxLength={40}
            />
            <Painel>
              <Rotulo tom="fraco" style={{ fontSize: 12 }}>
                O que {convite.professor} vê
              </Rotulo>
              <Texto tom="medio" style={{ fontSize: 14, lineHeight: 20 }}>
                Esse nome e os seus acertos nas atividades desta turma. O resto do seu estudo
                continua só seu.
              </Texto>
            </Painel>
            <Botao
              titulo={
                indo ? 'Entrando…' : convite.aprovar ? 'Pedir para entrar' : 'Entrar na turma'
              }
              desligado={indo}
              aoTocar={() => void pedir()}
            />
            {convite.aprovar ? (
              <Texto tom="fraco" style={{ textAlign: 'center', fontSize: 13 }}>
                {convite.professor} aprova e a turma aparece no seu Início.
              </Texto>
            ) : null}
          </>
        )
      ) : null}
    </Tela>
  )
}
