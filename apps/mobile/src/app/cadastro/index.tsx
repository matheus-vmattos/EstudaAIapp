import type { TipoDeObjetivo } from '@estudaai/core/catalogo'
import { CATALOGO } from '@estudaai/core/catalogo'
import { isoParaDataBr } from '@estudaai/core/plano'
import { router } from 'expo-router'
import { View } from 'react-native'
import { Cabecalho, Etapa, Opcao, Radio, Sigla } from '../../componentes/Formulario'
import { Botao } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Texto } from '../../componentes/Texto'
import { RASCUNHO_NOVO, useRascunho } from '../../dados/Rascunho'
import { useSessao } from '../../dados/Sessao'

const OPCOES: { tipo: TipoDeObjetivo; sigla: string; nome: string; desc: string }[] = [
  { tipo: 'enem', sigla: 'EN', nome: 'ENEM', desc: '4 áreas e a redação' },
  {
    tipo: 'concurso',
    sigla: 'CP',
    nome: 'Concurso público',
    desc: 'Escolha o edital: matérias, pesos e banca'
  },
  { tipo: 'vestibular', sigla: 'VE', nome: 'Vestibular', desc: 'Fuvest, Unicamp, UERJ e outros' },
  {
    tipo: 'oab',
    sigla: 'OAB',
    nome: 'OAB / Residência',
    desc: 'Exame de Ordem e provas de residência'
  },
  { tipo: 'faculdade', sigla: 'FA', nome: 'Faculdade', desc: 'Matérias e provas do seu semestre' },
  {
    tipo: 'livre',
    sigla: 'EU',
    nome: 'Por conta própria',
    desc: 'Idioma, reforço, curiosidade. Sem prova marcada'
  },
  {
    tipo: 'escola',
    sigla: 'ES',
    nome: 'Exercícios do professor',
    desc: 'A tarefa da escola, com correção na hora'
  }
]

/** etapa 1: para o que está estudando */
export default function Objetivo(): React.JSX.Element {
  const { r, mudar } = useRascunho()
  const { sair } = useSessao()

  function escolher(tipo: TipoDeObjetivo): void {
    if (tipo === r.tipo) return
    // trocou de objetivo: recomeça os detalhes, mantém o ritmo
    const limpo = {
      ...RASCUNHO_NOVO,
      minutosPorDia: r.minutosPorDia,
      dias: r.dias,
      lembrete: r.lembrete
    }
    if (tipo === 'enem') {
      const enem = CATALOGO.find((i) => i.id === 'enem')!
      mudar({
        ...limpo,
        tipo,
        catalogoId: enem.id,
        titulo: enem.titulo,
        banca: enem.edital.banca,
        edital: enem.edital,
        dataProva: isoParaDataBr(enem.edital.dataProva)
      })
    } else if (tipo === 'livre') {
      // quem estuda por conta própria costuma estudar andando: já vem ligado
      mudar({ ...limpo, tipo, ouvir: true })
    } else mudar({ ...limpo, tipo })
  }

  return (
    <Tela abas={false}>
      <Etapa passo={1} aoVoltar={() => void sair()} />
      <Cabecalho
        titulo="Para o que você está estudando?"
        texto="O plano, a contagem e a nota estimada saem daqui. Dá para mudar depois."
      />
      <View style={{ gap: 10 }} accessibilityRole="radiogroup">
        {OPCOES.map((o) => (
          <Opcao
            key={o.tipo}
            rotulo={o.nome}
            marcada={r.tipo === o.tipo}
            aoTocar={() => escolher(o.tipo)}
          >
            <Sigla texto={o.sigla} marcada={r.tipo === o.tipo} />
            <View style={{ flex: 1 }}>
              <Texto style={{ fontSize: 17 }}>{o.nome}</Texto>
              <Texto tom="fraco" style={{ fontSize: 14, lineHeight: 19 }}>
                {o.desc}
              </Texto>
            </View>
            <Radio marcada={r.tipo === o.tipo} />
          </Opcao>
        ))}
      </View>
      <View style={{ flex: 1, minHeight: 12 }} />
      <Botao
        titulo="Continuar"
        desligado={!r.tipo}
        aoTocar={() => router.push('/cadastro/detalhes')}
      />
    </Tela>
  )
}
