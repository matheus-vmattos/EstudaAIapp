import {
  avaliarAmostra,
  COMANDOS_A_ENSINAR,
  confundiuCom,
  LETRAS_A_ENSINAR,
  nomeDoAlvo,
  resumoDaVoz,
  VEZES_DA_LETRA,
  VEZES_DO_COMANDO,
  vezesNaFala,
  type AlvoDaVoz,
  type ResultadoDaAmostra,
  type ResumoDoAlvo
} from '@estudaai/core/vozEnsinada'
import { useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Icone } from '../componentes/Icone'
import { Botao } from '../componentes/Painel'
import { Tela } from '../componentes/Tela'
import { Rotulo, Texto, Titulo } from '../componentes/Texto'
import { Secundario } from '../componentes/Turmas'
import {
  enviarRegistroDaEscuta,
  textoDaEscuta,
  useAppAberto,
  useEscuta,
  usePreferenciasDeVoz
} from '../dados/escuta'
import { useVozEnsinada } from '../dados/vozEnsinada'
import { useTema } from '../tema/TemaProvider'

/** a última vez fica à vista por um instante antes da próxima letra */
const ANTES_DA_PROXIMA_MS = 900
/** depois de tantas recusadas seguidas, lembra que dá para pular */
const RECUSADAS_PARA_PULAR = 3

type Grupo = 'letras' | 'comandos'
const ALVOS: Record<Grupo, readonly AlvoDaVoz[]> = {
  letras: LETRAS_A_ENSINAR,
  comandos: COMANDOS_A_ENSINAR
}
const VEZES: Record<Grupo, number> = { letras: VEZES_DA_LETRA, comandos: VEZES_DO_COMANDO }

interface Vez {
  frases: string[]
  resultado: ResultadoDaAmostra
}

/** Ensinar a minha voz: diz cada letra 3 vezes, uma vez na vida. O app passa
 *  a entender o que ESTE celular escreve quando ESTA pessoa fala. */
export default function EnsinarVoz(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { noAparelho } = usePreferenciasDeVoz()
  const minha = useVozEnsinada(noAparelho)
  const aberto = useAppAberto()
  const [grupo, setGrupo] = useState<Grupo>('letras')
  const [k, setK] = useState(0)
  const [vezes, setVezes] = useState<Vez[]>([])
  const [recusada, setRecusada] = useState<{ texto: string; seguidas: number } | null>(null)
  const alvos = ALVOS[grupo]
  const precisa = VEZES[grupo]
  const acabou = k >= alvos.length
  const alvo = alvos[Math.min(k, alvos.length - 1)]

  // duas falas podem chegar antes de a tela redesenhar: a conta é pela ref
  const colhidas = useRef<Vez[]>([])
  const troca = useRef<ReturnType<typeof setTimeout> | null>(null)
  const largarTroca = (): void => {
    if (troca.current) clearTimeout(troca.current)
    troca.current = null
  }
  useEffect(() => largarTroca, [])

  const ir = (proximo: number, g: Grupo = grupo): void => {
    largarTroca()
    colhidas.current = []
    setVezes([])
    setRecusada(null)
    setGrupo(g)
    setK(proximo)
  }
  // guarda a cada letra: fechar no meio não perde as que já ensinou
  const seguir = (): void => {
    if (colhidas.current.length)
      minha.guardar({ [alvo]: colhidas.current.map((v) => v.frases.slice(0, 5)) })
    ir(k + 1)
  }
  const seguirAgora = useRef(seguir)
  seguirAgora.current = seguir

  const escuta = useEscuta(!acabou && aberto, (frases, parcial) => {
    if (parcial) return 'nada'
    // completou esta letra: o que sobrou da fala não conta na próxima
    if (troca.current) return 'comando'
    const dita = vezesNaFala(frases)
    const resultado = avaliarAmostra(alvo, dita.frases)
    if (resultado === 'nao') {
      const texto = dita.frases[0] ?? ''
      // só o começo da fala ("letra…"): espera o resto
      if (texto && texto !== 'letra')
        setRecusada((r) => ({ texto: frases[0], seguidas: (r?.seguidas ?? 0) + 1 }))
      return 'comando'
    }
    const faltam = precisa - colhidas.current.length
    const novas = Array.from({ length: Math.min(dita.vezes, faltam) }, () => ({
      frases: dita.frases,
      resultado
    }))
    colhidas.current = [...colhidas.current, ...novas]
    setVezes(colhidas.current)
    setRecusada(null)
    if (colhidas.current.length >= precisa)
      troca.current = setTimeout(() => {
        troca.current = null
        seguirAgora.current()
      }, ANTES_DA_PROXIMA_MS)
    return 'comando'
  })

  const fechar = (): void => {
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }

  return (
    <Tela abas={false}>
      <View style={estilos.topo}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar"
          onPress={fechar}
          style={estilos.toque}
        >
          <Icone nome="fechar" cor={t.texto} />
        </Pressable>
        <Rotulo tom="texto" accessibilityRole="header" style={{ flex: 1 }}>
          {acabou ? 'Pronto' : 'Ensinar a minha voz'}
        </Rotulo>
      </View>
      {acabou ? (
        <Fim
          grupo={grupo}
          resumo={resumoDaVoz(minha.amostras).filter((r) => alvos.includes(r.alvo))}
          fechar={fechar}
          ensinar={(g) => ir(0, g)}
        />
      ) : (
        <>
          {grupo === 'letras' ? (
            <View style={estilos.fila}>
              {alvos.map((a, j) => (
                <Selo
                  key={a}
                  letra={a}
                  cor={j < k ? t.verde : j === k ? t.destaque : t.fraco}
                  cheio={j === k}
                />
              ))}
            </View>
          ) : (
            <Texto tom="medio" style={{ textAlign: 'center', fontSize: 14 }}>
              {`Comando ${k + 1} de ${alvos.length}`}
            </Texto>
          )}
          <View
            accessible
            accessibilityLiveRegion="polite"
            accessibilityLabel={`Diga ${nomeDoAlvo(alvo)}. ${Math.min(vezes.length + 1, precisa)} de ${precisa}`}
            style={{ alignItems: 'center', marginTop: 10 }}
          >
            <Texto tom="medio" style={{ fontSize: 14 }}>
              Diga do seu jeito
            </Texto>
            <Titulo style={{ fontSize: 54, lineHeight: 64, textAlign: 'center' }}>
              {nomeDoAlvo(alvo)}
            </Titulo>
            <Texto tom="destaque" style={{ fontSize: 14 }}>
              {vezes.length >= precisa ? 'Pronto' : `${vezes.length + 1}ª de ${precisa} vezes`}
            </Texto>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              escuta.estado === 'ouvindo' ? 'Microfone ouvindo' : 'Tentar abrir o microfone de novo'
            }
            onPress={escuta.estado === 'ouvindo' ? undefined : escuta.tentarDeNovo}
            onLongPress={enviarRegistroDaEscuta}
            style={[
              estilos.microfone,
              escuta.estado === 'ouvindo'
                ? { borderColor: t.verde, backgroundColor: t.verdeFundo }
                : { borderColor: t.borda }
            ]}
          >
            <Icone
              nome="microfone"
              cor={escuta.estado === 'ouvindo' ? t.verde : t.fraco}
              tamanho={34}
            />
          </Pressable>
          <Texto
            tom={escuta.estado === 'ouvindo' ? 'verde' : 'medio'}
            style={{ fontSize: 14, textAlign: 'center' }}
          >
            {escuta.estado === 'ouvindo' ? 'Ouvindo…' : textoDaEscuta(escuta, '')}
          </Texto>
          <View style={{ gap: 8, minHeight: 178 }}>
            {vezes.length || recusada ? (
              <Rotulo tom="fraco" style={{ fontSize: 13 }}>
                O que o celular entendeu
              </Rotulo>
            ) : null}
            {vezes.map((v, j) => (
              <Ouvida key={j} alvo={alvo} vez={v} />
            ))}
            {recusada ? (
              <Texto
                tom="ambar"
                accessibilityLiveRegion="polite"
                style={{ fontSize: 14, lineHeight: 20 }}
              >
                {`Ouvi “${recusada.texto.slice(0, 40)}”: não deu para usar. ${
                  recusada.seguidas >= RECUSADAS_PARA_PULAR
                    ? 'Fale só a letra pedida ou toque em Pular.'
                    : 'Diga de novo.'
                }`}
              </Texto>
            ) : null}
          </View>
          <View style={[estilos.fila, { marginTop: 'auto', gap: 10 }]}>
            <View style={{ flex: 1 }}>
              <Secundario titulo="Repetir esta" aoTocar={() => ir(k)} />
            </View>
            <View style={{ flex: 1 }}>
              <Secundario titulo="Pular" aoTocar={seguir} />
            </View>
          </View>
        </>
      )}
    </Tela>
  )
}

function Selo({
  letra,
  cor,
  cheio = false
}: {
  letra: string
  cor: string
  cheio?: boolean
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <View style={[estilos.selo, { borderColor: cor, backgroundColor: cheio ? cor : undefined }]}>
      <Texto style={{ fontSize: 15, lineHeight: 20, color: cheio ? t.acaoTexto : cor }}>
        {letra}
      </Texto>
    </View>
  )
}

function Ouvida({ alvo, vez }: { alvo: AlvoDaVoz; vez: Vez }): React.JSX.Element {
  const { t } = useTema()
  const outra = vez.resultado === 'duvida' ? confundiuCom(alvo, vez.frases) : null
  const [texto, tom] =
    vez.resultado === 'certo'
      ? (['certo', 'verde'] as const)
      : vez.resultado === 'aprendeu'
        ? ([alvo.length === 1 ? `aprendi: é o seu ${alvo}` : 'aprendi', 'destaque'] as const)
        : ([outra ? `parece ${outra}: vou perguntar` : 'vou perguntar', 'ambar'] as const)
  return (
    <View style={[estilos.ouvida, { borderColor: t.borda, backgroundColor: t.painel }]}>
      <Icone nome={vez.resultado === 'duvida' ? 'alerta' : 'feito'} cor={t[tom]} tamanho={17} />
      <Texto numberOfLines={1} style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>
        {vez.frases[0]}
      </Texto>
      <Texto tom={tom} style={{ fontSize: 13, lineHeight: 18 }}>
        {texto}
      </Texto>
    </View>
  )
}

const vezesPorExtenso = (n: number): string => `${n} ${n === 1 ? 'vez' : 'vezes'}`

function linhaDoResumo(r: ResumoDoAlvo): { titulo: string; detalhe: string } {
  const aprendidas = [...new Set(r.aprendidas)]
  const partes = [
    ...(aprendidas.length
      ? [
          `${aprendidas.map((f) => `“${f}”`).join(' e ')} agora é ${
            r.alvo.length === 1 ? `o seu ${r.alvo}` : `“${nomeDoAlvo(r.alvo)}”`
          }`
        ]
      : []),
    ...(r.confusas ? [`${vezesPorExtenso(r.confusas)} saiu igual ao ${r.comQuem.join(' e ')}`] : [])
  ]
  return {
    titulo:
      `Entendi ${r.certas} de ${r.total}` +
      (r.aprendidas.length ? `, aprendi ${r.aprendidas.length}` : ''),
    detalhe: partes.join(' · ') || 'Nada a aprender'
  }
}

function Fim({
  grupo,
  resumo,
  fechar,
  ensinar
}: {
  grupo: Grupo
  resumo: ResumoDoAlvo[]
  fechar: () => void
  ensinar: (g: Grupo) => void
}): React.JSX.Element {
  const { t } = useTema()
  const confusas = resumo.filter((r) => r.confusas)
  const par = confusas[0] ? [confusas[0].alvo, confusas[0].comQuem[0]].sort() : null
  const aprendeu = resumo.some((r) => r.aprendidas.length || r.confusas)
  return (
    <>
      <Texto style={{ fontSize: 19, lineHeight: 26 }}>
        {!resumo.length
          ? 'Nada foi ensinado'
          : aprendeu
            ? 'Já conheço o seu jeito de falar'
            : 'O app já entende a sua voz'}
      </Texto>
      <View>
        {resumo.map((r) => {
          const { titulo, detalhe } = linhaDoResumo(r)
          return (
            <View key={r.alvo} style={[estilos.linha, { borderBottomColor: t.borda }]}>
              {r.alvo.length === 1 ? (
                <Selo letra={r.alvo} cor={r.confusas ? t.ambar : t.verde} />
              ) : null}
              <View style={{ flex: 1 }}>
                <Texto style={{ fontSize: 15, lineHeight: 20 }}>
                  {r.alvo.length === 1 ? titulo : `“${nomeDoAlvo(r.alvo)}” · ${titulo}`}
                </Texto>
                <Texto tom="medio" style={{ fontSize: 13, lineHeight: 18 }}>
                  {detalhe}
                </Texto>
              </View>
            </View>
          )
        })}
      </View>
      {par ? (
        <View style={[estilos.aviso, { borderColor: t.ambarBorda, backgroundColor: t.ambarFundo }]}>
          <Texto style={{ fontSize: 14, lineHeight: 20 }}>
            {`Seu ${par[0]} e seu ${par[1]} às vezes saem iguais`}
          </Texto>
          <Texto tom="medio" style={{ fontSize: 13, lineHeight: 18 }}>
            {`Quando acontecer, eu pergunto “${par[0]} ou ${par[1]}?” em vez de chutar. Responda “primeira” ou “segunda”.`}
          </Texto>
        </View>
      ) : null}
      <View style={{ marginTop: 'auto', gap: 10 }}>
        <Botao titulo="Concluir" aoTocar={fechar} />
        {!resumo.length ? (
          <Secundario titulo="Tentar de novo" aoTocar={() => ensinar(grupo)} />
        ) : grupo === 'letras' ? (
          <Secundario titulo="Ensinar também os comandos" aoTocar={() => ensinar('comandos')} />
        ) : null}
      </View>
    </>
  )
}

const estilos = StyleSheet.create({
  topo: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: -12 },
  toque: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  fila: { flexDirection: 'row', justifyContent: 'center', gap: 12 },
  selo: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  microfone: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 2,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center'
  },
  ouvida: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 42,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1
  },
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1
  },
  aviso: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1 }
})
