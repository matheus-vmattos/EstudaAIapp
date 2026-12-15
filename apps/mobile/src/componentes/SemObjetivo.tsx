import { useRouter, type Href } from 'expo-router'
import { Pressable, StyleSheet, View } from 'react-native'
import { useTema } from '../tema/TemaProvider'
import { RAIO } from '../tema/tokens'
import { Icone } from './Icone'
import { Rotulo, Texto, Titulo } from './Texto'

/** O objetivo é opcional (canvas "Objetivo opcional"): sem ele, o Início
 *  convida a escolher e as abas que dependem dele pedem na hora. Tocar numa
 *  opção abre o cadastro de sempre, já com ela marcada. */

const OPCOES: { tipo: string | null; nome: string; desc: string }[] = [
  { tipo: 'concurso', nome: 'Concurso', desc: 'Banco, tribunal, polícia…' },
  { tipo: null, nome: 'ENEM / vestibular', desc: 'ENEM, Fuvest, Unicamp e outros' },
  { tipo: 'escola', nome: 'Escola', desc: 'Exercícios do professor' },
  { tipo: 'livre', nome: 'Por conta própria', desc: 'Um assunto que você escolhe' }
]

function useAbrirCadastro(): (tipo: string | null) => void {
  const router = useRouter()
  return (tipo) =>
    router.push(
      (tipo ? { pathname: '/cadastro', params: { tipo } } : '/cadastro') as unknown as Href
    )
}

/** No Início: grande (convite com as opções) ou pequeno (quem já usa as
 *  turmas e talvez queira estudar algo seu). */
export function CartaoDoObjetivo({ grande }: { grande: boolean }): React.JSX.Element {
  const { t } = useTema()
  const abrir = useAbrirCadastro()
  if (!grande)
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => abrir(null)}
        style={({ pressed }) => [
          estilos.cartao,
          { borderColor: t.borda, backgroundColor: t.painel, opacity: pressed ? 0.85 : 1 }
        ]}
      >
        <View style={estilos.linha}>
          <Icone nome="alvo" cor={t.fraco} tamanho={20} />
          <View style={{ flex: 1 }}>
            <Texto style={{ fontSize: 15 }}>Quer estudar algo seu também?</Texto>
            <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
              Escolha um objetivo e ganhe um plano
            </Texto>
          </View>
          <Icone nome="seguir" cor={t.fraco} tamanho={16} />
        </View>
      </Pressable>
    )
  return (
    <View style={[estilos.cartao, { borderColor: t.bordaForte, backgroundColor: t.painel }]}>
      <View style={estilos.linha}>
        <Icone nome="alvo" cor={t.destaque} tamanho={20} />
        <Rotulo tom="texto" style={{ flex: 1, fontSize: 15 }}>
          O que você quer estudar?
        </Rotulo>
      </View>
      <Texto tom="medio" style={{ fontSize: 14, lineHeight: 20 }}>
        Com um objetivo, o app monta o seu plano, as questões do dia e a sua nota. Sem pressa: dá
        para escolher depois.
      </Texto>
      <View style={estilos.chips}>
        {OPCOES.map((o) => (
          <Pressable
            key={o.nome}
            accessibilityRole="button"
            accessibilityLabel={o.nome}
            onPress={() => abrir(o.tipo)}
            style={({ pressed }) => [
              estilos.chip,
              { borderColor: t.borda, backgroundColor: t.destaqueFundo, opacity: pressed ? 0.8 : 1 }
            ]}
          >
            <Texto style={{ fontSize: 14 }}>{o.nome}</Texto>
          </Pressable>
        ))}
      </View>
    </View>
  )
}

const POR_QUE: Record<'questoes' | 'notas' | 'cartoes', { titulo: string; texto: string }> = {
  questoes: {
    titulo: 'Questões para quê?',
    texto:
      'Para escolher as matérias e o estilo das questões, preciso saber o que você estuda. Leva 1 minuto.'
  },
  notas: {
    titulo: 'Notas de quê?',
    texto: 'As notas se organizam pelas matérias do que você estuda. Escolha e elas aparecem aqui.'
  },
  cartoes: {
    titulo: 'Cartões de quê?',
    texto:
      'Os cartões prontos vêm do que você estuda. Os que a sua turma mandar também aparecem aqui.'
  }
}

/** Numa aba que depende do objetivo: o pedido, na hora em que faz falta. */
export function PedirObjetivo({
  para
}: {
  para: 'questoes' | 'notas' | 'cartoes'
}): React.JSX.Element {
  const { t } = useTema()
  const abrir = useAbrirCadastro()
  const { titulo, texto } = POR_QUE[para]
  return (
    <View style={{ gap: 12 }}>
      <Titulo style={{ fontSize: 26 }}>{titulo}</Titulo>
      <Texto tom="medio" style={{ fontSize: 15, lineHeight: 22 }}>
        {texto}
      </Texto>
      {OPCOES.map((o) => (
        <Pressable
          key={o.nome}
          accessibilityRole="button"
          accessibilityLabel={o.nome}
          onPress={() => abrir(o.tipo)}
          style={({ pressed }) => [
            estilos.opcao,
            { borderColor: t.borda, backgroundColor: t.painel, opacity: pressed ? 0.85 : 1 }
          ]}
        >
          <View style={{ flex: 1 }}>
            <Texto style={{ fontSize: 16 }}>{o.nome}</Texto>
            <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
              {o.desc}
            </Texto>
          </View>
          <Icone nome="seguir" cor={t.fraco} tamanho={16} />
        </Pressable>
      ))}
    </View>
  )
}

const estilos = StyleSheet.create({
  cartao: { borderWidth: 1, borderRadius: RAIO.cartao, padding: 16, gap: 10 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9 },
  opcao: {
    borderWidth: 1,
    borderRadius: RAIO.cartao,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  }
})
