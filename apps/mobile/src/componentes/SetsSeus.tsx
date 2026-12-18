import type { Resposta } from '@estudaai/core/proximoPasso'
import {
  MAX_PARTES,
  comParte,
  idDoSetSeu,
  parteDe,
  questoesDasPartes,
  semParte,
  type SetDeQuestoes,
  type SetSeu
} from '@estudaai/core/sets'
import { useRouter, type Href } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native'
import { useSetsSeus } from '../dados/SetsSeus'
import { useTema } from '../tema/TemaProvider'
import { FONTES } from '../tema/tokens'
import { CampoDaFolha, DoisBotoes, FolhaModal } from './FolhaSimples'
import { Icone } from './Icone'
import { Numero, Rotulo, Texto } from './Texto'

const questoesEscrito = (n: number): string => (n === 1 ? '1 questão' : `${n} questões`)
const partesEscrito = (n: number): string => (n === 1 ? '1 parte' : `${n} partes`)

export function useAbrirSetSeu(): (s: SetSeu) => void {
  const router = useRouter()
  return (s) => router.push(`/set/${encodeURIComponent(idDoSetSeu(s.id))}` as Href)
}

/** uma linha de set seu: título, partes, questões e quantas já fez */
export function LinhaDoSetSeu({
  s,
  ult,
  aoTocar
}: {
  s: SetSeu
  ult: Map<string, Resposta>
  aoTocar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  const ids = questoesDasPartes(s.partes)
  const feitas = ids.filter((id) => ult.has(id)).length
  const sub = s.partes.length
    ? `seu · ${partesEscrito(s.partes.length)} · ${questoesEscrito(ids.length)}`
    : 'seu · vazio'
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${s.titulo}. ${sub}. ${feitas} de ${ids.length} feitas`}
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.linha,
        { borderColor: t.bordaForte, backgroundColor: t.painel, opacity: pressed ? 0.8 : 1 }
      ]}
    >
      <Icone nome="grade" cor={t.destaque} tamanho={18} />
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Texto numberOfLines={1} style={{ fontSize: 15, lineHeight: 20 }}>
          {s.titulo}
        </Texto>
        <Numero tom="fraco" numberOfLines={1} style={{ fontSize: 11 }}>
          {sub}
        </Numero>
      </View>
      {ids.length ? (
        <Numero tom="medio" style={{ fontSize: 12 }}>
          {`${feitas}/${ids.length}`}
        </Numero>
      ) : null}
      <Icone nome="seguir" cor={t.fraco} tamanho={16} />
    </Pressable>
  )
}

/** pedir o nome de um set (novo ou renomear) */
export function FolhaDoNome({
  visivel,
  titulo,
  inicial = '',
  rotulo,
  confirmar,
  fechar
}: {
  visivel: boolean
  titulo: string
  inicial?: string
  rotulo: string
  /** devolve uma mensagem de erro, ou null se deu certo */
  confirmar: (nome: string) => Promise<string | null>
  fechar: () => void
}): React.JSX.Element {
  const [nome, setNome] = useState(inicial)
  const [erro, setErro] = useState<string | null>(null)
  const [indo, setIndo] = useState(false)
  useEffect(() => {
    if (visivel) {
      setNome(inicial)
      setErro(null)
    }
  }, [visivel, inicial])
  const enviar = async (): Promise<void> => {
    if (!nome.trim() || indo) return
    setIndo(true)
    const e = await confirmar(nome.trim())
    setIndo(false)
    if (e) setErro(e)
    else fechar()
  }
  return (
    <FolhaModal visivel={visivel} fechar={fechar}>
      <Rotulo style={{ fontSize: 13 }}>{titulo}</Rotulo>
      <CampoDaFolha
        valor={nome}
        mudar={setNome}
        rotulo="Nome do set (ex.: Frações)"
        aoEnviar={() => void enviar()}
      />
      {erro ? (
        <Texto tom="vermelho" style={{ fontSize: 14 }}>
          {erro}
        </Texto>
      ) : null}
      <DoisBotoes
        sair={fechar}
        fazer={() => void enviar()}
        rotulo={rotulo}
        desligado={!nome.trim() || indo}
      />
    </FolhaModal>
  )
}

/** "Pôr num set seu": o set inteiro entra (ou sai) dos sets que você marcar */
export function FolhaPorNumSet({
  visivel,
  set,
  fechar
}: {
  visivel: boolean
  set: SetDeQuestoes
  fechar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  const seus = useSetsSeus()
  const [mexendo, setMexendo] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [novo, setNovo] = useState(false)

  const alternar = async (s: SetSeu): Promise<void> => {
    if (mexendo) return
    const dentro = s.partes.some((p) => p.set === set.id)
    if (!dentro && s.partes.length >= MAX_PARTES) {
      setErro(`Um set tem no máximo ${MAX_PARTES} partes.`)
      return
    }
    setMexendo(s.id)
    setErro(null)
    const e = await seus.mudar(s.id, {
      partes: dentro ? semParte(s.partes, set.id) : comParte(s.partes, set)
    })
    setMexendo(null)
    if (e) setErro(e)
  }

  return (
    <>
      <FolhaModal visivel={visivel && !novo} fechar={fechar}>
        <Rotulo style={{ fontSize: 13 }}>Pôr num set seu</Rotulo>
        <Texto tom="medio" style={{ fontSize: 14, lineHeight: 20 }}>
          {`“${set.titulo}” entra inteiro (${questoesEscrito(set.ids.length)}), como uma parte do set.`}
        </Texto>
        {!seus.sets ? (
          seus.erro ? (
            <Texto tom="vermelho" style={{ fontSize: 14 }}>
              {seus.erro}
            </Texto>
          ) : (
            <ActivityIndicator color={t.destaque} />
          )
        ) : (
          seus.sets.map((s) => {
            const dentro = s.partes.some((p) => p.set === set.id)
            return (
              <Pressable
                key={s.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: dentro, busy: mexendo === s.id }}
                aria-checked={dentro}
                onPress={() => void alternar(s)}
                style={({ pressed }) => [
                  estilos.opcao,
                  {
                    borderColor: dentro ? t.bordaForte : t.borda,
                    backgroundColor: dentro ? t.destaqueFundo : t.painel,
                    opacity: pressed ? 0.8 : 1
                  }
                ]}
              >
                <View
                  style={[
                    estilos.caixa,
                    {
                      borderColor: dentro ? t.destaque : t.fraco,
                      backgroundColor: dentro ? t.destaque : 'transparent'
                    }
                  ]}
                >
                  {dentro ? <Icone nome="feito" cor={t.acaoTexto} tamanho={14} /> : null}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Texto numberOfLines={1} style={{ fontSize: 15 }}>
                    {s.titulo}
                  </Texto>
                  <Numero tom="fraco" style={{ fontSize: 11 }}>
                    {s.partes.length ? partesEscrito(s.partes.length) : 'vazio'}
                  </Numero>
                </View>
                {mexendo === s.id ? <ActivityIndicator color={t.destaque} /> : null}
              </Pressable>
            )
          })
        )}
        <Pressable
          accessibilityRole="button"
          onPress={() => setNovo(true)}
          style={({ pressed }) => [
            estilos.opcao,
            { borderColor: t.borda, borderStyle: 'dashed', opacity: pressed ? 0.8 : 1 }
          ]}
        >
          <Icone nome="mais" cor={t.destaque} tamanho={18} />
          <Texto tom="destaque" style={{ fontFamily: FONTES.textoMedio, fontSize: 15 }}>
            Novo set com este
          </Texto>
        </Pressable>
        {erro ? (
          <Texto tom="vermelho" style={{ fontSize: 14 }}>
            {erro}
          </Texto>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={fechar}
          style={[estilos.pronto, { backgroundColor: t.destaque }]}
        >
          <Texto style={{ fontFamily: FONTES.titulo, letterSpacing: 1.5, color: t.acaoTexto }}>
            PRONTO
          </Texto>
        </Pressable>
      </FolhaModal>
      <FolhaDoNome
        visivel={visivel && novo}
        titulo="Novo set"
        rotulo="Criar"
        confirmar={async (nome) =>
          (await seus.criar(nome, [parteDe(set)]))
            ? null
            : 'Não deu para criar. Confira a internet e tente de novo.'
        }
        fechar={() => setNovo(false)}
      />
    </>
  )
}

const estilos = StyleSheet.create({
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 60,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1
  },
  opcao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 54,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1
  },
  caixa: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center'
  },
  pronto: { height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }
})
