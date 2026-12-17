import {
  cabecalhoDaLista,
  digitar,
  notaDaLista,
  respostaPrincipal,
  situacaoDaLista,
  tecladoDe,
  teclasDe,
  type Exercicio
} from '@estudaai/core/exercicios'
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native'
import { PilulaDaFila } from '../../componentes/AvisoDaFila'
import { Link } from '../../componentes/Formulario'
import { Icone } from '../../componentes/Icone'
import { Botao } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto, Titulo } from '../../componentes/Texto'
import { useExercicios } from '../../dados/Exercicios'
import { useTema } from '../../tema/TemaProvider'
import { FONTES, RAIO } from '../../tema/tokens'

/** Responder (canvas "Gabriel · exercícios do professor"): um exercício por
 *  tela, resposta aberta (número ou palavra) com teclado grande, correção
 *  na hora e a dica quando erra. */
export default function Responder(): React.JSX.Element {
  const { lista: listaId } = useLocalSearchParams<{ lista: string }>()
  const ex = useExercicios()
  const { t } = useTema()
  if (!ex.listas)
    return (
      <Tela abas={false}>
        <ActivityIndicator color={t.destaque} style={{ marginTop: 40 }} />
      </Tela>
    )
  const lista = ex.listas.find((l) => l.id === listaId)
  if (!lista?.exercicios.length) return <Redirect href="/questoes" />
  return <Sessao key={lista.id} listaId={lista.id} />
}

type Estado = 'respondendo' | 'certo' | 'errado'

function Sessao({ listaId }: { listaId: string }): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const ex = useExercicios()
  const lista = ex.listas!.find((l) => l.id === listaId)!
  const exercicios = lista.exercicios
  // começa no primeiro ainda não acertado (terminada: do começo, de novo)
  const [i, setI] = useState(() => situacaoDaLista(lista, ex.tentativas).proximo ?? 0)
  const [fim, setFim] = useState(false)
  const [digitado, setDigitado] = useState('')
  const [estado, setEstado] = useState<Estado>('respondendo')
  const [errou, setErrou] = useState(false)
  /** acertados nesta vez (as bolinhas verdes) */
  const [certos, setCertos] = useState<Set<string>>(() => new Set())
  const inicio = useRef(Date.now())
  const e: Exercicio | undefined = exercicios[i]

  useEffect(() => {
    inicio.current = Date.now()
  }, [i])

  if (fim || !e) {
    const s = situacaoDaLista(lista, ex.tentativas)
    return (
      <Tela abas={false}>
        <View style={estilos.fim}>
          <View style={[estilos.selo, { borderColor: t.verde, backgroundColor: t.verdeFundo }]}>
            <Icone nome="feito" cor={t.verde} tamanho={30} />
          </View>
          <Titulo style={{ textAlign: 'center' }}>Terminou!</Titulo>
          <Texto tom="medio" style={{ textAlign: 'center' }}>
            {lista.nome}
          </Texto>
          <Numero tom="verde" brilha style={{ fontSize: 40 }}>
            {notaDaLista(s)}
          </Numero>
          <Texto tom="medio" style={{ textAlign: 'center' }}>
            de primeira.{' '}
            {s.feitos === s.total
              ? 'Todos certos no fim.'
              : `${s.feitos} de ${s.total} certos no fim.`}
          </Texto>
        </View>
        <View style={{ flex: 1 }} />
        <Botao titulo="Voltar para Questões" aoTocar={() => router.back()} />
        <Link
          aoTocar={() => {
            setI(0)
            setFim(false)
            setDigitado('')
            setEstado('respondendo')
            setErrou(false)
            setCertos(new Set())
          }}
        >
          Fazer de novo
        </Link>
      </Tela>
    )
  }

  const teclado = tecladoDe(e)
  const ultimo = i === exercicios.length - 1
  const seguir = (): void => {
    setDigitado('')
    setEstado('respondendo')
    setErrou(false)
    if (ultimo) setFim(true)
    else setI(i + 1)
  }
  const conferirAgora = (): void => {
    if (!digitado.trim()) return
    const certa = ex.tentar(e, digitado, (Date.now() - inicio.current) / 1000)
    setEstado(certa ? 'certo' : 'errado')
    if (certa) setCertos((c) => new Set(c).add(e.id))
    else setErrou(true)
  }
  const tocar = (k: string): void => {
    if (estado === 'certo') return
    if (estado === 'errado') setEstado('respondendo')
    setDigitado((d) => digitar(d, k))
  }
  const botao =
    estado === 'certo'
      ? { titulo: ultimo ? 'Terminar' : 'Próximo', acao: seguir }
      : estado === 'errado'
        ? {
            titulo: 'Tentar de novo',
            acao: () => {
              setEstado('respondendo')
              setDigitado('')
            }
          }
        : { titulo: 'Conferir', acao: conferirAgora }
  const caixa =
    estado === 'certo'
      ? { borda: t.verde, fundo: t.verdeFundo, cor: t.verde }
      : estado === 'errado'
        ? { borda: t.vermelho, fundo: t.vermelhoFundo, cor: t.vermelho }
        : { borda: t.bordaForte, fundo: t.painel, cor: t.texto }
  const resposta = `${respostaPrincipal(e)}${e.unidade ? ` ${e.unidade}` : ''}`
  const teclas = teclasDe(teclado)

  return (
    <Tela abas={false}>
      <View style={estilos.barra}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar"
          onPress={() => router.back()}
          hitSlop={6}
          style={estilos.fechar}
        >
          <Icone nome="fechar" cor={t.texto} />
        </Pressable>
        <Rotulo tom="medio" style={{ fontSize: 13, flex: 1 }} numberOfLines={1}>
          {`${cabecalhoDaLista(lista.nome)} · ${i + 1} de ${exercicios.length}`}
        </Rotulo>
        <PilulaDaFila />
      </View>
      <View
        style={estilos.bolinhas}
        accessibilityRole="progressbar"
        accessibilityLabel={`Exercício ${i + 1} de ${exercicios.length}`}
      >
        {exercicios.map((x, j) => (
          <View
            key={x.id}
            style={[
              estilos.bolinha,
              {
                backgroundColor: certos.has(x.id) ? t.verde : j === i ? t.destaque : t.trilho
              }
            ]}
          />
        ))}
      </View>

      <Texto style={{ fontSize: 22, lineHeight: 31 }}>{e.enunciado}</Texto>
      {!e.conferido ? (
        <Texto tom="ambar" style={{ fontSize: 12, lineHeight: 17 }}>
          Resposta da IA, ainda sem um adulto conferir.
        </Texto>
      ) : null}

      <View
        style={[estilos.resposta, { borderColor: caixa.borda, backgroundColor: caixa.fundo }]}
        accessibilityLabel={`Sua resposta: ${digitado || 'vazia'}`}
      >
        {teclado.tipo === 'numeros' ? (
          <Text style={[estilos.digitado, { color: caixa.cor }]}>{digitado || ' '}</Text>
        ) : (
          <TextInput
            value={digitado}
            onChangeText={(d) => {
              if (estado === 'certo') return
              if (estado === 'errado') setEstado('respondendo')
              setDigitado(d.slice(0, 60))
            }}
            onSubmitEditing={() => estado === 'respondendo' && conferirAgora()}
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            editable={estado !== 'certo'}
            accessibilityLabel="Sua resposta"
            placeholder="Escreva a resposta"
            placeholderTextColor={t.fraco}
            selectionColor={t.destaque}
            style={[
              estilos.digitado,
              { color: caixa.cor, flex: 1 },
              Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null
            ]}
          />
        )}
        {e.unidade ? (
          <Texto tom="medio" style={{ fontSize: 18 }}>
            {e.unidade}
          </Texto>
        ) : null}
      </View>

      {estado !== 'respondendo' ? (
        <View
          accessibilityLiveRegion="polite"
          style={[
            estilos.retorno,
            estado === 'certo'
              ? { borderColor: t.verde, backgroundColor: t.verdeFundo }
              : { borderColor: t.vermelho, backgroundColor: t.vermelhoFundo }
          ]}
        >
          <Texto style={{ fontSize: 17, lineHeight: 24 }}>
            <Text
              style={{
                fontFamily: FONTES.titulo,
                letterSpacing: 1,
                color: estado === 'certo' ? t.verde : t.vermelho
              }}
            >
              {estado === 'certo' ? 'ISSO! ' : 'QUASE. '}
            </Text>
            {estado === 'certo'
              ? `${resposta}.`
              : (e.dica ?? 'Leia de novo com calma e tente outra vez.')}
          </Texto>
        </View>
      ) : null}

      {teclado.tipo === 'numeros' && estado !== 'certo' ? (
        <View style={estilos.teclado}>
          {teclas.map((k, j) =>
            k ? (
              <Pressable
                key={j}
                accessibilityRole="button"
                accessibilityLabel={
                  k === 'apagar' ? 'Apagar' : k === 'menos' ? 'Menos' : k === ',' ? 'Vírgula' : k
                }
                onPress={() => tocar(k)}
                style={({ pressed }) => [
                  estilos.tecla,
                  {
                    borderColor: t.borda,
                    backgroundColor: pressed ? t.destaqueFundo : t.painel
                  }
                ]}
              >
                {k === 'apagar' ? (
                  <Icone nome="voltar" cor={t.medio} tamanho={22} />
                ) : (
                  <Text style={[estilos.numeroDaTecla, { color: t.texto }]}>
                    {k === 'menos' ? '−' : k}
                  </Text>
                )}
              </Pressable>
            ) : (
              <View key={j} style={estilos.tecla} />
            )
          )}
        </View>
      ) : null}

      <View style={{ flex: 1, minHeight: 8 }} />
      <Botao
        titulo={botao.titulo}
        desligado={estado === 'respondendo' && !digitado.trim()}
        aoTocar={botao.acao}
      />
      {errou && estado !== 'certo' ? (
        <Link aoTocar={seguir} tom="fraco">
          {ultimo ? 'Terminar sem esse' : 'Pular esse por agora'}
        </Link>
      ) : null}
    </Tela>
  )
}

const estilos = StyleSheet.create({
  barra: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fechar: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -12
  },
  bolinhas: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  bolinha: { width: 10, height: 10, borderRadius: 5 },
  resposta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderRadius: RAIO.medio,
    paddingHorizontal: 16,
    minHeight: 64
  },
  digitado: { fontFamily: FONTES.numero, fontSize: 30, paddingVertical: 10 },
  retorno: { borderWidth: 1, borderRadius: RAIO.medio, padding: 14 },
  teclado: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' },
  tecla: {
    width: '31.5%',
    minHeight: 56,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center'
  },
  numeroDaTecla: { fontFamily: FONTES.numero, fontSize: 26 },
  fim: { alignItems: 'center', gap: 10, paddingTop: 40 },
  selo: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center'
  }
})
