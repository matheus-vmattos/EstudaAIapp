import {
  ehCrianca,
  notaDaLista,
  ordenarListas,
  pedidoDeExercicios,
  perfilEscola,
  situacaoDaLista,
  type FonteDosExercicios,
  type ListaDeExercicios,
  type Tentativa
} from '@estudaai/core/exercicios'
import * as Clipboard from 'expo-clipboard'
import * as Linking from 'expo-linking'
import { useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { useExercicios } from '../dados/Exercicios'
import { useSessao } from '../dados/Sessao'
import { useTema } from '../tema/TemaProvider'
import { FONTES, RAIO } from '../tema/tokens'
import { Folha, IAS } from './GerarComIa'
import { Icone, type NomeDoIcone } from './Icone'
import { Botao } from './Painel'
import { Tela } from './Tela'
import { Numero, Rotulo, Texto } from './Texto'

/** a lista: "3 de 5 feitos", "5 exercícios" ou "9/12 · 10 exercícios" */
function infoDaLista(l: ListaDeExercicios, tentativas: readonly Tentativa[]): string {
  const s = situacaoDaLista(l, tentativas)
  const porConferir = l.exercicios.filter((e) => !e.conferido).length
  const partes = s.terminada
    ? [dataCurta(l.criadaEm), `${s.total} ${s.total === 1 ? 'exercício' : 'exercícios'}`]
    : s.comecada
      ? [`${s.feitos} de ${s.total} feitos`]
      : [`${s.total} ${s.total === 1 ? 'exercício' : 'exercícios'}`]
  if (porConferir) partes.push(`${porConferir} da IA por conferir`)
  return partes.join(' · ')
}

function dataCurta(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : `${d.getDate()}/${d.getMonth() + 1}`
}

/** Questões do objetivo 'escola' (canvas "Gabriel · exercícios do professor"):
 *  adicionar a tarefa e as listas, por fazer e já feitas. */
export function QuestoesDaEscola(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { objetivo } = useSessao()
  const ex = useExercicios()
  const { erro: erroDoCompartilhar, adicionar: pediuAdicionar } = useLocalSearchParams<{
    erro?: string
    adicionar?: string
  }>()
  const [adicionar, setAdicionar] = useState(false)
  // veio do Início ("Adicionar exercícios"): já abre a folha, uma vez
  useEffect(() => {
    if (pediuAdicionar !== '1') return
    setAdicionar(true)
    router.setParams({ adicionar: undefined })
  }, [pediuAdicionar, router])
  const listas = ex.listas ? ordenarListas(ex.listas, ex.tentativas) : null
  const abrir = (l: ListaDeExercicios): void => router.push(`/exercicios/${l.id}` as Href)
  const editar = (l: ListaDeExercicios): void =>
    router.push({ pathname: '/exercicios/conferir', params: { lista: l.id } } as unknown as Href)

  return (
    <Tela>
      <View style={estilos.topo}>
        <Text accessibilityRole="header" style={[estilos.marca, { color: t.texto }]}>
          QUESTÕES
        </Text>
        <Numero tom="fraco" numberOfLines={1} style={{ flexShrink: 1 }}>
          {objetivo?.titulo}
        </Numero>
      </View>

      <View
        style={[
          estilos.heroi,
          { borderColor: t.bordaForte, backgroundColor: t.painel },
          t.nome === 'escuro' ? estilos.sombraEscura : estilos.sombraClara
        ]}
      >
        <Rotulo style={{ fontSize: 13 }}>Exercícios do professor</Rotulo>
        <Texto tom="medio" style={{ fontSize: 15, lineHeight: 22 }}>
          Tirou foto da tarefa? Coloque aqui e faça no app, com correção na hora.
        </Texto>
        <Botao titulo="Adicionar exercícios" aoTocar={() => setAdicionar(true)} />
      </View>
      {erroDoCompartilhar ? <Texto tom="vermelho">{erroDoCompartilhar}</Texto> : null}

      {!listas ? (
        <View style={estilos.carregando}>
          <ActivityIndicator color={t.destaque} />
        </View>
      ) : (
        <>
          {ex.erro ? (
            <View style={{ gap: 10 }}>
              <Texto>{ex.erro}</Texto>
              <Botao titulo="Tentar de novo" aoTocar={ex.recarregar} />
            </View>
          ) : null}
          {listas.porFazer.length ? (
            <Secao titulo="Para fazer">
              {listas.porFazer.map((l) => (
                <LinhaDaLista
                  key={l.id}
                  nome={l.nome}
                  info={infoDaLista(l, ex.tentativas)}
                  direita={<Icone nome="seguir" cor={t.destaque} tamanho={18} />}
                  abrir={() => abrir(l)}
                  editar={() => editar(l)}
                />
              ))}
            </Secao>
          ) : null}
          {listas.feitas.length ? (
            <Secao titulo="Já feitas">
              {listas.feitas.map((l) => (
                <LinhaDaLista
                  key={l.id}
                  nome={l.nome}
                  info={infoDaLista(l, ex.tentativas)}
                  direita={
                    <Numero tom="verde" style={{ fontSize: 15 }}>
                      {notaDaLista(situacaoDaLista(l, ex.tentativas))}
                    </Numero>
                  }
                  abrir={() => abrir(l)}
                  editar={() => editar(l)}
                />
              ))}
            </Secao>
          ) : null}
          {!listas.porFazer.length && !listas.feitas.length && !ex.erro ? (
            <Texto tom="fraco" style={{ fontSize: 14, lineHeight: 20 }}>
              Ainda não há exercícios. Toque em Adicionar exercícios e escolha de onde eles vêm.
            </Texto>
          ) : null}
        </>
      )}

      <Modal
        visible={adicionar}
        transparent
        animationType="fade"
        onRequestClose={() => setAdicionar(false)}
      >
        <FolhaAdicionar fechar={() => setAdicionar(false)} />
      </Modal>
    </Tela>
  )
}

function Secao({
  titulo,
  children
}: {
  titulo: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <View style={{ gap: 8 }}>
      <Rotulo tom="medio" style={{ fontSize: 12 }}>
        {titulo}
      </Rotulo>
      {children}
    </View>
  )
}

function LinhaDaLista({
  nome,
  info,
  direita,
  abrir,
  editar
}: {
  nome: string
  info: string
  direita: React.ReactNode
  abrir: () => void
  editar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <View style={[estilos.lista, { borderColor: t.borda, backgroundColor: t.painel }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${nome}. ${info}`}
        onPress={abrir}
        style={({ pressed }) => [estilos.listaCorpo, { opacity: pressed ? 0.8 : 1 }]}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Texto style={{ fontSize: 16 }}>{nome}</Texto>
          <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
            {info}
          </Texto>
        </View>
        {direita}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Editar ${nome}`}
        onPress={editar}
        hitSlop={6}
        style={({ pressed }) => [estilos.editar, { opacity: pressed ? 0.7 : 1 }]}
      >
        <Icone nome="lapis" cor={t.fraco} tamanho={18} />
      </Pressable>
    </View>
  )
}

/** Adicionar: de onde vêm (foto e texto passam pela IA da pessoa; digitar,
 *  não), o pedido copiado e o colar da resposta. */
function FolhaAdicionar({ fechar }: { fechar: () => void }): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { objetivo } = useSessao()
  const ex = useExercicios()
  const [fonte, setFonte] = useState<FonteDosExercicios | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const crianca = perfilEscola(objetivo?.edital)?.crianca ?? null
  // conta de criança: sem links para fora (o adulto abre a IA por conta dele)
  const semLinks = !!objetivo && ehCrianca(objetivo.edital)

  const copiar = async (f: FonteDosExercicios): Promise<void> => {
    setErro(null)
    try {
      await Clipboard.setStringAsync(pedidoDeExercicios({ fonte: f, ano: crianca?.ano ?? null }))
      setFonte(f)
    } catch {
      setErro('Não deu para copiar. Tente de novo.')
    }
  }
  const colar = async (): Promise<void> => {
    setErro(null)
    let texto = ''
    try {
      texto = await Clipboard.getStringAsync()
    } catch {
      // sem acesso: cai no erro abaixo
    }
    const r = ex.receber(texto)
    if (!r.ok) {
      setErro(r.erro)
      return
    }
    fechar()
    router.push('/exercicios/conferir' as Href)
  }
  const digitar = (): void => {
    ex.comecarDigitando()
    fechar()
    router.push('/exercicios/conferir' as Href)
  }

  if (fonte)
    return (
      <Folha fechar={fechar}>
        <View style={estilos.linha}>
          <Icone nome="feito" cor={t.verde} tamanho={18} />
          <Rotulo tom="verde" style={{ fontSize: 13 }}>
            Pedido copiado
          </Rotulo>
        </View>
        <Text accessibilityRole="header" style={[estilos.titulo, { color: t.texto }]}>
          Abra a sua IA, cole e envie
        </Text>
        {semLinks ? null : (
          <View style={estilos.dupla}>
            {IAS.map((ia) => (
              <Pressable
                key={ia.url}
                accessibilityRole="link"
                onPress={() => void Linking.openURL(ia.url)}
                style={({ pressed }) => [
                  estilos.secundario,
                  { borderColor: t.borda, backgroundColor: t.painel, opacity: pressed ? 0.8 : 1 }
                ]}
              >
                <Texto style={{ fontSize: 15 }}>{ia.nome}</Texto>
              </Pressable>
            ))}
          </View>
        )}
        <View style={{ gap: 8 }}>
          <Passo n={1}>
            {fonte === 'foto'
              ? 'Cole o pedido, anexe a foto da folha e envie.'
              : 'Cole o pedido e, logo abaixo, o texto dos exercícios. Envie.'}
          </Passo>
          <Passo n={2}>
            Quando a resposta chegar, copie tudo e volte aqui. Ou toque em Compartilhar › EstudaAI.
          </Passo>
        </View>
        <Botao titulo="Colar a resposta" aoTocar={() => void colar()} />
        {erro ? (
          <Texto tom="vermelho" style={{ fontSize: 14, lineHeight: 20 }}>
            {erro}
          </Texto>
        ) : null}
        <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 19 }}>
          Usa a sua conta da IA (a grátis serve). O app guarda só os exercícios, não a foto.
        </Texto>
      </Folha>
    )

  const fontes: {
    f: FonteDosExercicios | 'digitar'
    nome: string
    desc: string
    icone: NomeDoIcone
  }[] = [
    {
      f: 'foto',
      nome: 'Foto da folha',
      desc: 'Tire a foto e mande para a sua IA com o pedido do app.',
      icone: 'foto'
    },
    {
      f: 'texto',
      nome: 'Colar o texto',
      desc: 'O professor mandou no grupo? Copie e cole.',
      icone: 'colar'
    },
    {
      f: 'digitar',
      nome: 'Digitar um por um',
      desc: 'Pergunta e resposta, sem IA.',
      icone: 'lapis'
    }
  ]
  return (
    <Folha fechar={fechar}>
      <Text accessibilityRole="header" style={[estilos.titulo, { color: t.texto }]}>
        De onde vêm os exercícios?
      </Text>
      <View style={{ gap: 8 }}>
        {fontes.map((o) => (
          <Pressable
            key={o.f}
            accessibilityRole="button"
            accessibilityLabel={`${o.nome}. ${o.desc}`}
            onPress={() => (o.f === 'digitar' ? digitar() : void copiar(o.f))}
            style={({ pressed }) => [
              estilos.fonte,
              { borderColor: t.borda, backgroundColor: t.painel, opacity: pressed ? 0.85 : 1 }
            ]}
          >
            <View style={[estilos.iconeDaFonte, { backgroundColor: t.destaqueFundo }]}>
              <Icone nome={o.icone} cor={t.destaque} tamanho={20} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Texto style={{ fontSize: 16 }}>{o.nome}</Texto>
              <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
                {o.desc}
              </Texto>
            </View>
          </Pressable>
        ))}
      </View>
      {erro ? <Texto tom="vermelho">{erro}</Texto> : null}
      <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 19 }}>
        Foto e texto passam pela sua IA (a grátis serve), como no “Gerar com a sua IA”. O app só
        guarda as questões, não a foto.
      </Texto>
    </Folha>
  )
}

function Passo({ n, children }: { n: number; children: React.ReactNode }): React.JSX.Element {
  const { t } = useTema()
  return (
    <View style={[estilos.linha, { alignItems: 'flex-start' }]}>
      <View style={[estilos.numero, { backgroundColor: t.trilho }]}>
        <Numero tom="medio" style={{ fontSize: 12 }}>
          {n}
        </Numero>
      </View>
      <Texto tom="medio" style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>
        {children}
      </Texto>
    </View>
  )
}

const estilos = StyleSheet.create({
  topo: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  marca: { fontFamily: FONTES.titulo, fontSize: 30, letterSpacing: 2 },
  heroi: { borderWidth: 1.5, borderRadius: RAIO.cartao, padding: 18, gap: 10 },
  sombraEscura: {
    shadowColor: '#3FE0F5',
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 0 }
  },
  sombraClara: {
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 }
  },
  carregando: { alignItems: 'center', gap: 10, paddingVertical: 30 },
  lista: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RAIO.medio,
    overflow: 'hidden'
  },
  listaCorpo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingLeft: 14,
    paddingRight: 6,
    minHeight: 56
  },
  editar: { width: 44, minHeight: 56, alignItems: 'center', justifyContent: 'center' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titulo: { fontFamily: FONTES.titulo, fontSize: 26, lineHeight: 29 },
  dupla: { flexDirection: 'row', gap: 8 },
  secundario: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12
  },
  fonte: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    minHeight: 64
  },
  iconeDaFonte: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center'
  },
  numero: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center'
  }
})
