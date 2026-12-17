import { codigoNaTela } from '@estudaai/core/turmas'
import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  BackHandler,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View
} from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { Campo, Link } from '../componentes/Formulario'
import { Icone } from '../componentes/Icone'
import { Botao } from '../componentes/Painel'
import { Tela } from '../componentes/Tela'
import { Rotulo, Texto } from '../componentes/Texto'
import {
  criarConta,
  entrarCom,
  entrarComEmail,
  jaEntrouNesteAparelho,
  pedirNovaSenha,
  PROVEDORES,
  type Provedor
} from '../dados/auth'
import { useTurmas } from '../dados/Turmas'
import { useTema } from '../tema/TemaProvider'
import { FONTES, RAIO } from '../tema/tokens'

type Modo = 'inicio' | 'criar' | 'entrar'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Entrar ou criar conta. Depois daqui, o cadastro (objetivo, prova, ritmo). */
export default function Entrar(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const [modo, setModo] = useState<Modo>('inicio')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  // o convite de turma que trouxe a pessoa até aqui: vai junto no login e no
  // link de confirmação (que pode abrir em outro navegador)
  const { convitePendente } = useTurmas()
  // quem já entrou por este aparelho cai em "Entrar", não em "Criar conta"
  const [jaEntrou, setJaEntrou] = useState(false)
  useEffect(() => {
    void jaEntrouNesteAparelho().then(setJaEntrou)
  }, [])

  // do e-mail volta para a escolha (Google ou e-mail): pelo botão do topo e
  // pelo voltar do Android, que antes fechava o app
  const voltar = (): void => {
    setErro(null)
    setAviso(null)
    setModo('inicio')
  }
  useEffect(() => {
    // o voltar do Android (na web não existe e avisa no console)
    if (modo === 'inicio' || Platform.OS === 'web') return
    const s = BackHandler.addEventListener('hardwareBackPress', () => {
      voltar()
      return true
    })
    return () => s.remove()
  }, [modo])

  const emailOk = EMAIL.test(email.trim())
  const senhaOk = senha.length >= 8

  async function social(p: Provedor): Promise<void> {
    setErro(null)
    setOcupado(true)
    setErro(await entrarCom(p, convitePendente))
    setOcupado(false)
  }

  async function enviar(): Promise<void> {
    setErro(null)
    setAviso(null)
    setOcupado(true)
    if (modo === 'criar') {
      const r = await criarConta(email, senha, convitePendente)
      setErro(r.erro)
      if (!r.erro && r.confirmarEmail)
        setAviso(
          `Enviamos um link para ${email.trim()}. Toque nele para confirmar a conta${convitePendente ? ' e entrar na turma' : ''}.`
        )
    } else {
      setErro(await entrarComEmail(email, senha))
    }
    setOcupado(false)
  }

  async function esqueci(): Promise<void> {
    setErro(null)
    setAviso(null)
    setOcupado(true)
    const e = await pedirNovaSenha(email)
    setOcupado(false)
    if (e) setErro(e)
    else
      setAviso(
        `Enviamos um link para ${email.trim()}. Abra-o neste aparelho para escolher a senha nova.`
      )
  }

  return (
    <Tela abas={false}>
      {modo !== 'inicio' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          onPress={voltar}
          style={estilos.voltar}
        >
          <Icone nome="voltar" cor={t.texto} />
        </Pressable>
      ) : null}
      <View style={[estilos.marca, modo !== 'inicio' && { paddingTop: 0 }]}>
        <View
          style={[estilos.selo, { borderColor: t.bordaForte, backgroundColor: t.destaqueFundo }]}
        >
          <Icone nome="marca" cor={t.destaque} tamanho={44} />
        </View>
        <Rotulo tom="texto" style={estilos.nome}>
          ESTUDA<Rotulo style={estilos.nome}>AI</Rotulo>
        </Rotulo>
        <Texto tom="medio" style={{ textAlign: 'center', maxWidth: 300 }}>
          Seu plano até o dia da prova. ENEM, concursos, vestibular, OAB e faculdade.
        </Texto>
      </View>

      <View style={{ flex: 1, minHeight: 24 }} />

      {convitePendente ? (
        <View
          style={[
            estilos.aviso,
            { borderColor: t.bordaForte, backgroundColor: t.destaqueFundo, marginBottom: 14 }
          ]}
        >
          <Texto>
            Convite para uma turma ({codigoNaTela(convitePendente)}). Entre ou crie a conta: a turma
            abre logo depois.
          </Texto>
        </View>
      ) : null}

      {modo === 'inicio' ? (
        <View style={{ gap: 10 }}>
          {PROVEDORES.apple ? (
            <Social provedor="apple" aoTocar={() => void social('apple')} desligado={ocupado} />
          ) : null}
          {PROVEDORES.google ? (
            <Social provedor="google" aoTocar={() => void social('google')} desligado={ocupado} />
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => setModo(jaEntrou ? 'entrar' : 'criar')}
            style={[estilos.social, { borderColor: t.borda, backgroundColor: t.painel }]}
          >
            <Text style={[estilos.socialTexto, { color: t.texto }]}>Usar e-mail</Text>
          </Pressable>
          {erro ? <Texto tom="vermelho">{erro}</Texto> : null}
          <Texto tom="fraco" style={estilos.termos}>
            Ao continuar, você aceita os{' '}
            <Texto tom="destaque" style={estilos.termos} onPress={() => router.push('/termos')}>
              Termos de Uso
            </Texto>{' '}
            e a{' '}
            <Texto
              tom="destaque"
              style={estilos.termos}
              onPress={() => router.push('/privacidade')}
            >
              Política de Privacidade
            </Texto>
            .
          </Texto>
        </View>
      ) : (
        <View style={{ gap: 14 }}>
          <Campo
            rotulo="E-mail"
            placeholder="voce@exemplo.com"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            erro={email && !emailOk ? 'Confira o e-mail.' : null}
          />
          <Campo
            rotulo="Senha"
            placeholder="mínimo 8 caracteres"
            value={senha}
            onChangeText={setSenha}
            secureTextEntry
            autoComplete={modo === 'criar' ? 'new-password' : 'current-password'}
            textContentType={modo === 'criar' ? 'newPassword' : 'password'}
            onSubmitEditing={() => emailOk && senhaOk && void enviar()}
          />
          {erro ? <Texto tom="vermelho">{erro}</Texto> : null}
          {aviso ? (
            <View
              style={[estilos.aviso, { borderColor: t.borda, backgroundColor: t.destaqueFundo }]}
            >
              <Texto>{aviso}</Texto>
            </View>
          ) : null}
          {ocupado ? (
            <ActivityIndicator color={t.destaque} style={{ height: 52 }} />
          ) : (
            <Botao
              titulo={modo === 'criar' ? 'Criar conta' : 'Entrar'}
              aoTocar={() => void enviar()}
              desligado={!emailOk || !senhaOk}
            />
          )}
          <Link
            aoTocar={() => {
              setErro(null)
              setAviso(null)
              setModo(modo === 'criar' ? 'entrar' : 'criar')
            }}
          >
            {modo === 'criar' ? 'Já tenho conta · ' : 'Ainda não tenho conta · '}
            <Texto tom="destaque">{modo === 'criar' ? 'Entrar' : 'Criar conta'}</Texto>
          </Link>
          {modo === 'entrar' ? (
            <Link
              tom="fraco"
              aoTocar={() =>
                emailOk ? void esqueci() : setErro('Escreva o e-mail da conta acima.')
              }
            >
              Esqueci minha senha
            </Link>
          ) : null}
          <Link tom="fraco" aoTocar={voltar}>
            Outras formas de entrar
          </Link>
        </View>
      )}
    </Tela>
  )
}

function Social({
  provedor,
  aoTocar,
  desligado
}: {
  provedor: Provedor
  aoTocar: () => void
  desligado: boolean
}): React.JSX.Element {
  const { t } = useTema()
  const apple = provedor === 'apple'
  return (
    <Pressable
      accessibilityRole="button"
      disabled={desligado}
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.social,
        apple
          ? {
              backgroundColor: t.nome === 'escuro' ? '#FFFFFF' : '#000000',
              borderColor: 'transparent'
            }
          : { backgroundColor: t.painel, borderColor: t.borda },
        { opacity: pressed || desligado ? 0.7 : 1 }
      ]}
    >
      {apple ? (
        <Svg width={18} height={18} viewBox="0 0 24 24">
          <Path
            fill={t.nome === 'escuro' ? '#000000' : '#FFFFFF'}
            d="M16.4 12.6c0-2.4 2-3.6 2.1-3.6-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.1-1.2 2.9-2.4.9-1.4 1.3-2.7 1.3-2.8 0 0-2.4-1-2.4-4zM14 5.3c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.6 2.8-1.4z"
          />
        </Svg>
      ) : (
        <Svg width={18} height={18} viewBox="0 0 24 24">
          <Path
            fill="#4285F4"
            d="M22 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.6a4.8 4.8 0 0 1-2.1 3.1v2.6h3.4c2-1.8 3.1-4.5 3.1-7.5z"
          />
          <Path
            fill="#34A853"
            d="M12 22c2.8 0 5.2-.9 6.9-2.5l-3.4-2.6c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.8-4.3H2.7v2.7A10 10 0 0 0 12 22z"
          />
          <Path fill="#FBBC05" d="M6.2 13.6a6 6 0 0 1 0-3.9V7H2.7a10 10 0 0 0 0 9z" />
          <Path
            fill="#EA4335"
            d="M12 5.9c1.5 0 2.9.5 4 1.5l3-3A10 10 0 0 0 2.7 7l3.5 2.7C7 7.7 9.3 5.9 12 5.9z"
          />
        </Svg>
      )}
      <Text
        style={[
          estilos.socialTexto,
          { color: apple ? (t.nome === 'escuro' ? '#000000' : '#FFFFFF') : t.texto }
        ]}
      >
        Continuar com {apple ? 'Apple' : 'Google'}
      </Text>
    </Pressable>
  )
}

const estilos = StyleSheet.create({
  marca: { alignItems: 'center', gap: 12, paddingTop: 48 },
  voltar: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -10
  },
  selo: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center'
  },
  nome: { fontSize: 34, letterSpacing: 6 },
  social: {
    height: 54,
    borderRadius: RAIO.medio,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10
  },
  socialTexto: { fontFamily: FONTES.textoMedio, fontSize: 16 },
  termos: { textAlign: 'center', fontSize: 13, lineHeight: 19 },
  aviso: { borderWidth: 1, borderRadius: RAIO.medio, padding: 14 }
})
