import type { PacoteDeEdital } from '@estudaai/core/edital'
import { editalEscola } from '@estudaai/core/exercicios'
import { editalLivre, NIVEIS_LIVRES } from '@estudaai/core/livre'
import { dataBrParaIso, lerNota, planoInicial } from '@estudaai/core/plano'
import { LinearGradient } from 'expo-linear-gradient'
import { useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { Icone } from '../../componentes/Icone'
import { Botao, Painel } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto, Titulo } from '../../componentes/Texto'
import { useRascunho, type Rascunho } from '../../dados/Rascunho'
import { useSessao } from '../../dados/Sessao'
import { supabase } from '../../dados/supabase'
import { useTema } from '../../tema/TemaProvider'
import { RAIO } from '../../tema/tokens'

/** o edital do rascunho com a data e a nota que a pessoa confirmou */
function editalFinal(r: Rascunho): PacoteDeEdital {
  if (r.tipo === 'livre')
    return editalLivre({
      assunto: r.titulo,
      paraQue: r.paraQue,
      nivel: r.nivel,
      ouvir: r.ouvir,
      trilha: []
    })
  if (r.tipo === 'escola')
    return editalEscola({
      crianca: r.crianca
        ? {
            nome: r.nomeDaCrianca.trim(),
            ano: r.ano.trim(),
            autorizadoEm: new Date().toISOString()
          }
        : null
    })
  const nota = lerNota(r.notaMinima)
  const { notaMinima: _antiga, ...base } = r.edital ?? {
    nome: r.titulo,
    banca: r.banca,
    dataProva: '',
    materias: []
  }
  return {
    ...base,
    nome: r.titulo.trim(),
    banca: r.banca.trim(),
    dataProva: dataBrParaIso(r.dataProva) ?? '',
    ...(nota !== null ? { notaMinima: nota } : {})
  }
}

/** o fim do cadastro: o plano montado por regras (sem IA) e o COMEÇAR, que grava */
export default function Plano(): React.JSX.Element {
  const { t } = useTema()
  const { r } = useRascunho()
  const { recarregar } = useSessao()
  const [gravando, setGravando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const edital = editalFinal(r)
  const livre = r.tipo === 'livre'
  const escola = r.tipo === 'escola'
  const notaDe0a10 = (edital.notaMinima ?? Infinity) <= 10
  const plano = planoInicial(
    edital,
    { minutosPorDia: r.minutosPorDia, dias: r.dias },
    { notaDe0a10 }
  )
  const maior = plano.prioridades[0]?.fracao ?? 0
  const iguais = plano.prioridades.every((p) => Math.abs(p.fracao - maior) < 1e-9)
  const lista = iguais ? plano.prioridades : plano.prioridades.slice(0, 4)

  async function comecar(): Promise<void> {
    if (!r.tipo) return
    setGravando(true)
    setErro(null)
    const { data, error } = await supabase
      .from('objetivos')
      .insert({
        tipo: r.tipo,
        titulo: edital.nome,
        banca: edital.banca || null,
        data_prova: edital.dataProva || null,
        nota_minima: edital.notaMinima ?? null,
        edital,
        catalogo_id: r.catalogoId,
        minutos_por_dia: r.minutosPorDia,
        dias_semana: r.dias,
        lembrete: r.lembrete
      })
      .select('id')
      .single<{ id: string }>()
    if (error) {
      setGravando(false)
      setErro('Não deu para salvar. Confira a internet e tente de novo.')
      return
    }
    // as matérias viram linhas próprias (as anotações se penduram nelas);
    // se falhar aqui, o edital guardado no objetivo ainda tem todas
    if (edital.materias.length)
      await supabase
        .from('materias')
        .insert(edital.materias.map((m, ordem) => ({ objetivo_id: data.id, nome: m.nome, ordem })))
    // com o objetivo salvo, a sessão troca o cadastro pelas abas
    await recarregar()
  }

  const rotuloDaMateria = (p: (typeof lista)[number]): string =>
    iguais
      ? `${p.questoes} questões`
      : p.pontos !== null
        ? `${p.pontos.toFixed(2).replace('.', ',')} pts`
        : `${Math.round(p.fracao * 100)}% da nota`

  return (
    <Tela abas={false}>
      <View style={estilos.topo}>
        <View
          style={[estilos.selo, { borderColor: t.bordaForte, backgroundColor: t.destaqueFundo }]}
        >
          <Icone nome="feito" cor={t.destaque} tamanho={30} />
        </View>
        <Titulo style={{ fontSize: 32, textAlign: 'center' }}>Seu plano está pronto</Titulo>
        <Rotulo tom="medio" style={{ fontSize: 13, textAlign: 'center' }}>
          {[edital.nome, edital.banca].filter(Boolean).join(' · ')}
        </Rotulo>
      </View>

      {escola ? (
        <View style={estilos.numeros}>
          <Caixa valor={r.crianca ? r.ano.trim() : 'Você'} legenda="quem estuda" brilha />
          <Caixa
            valor={`${String(plano.horasPorSemana).replace('.', ',')}h`}
            legenda="por semana"
          />
          <Caixa valor="Na hora" legenda="a correção" />
        </View>
      ) : livre ? (
        <View style={estilos.numeros}>
          <Caixa valor={NIVEIS_LIVRES[r.nivel].nome} legenda="o que você já sabe" brilha />
          <Caixa
            valor={`${String(plano.horasPorSemana).replace('.', ',')}h`}
            legenda="por semana"
          />
          <Caixa valor="4–8" legenda="etapas na trilha" />
        </View>
      ) : (
        <View style={estilos.numeros}>
          <Caixa
            valor={plano.diasAteAProva !== null ? String(plano.diasAteAProva) : '—'}
            legenda={plano.diasAteAProva !== null ? 'dias até a prova' : 'sem data ainda'}
            brilha
          />
          <Caixa
            valor={
              plano.horasAteAProva !== null
                ? `~${plano.horasAteAProva}h`
                : `${String(plano.horasPorSemana).replace('.', ',')}h`
            }
            legenda={plano.horasAteAProva !== null ? 'de estudo' : 'por semana'}
          />
          <Caixa valor={plano.materias ? String(plano.materias) : '—'} legenda="matérias" />
        </View>
      )}

      {lista.length && !livre && !escola ? (
        <>
          <Rotulo style={{ marginTop: 4 }}>
            {iguais ? 'As áreas da prova' : 'Comece pelo que mais pesa'}
          </Rotulo>
          <View style={{ gap: 8 }}>
            {lista.map((p) => (
              <Painel key={p.nome} style={{ gap: 8, paddingVertical: 12 }}>
                <View style={estilos.linha}>
                  <Texto style={{ flex: 1, fontSize: 15 }}>{p.nome}</Texto>
                  <Numero tom="medio">{rotuloDaMateria(p)}</Numero>
                </View>
                <View style={[estilos.barra, { backgroundColor: t.trilho }]}>
                  <LinearGradient
                    colors={t.acao}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[estilos.barra, { width: `${maior ? (p.fracao / maior) * 100 : 0}%` }]}
                  />
                </View>
              </Painel>
            ))}
          </View>
        </>
      ) : null}

      <View style={[estilos.passo, { borderColor: t.ambarBorda, backgroundColor: t.ambarFundo }]}>
        <Texto>
          <Rotulo tom="ambar">Primeiro passo </Rotulo>
          {escola
            ? 'Colocar os exercícios que o professor passou: foto da folha, texto colado ou um por um. Depois é responder, com a correção na hora.'
            : livre
              ? `Pedir à sua IA a sua trilha de ${edital.nome} e as 10 primeiras questões. É copiar, colar e voltar: de graça, com a conta grátis dela.`
              : lista.length
                ? 'Um simulado curto de diagnóstico (20 questões). Com ele sai a sua nota estimada.'
                : 'Cadastre as matérias que caem na prova. Com elas, o plano do dia se monta sozinho.'}
        </Texto>
      </View>

      <View style={{ flex: 1, minHeight: 12 }} />
      {erro ? <Texto tom="vermelho">{erro}</Texto> : null}
      {gravando ? (
        <ActivityIndicator color={t.destaque} style={{ height: 52 }} />
      ) : (
        <Botao titulo="Começar" aoTocar={() => void comecar()} />
      )}
    </Tela>
  )
}

function Caixa({
  valor,
  legenda,
  brilha
}: {
  valor: string
  legenda: string
  brilha?: boolean
}): React.JSX.Element {
  return (
    <Painel style={estilos.caixa}>
      <Numero tom={brilha ? 'destaque' : 'texto'} brilha={brilha} style={{ fontSize: 24 }}>
        {valor}
      </Numero>
      <Texto tom="fraco" style={{ fontSize: 12, lineHeight: 16, textAlign: 'center' }}>
        {legenda}
      </Texto>
    </Painel>
  )
}

const estilos = StyleSheet.create({
  topo: { alignItems: 'center', gap: 10, paddingTop: 20 },
  selo: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center'
  },
  numeros: { flexDirection: 'row', gap: 8 },
  caixa: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 12, paddingHorizontal: 8 },
  linha: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  barra: { height: 4, borderRadius: 2 },
  passo: { borderWidth: 1, borderRadius: RAIO.medio, padding: 14 }
})
