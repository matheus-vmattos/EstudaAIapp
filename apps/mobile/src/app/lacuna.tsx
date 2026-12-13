import { MINUTOS_POR_QUESTAO } from '@estudaai/core/proximoPasso'
import { Redirect, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Icone } from '../componentes/Icone'
import { Botao } from '../componentes/Painel'
import { Tela } from '../componentes/Tela'
import { Numero, Rotulo, Texto } from '../componentes/Texto'
import { useEstudo } from '../dados/Estudo'
import { useGerar } from '../dados/Gerar'
import { useTema } from '../tema/TemaProvider'
import { FONTES, RAIO } from '../tema/tokens'

/** O treino da lacuna: a aula curta da sua IA sobre o engano (os passos do
 *  exemplo, o seu engano e um teste rápido) e as questões só disso. */
export default function Lacuna(): React.JSX.Element {
  const { lacuna } = useGerar()
  if (!lacuna) return <Redirect href="/" />
  return <Aula />
}

function Aula(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const estudo = useEstudo()
  const gerar = useGerar()
  const l = gerar.lacuna!
  const a = l.aula
  const [escolha, setEscolha] = useState<string | null>(null)
  // só as que o aparelho tem (as do banco e as que chegaram)
  const questoes = useMemo(() => {
    const tem = new Set((estudo.banco ?? []).map((q) => q.id))
    return l.questoes.filter((id) => tem.has(id))
  }, [estudo.banco, l.questoes])

  const voltar = (): void => {
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }

  const comecar = (): void => {
    gerar.comecouLacuna()
    estudo.abrir(
      { motivo: 'lacunas', titulo: `Lacuna · ${l.assunto}`, detalhe: '', questoes },
      false
    )
    router.push('/estudar')
  }

  const teste = a?.teste
  const acertou = !!teste && escolha === teste.certa
  const retorno =
    !teste || !escolha
      ? ''
      : acertou
        ? 'Isso.'
        : (teste.retornos[escolha] ?? `A certa é ${teste.certa}.`)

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
        <Rotulo style={{ flex: 1, fontSize: 14 }}>Sua lacuna · 5 min</Rotulo>
        {a ? (
          <Numero tom="fraco" style={{ fontSize: 11 }}>
            da sua IA
          </Numero>
        ) : null}
      </View>
      <Text accessibilityRole="header" style={[estilos.titulo, { color: t.texto }]}>
        {a?.titulo ?? l.assunto}
      </Text>

      {a ? (
        <View style={[estilos.painel, { borderColor: t.borda, backgroundColor: t.painel }]}>
          {a.exemplo ? (
            <Numero tom="medio" style={{ fontSize: 13, lineHeight: 19 }}>
              {a.exemplo}
            </Numero>
          ) : null}
          {a.passos.map((p, k) => {
            const ultimo = k === a.passos.length - 1
            return (
              <View
                key={k}
                style={[
                  estilos.passo,
                  ultimo
                    ? { borderColor: t.verde, borderWidth: 1.5, backgroundColor: t.verdeFundo }
                    : { borderColor: 'transparent' }
                ]}
              >
                <Numero style={{ fontSize: 14, color: ultimo ? t.verde : t.destaque }}>
                  {k + 1}
                </Numero>
                <View style={{ flex: 1, gap: 2 }}>
                  <Texto style={{ fontSize: 15, lineHeight: 21 }}>{p.titulo}</Texto>
                  {p.conta ? (
                    <Numero tom="medio" style={{ fontSize: 13, lineHeight: 19 }}>
                      {p.conta}
                    </Numero>
                  ) : null}
                </View>
              </View>
            )
          })}
        </View>
      ) : null}

      <View style={[estilos.engano, { borderColor: t.ambarBorda, backgroundColor: t.ambarFundo }]}>
        <View style={estilos.linha}>
          <Icone nome="bussola" cor={t.ambar} tamanho={16} />
          <Rotulo tom="ambar" style={{ fontSize: 13 }}>
            O seu engano
          </Rotulo>
        </View>
        <Texto style={{ fontSize: 15, lineHeight: 22 }}>{a?.engano ?? `${l.engano}.`}</Texto>
      </View>

      {teste ? (
        <View style={{ gap: 8 }}>
          <Texto style={{ fontSize: 16 }}>Confira: {teste.pergunta}</Texto>
          <View style={estilos.opcoes} accessibilityRole="radiogroup">
            {teste.opcoes.map((o) => {
              const certa = !!escolha && o === teste.certa
              const errada = escolha === o && o !== teste.certa
              return (
                <Pressable
                  key={o}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: escolha === o }}
                  aria-checked={escolha === o}
                  onPress={() => setEscolha(o)}
                  style={[
                    estilos.opcao,
                    {
                      borderColor: certa ? t.verde : errada ? t.vermelho : t.borda,
                      borderWidth: certa || errada ? 1.5 : 1,
                      backgroundColor: certa ? t.verdeFundo : errada ? t.vermelhoFundo : t.painel
                    }
                  ]}
                >
                  <Numero
                    style={{
                      fontSize: 17,
                      textAlign: 'center',
                      color: certa ? t.verde : errada ? t.vermelho : t.texto
                    }}
                  >
                    {o}
                  </Numero>
                </Pressable>
              )
            })}
          </View>
          <Texto
            accessibilityLiveRegion="polite"
            tom={acertou ? 'verde' : 'vermelho'}
            style={{ minHeight: 20, fontSize: 14, lineHeight: 20 }}
          >
            {retorno}
          </Texto>
        </View>
      ) : null}

      <View style={{ flex: 1, minHeight: 12 }} />
      {questoes.length ? (
        <>
          <Botao
            titulo={`Começar ${questoes.length === 1 ? 'a questão' : `as ${questoes.length} questões`}`}
            aoTocar={comecar}
          />
          <Numero tom="fraco" style={{ textAlign: 'center', fontSize: 11 }}>
            só de {l.assunto} · ~{questoes.length * MINUTOS_POR_QUESTAO} min
          </Numero>
        </>
      ) : (
        <Texto tom="fraco" style={{ textAlign: 'center', fontSize: 14, lineHeight: 20 }}>
          Nenhuma questão veio junto. No Resultado, peça de novo à sua IA.
        </Texto>
      )}
    </Tela>
  )
}

const estilos = StyleSheet.create({
  topo: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  toque: { width: 44, height: 44, marginLeft: -12, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontFamily: FONTES.titulo, fontSize: 30, lineHeight: 33 },
  painel: { borderRadius: RAIO.medio, borderWidth: 1, padding: 14, gap: 10 },
  passo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1
  },
  engano: {
    borderRadius: RAIO.medio,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 6
  },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  opcoes: { flexDirection: 'row', gap: 8 },
  opcao: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6
  }
})
