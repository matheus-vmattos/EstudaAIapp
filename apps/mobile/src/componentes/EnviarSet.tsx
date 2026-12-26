import { idDoSetSeu, quandoChegou, type SetSeu } from '@estudaai/core/sets'
import {
  MAX_NA_ATIVIDADE,
  montarEnvio,
  problemaDoEnvio,
  questoesDaAtividade
} from '@estudaai/core/setsNaTurma'
import {
  prazoEm,
  quantasQuestoes,
  type PrazoDoRascunho,
  type TurmaResumo
} from '@estudaai/core/turmas'
import { useRouter, type Href } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { useEstudo } from '../dados/Estudo'
import { mandarSet, ondeEstaOSet } from '../dados/SetsDaTurma'
import { criarAtividades, useTurmas } from '../dados/Turmas'
import { useTema } from '../tema/TemaProvider'
import { EscolhaDaFolha, FolhaModal } from './FolhaSimples'
import { Icone } from './Icone'
import { Botao } from './Painel'
import { Chip } from './Sets'
import { Rotulo, Texto } from './Texto'
import { Secundario } from './Turmas'

type Como = 'treino' | 'nota'

const alunosEscrito = (n: number): string =>
  n === 0 ? 'nenhum aluno ainda' : n === 1 ? '1 aluno' : `${n} alunos`

/** Enviar o set para a turma (canvas "Sets na turma", tela 6): escolhe a
 *  turma e o jeito. Treino: o set inteiro, com as partes. Atividade com nota:
 *  as questões viram uma atividade de sempre (a 1ª entrega vale). */
export function FolhaEnviarSet({
  set,
  fechar
}: {
  set: SetSeu
  fechar: () => void
}): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { banco } = useEstudo()
  const { turmas, recarregar } = useTurmas()
  const ensina = useMemo(() => (turmas ?? []).filter((x) => x.papel === 'professor'), [turmas])
  const [para, setPara] = useState<ReadonlySet<string>>(
    () => new Set(ensina.length === 1 ? [ensina[0]!.id] : [])
  )
  const [como, setComo] = useState<Como>('treino')
  const [quantas, setQuantas] = useState<number | null>(10)
  const [prazo, setPrazo] = useState<PrazoDoRascunho>('7')
  const [jaEsta, setJaEsta] = useState<Map<string, string>>(new Map())
  const [indo, setIndo] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [foi, setFoi] = useState<TurmaResumo[] | null>(null)

  useEffect(() => {
    let vale = true
    void ondeEstaOSet(idDoSetSeu(set.id)).then((m) => {
      if (vale && m) setJaEsta(m)
    })
    return () => {
      vale = false
    }
  }, [set.id])

  const envio = useMemo(() => montarEnvio(set, banco ?? []), [set, banco])
  const problema = problemaDoEnvio(envio)
  const total = envio.questoes.length
  const teto = Math.min(total, MAX_NA_ATIVIDADE)
  const escolhidas = ensina.filter((x) => para.has(x.id))
  const alunos = escolhidas.reduce((n, x) => n + (x.alunos ?? 0), 0)

  const enviar = async (): Promise<void> => {
    if (indo || !escolhidas.length) return
    setIndo(true)
    setErro(null)
    const ids = escolhidas.map((x) => x.id)
    const ok =
      como === 'treino'
        ? await mandarSet({
            turmas: ids,
            origem: idDoSetSeu(set.id),
            titulo: set.titulo,
            envio
          })
        : await criarAtividades({
            turmas: ids,
            nome: set.titulo,
            questoes: questoesDaAtividade(envio, quantas),
            prazo: prazoEm(prazo)
          })
    setIndo(false)
    if (!ok) {
      setErro('Não deu para enviar. Confira a internet e tente de novo.')
      return
    }
    recarregar()
    setFoi(escolhidas)
  }

  if (foi)
    return (
      <FolhaModal visivel fechar={fechar}>
        <View style={estilos.linha}>
          <Icone nome="feito" cor={t.verde} tamanho={22} />
          <Rotulo style={{ fontSize: 15, flex: 1 }}>
            {`Enviado para ${foi.map((x) => x.nome).join(', ')}`}
          </Rotulo>
        </View>
        <Texto tom="medio" style={{ fontSize: 15, lineHeight: 22 }}>
          {como === 'treino'
            ? 'Cada aluno vê o set na turma e em Todos os sets, e treina a parte que quiser. O andamento de cada parte aparece na sua turma.'
            : 'Está em “Para fazer” de cada aluno. Você vê quem entregou, o acerto e a mais errada na sua turma.'}
        </Texto>
        <Botao
          titulo="Ver a turma"
          aoTocar={() => {
            fechar()
            router.push({
              pathname: '/turmas/[id]',
              params: { id: foi[0]!.id }
            } as unknown as Href)
          }}
        />
        <Secundario titulo="Fechar" aoTocar={fechar} />
      </FolhaModal>
    )

  return (
    <FolhaModal visivel fechar={fechar}>
      <View>
        <Rotulo style={{ fontSize: 15 }}>{`Enviar ${set.titulo}`}</Rotulo>
        <Texto tom="fraco" style={{ fontSize: 13 }}>
          {`${envio.partes.length === 1 ? '1 parte' : `${envio.partes.length} partes`} · ${quantasQuestoes(total)}`}
        </Texto>
      </View>
      {problema ? (
        <Texto tom="ambar" style={{ fontSize: 15, lineHeight: 21 }}>
          {problema}
        </Texto>
      ) : null}

      <Rotulo tom="fraco" style={{ fontSize: 12 }}>
        Para
      </Rotulo>
      <View style={{ gap: 6 }}>
        {ensina.map((x) => {
          const on = para.has(x.id)
          const desde = jaEsta.get(x.id)
          return (
            <EscolhaDaFolha
              key={x.id}
              papel="checkbox"
              on={on}
              titulo={x.nome}
              sub={
                desde && como === 'treino'
                  ? `${alunosEscrito(x.alunos ?? 0)} · já tem o de ${quandoChegou(desde)}; enviar atualiza`
                  : alunosEscrito(x.alunos ?? 0)
              }
              aoTocar={() =>
                setPara((p) => {
                  const n = new Set(p)
                  if (n.has(x.id)) n.delete(x.id)
                  else n.add(x.id)
                  return n
                })
              }
            />
          )
        })}
      </View>

      <Rotulo tom="fraco" style={{ fontSize: 12 }}>
        Como
      </Rotulo>
      <View accessibilityRole="radiogroup" accessibilityLabel="Como" style={{ gap: 6 }}>
        <EscolhaDaFolha
          papel="radio"
          on={como === 'treino'}
          titulo="Treino"
          sub="cada aluno faz no seu ritmo, sem nota"
          aoTocar={() => setComo('treino')}
        />
        <EscolhaDaFolha
          papel="radio"
          on={como === 'nota'}
          titulo="Atividade com nota"
          sub="a 1ª entrega vale; a correção vem depois"
          aoTocar={() => setComo('nota')}
        />
      </View>
      {como === 'nota' ? (
        <>
          <View style={estilos.linha}>
            <Texto tom="medio" style={{ flex: 1, fontSize: 14 }}>
              Questões
            </Texto>
            {[10, 20]
              .filter((q) => q < teto)
              .map((q) => (
                <Chip
                  key={q}
                  titulo={String(q)}
                  ligado={quantas === q}
                  aoTocar={() => setQuantas(q)}
                />
              ))}
            <Chip
              titulo={total > MAX_NA_ATIVIDADE ? `${MAX_NA_ATIVIDADE} (máximo)` : `Todas (${teto})`}
              ligado={quantas === null || quantas >= teto}
              aoTocar={() => setQuantas(null)}
            />
          </View>
          <View style={estilos.linha}>
            <Texto tom="medio" style={{ flex: 1, fontSize: 14 }}>
              Prazo
            </Texto>
            <Chip titulo="Sem" ligado={prazo === 'sem'} aoTocar={() => setPrazo('sem')} />
            <Chip titulo="3 dias" ligado={prazo === '3'} aoTocar={() => setPrazo('3')} />
            <Chip titulo="7 dias" ligado={prazo === '7'} aoTocar={() => setPrazo('7')} />
          </View>
          {quantas !== null && quantas < teto && envio.partes.length > 1 ? (
            <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 18 }}>
              Sorteadas por igual entre as partes; as mesmas para todos.
            </Texto>
          ) : null}
        </>
      ) : null}

      {erro ? (
        <Texto tom="vermelho" style={{ fontSize: 14 }}>
          {erro}
        </Texto>
      ) : null}
      {indo ? (
        <ActivityIndicator color={t.destaque} style={{ height: 52 }} />
      ) : (
        <Botao
          titulo={
            !escolhidas.length
              ? 'Escolha a turma'
              : alunos
                ? `Enviar para ${alunosEscrito(alunos)}`
                : 'Enviar para a turma'
          }
          desligado={!escolhidas.length || !!problema}
          aoTocar={() => void enviar()}
        />
      )}
    </FolhaModal>
  )
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 6 }
})
