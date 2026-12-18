import type { PacoteDeEdital } from '@estudaai/core/edital'
import {
  QUANTAS_DO_TOPICO,
  itemDoAssunto,
  itensDaMateria,
  motivosAgrupados,
  novoPedido,
  rotuloDoItem,
  sessoesDe,
  textoDoPedido,
  totalDoPedido,
  type ModoDoPedido,
  type NivelDoPedido,
  type PedidoParaIa
} from '@estudaai/core/gerarComIa'
import { descricaoDaLacuna } from '@estudaai/core/lacuna'
import { NIVEIS_LIVRES, pedidoLivre, type PerfilLivre } from '@estudaai/core/livre'
import * as Linking from 'expo-linking'
import { useState } from 'react'
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle
} from 'react-native'
import { idDoPedido, useGerar, type Recebido } from '../dados/Gerar'
import { useTema } from '../tema/TemaProvider'
import { FONTES, RAIO } from '../tema/tokens'
import { Icone } from './Icone'
import { Botao } from './Painel'
import { Numero, Rotulo, Texto } from './Texto'

/** no celular, a resposta vem por arquivo compartilhado; na web, colando */
const NO_CELULAR = Platform.OS !== 'web'

type MateriaDoEdital = PacoteDeEdital['materias'][number]

export const IAS = [
  { nome: 'Abrir o Claude', url: 'https://claude.ai/new' },
  { nome: 'Abrir o ChatGPT', url: 'https://chatgpt.com/' }
]

/** a folha por baixo (véu + cartão de baixo), igual às outras da aba */
export function Folha({
  fechar,
  children
}: {
  fechar: () => void
  children: React.ReactNode
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <View style={estilos.veu}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Fechar"
        style={{ flex: 1 }}
        onPress={fechar}
      />
      <View style={[estilos.folha, { backgroundColor: t.folha, borderColor: t.borda }]}>
        <View style={[estilos.alca, { backgroundColor: t.trilho }]} />
        <ScrollView
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ gap: 12 }}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      </View>
    </View>
  )
}

function Escolha({
  on,
  aoTocar,
  children,
  papel = 'radio',
  estilo
}: {
  on: boolean
  aoTocar: () => void
  children: React.ReactNode
  papel?: 'radio' | 'button'
  estilo?: StyleProp<ViewStyle>
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <Pressable
      accessibilityRole={papel}
      accessibilityState={{ checked: on }}
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.escolha,
        {
          borderColor: on ? t.bordaForte : t.borda,
          borderWidth: on ? 1.5 : 1,
          backgroundColor: on ? t.destaqueFundo : t.painel,
          opacity: pressed ? 0.85 : 1
        },
        estilo
      ]}
    >
      {children}
    </Pressable>
  )
}

function Secundario({
  titulo,
  aoTocar
}: {
  titulo: string
  aoTocar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={aoTocar}
      style={({ pressed }) => [
        estilos.secundario,
        { borderColor: t.borda, backgroundColor: t.painel, opacity: pressed ? 0.8 : 1 }
      ]}
    >
      <Texto style={{ fontSize: 15 }}>{titulo}</Texto>
    </Pressable>
  )
}

function Cabeca({ materia }: { materia: string }): React.JSX.Element {
  const { t } = useTema()
  return (
    <>
      <View style={estilos.linha}>
        <Icone nome="faisca" cor={t.destaque} tamanho={18} />
        <Rotulo style={{ fontSize: 13 }}>Gerar com a sua IA</Rotulo>
      </View>
      <Text accessibilityRole="header" style={[estilos.titulo, { color: t.texto }]}>
        {materia}
      </Text>
    </>
  )
}

const descricaoDoPedido = (p: PedidoParaIa): string => {
  if (p.lacuna) return descricaoDaLacuna(p)
  const n = totalDoPedido(p)
  if (p.livre)
    return `O pedido leva: ${p.livre.pedirTrilha ? `a trilha de ${p.materia} e ` : ''}${n} questões${
      p.livre.pedirTrilha ? ' da etapa 1' : ` de ${rotuloDoItem(p.itens[0].texto)}`
    } · nível ${NIVEIS_LIVRES[p.livre.nivel].nome.toLowerCase()} · o formato que o app confere sozinho`
  const assunto =
    p.itens.length === 1 ? rotuloDoItem(p.itens[0].texto) : `${p.itens.length} tópicos do edital`
  const nivel = p.nivel === 'nivelamento' ? 'nivelamento' : `prova${p.banca ? ` ${p.banca}` : ''}`
  return `O pedido leva: ${n} questões de ${p.materia} (${assunto}) · nível ${nivel} · o formato que o app confere sozinho`
}

/** Configurar o pedido → copiado (abrir a IA, colar a resposta) */
export function FolhaGerar({
  materia,
  banca,
  fechar,
  assunto
}: {
  materia: MateriaDoEdital
  banca: string | null
  fechar: () => void
  /** "mais deste assunto": já abre no item do edital que fala dele */
  assunto?: string | null
}): React.JSX.Element {
  const { t } = useTema()
  const gerar = useGerar()
  const itens = itensDaMateria(materia.texto ?? '')
  const doAssunto = itemDoAssunto(itens, assunto)
  const [modo, setModo] = useState<ModoDoPedido>(doAssunto >= 0 ? 'topico' : 'pacote')
  const [item, setItem] = useState(Math.max(0, doAssunto))
  const [quantas, setQuantas] = useState<number>(QUANTAS_DO_TOPICO[0])
  const [nivel, setNivel] = useState<NivelDoPedido>('prova')
  const [copiado, setCopiado] = useState<PedidoParaIa | null>(null)
  const [falhou, setFalhou] = useState(false)
  const certoErrado = /\b(cebraspe|cespe)\b/i.test(banca ?? '')

  const copiar = async (): Promise<void> => {
    const p = novoPedido({
      id: idDoPedido(),
      materia: { nome: materia.nome, texto: materia.texto ?? '' },
      banca,
      modo,
      item,
      quantas,
      nivel
    })
    const ok = await gerar.pedir(p, textoDoPedido(p))
    setFalhou(!ok)
    if (ok) setCopiado(p)
  }

  if (copiado)
    return (
      <Folha fechar={fechar}>
        <Enviado
          pedido={copiado}
          colar={() => {
            fechar()
            void gerar.colar()
          }}
        />
      </Folha>
    )

  return (
    <Folha fechar={fechar}>
      <Cabeca materia={materia.nome} />
      <Rotulo tom="fraco" style={{ fontSize: 12 }}>
        O que pedir
      </Rotulo>
      <View accessibilityRole="radiogroup" style={estilos.dupla}>
        <Escolha on={modo === 'pacote'} aoTocar={() => setModo('pacote')} estilo={{ flex: 1 }}>
          <Texto style={{ fontSize: 15 }}>Pacote da matéria</Texto>
          <Numero tom="fraco" style={{ fontSize: 11 }}>
            {itens.length ? `30 questões · os ${itens.length} tópicos do edital` : '30 questões'}
          </Numero>
        </Escolha>
        {itens.length ? (
          <Escolha on={modo === 'topico'} aoTocar={() => setModo('topico')} estilo={{ flex: 1 }}>
            <Texto style={{ fontSize: 15 }}>Um tópico</Texto>
            <Numero tom="fraco" style={{ fontSize: 11 }}>
              10, 20 ou 30 · o tópico que você escolher
            </Numero>
          </Escolha>
        ) : null}
      </View>
      {modo === 'topico' ? (
        <>
          <View accessibilityRole="radiogroup" style={estilos.chips}>
            {itens.map((x, i) => (
              <Escolha key={i} on={item === i} aoTocar={() => setItem(i)} estilo={estilos.chip}>
                <Texto style={{ fontSize: 14, color: item === i ? t.destaque : t.texto }}>
                  {rotuloDoItem(x)}
                </Texto>
              </Escolha>
            ))}
          </View>
          <View accessibilityRole="radiogroup" style={estilos.dupla}>
            {QUANTAS_DO_TOPICO.map((n) => (
              <Escolha
                key={n}
                on={quantas === n}
                aoTocar={() => setQuantas(n)}
                estilo={[estilos.quanta, { flex: 1 }]}
              >
                <Numero style={{ fontSize: 15, color: quantas === n ? t.destaque : t.texto }}>
                  {n}
                </Numero>
              </Escolha>
            ))}
          </View>
        </>
      ) : null}
      <Rotulo tom="fraco" style={{ fontSize: 12 }}>
        Nível
      </Rotulo>
      <View accessibilityRole="radiogroup" style={estilos.dupla}>
        {(['nivelamento', 'prova'] as const).map((n) => (
          <Escolha
            key={n}
            on={nivel === n}
            aoTocar={() => setNivel(n)}
            estilo={[estilos.quanta, { flex: 1 }]}
          >
            <Texto style={{ fontSize: 15, color: nivel === n ? t.destaque : t.texto }}>
              {n === 'nivelamento' ? 'Nivelamento' : `Prova${banca ? ` ${banca}` : ''}`}
            </Texto>
          </Escolha>
        ))}
      </View>
      <Texto tom="medio" style={{ fontSize: 14, lineHeight: 20 }}>
        No estilo{' '}
        <Text style={{ fontFamily: FONTES.textoMedio, color: t.texto }}>
          {banca || 'de concurso'}
        </Text>
        {certoErrado
          ? ': itens de certo ou errado, com pegadinhas de exceção e de prazo.'
          : ': 5 alternativas (A–E), enunciado direto, pegadinhas de exceção e de prazo.'}{' '}
        Cada uma com resolução e o engano por trás de cada letra errada.
      </Texto>
      <Botao titulo="Copiar o pedido" aoTocar={() => void copiar()} />
      {falhou ? (
        <Texto tom="vermelho" style={{ fontSize: 14 }}>
          Não deu para copiar. Tente de novo.
        </Texto>
      ) : null}
      <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 19 }}>
        {gerar.compartilha === false
          ? 'As que você gerar ficam só com você: o compartilhar está desligado no Perfil.'
          : 'As que passarem na conferência também entram em teste no banco, sem o seu nome, para quem estuda o mesmo edital. Dá para desligar no Perfil.'}
      </Texto>
    </Folha>
  )
}

/** Por conta própria: um pedido só, sem escolher nada. Sem etapa, a IA monta
 *  a trilha (ou uma nova, no fim dela) e manda as 10 primeiras. */
export function FolhaLivre({
  perfil,
  etapa,
  fechar,
  aoColar
}: {
  perfil: PerfilLivre
  etapa?: number
  fechar: () => void
  /** depois de copiar: fechar a folha e ler a resposta */
  aoColar: () => void
}): React.JSX.Element {
  const gerar = useGerar()
  const [copiado, setCopiado] = useState<PedidoParaIa | null>(null)
  const [falhou, setFalhou] = useState(false)
  const nomeDaEtapa = etapa !== undefined ? perfil.trilha[etapa] : undefined

  const copiar = async (): Promise<void> => {
    const p = pedidoLivre({ id: idDoPedido(), perfil, etapa: nomeDaEtapa ? etapa : undefined })
    const ok = await gerar.pedir(p, textoDoPedido(p))
    setFalhou(!ok)
    if (ok) setCopiado(p)
  }

  if (copiado)
    return (
      <Folha fechar={fechar}>
        <Enviado pedido={copiado} colar={aoColar} />
      </Folha>
    )

  return (
    <Folha fechar={fechar}>
      <Cabeca materia={perfil.assunto} />
      <Texto tom="medio" style={{ fontSize: 15, lineHeight: 22 }}>
        {nomeDaEtapa
          ? `10 questões novas da etapa ${etapa! + 1}: ${nomeDaEtapa}.`
          : perfil.trilha.length
            ? 'Você terminou a trilha. A sua IA monta uma nova, um passo acima, e manda as 10 primeiras questões.'
            : 'A sua IA monta a sua trilha (de 4 a 8 etapas, do básico ao que você quer) e manda as 10 primeiras questões.'}
      </Texto>
      <Texto tom="medio" style={{ fontSize: 14, lineHeight: 20 }}>
        Questões curtas, de 5 alternativas, que dá para entender ouvindo. Cada uma com a explicação
        e o porquê de cada letra.
      </Texto>
      <Botao titulo="Copiar o pedido" aoTocar={() => void copiar()} />
      {falhou ? (
        <Texto tom="vermelho" style={{ fontSize: 14 }}>
          Não deu para copiar. Tente de novo.
        </Texto>
      ) : null}
      <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 19 }}>
        {gerar.compartilha === false
          ? 'As que você gerar ficam só com você: o compartilhar está desligado no Perfil.'
          : 'As que passarem na conferência também entram em teste no banco, sem o seu nome, para quem estuda o mesmo assunto. Dá para desligar no Perfil.'}
      </Texto>
    </Folha>
  )
}

/** Pedido copiado: abrir a IA, colar, voltar com a resposta */
export function Enviado({
  pedido,
  colar
}: {
  pedido: PedidoParaIa
  colar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <>
      <View style={estilos.linha}>
        <Icone nome="feito" cor={t.verde} tamanho={18} />
        <Rotulo tom="verde" style={{ fontSize: 13 }}>
          Pedido copiado
        </Rotulo>
      </View>
      <Text accessibilityRole="header" style={[estilos.titulo, { color: t.texto }]}>
        Abra a sua IA, cole e envie
      </Text>
      <Numero tom="medio" style={{ lineHeight: 19 }}>
        {descricaoDoPedido(pedido)}
      </Numero>
      <View style={estilos.dupla}>
        {IAS.map((ia) => (
          <Pressable
            key={ia.url}
            accessibilityRole="link"
            onPress={() => void Linking.openURL(ia.url)}
            style={({ pressed }) => [
              estilos.secundario,
              {
                flex: 1,
                borderColor: t.borda,
                backgroundColor: t.painel,
                opacity: pressed ? 0.8 : 1
              }
            ]}
          >
            <Texto style={{ fontSize: 15 }}>{ia.nome}</Texto>
          </Pressable>
        ))}
      </View>
      <View style={{ gap: 8 }}>
        <Passo n={1}>Cole o pedido e envie. Outra IA serve também.</Passo>
        {NO_CELULAR ? (
          <Passo n={2}>
            A IA responde com um{' '}
            <Text style={{ fontFamily: FONTES.textoMedio, color: t.texto }}>arquivo</Text>. Toque
            nele ›{' '}
            <Text style={{ fontFamily: FONTES.textoMedio, color: t.texto }}>
              Compartilhar › EstudaAI
            </Text>
            . O app confere e apaga o arquivo depois de ler.
          </Passo>
        ) : (
          <Passo n={2}>
            Na resposta, toque em Copiar (veio arquivo? abra e copie tudo). Volte aqui e cole.
          </Passo>
        )}
      </View>
      {NO_CELULAR ? (
        <>
          <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 19 }}>
            Sua IA não fez arquivo? Toque em Copiar na resposta e volte: o app lê sozinho.
          </Texto>
          <Secundario titulo="Colar a resposta" aoTocar={colar} />
        </>
      ) : (
        <Botao titulo="Colar a resposta" aoTocar={colar} />
      )}
      <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 19 }}>
        Usa a sua conta da IA (a grátis serve). O EstudaAI não cobra por isso.
      </Texto>
    </>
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

function Linha({
  marca,
  cor,
  children
}: {
  marca: string
  cor: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <View style={[estilos.linha, { alignItems: 'flex-start' }]}>
      <Numero style={{ width: 16, fontSize: 14, color: cor }}>{marca}</Numero>
      <Texto style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>{children}</Texto>
    </View>
  )
}

/** O que chegou da IA: quantas ficaram prontas, o que ficou de fora e o
 *  pedido das que faltaram */
export function FolhaChegou({
  recebido,
  fechar,
  comecar
}: {
  recebido: Recebido
  fechar: () => void
  comecar: (ids: string[], titulo: string) => void
}): React.JSX.Element {
  const { t } = useTema()
  const gerar = useGerar()
  const [copiado, setCopiado] = useState<PedidoParaIa | null>(null)

  if (copiado)
    return (
      <Folha fechar={fechar}>
        <Enviado
          pedido={copiado}
          colar={() => {
            setCopiado(null)
            void gerar.colar()
          }}
        />
      </Folha>
    )

  if (recebido.estado === 'lendo')
    return (
      <Folha fechar={fechar}>
        <View style={[estilos.linha, { minHeight: 80, justifyContent: 'center' }]}>
          <ActivityIndicator color={t.destaque} />
          <Texto tom="medio">Conferindo as questões…</Texto>
        </View>
      </Folha>
    )

  if (recebido.estado === 'erro')
    return (
      <Folha fechar={fechar}>
        <Rotulo tom="vermelho" style={{ fontSize: 13 }}>
          Não deu para ler
        </Rotulo>
        <Texto style={{ fontSize: 16, lineHeight: 23 }}>{recebido.erro}</Texto>
        <Botao titulo="Colar de novo" aoTocar={() => void gerar.colar()} />
        <Secundario titulo="Fechar" aoTocar={fechar} />
      </Folha>
    )

  const { pedido, guardadas, fora, faltam, vieram, cortada } = recebido
  const pedidas = totalDoPedido(pedido)
  const nFaltam = faltam ? totalDoPedido(faltam) : 0
  const comeco = Math.min(10, guardadas.length)
  const faltaramItens = faltam?.itens.map((i) => rotuloDoItem(i.texto)) ?? []
  return (
    <Folha fechar={fechar}>
      <Rotulo tom={faltam ? 'ambar' : 'verde'} style={{ fontSize: 13 }}>
        {faltam ? (cortada ? 'Chegou pela metade' : 'Chegaram, faltou um pouco') : 'Chegaram'}
      </Rotulo>
      <Text accessibilityRole="header" style={[estilos.titulo, { color: t.texto }]}>
        {guardadas.length} {guardadas.length === 1 ? 'pronta' : 'prontas'} de {pedidas}
      </Text>
      <Numero tom="medio">
        {pedido.materia} ·{' '}
        {pedido.livre
          ? NIVEIS_LIVRES[pedido.livre.nivel].nome.toLowerCase()
          : pedido.nivel === 'nivelamento'
            ? 'nivelamento'
            : 'prova'}{' '}
        · vieram {vieram}
      </Numero>
      <View style={{ gap: 8 }}>
        {guardadas.length ? (
          <Linha marca="✓" cor={t.verde}>
            {guardadas.length} {guardadas.length === 1 ? 'pronta' : 'prontas'}, com gabarito,
            resolução e o engano de cada letra errada
          </Linha>
        ) : null}
        {cortada ? (
          <Linha marca="✕" cor={t.vermelho}>
            A resposta parou no meio: a última ficou de fora
          </Linha>
        ) : null}
        {motivosAgrupados(fora).map((m) => (
          <Linha key={m} marca="✕" cor={t.vermelho}>
            {m}
          </Linha>
        ))}
        {faltaramItens.length ? (
          <Linha marca="·" cor={t.fraco}>
            Faltaram:{' '}
            {faltaramItens.length > 3
              ? `${faltaramItens.slice(0, 3).join(' · ')} e mais ${faltaramItens.length - 3} tópicos`
              : faltaramItens.join(' · ')}
          </Linha>
        ) : null}
        {guardadas.length ? (
          <Linha marca="✓" cor={t.verde}>
            Guardadas em Suas questões: {sessoesDe(guardadas.length)} sem voltar à IA
          </Linha>
        ) : null}
        {gerar.arquivoApagado ? (
          <Linha marca="✓" cor={t.verde}>
            O arquivo foi apagado deste celular depois de lido
          </Linha>
        ) : null}
      </View>
      {faltam ? (
        <View style={[estilos.aviso, { borderColor: t.ambarBorda, backgroundColor: t.ambarFundo }]}>
          <Texto style={{ fontSize: 14, lineHeight: 20 }}>
            {cortada
              ? `A sua IA parou no meio: é comum na versão grátis. O pedido das ${nFaltam} que faltam já leva os tópicos que ficaram de fora.`
              : `O pedido das ${nFaltam} que faltam já leva os tópicos que ficaram de fora.`}
          </Texto>
          <Secundario
            titulo={`Copiar o pedido das ${nFaltam} que faltam`}
            aoTocar={() =>
              void gerar.pedir(faltam, textoDoPedido(faltam)).then((ok) => {
                if (ok) setCopiado(faltam)
              })
            }
          />
        </View>
      ) : null}
      {comeco ? (
        <Botao
          titulo={`Começar ${comeco} ${comeco === 1 ? 'questão' : 'questões'}`}
          aoTocar={() =>
            comecar(
              guardadas.slice(0, comeco).map((q) => q.id),
              pedido.materia
            )
          }
        />
      ) : null}
      <Secundario titulo={comeco ? 'Guardar para depois' : 'Fechar'} aoTocar={fechar} />
    </Folha>
  )
}

const estilos = StyleSheet.create({
  veu: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  folha: {
    borderTopLeftRadius: RAIO.cartao,
    borderTopRightRadius: RAIO.cartao,
    borderTopWidth: 1,
    padding: 18,
    paddingBottom: 34,
    gap: 12,
    width: '100%',
    maxWidth: 520,
    maxHeight: '92%',
    alignSelf: 'center'
  },
  alca: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titulo: { fontFamily: FONTES.titulo, fontSize: 26, lineHeight: 29 },
  dupla: { flexDirection: 'row', gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  escolha: { borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, gap: 3 },
  chip: { minHeight: 44, justifyContent: 'center', paddingVertical: 8 },
  quanta: { minHeight: 46, alignItems: 'center', justifyContent: 'center' },
  secundario: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12
  },
  numero: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center'
  },
  aviso: { borderRadius: 14, borderWidth: 1, padding: 12, gap: 10 }
})
