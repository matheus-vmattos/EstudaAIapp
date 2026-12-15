import { chavesDaConta } from '@estudaai/core/aparelho'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native'
import { Icone } from '../componentes/Icone'
import { Painel } from '../componentes/Painel'
import { Tela } from '../componentes/Tela'
import { Rotulo, Texto, Titulo } from '../componentes/Texto'
import { apagarArquivosDaConta } from '../dados/Anotacoes'
import { useCartoes } from '../dados/Cartoes'
import { useEstudo } from '../dados/Estudo'
import { useSessao } from '../dados/Sessao'
import { supabase } from '../dados/supabase'
import { useTema } from '../tema/TemaProvider'
import { RAIO } from '../tema/tokens'

const PALAVRA = 'APAGAR'
const NOMES_DO_LOGIN: Record<string, string> = {
  email: 'e-mail e senha',
  google: 'Google',
  apple: 'Apple'
}

/** Apagar a conta: mostra o que some, pede para digitar APAGAR e apaga no
 *  servidor (public.apagar_minha_conta, que leva tudo em cascata). */
export default function ApagarConta(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { sessao, objetivo } = useSessao()
  const { respostas, dias } = useEstudo()
  const { estados } = useCartoes()
  const [texto, setTexto] = useState('')
  const [apagando, setApagando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const confere = texto.trim().toUpperCase() === PALAVRA

  const voltar = (): void => {
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }

  const apagar = async (): Promise<void> => {
    if (!confere || apagando) return
    setApagando(true)
    setErro(null)
    // os áudios ficam no Storage, fora da cascata do banco: saem antes
    const uid = sessao?.user.id
    if (uid && !(await apagarArquivosDaConta(uid))) {
      setApagando(false)
      setErro('Não deu para apagar os seus áudios agora. Confira a internet e tente de novo.')
      return
    }
    // os objetivos da conta, para apagar do aparelho o que é só deles
    const { data: dela } = await supabase.from('objetivos').select('id').returns<{ id: string }[]>()
    const objetivosApagados = [
      ...new Set([...(dela ?? []).map((o) => o.id), ...(objetivo ? [objetivo.id] : [])])
    ]
    const { error } = await supabase.rpc('apagar_minha_conta')
    if (error) {
      setApagando(false)
      setErro('Não deu para apagar agora. Confira a internet e tente de novo.')
      return
    }
    // a conta já não existe no servidor: só limpa a sessão deste aparelho
    await supabase.auth.signOut({ scope: 'local' })
    // a conta não existe mais: nada dela fica no aparelho
    try {
      await AsyncStorage.multiRemove(
        chavesDaConta(await AsyncStorage.getAllKeys(), {
          objetivosApagados,
          contaApagada: sessao?.user.id
        })
      )
    } catch {
      // sem acesso ao armazenamento: nada a apagar
    }
  }

  const provedor = String(sessao?.user.app_metadata?.provider ?? 'email')
  const itens = [
    `Seu login (${NOMES_DO_LOGIN[provedor] ?? provedor}${sessao?.user.email ? `: ${sessao.user.email}` : ''})`,
    objetivo ? `O objetivo ${objetivo.titulo} e o seu plano` : 'Seu objetivo e o seu plano',
    `${respostas?.length ?? 0} respostas de questões`,
    `${estados.size} cartões estudados e a agenda de revisão`,
    `${dias.length} ${dias.length === 1 ? 'dia' : 'dias'} de estudo marcados`,
    'Suas anotações e os áudios que você gravou'
  ]

  return (
    <Tela abas={false}>
      <View style={estilos.topo}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          onPress={voltar}
          style={estilos.toque}
        >
          <Icone nome="voltar" cor={t.texto} />
        </Pressable>
      </View>
      <Titulo>Apagar sua conta</Titulo>
      <Texto tom="medio" style={{ lineHeight: 23 }}>
        Isso apaga tudo na hora e não tem volta. Some do servidor:
      </Texto>
      <Painel style={{ gap: 10 }}>
        {itens.map((item) => (
          <View key={item} style={estilos.item}>
            <View style={[estilos.ponto, { backgroundColor: t.vermelho }]} />
            <Texto style={{ flex: 1, fontSize: 15, lineHeight: 21 }}>{item}</Texto>
          </View>
        ))}
      </Painel>
      <Texto tom="fraco" style={{ fontSize: 14, lineHeight: 20 }}>
        Quiser voltar depois, dá para criar uma conta nova, mas começa do zero.
      </Texto>

      <View style={{ gap: 8 }}>
        <Rotulo tom="medio" style={{ fontSize: 12 }}>
          {`Para confirmar, digite ${PALAVRA}`}
        </Rotulo>
        <TextInput
          value={texto}
          onChangeText={setTexto}
          autoCapitalize="characters"
          autoCorrect={false}
          editable={!apagando}
          placeholder={PALAVRA}
          placeholderTextColor={t.fraco}
          selectionColor={t.vermelho}
          accessibilityLabel={`Digite ${PALAVRA} para confirmar`}
          style={[
            estilos.entrada,
            {
              color: t.texto,
              borderColor: confere ? t.vermelho : t.borda,
              backgroundColor: t.painel
            },
            Platform.OS === 'web' && SEM_CONTORNO
          ]}
        />
      </View>
      {erro ? <Texto tom="vermelho">{erro}</Texto> : null}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !confere || apagando }}
        disabled={!confere || apagando}
        onPress={() => void apagar()}
        style={[
          estilos.botao,
          confere
            ? { backgroundColor: t.vermelho, borderColor: t.vermelho }
            : { backgroundColor: t.vermelhoFundo, borderColor: t.borda, opacity: 0.6 }
        ]}
      >
        {apagando ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Texto style={{ color: confere ? '#fff' : t.vermelho, fontSize: 16 }}>
            Apagar minha conta
          </Texto>
        )}
      </Pressable>
      <Pressable accessibilityRole="button" onPress={voltar} style={estilos.cancelar}>
        <Texto tom="medio">Cancelar</Texto>
      </Pressable>
    </Tela>
  )
}

const SEM_CONTORNO = { outlineStyle: 'none' } as object

const estilos = StyleSheet.create({
  topo: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  toque: { width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  ponto: { width: 6, height: 6, borderRadius: 3, marginTop: 8 },
  entrada: {
    height: 52,
    borderRadius: RAIO.medio,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    fontSize: 18,
    letterSpacing: 2
  },
  botao: {
    height: 54,
    borderRadius: RAIO.medio,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  cancelar: { minHeight: 48, alignItems: 'center', justifyContent: 'center' }
})
