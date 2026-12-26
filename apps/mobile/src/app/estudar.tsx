import {
  comandoNoParcial,
  entenderComando,
  normalizarFala,
  pareceEco,
  type ComandoDeVoz
} from '@estudaai/core/comandoDeVoz'
import { estadosDosErros } from '@estudaai/core/erros'
import { criarTravaDeToque } from '@estudaai/core/travaDeToque'
import {
  falasCurtasDaResolucao,
  alternativasFaladas,
  ehCertoOuErrado,
  falasAoVoltar,
  falasDaQuestao,
  falasDaResolucao,
  marcaDita,
  letraFalada
} from '@estudaai/core/falar'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { Redirect, useRouter, type Href } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { LinearGradient } from 'expo-linear-gradient'
import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { AppState, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { doBancoCompartilhado, FolhaDeDenuncia, SeloDaQuestao } from '../componentes/Denuncia'
import { VoltaNoutroDia } from '../componentes/ErrosAntigos'
import { FolhaModal, OpcaoDaFolha } from '../componentes/FolhaSimples'
import { Fundo } from '../componentes/Fundo'
import { PilulaDaFila } from '../componentes/AvisoDaFila'
import { Icone } from '../componentes/Icone'
import { Botao } from '../componentes/Painel'
import { Secundario } from '../componentes/Turmas'
import { QuadroDeContas, useQuadros } from '../componentes/QuadroDeContas'
import { useTecladoDoCelular } from '../componentes/tecladoDoCelular'
import { EscalaDoTexto, Numero, Rotulo, Texto } from '../componentes/Texto'
import { useEstudo } from '../dados/Estudo'
import { letraOriginal } from '@estudaai/core/embaralhar'
import {
  anotarEscuta,
  enviarRegistroDaEscuta,
  textoDaEscuta,
  tocarNaEscuta,
  useAppAberto,
  useEscuta,
  usePreferenciasDeVoz
} from '../dados/escuta'
import { useSessao } from '../dados/Sessao'
import { useSetsDaTurma } from '../dados/SetsDaTurma'
import { useLeitor } from '../dados/voz'
import { entregarAtividade, useTurmas } from '../dados/Turmas'
import { useVozEnsinada } from '../dados/vozEnsinada'
import { useTema } from '../tema/TemaProvider'
import { FONTES, RAIO } from '../tema/tokens'

const relogio = (ms: number): string => {
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0')
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

const velocidadeEscrita = (v: number): string => `${String(v).replace('.', ',')}×`

/** Questão, uma por tela, com o fone: a voz lê o enunciado e cada
 *  alternativa, destacando o que está lendo; depois de conferir, lê a
 *  resolução. Responde tocando ou, com "Responder falando" ligado
 *  (opcional), falando: "repetir" a qualquer hora, a letra no meio da
 *  leitura, "conferir", "próxima", "pausar". */

type AvisoDeVoz = {
  texto: string
  tipo: 'info' | 'dica' | 'marcou' | 'duvida'
  letras?: [string, string]
}

/** quanto tempo o que a voz leu ainda conta como eco: o reconhecedor
 *  entrega o texto com atraso */
const ECO_MS = 4000
/** a letra anunciada ("Bê.") volta pelo microfone logo: só nesse tempo é eco */
const LETRA_ECO_MS = 2000
/** parciais e a final de uma mesma fala chegam dentro deste tempo */
const MESMA_FALA_MS = 3000
/** na mesma fala (sem final no meio), o mesmo comando não se repete por este tempo */
const NA_MESMA_FALA_MS = 8000
/** a voz do app voltou pelo microfone tantas vezes: sugere o fone (uma vez) */
const ECOS_PARA_SUGERIR_FONE = 3
/** respondeu falando: confere sozinho depois de dizer a letra */
const CONFERIR_SOZINHO_MS = 1000
/** a letra veio de um som ensinado (“lebre”): mais tempo para o “desfazer” */
const CONFERIR_ENSINADA_MS = 3000
/** e, lido o resultado, a próxima questão vem depois deste silêncio */
const ANTES_DE_AVANCAR_MS = 1200
export default function Estudar(): React.JSX.Element {
  const { sessao } = useEstudo()
  if (!sessao?.questoes.length) return <Redirect href="/" />
  return <Sessao />
}

type Lendo = 'questao' | 'resolucao'

/** "Letra": o tamanho do texto da questão, lembrado no aparelho */
const TAMANHOS = [1, 1.15, 1.3] as const
const CHAVE_DA_LETRA = 'estudo:letra'

function Sessao(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const estudo = useEstudo()
  const { sessao, responder, terminar: terminarSessao } = estudo
  const { objetivo } = useSessao()
  // voltou a um treino que ficou no meio
  const andamento = sessao!.andamento
  // atividade da turma: as questões chegam sem gabarito e voltam corrigidas
  // na entrega (aí trocam aqui)
  const atividade = sessao!.atividade
  // Treino da turma: nada vai para as suas respostas
  const treino = !!sessao!.treino
  // o professor vendo a atividade como o aluno: mesma tela e mesmos textos,
  // nada gravado
  const previa = !!sessao!.previa
  const comoAtividade = !!atividade || previa
  const { recarregar: recarregarTurmas } = useTurmas()
  const { registrar: registrarNoSet } = useSetsDaTurma()
  const [questoes, setQuestoes] = useState(sessao!.questoes)
  const [enviando, setEnviando] = useState(false)
  const [erroDaEntrega, setErroDaEntrega] = useState<string | null>(null)
  // tesoura: as alternativas que a pessoa cortou em cada questão
  const [cortadas, setCortadas] = useState<string[][]>(() => sessao!.questoes.map(() => []))
  // letra: o tamanho do texto da questão (multiplica a letra maior da conta)
  const escalaDaConta = useContext(EscalaDoTexto)
  const [letra, setLetra] = useState<number>(1)
  useEffect(() => {
    void AsyncStorage.getItem(CHAVE_DA_LETRA)
      .then((v) => {
        const n = Number(v)
        if ((TAMANHOS as readonly number[]).includes(n)) setLetra(n)
      })
      .catch(() => undefined)
  }, [])
  const mudarLetra = (passo: 1 | -1): void => {
    const k = TAMANHOS.indexOf(letra as (typeof TAMANHOS)[number])
    const nova = TAMANHOS[Math.min(TAMANHOS.length - 1, Math.max(0, k + passo))]
    setLetra(nova)
    void AsyncStorage.setItem(CHAVE_DA_LETRA, String(nova)).catch(() => undefined)
  }
  const leitor = useLeitor()
  const voz = usePreferenciasDeVoz()
  const [avisoDeVoz, setAvisoDeVoz] = useState<AvisoDeVoz | null>(null)
  const conferirEm = useRef<ReturnType<typeof setTimeout> | null>(null)
  /** respondeu falando: depois do resultado, vai sozinho para a próxima */
  const avancarEm = useRef<ReturnType<typeof setTimeout> | null>(null)
  /** o último comando feito num parcial (para a final dele não repetir) */
  const jaFeito = useRef<{
    chave: string
    ate: number
    fala: number
    em: number
    texto: string
  } | null>(null)
  /** a resolução lida é a curta (respondeu falando) até pedir "explicar" */
  const [resolucaoCurta, setResolucaoCurta] = useState(false)
  // "voltar" pela voz a uma questão conferida: lê o que marcou e o resultado
  // (não responde de novo); "explicar" troca pela explicação inteira
  const [falasDaVolta, setFalasDaVolta] = useState<string[] | null>(null)
  const voltando = useRef(false)
  /** a dica do "explicar" sai só na primeira resolução curta da sessão */
  const jaDeuDica = useRef(false)
  const [comDica, setComDica] = useState(false)
  // toque duplo ou mão que treme: o 2º toque não cai no botão que acabou de
  // mudar de função (Conferir → Mapa, Próxima na questão nova, Terminar)
  const trava = useRef(criarTravaDeToque()).current
  const travado = (fn: () => void) => (): void => {
    if (trava.pode()) fn()
  }
  // a escuta: só com o fone ligado, na questão, com o app aberto
  const ativo = useAppAberto()
  const ensinada = useVozEnsinada().ensinada
  const [i, setI] = useState(andamento?.i ?? 0)
  const [marcadas, setMarcadas] = useState<(string | null)[]>(
    () => andamento?.marcadas ?? questoes.map(() => null)
  )
  // na atividade, as letras marcadas ficam no aparelho até entregar
  const chaveDasMarcadas = atividade ? `turmas:marcadas:${atividade.id}` : null
  const marcadasLidas = useRef(!chaveDasMarcadas)
  useEffect(() => {
    if (!chaveDasMarcadas) return
    void AsyncStorage.getItem(chaveDasMarcadas)
      .then((v) => {
        const g = JSON.parse(v ?? '[]') as unknown
        if (Array.isArray(g))
          setMarcadas((m) =>
            m.map((x, k) =>
              typeof g[k] === 'string' && /^[A-E]$/.test(g[k] as string) ? (g[k] as string) : x
            )
          )
      })
      .catch(() => undefined)
      .finally(() => {
        marcadasLidas.current = true
      })
  }, [chaveDasMarcadas])
  const [conferidas, setConferidas] = useState<boolean[]>(
    () => andamento?.conferidas ?? questoes.map(() => false)
  )
  // abre lendo se pediu agora (Ouvir no fone) ou se deixou ligado no Perfil
  const [ouvindo, setOuvindo] = useState(sessao!.ouvir || voz.abrirLendo)
  const [lendo, setLendo] = useState<Lendo>('questao')
  const [mapa, setMapa] = useState(false)
  const [denunciando, setDenunciando] = useState(false)
  const [denunciadas, setDenunciadas] = useState<string[]>([])
  // quadro de contas: um por questão, só nesta sessão
  const [quadroAberto, setQuadroAberto] = useState(false)
  // o menu ⋯ do topo: quadro, tamanho da letra e denunciar
  const [menu, setMenu] = useState(false)
  const quadros = useQuadros()
  const teclado = useTecladoDoCelular()
  // o espaço que a questão e o quadro dividem (encolhe com o teclado aberto)
  const [area, setArea] = useState(0)
  // simulado: nada de gabarito até entregar; o tempo da prova corre para baixo
  const prova = sessao!.prova
  const [entregue, setEntregue] = useState(false)
  const emProva = !!prova && !entregue
  const limite = prova?.minutos ? prova.minutos * 60_000 : null
  const tempos = useRef<number[]>(andamento ? [...andamento.tempos] : questoes.map(() => 0))
  // cronômetro da sessão, que pausa. Conta pelo relógio, não pelos tiques:
  // com o celular travado os tiques param, o tempo da prova não
  const [parado, setParado] = useState(false)
  const [acumulado, setAcumulado] = useState(andamento?.ms ?? 0)
  const [desde, setDesde] = useState(() => Date.now())
  const [agora, setAgora] = useState(() => Date.now())
  const decorrido = parado ? acumulado : acumulado + Math.max(0, agora - desde)
  const pausar = (): void => {
    if (parado) return
    setAcumulado((a) => a + Math.max(0, Date.now() - desde))
    setParado(true)
  }
  const continuar = (): void => {
    if (!parado) return
    setDesde(Date.now())
    setAgora(Date.now())
    setParado(false)
  }
  const inicioDaQuestao = useRef(Date.now())
  const rolagem = useRef<React.ComponentRef<typeof ScrollView>>(null)

  const q = questoes[i]
  const marcada = marcadas[i]
  const conferida = conferidas[i]
  const falasQ = falasDaQuestao(q)
  const falasR =
    falasDaVolta ??
    (resolucaoCurta ? falasCurtasDaResolucao(q, marcada, comDica) : falasDaResolucao(q, marcada))
  const falas = lendo === 'questao' ? falasQ : falasR
  // as últimas falas da questão são as alternativas; o resto, o enunciado
  const primeiraAlternativa = falasQ.length - alternativasFaladas(q)
  // certo ou errado: a pessoa diz a palavra, não a letra
  const ce = ehCertoOuErrado(q)
  const dita = (l: string): string => (ce ? (l === 'C' ? 'Certo' : 'Errado') : letraFalada(l))
  const naTela = (l: string): string => (ce ? dita(l) : l)
  const lida = ouvindo && leitor.falando && lendo === 'questao' ? leitor.atual : -1

  // a alternativa que a voz lê fica à vista: com o player aberto, D e E
  // ficavam escondidas embaixo dele
  const visivel = useRef({ topo: 0, altura: 0, grupo: 0, alts: [] as { y: number; h: number }[] })
  useEffect(() => {
    const k = lida - primeiraAlternativa
    const v = visivel.current
    const a = v.alts[k]
    if (k < 0 || !a || !v.altura) return
    const y = v.grupo + a.y
    if (y >= v.topo && y + a.h <= v.topo + v.altura) return
    rolagem.current?.scrollTo({ y: Math.max(0, y + a.h - v.altura + 16), animated: true })
  }, [lida, primeiraAlternativa])

  // o que a voz leu nos últimos segundos (para não ouvir a si mesma). A
  // letra é anunciada no começo da alternativa ("Bê."): o eco dela vale
  // a partir de quando começou, não até o fim do texto da alternativa.
  const recentes = useRef<{ texto: string; letra: string | null; ate: number; letraAte: number }[]>(
    []
  )
  useEffect(() => {
    const agora = Date.now()
    for (const r of recentes.current) if (r.ate === Infinity) r.ate = agora
    if (leitor.falando) {
      const k = leitor.atual - primeiraAlternativa
      // "Certo ou errado?": o eco dela é como o de uma letra, só logo depois
      // (a pessoa responde "certo" assim que a voz pergunta)
      const pergunta = lendo === 'questao' && ce && leitor.atual === falas.length - 1
      if (pergunta)
        for (const l of ['C', 'E'])
          recentes.current.push({
            texto: '',
            letra: l,
            ate: Infinity,
            letraAte: agora + LETRA_ECO_MS
          })
      else
        recentes.current.push({
          // como a voz diz: "Alternativa B. texto" sai "Bê. texto"
          texto: (falas[leitor.atual] ?? '').replace(
            /^Alternativa ([A-E])\.\s*/,
            (_, l: string) => `${letraFalada(l)}. `
          ),
          letra: lendo === 'questao' && k >= 0 ? (q.alternativas[k]?.letra ?? null) : null,
          ate: Infinity,
          letraAte: agora + LETRA_ECO_MS
        })
    }
    recentes.current = recentes.current.filter((r) => r.ate > agora - ECO_MS)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leitor.falando, leitor.atual, lendo, i])

  // no registro do microfone: por que a escuta está ligada ou não
  useEffect(() => {
    if (voz.responderFalando)
      anotarEscuta(
        `tela: fone ${ouvindo ? 'sim' : 'não'} · app ${ativo ? 'aberto' : 'fundo'} · mapa ${mapa ? 'sim' : 'não'} · denúncia ${denunciando ? 'sim' : 'não'}`
      )
  }, [ouvindo, voz.responderFalando, ativo, mapa, denunciando])
  /** quantas vezes a voz do app voltou pelo microfone nesta sessão */
  const ecos = useRef(0)
  /** a fala (ainda aberta) que virou a pergunta "B ou D?" */
  const falaDaDuvida = useRef(-1)
  const escuta = useEscuta(
    ouvindo && voz.responderFalando && ativo && !mapa && !denunciando,
    (frases, parcial, fala) => {
      const agora = Date.now()
      const rec = recentes.current.filter((r) => r.ate > agora - ECO_MS)
      const ctx = {
        letras: q.alternativas.map((a) => a.letra),
        lendoAgora: rec.map((r) => r.texto).join(' '),
        letrasLidas: rec
          .filter((r) => r.letraAte > agora)
          .map((r) => r.letra)
          .filter((l): l is string => !!l),
        ensinada,
        // a final da mesma fala que abriu a pergunta não é a resposta dela
        duvida:
          avisoDeVoz?.tipo === 'duvida' && falaDaDuvida.current !== fala
            ? avisoDeVoz.letras
            : undefined
      }
      // ainda falando: age já no comando claro; a letra solta ("bê", "de")
      // espera a frase final (pode ser o começo de "de novo")
      const p = parcial ? comandoNoParcial(frases, ctx) : null
      const cmd = parcial ? (p && !p.esperar ? p.comando : null) : entenderComando(frases, ctx)
      // era a própria voz do app: não mostra. O que a pessoa disse e não virou
      // comando aparece ("Ouvi …"), mesmo com a voz lendo
      if (!cmd) {
        if (parcial || !pareceEco(frases[0], ctx.lendoAgora)) return 'nada'
        // a voz do alto-falante volta pelo microfone: com fone, não
        if (++ecos.current === ECOS_PARA_SUGERIR_FONE && !avisoDeVoz)
          setAvisoDeVoz({
            texto: 'Estou me ouvindo no alto-falante · com fone de ouvido eu te entendo melhor',
            tipo: 'dica'
          })
        return 'eco'
      }
      // o mesmo comando logo depois é a mesma fala (outro parcial dela ou a
      // final): não faz de novo. A final fecha a fala; o próximo vale.
      const chave = cmd.tipo === 'letra' ? `letra ${cmd.letra}` : cmd.tipo
      // A final pode chegar atrasada: se é a mesma fala (nenhuma final no
      // meio) e começa pelo que o parcial já fez, também não repete
      const feito = jaFeito.current
      const texto = normalizarFala(frases[0])
      const repetido =
        !!feito &&
        feito.chave === chave &&
        (feito.ate > agora ||
          (!parcial &&
            feito.fala === fala &&
            agora - feito.em < NA_MESMA_FALA_MS &&
            texto.startsWith(feito.texto)))
      if (repetido) {
        jaFeito.current = parcial ? { ...feito, ate: agora + MESMA_FALA_MS } : null
        return 'comando'
      }
      jaFeito.current = parcial
        ? { chave, ate: agora + MESMA_FALA_MS, fala, em: agora, texto }
        : null
      if (cmd.tipo === 'duvida') falaDaDuvida.current = parcial ? fala : -1
      executarComando(cmd)
      return 'comando'
    }
  )
  /** cada resultado curto ganha uma vez; cancelar troca a vez e o fim da
   *  leitura dele não avança mais */
  const vezDoAvanco = useRef(0)
  const cancelarConferir = (): void => {
    vezDoAvanco.current++
    if (conferirEm.current) clearTimeout(conferirEm.current)
    if (avancarEm.current) clearTimeout(avancarEm.current)
    conferirEm.current = avancarEm.current = null
  }
  // o aviso de "repetir" e "pausado" some sozinho
  useEffect(() => {
    if (avisoDeVoz?.tipo !== 'info' && avisoDeVoz?.tipo !== 'dica') return
    const id = setTimeout(() => setAvisoDeVoz(null), avisoDeVoz.tipo === 'dica' ? 6000 : 2500)
    return () => clearTimeout(id)
  }, [avisoDeVoz])
  // nova questão: nada pendente da anterior
  useEffect(() => {
    cancelarConferir()
    setAvisoDeVoz(null)
    setResolucaoCurta(false)
    setComDica(false)
    setFalasDaVolta(null)
  }, [i])
  useEffect(() => cancelarConferir, [])
  // mapa, menu, quadro ou denúncia abertos: nada confere nem avança sozinho
  useEffect(() => {
    if (mapa || menu || quadroAberto || denunciando) cancelarConferir()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapa, menu, quadroAberto, denunciando])

  useEffect(() => {
    if (parado) return
    const id = setInterval(() => setAgora(Date.now()), 1000)
    // voltou do segundo plano: acerta na hora
    const volta = AppState.addEventListener('change', (e) => {
      if (e === 'active') setAgora(Date.now())
    })
    return () => {
      clearInterval(id)
      volta.remove()
    }
  }, [parado])

  // nova questão: volta a ler do começo (se o fone está ligado)
  useEffect(() => {
    const k = i
    inicioDaQuestao.current = Date.now()
    // no simulado, soma o tempo de cada visita à questão
    const somar = (): void => {
      tempos.current[k] += Date.now() - inicioDaQuestao.current
      inicioDaQuestao.current = Date.now()
    }
    setLendo('questao')
    const veio = voltando.current
    voltando.current = false
    const m = marcadas[k]
    if (!ouvindo) leitor.parar()
    else if (veio && m && conferidas[k] && !emProva) {
      const f = falasAoVoltar(questoes[k], m, k + 1)
      setFalasDaVolta(f)
      setLendo('resolucao')
      leitor.falar(f)
    } else if (veio && m && emProva) {
      // simulado: lê a questão e depois diz a marca (dá para trocar)
      leitor.falar(falasDaQuestao(questoes[k]), 0, () => {
        const texto = marcaDita(questoes[k], m)
        leitor.avisar(texto)
        recentes.current.push({ texto, letra: null, ate: Date.now() + 4000, letraAte: 0 })
      })
    } else leitor.falar(falasDaQuestao(questoes[k]))
    return somar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i])

  // guarda onde está a cada resposta: fechou o app ou saiu, o Início oferece
  // continuar daqui. Terminou ou entregou, não há o que continuar.
  const acabou = useRef(false)
  const guardar = useRef(() => {})
  guardar.current = () => {
    if (acabou.current) return
    const ja = Date.now()
    // com o tempo da questão aberta, que ainda não foi somado
    const comEsta = [...tempos.current]
    comEsta[i] += ja - inicioDaQuestao.current
    estudo.guardarAndamento({
      i,
      marcadas,
      conferidas,
      ms: parado ? acumulado : acumulado + Math.max(0, ja - desde),
      tempos: comEsta
    })
  }
  useEffect(() => guardar.current(), [i, marcadas, conferidas])
  // foi para o segundo plano: o Android pode fechar o app sem avisar, e o
  // tempo desde a última resposta se perderia (no simulado, sobrava prova)
  useEffect(() => {
    const s = AppState.addEventListener('change', (e) => {
      if (e !== 'active') guardar.current()
    })
    return () => s.remove()
  }, [])
  const mostrarParada = estudo.mostrarParada
  useEffect(
    () => () => {
      guardar.current()
      mostrarParada()
    },
    [mostrarParada]
  )
  const semVolta = (): void => {
    acabou.current = true
    if (sessao!.id) estudo.esquecerParada(sessao!.id)
  }

  // conferiu: mostra a resolução, que fica embaixo das alternativas
  useEffect(() => {
    if (conferida) setTimeout(() => rolagem.current?.scrollToEnd({ animated: true }), 50)
    else rolagem.current?.scrollTo({ y: 0, animated: false })
  }, [conferida, i])

  const alternarFone = (): void => {
    cancelarConferir()
    if (ouvindo) {
      leitor.parar()
      setOuvindo(false)
    } else {
      setOuvindo(true)
      setLendo('questao')
      leitor.falar(falasQ)
    }
  }

  const alternarPausa = (): void => {
    if (avancarEm.current) cancelarConferir()
    if (leitor.falando) leitor.parar()
    else leitor.continuar()
  }

  /** `porVoz`: respondeu falando, sem olhar a tela. Lê só o resultado e o
   *  começo da explicação e, acabando, vai sozinho para a próxima */
  const conferir = (porVoz = false): void => {
    if (!marcada || conferida) return
    setConferidas((c) => c.map((x, k) => (k === i ? true : x)))
    if (!treino) void responder(q, marcada, (Date.now() - inicioDaQuestao.current) / 1000)
    // set da turma: conta no andamento do set (o professor vê)
    else registrarNoSet(q.id, letraOriginal(q, marcada), marcada === q.gabarito)
    if (!ouvindo) return
    setLendo('resolucao')
    if (!porVoz) {
      setResolucaoCurta(false)
      leitor.falar(falasDaResolucao(q, marcada))
      return
    }
    setResolucaoCurta(true)
    const dica = !jaDeuDica.current
    setComDica(dica)
    const k = i
    const minha = ++vezDoAvanco.current
    leitor.falar(falasCurtasDaResolucao(q, marcada, dica), 0, () => {
      if (minha !== vezDoAvanco.current) return
      avancarEm.current = setTimeout(() => {
        avancarEm.current = null
        irPelaVoz.current(k + 1)
      }, ANTES_DE_AVANCAR_MS)
    })
    jaDeuDica.current = true
  }

  // o conferir de daqui a 1 s usa a letra marcada até lá
  const conferirAgora = useRef(conferir)
  conferirAgora.current = conferir

  const marcar = (letra: string): void => {
    // marcar uma cortada (pela voz) desfaz o corte dela
    setCortadas((c) => c.map((x, j) => (j === i ? x.filter((l) => l !== letra) : x)))
    setMarcadas((m) => m.map((x, j) => (j === i ? letra : x)))
  }
  // tesoura: corta (ou desfaz o corte de) uma alternativa que não pode ser;
  // cortar a marcada tira a marca
  const cortar = (letra: string): void => {
    const ja = cortadas[i]?.includes(letra)
    setCortadas((c) =>
      c.map((x, j) => (j === i ? (ja ? x.filter((l) => l !== letra) : [...x, letra]) : x))
    )
    if (!ja && marcadas[i] === letra) setMarcadas((m) => m.map((x, j) => (j === i ? null : x)))
  }

  const perguntarQual = (letras: [string, string]): void => {
    const texto = `Diga primeira, para ${dita(letras[0])}, ou segunda, para ${dita(letras[1])}.`
    leitor.avisar(texto)
    const ate = Date.now() + 5000
    for (const letra of letras)
      recentes.current.push({ texto, letra, ate, letraAte: Date.now() + ECO_MS })
  }

  function executarComando(cmd: ComandoDeVoz): void {
    switch (cmd.tipo) {
      case 'repetir':
        cancelarConferir()
        if (conferida && lendo === 'resolucao') leitor.falar(falasR)
        else {
          setLendo('questao')
          leitor.falar(falasQ)
        }
        setAvisoDeVoz({ texto: 'Você disse “repetir” · lendo do começo', tipo: 'info' })
        return
      case 'letra':
        if (conferida) {
          setAvisoDeVoz({ texto: 'Esta já foi conferida · diga “próxima”', tipo: 'info' })
          return
        }
        // a mesma letra de novo enquanto confirma: é o eco do "Bê." do app
        if (conferirEm.current && marcada === cmd.letra) return
        cancelarConferir()
        marcar(cmd.letra)
        // diz a letra que entendeu: quem não olha a tela sabe na hora. O
        // "Bê." do app entra no eco: ouvido de volta, não marca de novo
        leitor.avisar(`${dita(cmd.letra)}.`)
        recentes.current.push({
          texto: ce ? '' : `${letraFalada(cmd.letra)}.`,
          letra: cmd.letra,
          ate: Date.now() + 1000,
          letraAte: Date.now() + ECO_MS
        })
        if (emProva) {
          setAvisoDeVoz({
            texto: `Entendi: ${ce ? dita(cmd.letra).toLowerCase() : cmd.letra} · marcada`,
            tipo: 'info'
          })
        } else if (voz.conferirSozinho) {
          setAvisoDeVoz({
            texto: cmd.ouvido
              ? `Ouvi “${cmd.ouvido}”: marquei ${cmd.letra} · não era? Diga “desfazer”`
              : `Entendi: ${ce ? dita(cmd.letra).toLowerCase() : cmd.letra} · confere em 1 s`,
            tipo: 'marcou'
          })
          conferirEm.current = setTimeout(
            () => {
              conferirEm.current = null
              setAvisoDeVoz(null)
              conferirAgora.current(true)
            },
            cmd.ouvido ? CONFERIR_ENSINADA_MS : CONFERIR_SOZINHO_MS
          )
        } else {
          setAvisoDeVoz({
            texto: `Entendi: ${ce ? dita(cmd.letra).toLowerCase() : cmd.letra} · diga “conferir”`,
            tipo: 'marcou'
          })
        }
        return
      case 'duvida':
        if (conferida) return
        // a dúvida pode ser a correção de uma letra marcada há pouco: nada
        // confere sozinho enquanto a pessoa não escolhe
        cancelarConferir()
        // pergunta em voz alta: quem não olha a tela sabe que falta escolher.
        // A letra pode sair escrita igual de novo; "primeira" sempre serve
        perguntarQual(cmd.letras)
        setAvisoDeVoz({
          texto: `Ouvi “${cmd.ouvido}”. Foi ${cmd.letras.map(naTela).join(' ou ')}?`,
          tipo: 'duvida',
          letras: cmd.letras
        })
        return
      case 'desfazer':
        if (conferida) return
        cancelarConferir()
        setMarcadas((m) => m.map((x, j) => (j === i ? null : x)))
        setAvisoDeVoz({ texto: 'Desfeito', tipo: 'info' })
        leitor.continuar()
        return
      case 'conferir':
        cancelarConferir()
        setAvisoDeVoz(null)
        if (!emProva) conferir(true)
        return
      case 'explicar':
        if (!conferida) return
        cancelarConferir()
        setFalasDaVolta(null)
        setResolucaoCurta(false)
        setLendo('resolucao')
        leitor.falar(falasDaResolucao(q, marcada))
        setAvisoDeVoz({ texto: 'Explicação completa · diga “próxima” no fim', tipo: 'info' })
        return
      case 'proxima':
        cancelarConferir()
        irPelaVoz.current(i + 1)
        return
      case 'voltar':
        // a letra dita logo antes não confere: a marca fica para depois
        cancelarConferir()
        if (i === 0) {
          leitor.avisar('Esta é a primeira.')
          setAvisoDeVoz({ texto: 'Esta é a primeira questão', tipo: 'info' })
          return
        }
        voltando.current = true
        ir(i - 1)
        return
      case 'pausar':
        cancelarConferir()
        leitor.parar()
        setAvisoDeVoz({ texto: 'Pausado · diga “continuar”', tipo: 'info' })
        return
      case 'continuar':
        leitor.continuar()
        setAvisoDeVoz(null)
        return
      case 'terminar':
        cancelarConferir()
        // simulado: entregar é no mapa, com a conta das em branco à vista
        if (emProva) {
          leitor.parar()
          setAvisoDeVoz({
            texto: comoAtividade
              ? 'Na atividade, entregue pelo mapa'
              : 'No simulado, entregue pelo mapa',
            tipo: 'info'
          })
          setMapa(true)
          return
        }
        terminar(true)
    }
  }

  // escolheu tocando (no aviso de dúvida ou no de confirmar)
  const escolherNoAviso = (letra: string): void => {
    cancelarConferir()
    leitor.parar()
    marcar(letra)
    setAvisoDeVoz(null)
  }

  useEffect(() => {
    if (!chaveDasMarcadas || !marcadasLidas.current || entregue) return
    void AsyncStorage.setItem(chaveDasMarcadas, JSON.stringify(marcadas)).catch(() => undefined)
  }, [marcadas, chaveDasMarcadas, entregue])

  // atividade: quem corrige é o servidor; volta com gabarito e comentários
  const entregarAtividadeAgora = async (): Promise<void> => {
    if (!atividade || !emProva || enviando) return
    setEnviando(true)
    setErroDaEntrega(null)
    const r = await entregarAtividade(atividade.id, marcadas)
    setEnviando(false)
    if (!r) {
      setErroDaEntrega(
        'Não deu para entregar. Suas respostas estão guardadas; confira a internet e tente de novo.'
      )
      return
    }
    if (chaveDasMarcadas) void AsyncStorage.removeItem(chaveDasMarcadas).catch(() => undefined)
    setQuestoes((atual) =>
      atual.map((x, k) => {
        const c = r.questoes[k]
        return c ? { ...x, ...c, id: x.id, materia: x.materia, enganos: c.comentarios } : x
      })
    )
    // o que valeu é o que o servidor gravou
    setMarcadas(questoes.map((_, k) => r.minhas.find((m) => m.n === k)?.letra ?? null))
    setEntregue(true)
    pausar()
    setConferidas(questoes.map(() => true))
    recarregarTurmas()
    setMapa(true)
  }

  const entregar = (): void => {
    if (atividade) {
      void entregarAtividadeAgora()
      return
    }
    if (!emProva) return
    tempos.current[i] += Date.now() - inicioDaQuestao.current
    inicioDaQuestao.current = Date.now()
    semVolta()
    setEntregue(true)
    pausar()
    setConferidas(questoes.map(() => true))
    // em branco não vai para o banco (não há letra); no placar, conta como erro
    questoes.forEach((x, k) => {
      const m = marcadas[k]
      if (m && !treino) void responder(x, m, tempos.current[k] / 1000)
    })
    setMapa(true)
  }

  // acabou o tempo: entrega sozinho
  useEffect(() => {
    if (emProva && limite !== null && decorrido >= limite) entregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decorrido])

  const ouvirResolucao = (): void => {
    setOuvindo(true)
    setLendo('resolucao')
    leitor.falar(falasR)
  }

  const ir = (k: number): void => {
    if (k < 0) return
    if (k >= questoes.length) {
      setMapa(true)
      return
    }
    setMapa(false)
    setI(k)
  }
  // o avanço sozinho (depois do resultado) usa o ir de quando acontece
  // pela voz, passar da última não abre o mapa (ele desliga o microfone e
  // quem não olha a tela fica sem saída): a voz diz o que fazer
  const irPelaVoz = useRef(ir)
  irPelaVoz.current = (k: number): void => {
    if (k < questoes.length) return ir(k)
    const texto = emProva
      ? 'Acabou. Diga “terminar” para entregar.'
      : 'Acabou. Diga “terminar” para ver o resultado.'
    leitor.avisar(texto)
    // a própria voz diz "terminar" logo no começo: ouvido de volta nesse
    // tempo, é eco; depois dela, é a pessoa
    recentes.current.push({ texto, letra: null, ate: Date.now() + 2500, letraAte: 0 })
    // fica à vista (o "info" some em 2,5 s)
    setAvisoDeVoz({ texto: 'Fim das questões · diga “terminar”', tipo: 'marcou' })
  }
  // a tela mudou embaixo do dedo (questão nova, Conferir virou Mapa, o mapa
  // abriu): conta de quando já está desenhada, não de quando tocou
  useEffect(() => {
    trava.marcar()
  }, [i, mapa, conferida, trava])

  const sair = (): void => {
    leitor.parar()
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }

  // terminou com alguma respondida: vai para o Resultado (no lugar desta tela)
  const terminar = (porVoz = false): void => {
    const valeram = marcadas.map((m, k) => (conferidas[k] ? m : null))
    if (!valeram.some(Boolean) && !(prova && entregue)) return sair()
    leitor.parar()
    semVolta()
    terminarSessao({
      titulo: sessao!.titulo,
      questoes,
      marcadas: valeram,
      segundos: Math.round(decorrido / 1000),
      brancoConta: !!prova && entregue,
      ouvir: ouvindo,
      porVoz,
      ...(atividade ? { atividade: atividade.id } : {}),
      ...(treino ? { treino: true as const } : {})
    })
    router.replace('/resultado' as Href)
  }

  // no simulado conta o que foi marcado; no treino, o que foi conferido
  const respondidas = prova ? marcadas.filter(Boolean).length : conferidas.filter(Boolean).length
  // a próxima em branco a partir da atual (dá a volta); -1: nenhuma
  const emBranco = (() => {
    for (let d = 0; d < questoes.length; d++) {
      const k = (i + d) % questoes.length
      if (!conferidas[k]) return k
    }
    return -1
  })()
  const certas = questoes.filter((x, k) => marcadas[k] === x.gabarito).length
  const certa = marcada === q.gabarito
  // já errou esta e acertou agora: diz quando ela volta (só no seu banco)
  const volta = useMemo(() => {
    if (!conferida || !certa || prova || treino || atividade) return null
    const e = estadosDosErros(
      (estudo.respostas ?? []).filter((r) => r.questaoId === q.id),
      objetivo?.data_prova
    ).get(q.id)
    return e?.tipo === 'confirmar' ? e.volta : null
  }, [conferida, certa, prova, treino, atividade, estudo.respostas, q.id, objetivo?.data_prova])
  const engano =
    conferida && !certa && marcada ? (q.comentarios?.[marcada] ?? q.enganos?.[marcada]) : undefined

  return (
    <View style={[estilos.raiz, { backgroundColor: t.fundo }]}>
      <StatusBar style={t.barraDeStatus} />
      <Fundo />
      <SafeAreaView ref={teclado.raiz} style={estilos.raiz}>
        <View style={estilos.coluna}>
          {previa ? (
            <View
              style={[estilos.previa, { borderColor: t.ambarBorda, backgroundColor: t.ambarFundo }]}
            >
              <Icone nome="olho" cor={t.ambar} tamanho={16} />
              <Rotulo tom="ambar" style={{ flex: 1, fontSize: 12.5 }}>
                Prévia · como o aluno vê
              </Rotulo>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Fechar a prévia"
                hitSlop={8}
                onPress={sair}
                style={[estilos.fecharPrevia, { borderColor: t.ambarBorda }]}
              >
                <Texto tom="ambar" style={{ fontSize: 13 }}>
                  Fechar
                </Texto>
              </Pressable>
            </View>
          ) : null}
          <View style={estilos.topo}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sair"
              onPress={sair}
              style={[estilos.toque, { marginLeft: -10 }]}
            >
              <Icone nome="fechar" cor={t.texto} />
            </Pressable>
            <Text
              numberOfLines={1}
              accessibilityLabel={`Questão ${i + 1} de ${questoes.length} · ${sessao!.titulo}`}
              style={[estilos.titulo, { color: t.texto }]}
            >
              {i + 1}/{questoes.length}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ouvir a questão"
              accessibilityState={{ selected: ouvindo }}
              onPress={alternarFone}
              style={[
                estilos.redondo,
                ouvindo
                  ? {
                      borderWidth: 1.5,
                      borderColor: t.bordaForte,
                      backgroundColor: t.destaqueFundo
                    }
                  : { borderColor: t.borda, backgroundColor: t.painel }
              ]}
            >
              <Icone nome="fone" cor={ouvindo ? t.destaque : t.texto} tamanho={20} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mais opções: quadro, tamanho da letra, denunciar"
              accessibilityState={{ selected: quadroAberto || letra > 1 }}
              onPress={() => setMenu(true)}
              style={[
                estilos.redondo,
                quadroAberto
                  ? {
                      borderWidth: 1.5,
                      borderColor: t.bordaForte,
                      backgroundColor: t.destaqueFundo
                    }
                  : { borderColor: t.borda, backgroundColor: t.painel }
              ]}
            >
              <Icone nome="reticencias" cor={quadroAberto ? t.destaque : t.texto} tamanho={20} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={parado ? 'Continuar o cronômetro' : 'Pausar o cronômetro'}
              onPress={parado ? continuar : pausar}
              style={estilos.cronometro}
            >
              <Numero
                tom={parado ? 'fraco' : limite !== null ? 'destaque' : 'medio'}
                brilha={!parado && limite !== null}
                style={{ fontSize: 15 }}
              >
                {limite !== null && !entregue
                  ? relogio(Math.max(0, limite - decorrido))
                  : relogio(limite !== null ? Math.min(decorrido, limite) : decorrido)}
              </Numero>
            </Pressable>
          </View>
          <View style={[estilos.trilho, { backgroundColor: t.trilho }]}>
            <LinearGradient
              colors={t.acao}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[estilos.trilho, { width: `${((i + 1) / questoes.length) * 100}%` }]}
            />
          </View>
          <PilulaDaFila />
          <SeloDaQuestao q={q} denunciada={denunciadas.includes(q.id)} />
        </View>

        <View
          style={{ flex: 1 }}
          onLayout={(e) => setArea(Math.round(e.nativeEvent.layout.height))}
        >
          <ScrollView
            ref={rolagem}
            style={{ flex: 1 }}
            contentContainerStyle={[estilos.coluna, estilos.corpo]}
            scrollEventThrottle={100}
            onScroll={(e) => {
              visivel.current.topo = e.nativeEvent.contentOffset.y
            }}
            onLayout={(e) => {
              visivel.current.altura = e.nativeEvent.layout.height
            }}
          >
            <EscalaDoTexto.Provider value={escalaDaConta * letra}>
              <View
                style={[
                  estilos.enunciado,
                  lida >= 0 && lida < primeiraAlternativa
                    ? { backgroundColor: t.destaqueFundo, borderColor: t.destaque }
                    : { borderColor: 'transparent' }
                ]}
              >
                <Texto style={{ fontSize: 18, lineHeight: 28 }}>{q.enunciado}</Texto>
              </View>

              <View
                accessibilityRole="radiogroup"
                style={{ gap: 12 }}
                onLayout={(e) => {
                  visivel.current.grupo = e.nativeEvent.layout.y
                }}
              >
                {q.alternativas.map((a, k) => {
                  const cortada = !conferida && !!cortadas[i]?.includes(a.letra)
                  const minha = marcada === a.letra
                  const gabarito = conferida && a.letra === q.gabarito
                  const errada = conferida && minha && !gabarito
                  const sendoLida = lida === primeiraAlternativa + k
                  const borda = gabarito
                    ? t.verde
                    : errada
                      ? t.vermelho
                      : minha
                        ? t.bordaForte
                        : sendoLida
                          ? t.destaque
                          : t.borda
                  const fundo = gabarito
                    ? t.verdeFundo
                    : errada
                      ? t.vermelhoFundo
                      : minha || sendoLida
                        ? t.destaqueFundo
                        : t.painel
                  return (
                    <Pressable
                      key={a.letra}
                      onLayout={(e) => {
                        const { y, height } = e.nativeEvent.layout
                        visivel.current.alts[k] = { y, h: height }
                      }}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: minha, disabled: conferida }}
                      aria-checked={minha}
                      accessibilityLabel={`Alternativa ${a.letra}${cortada ? ', cortada' : ''}: ${a.texto}`}
                      disabled={conferida}
                      onPress={() => {
                        // cortada não marca: desfaz o corte no "desfazer"
                        if (cortada) return
                        cancelarConferir()
                        if (avisoDeVoz?.tipo !== 'info') setAvisoDeVoz(null)
                        marcar(a.letra)
                      }}
                      style={[
                        estilos.alternativa,
                        {
                          borderColor: borda,
                          borderWidth: gabarito || errada || minha || sendoLida ? 1.5 : 1,
                          backgroundColor: fundo
                        },
                        cortada && {
                          borderStyle: 'dashed',
                          backgroundColor: 'transparent',
                          opacity: 0.55
                        }
                      ]}
                    >
                      <View
                        style={[
                          estilos.letra,
                          {
                            backgroundColor: gabarito
                              ? t.verde
                              : errada
                                ? t.vermelho
                                : minha
                                  ? t.destaque
                                  : t.trilho
                          }
                        ]}
                      >
                        <Numero
                          style={{
                            fontSize: 14,
                            color: gabarito || errada ? '#FFFFFF' : minha ? t.acaoTexto : t.medio
                          }}
                        >
                          {a.letra}
                        </Numero>
                      </View>
                      <Texto
                        tom={cortada ? 'fraco' : 'texto'}
                        style={[
                          { flex: 1, fontSize: 17, lineHeight: 24 },
                          cortada && { textDecorationLine: 'line-through' }
                        ]}
                      >
                        {a.texto}
                      </Texto>
                      {!conferida ? (
                        cortada ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Desfazer o corte da ${a.letra}`}
                            onPress={() => cortar(a.letra)}
                            style={estilos.desfazerToque}
                          >
                            <View style={[estilos.desfazerCorte, { borderColor: t.borda }]}>
                              <Texto tom="medio" style={{ fontSize: 12, lineHeight: 16 }}>
                                desfazer
                              </Texto>
                            </View>
                          </Pressable>
                        ) : (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Cortar a ${a.letra}`}
                            onPress={() => cortar(a.letra)}
                            style={estilos.tesoura}
                          >
                            <View style={{ opacity: 0.55 }}>
                              <Icone nome="tesoura" cor={t.fraco} tamanho={17} />
                            </View>
                          </Pressable>
                        )
                      ) : null}
                    </Pressable>
                  )
                })}
              </View>

              {conferida ? (
                <View
                  style={[
                    estilos.retorno,
                    {
                      backgroundColor: certa ? t.verdeFundo : t.vermelhoFundo,
                      borderColor: certa ? t.verde : t.vermelho
                    }
                  ]}
                >
                  <Texto style={{ fontSize: 15, lineHeight: 22 }}>
                    <Text
                      style={{
                        fontFamily: FONTES.titulo,
                        letterSpacing: 1.5,
                        color: certa ? t.verde : t.vermelho
                      }}
                    >
                      {certa ? 'CERTO. ' : `RESPOSTA: ${q.gabarito}. `}
                    </Text>
                    {q.resolucao}
                  </Texto>
                  {engano ? (
                    <Texto tom="medio" style={{ fontSize: 15, lineHeight: 22 }}>
                      Você marcou {marcada}: {engano}
                    </Texto>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    onPress={ouvirResolucao}
                    style={estilos.ouvirResolucao}
                  >
                    <Icone nome="tocar" cor={t.destaque} tamanho={16} />
                    <Texto tom="destaque" style={{ fontSize: 14 }}>
                      Ouvir a resolução
                    </Texto>
                  </Pressable>
                </View>
              ) : null}
              {volta ? <VoltaNoutroDia volta={volta} /> : null}
            </EscalaDoTexto.Provider>
          </ScrollView>

          {ouvindo ? (
            <View style={[estilos.coluna, { paddingBottom: 10 }]}>
              <View
                style={[
                  estilos.cartaoDoPlayer,
                  { borderColor: t.bordaForte, backgroundColor: t.folha }
                ]}
              >
                {avisoDeVoz ? (
                  <View
                    accessibilityLiveRegion="polite"
                    style={[
                      estilos.avisoDeVoz,
                      {
                        borderBottomColor: t.borda,
                        backgroundColor:
                          avisoDeVoz.tipo === 'duvida' ? t.ambarFundo : t.destaqueFundo
                      }
                    ]}
                  >
                    <Texto style={{ fontSize: 14, lineHeight: 19 }}>{avisoDeVoz.texto}</Texto>
                    {avisoDeVoz.tipo === 'marcou' && conferirEm.current ? (
                      <View style={estilos.botoesDoAviso}>
                        <BotaoDoAviso
                          titulo="Desfazer"
                          aoTocar={() => executarComando({ tipo: 'desfazer' })}
                        />
                        <BotaoDoAviso
                          titulo="Conferir já"
                          forte
                          aoTocar={() => executarComando({ tipo: 'conferir' })}
                        />
                      </View>
                    ) : null}
                    {avisoDeVoz.tipo === 'duvida' && avisoDeVoz.letras ? (
                      <View style={estilos.botoesDoAviso}>
                        {avisoDeVoz.letras.map((l, k) => (
                          <BotaoDoAviso
                            key={l}
                            titulo={naTela(l)}
                            forte={k === 1}
                            aoTocar={() => escolherNoAviso(l)}
                          />
                        ))}
                      </View>
                    ) : null}
                  </View>
                ) : null}
                <View style={estilos.player}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={leitor.falando ? 'Pausar a leitura' : 'Continuar a leitura'}
                    onPress={alternarPausa}
                    style={estilos.play}
                  >
                    <LinearGradient colors={t.acao} style={StyleSheet.absoluteFill} />
                    <View style={estilos.sobre}>
                      <Icone
                        nome={leitor.falando ? 'pausar' : 'tocar'}
                        cor={t.acaoTexto}
                        tamanho={20}
                      />
                    </View>
                  </Pressable>
                  <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                    <Texto numberOfLines={1} style={{ fontSize: 14, lineHeight: 18 }}>
                      {leitor.falando ? '' : 'Pausado · '}
                      {rotuloDaFala(lendo, leitor.atual, primeiraAlternativa, q.alternativas)}
                    </Texto>
                    <View style={estilos.pontos}>
                      {falas.map((_, k) => (
                        <View
                          key={k}
                          style={[
                            estilos.ponto,
                            { backgroundColor: k <= leitor.atual ? t.destaque : t.trilho }
                          ]}
                        />
                      ))}
                    </View>
                  </View>
                  <Pressable
                    accessibilityRole="switch"
                    accessibilityState={{ checked: voz.responderFalando }}
                    accessibilityLabel={`Responder falando · ${textoDoMicrofone(escuta, voz.responderFalando, !!conferirEm.current, conferida, ce)}`}
                    onPress={() => tocarNaEscuta(escuta, voz.responderFalando)}
                    // segurar: manda o registro do microfone (em qualquer estado)
                    onLongPress={enviarRegistroDaEscuta}
                    style={estilos.microfone}
                  >
                    <Icone
                      nome="microfone"
                      cor={
                        escuta.estado === 'ouvindo'
                          ? t.verde
                          : voz.responderFalando
                            ? t.medio
                            : t.fraco
                      }
                      tamanho={18}
                    />
                    {voz.responderFalando ? (
                      <View
                        style={[
                          estilos.pontoDoMicrofone,
                          {
                            borderColor: t.folha,
                            backgroundColor:
                              escuta.estado === 'ouvindo'
                                ? t.verde
                                : escuta.estado === 'ligando' || escuta.estado === 'desligada'
                                  ? t.ambar
                                  : t.vermelho
                          }
                        ]}
                      />
                    ) : null}
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Pular para a próxima parte"
                    onPress={leitor.pular}
                    style={estilos.pular}
                  >
                    <Icone nome="pular" cor={t.texto} tamanho={20} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Velocidade da voz: ${velocidadeEscrita(leitor.velocidade)}`}
                    onPress={leitor.trocarVelocidade}
                    style={[estilos.velocidade, { borderColor: t.borda }]}
                  >
                    <Numero tom="medio">{velocidadeEscrita(leitor.velocidade)}</Numero>
                  </Pressable>
                </View>
                {/* a frase do microfone: nas 3 primeiras, quando ouviu algo que
                    não virou comando e quando ele não está ouvindo (ligando,
                    sem permissão, não abriu) — o resto do tempo, só o ponto */}
                {voz.responderFalando && (i < 3 || escuta.ouvido || escuta.estado !== 'ouvindo') ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Microfone"
                    onPress={() => tocarNaEscuta(escuta, voz.responderFalando)}
                    // segurar: manda o registro do microfone (em qualquer estado)
                    onLongPress={enviarRegistroDaEscuta}
                    style={[estilos.linhaDoMicrofone, { borderTopColor: t.borda }]}
                  >
                    <Texto tom="medio" style={{ flex: 1, fontSize: 13, lineHeight: 17 }}>
                      {textoDoMicrofone(
                        escuta,
                        voz.responderFalando,
                        !!conferirEm.current,
                        conferida,
                        ce
                      )}
                    </Texto>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}

          {quadroAberto ? <QuadroDeContas id={q.id} estado={quadros} area={area} /> : null}
        </View>

        <View style={[estilos.barra, { backgroundColor: t.barra, borderTopColor: t.borda }]}>
          <View style={[estilos.coluna, estilos.botoes]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Anterior"
              accessibilityState={{ disabled: i === 0 }}
              disabled={i === 0}
              onPress={travado(() => ir(i - 1))}
              style={[
                estilos.quadrado,
                { borderColor: t.borda, backgroundColor: t.painel, opacity: i === 0 ? 0.4 : 1 }
              ]}
            >
              <Icone nome="voltar" cor={t.texto} />
            </Pressable>
            <View style={{ flex: 1 }}>
              {comoAtividade && emProva && marcada ? (
                // atividade: marca e responde; a correção vem na entrega
                <Botao titulo="Responder" aoTocar={travado(() => ir(i + 1))} />
              ) : conferida || emProva ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={travado(() => setMapa(true))}
                  style={[estilos.mapa, { borderColor: t.borda, backgroundColor: t.painel }]}
                >
                  <Icone nome="grade" cor={t.texto} tamanho={16} />
                  <Rotulo tom="texto" style={{ fontSize: 16 }}>
                    Mapa · {respondidas}/{questoes.length}
                  </Rotulo>
                </Pressable>
              ) : (
                <Botao titulo="Conferir" aoTocar={() => conferir()} desligado={!marcada} />
              )}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={i === questoes.length - 1 ? 'Terminar' : 'Próxima'}
              onPress={travado(() => ir(i + 1))}
              style={estilos.quadrado}
            >
              <LinearGradient colors={t.acao} style={StyleSheet.absoluteFill} />
              <View style={estilos.sobre}>
                <Icone nome="seguir" cor={t.acaoTexto} />
              </View>
            </Pressable>
          </View>
          {comoAtividade && emProva ? (
            <Texto tom="fraco" style={estilos.notaDaAtividade}>
              A correção vem quando você entregar a atividade.
            </Texto>
          ) : null}
        </View>
        {teclado.cobre ? <View style={{ height: teclado.cobre }} /> : null}
      </SafeAreaView>

      <FolhaDeDenuncia
        key={q.id}
        q={q}
        aberta={denunciando}
        fechar={() => setDenunciando(false)}
        denunciada={() => setDenunciadas((d) => [...d, q.id])}
        proxima={() => ir(i + 1)}
      />

      <FolhaModal visivel={menu} fechar={() => setMenu(false)}>
        <OpcaoDaFolha
          icone="quadro"
          rotulo={quadroAberto ? 'Fechar o quadro de rascunho' : 'Quadro de rascunho'}
          aoTocar={() => {
            setMenu(false)
            setQuadroAberto((a) => !a)
          }}
        />
        <View style={[estilos.linhaDaLetra, { borderBottomColor: t.borda }]}>
          <Icone nome="letra" cor={t.medio} tamanho={18} />
          <View style={{ flex: 1 }}>
            <Texto style={{ fontSize: 16 }}>Tamanho da letra</Texto>
            <Numero tom="fraco" style={{ fontSize: 11 }}>
              {Math.round(letra * 100)}% · vale para todas
            </Numero>
          </View>
          {([-1, 1] as const).map((passo) => {
            const fim = passo < 0 ? letra <= TAMANHOS[0] : letra >= TAMANHOS[TAMANHOS.length - 1]
            return (
              <Pressable
                key={passo}
                accessibilityRole="button"
                accessibilityLabel={passo < 0 ? 'Diminuir a letra' : 'Aumentar a letra'}
                accessibilityState={{ disabled: fim }}
                disabled={fim}
                onPress={() => mudarLetra(passo)}
                style={[estilos.redondo, { borderColor: t.borda, opacity: fim ? 0.4 : 1 }]}
              >
                <Numero tom="texto" style={{ fontSize: 14 }}>
                  {passo < 0 ? 'A−' : 'A+'}
                </Numero>
              </Pressable>
            )
          })}
        </View>
        {doBancoCompartilhado(q) ? (
          denunciadas.includes(q.id) ? (
            <View style={[estilos.linhaDaLetra, { borderBottomColor: t.borda, opacity: 0.6 }]}>
              <Icone nome="bandeira" cor={t.fraco} tamanho={18} />
              <Texto tom="fraco" style={{ fontSize: 16 }}>
                Questão denunciada
              </Texto>
            </View>
          ) : (
            <OpcaoDaFolha
              icone="bandeira"
              rotulo="Denunciar erro na questão"
              aoTocar={() => {
                setMenu(false)
                setDenunciando(true)
              }}
            />
          )
        ) : null}
      </FolhaModal>

      <Modal visible={mapa} transparent animationType="fade" onRequestClose={() => setMapa(false)}>
        <View style={estilos.veu}>
          <Pressable
            accessibilityLabel="Fechar mapa"
            style={{ flex: 1 }}
            onPress={() => setMapa(false)}
          />
          <View style={[estilos.folha, { backgroundColor: t.folha, borderColor: t.borda }]}>
            <View style={[estilos.alca, { backgroundColor: t.trilho }]} />
            <View style={estilos.cabecalhoDoMapa}>
              <Rotulo style={{ fontSize: 15 }}>Questões</Rotulo>
              <Numero tom="fraco">
                {prova && entregue
                  ? `${certas} certas de ${questoes.length}`
                  : `${respondidas} respondidas · ${questoes.length - respondidas} em branco`}
              </Numero>
            </View>
            <ScrollView style={estilos.rolagemDaGrade} contentContainerStyle={estilos.grade}>
              {questoes.map((x, k) => {
                const feita = conferidas[k]
                const acertou = feita && marcadas[k] === x.gabarito
                const marcou = emProva && !!marcadas[k]
                const cor = feita
                  ? acertou
                    ? t.verde
                    : t.vermelho
                  : k === i || marcou
                    ? t.destaque
                    : t.medio
                return (
                  <Pressable
                    key={x.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Questão ${k + 1}${feita ? (acertou ? ', certa' : ', errada') : marcou ? `, marcou ${marcadas[k]}` : ''}`}
                    onPress={() => ir(k)}
                    style={[
                      estilos.celula,
                      {
                        borderColor: feita || k === i || marcou ? cor : t.borda,
                        borderWidth: k === i ? 1.5 : 1,
                        backgroundColor: feita
                          ? acertou
                            ? t.verdeFundo
                            : t.vermelhoFundo
                          : k === i || marcou
                            ? t.destaqueFundo
                            : 'transparent'
                      }
                    ]}
                  >
                    <Numero style={{ fontSize: 14, color: cor }}>{k + 1}</Numero>
                  </Pressable>
                )
              })}
            </ScrollView>
            {emProva ? (
              <>
                <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 19 }}>
                  {questoes.length - respondidas
                    ? `${questoes.length - respondidas} em branco: contam como erro.`
                    : 'Todas marcadas. Depois de entregar, você vê o gabarito e a resolução.'}
                  {comoAtividade ? ' Depois de entregar não dá para mudar.' : ''}
                </Texto>
                {erroDaEntrega ? <Texto tom="vermelho">{erroDaEntrega}</Texto> : null}
                <Botao
                  titulo={
                    atividade
                      ? enviando
                        ? 'Entregando…'
                        : 'Entregar atividade'
                      : previa
                        ? 'Entregar atividade'
                        : 'Entregar simulado'
                  }
                  desligado={enviando}
                  aoTocar={travado(entregar)}
                />
              </>
            ) : emBranco >= 0 && !(prova && entregue) ? (
              // falta alguma: o principal é continuar; terminar fica ao lado
              <>
                <Botao
                  titulo={`Continuar · questão ${emBranco + 1}`}
                  aoTocar={travado(() => ir(emBranco))}
                />
                <Secundario
                  titulo="Terminar agora"
                  aoTocar={travado(() => {
                    setMapa(false)
                    terminar()
                  })}
                />
                <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 19 }}>
                  {questoes.length - respondidas === 1
                    ? 'A que está em branco fica de fora do placar; dá para fazer depois.'
                    : `As ${questoes.length - respondidas} em branco ficam de fora do placar; dá para fazer depois.`}
                </Texto>
              </>
            ) : (
              <Botao
                titulo="Terminar sessão"
                aoTocar={travado(() => {
                  setMapa(false)
                  terminar()
                })}
              />
            )}
          </View>
        </View>
      </Modal>
    </View>
  )
}

function rotuloDaFala(
  lendo: Lendo,
  atual: number,
  primeiraAlternativa: number,
  alternativas: { letra: string }[]
): string {
  if (lendo === 'resolucao') return atual === 0 ? 'Resultado' : 'Resolução'
  if (atual >= primeiraAlternativa)
    return `Alternativa ${alternativas[atual - primeiraAlternativa]?.letra ?? ''}`
  return 'Enunciado'
}

function textoDoMicrofone(
  escuta: ReturnType<typeof useEscuta>,
  ligado: boolean,
  confirmando: boolean,
  conferida: boolean,
  ce = false
): string {
  if (!ligado) return 'Responder falando · toque para ligar'
  if (confirmando) return textoDaEscuta(escuta, 'diga “desfazer” ou “conferir”')
  if (conferida) return textoDaEscuta(escuta, '“explicar”, “repetir” ou “próxima”')
  if (ce) return textoDaEscuta(escuta, 'diga “certo”, “errado” ou “repetir”')
  return textoDaEscuta(escuta, 'diga “letra B”, “repetir” ou “pausar”')
}

function BotaoDoAviso({
  titulo,
  aoTocar,
  forte = false
}: {
  titulo: string
  aoTocar: () => void
  forte?: boolean
}): React.JSX.Element {
  const { t } = useTema()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={aoTocar}
      style={[
        estilos.botaoDoAviso,
        forte
          ? { borderColor: t.destaque, backgroundColor: t.destaqueFundo }
          : { borderColor: t.borda }
      ]}
    >
      <Texto tom={forte ? 'destaque' : 'texto'} style={{ fontSize: 14 }}>
        {titulo}
      </Texto>
    </Pressable>
  )
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  coluna: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 18 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, marginTop: 12 },
  previa: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderRadius: 12
  },
  fecharPrevia: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 4 },
  toque: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  titulo: { flex: 1, fontFamily: FONTES.titulo, fontSize: 15, letterSpacing: 1 },
  tesoura: {
    width: 44,
    height: 44,
    marginVertical: -8,
    marginRight: -8,
    alignItems: 'center',
    justifyContent: 'center'
  },
  desfazerToque: { minHeight: 44, marginVertical: -8, justifyContent: 'center' },
  desfazerCorte: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 6 },
  notaDaAtividade: { fontSize: 12, lineHeight: 16, textAlign: 'center', paddingTop: 6 },
  redondo: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  cronometro: { minWidth: 56, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  trilho: { height: 3, borderRadius: 2, marginTop: 10 },
  corpo: { paddingTop: 18, paddingBottom: 24, gap: 12 },
  enunciado: {
    borderRadius: 12,
    borderWidth: 2,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginHorizontal: -10,
    marginBottom: 4
  },
  alternativa: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: RAIO.medio
  },
  letra: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center'
  },
  retorno: { borderRadius: 14, borderWidth: 1, paddingVertical: 12, paddingHorizontal: 14, gap: 6 },
  ouvirResolucao: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  cartaoDoPlayer: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  player: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12
  },
  avisoDeVoz: { paddingVertical: 10, paddingHorizontal: 12, borderBottomWidth: 1, gap: 8 },
  botoesDoAviso: { flexDirection: 'row', gap: 8 },
  botaoDoAviso: {
    flex: 1,
    minHeight: 40,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  linhaDoMicrofone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
    minHeight: 44
  },
  microfone: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  pontoDoMicrofone: {
    position: 'absolute',
    top: 9,
    right: 7,
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 1.5
  },
  linhaDaLetra: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    borderBottomWidth: 1
  },
  play: {
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center'
  },
  // na web, o gradiente (absoluto) cobre o ícone se o ícone não tiver posição
  sobre: { position: 'relative', zIndex: 1 },
  pontos: { flexDirection: 'row', gap: 4 },
  ponto: { flex: 1, height: 3, borderRadius: 2 },
  pular: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  velocidade: {
    minWidth: 44,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  barra: { borderTopWidth: 1, paddingTop: 12, paddingBottom: 16 },
  botoes: { flexDirection: 'row', gap: 10 },
  quadrado: {
    width: 52,
    height: 52,
    borderRadius: RAIO.medio,
    borderWidth: 1,
    borderColor: 'transparent',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center'
  },
  mapa: {
    height: 52,
    borderRadius: RAIO.medio,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8
  },
  veu: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  folha: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingTop: 10,
    paddingHorizontal: 18,
    paddingBottom: 30,
    gap: 14,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    // o simulado completo (70) não cabe em celular pequeno: a grade rola
    maxHeight: '92%'
  },
  alca: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3 },
  cabecalhoDoMapa: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline'
  },
  rolagemDaGrade: { flexGrow: 0, flexShrink: 1 },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  celula: {
    width: '14.5%',
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center'
  }
})
