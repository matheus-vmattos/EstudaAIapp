import type { PacoteDeEdital } from '@estudaai/core/edital'
import type { Passo } from '@estudaai/core/proximoPasso'
import { andamentoDoSet, quaisErrou, quaisFaltam, quandoChegou } from '@estudaai/core/sets'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from 'react-native'
import { FolhaGerar } from '../../componentes/GerarComIa'
import { Icone } from '../../componentes/Icone'
import { Botao } from '../../componentes/Painel'
import { origemEscrita, useSets } from '../../componentes/Sets'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto } from '../../componentes/Texto'
import { Topo } from '../../componentes/Turmas'
import { useEstudo } from '../../dados/Estudo'
import { useGerar } from '../../dados/Gerar'
import { useSessao } from '../../dados/Sessao'
import { useTema } from '../../tema/TemaProvider'
import { semAcento } from '@estudaai/core/texto'

/** um set aberto: continuar de onde parou, refazer o que errou, pedir mais
 *  do mesmo assunto à IA e a lista das questões com o que deu em cada uma */
export default function SetAberto(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()
  const { objetivo } = useSessao()
  const estudo = useEstudo()
  const gerar = useGerar()
  const { sets, ult } = useSets()
  const [pedir, setPedir] = useState(false)
  const s = sets?.find((x) => x.id === id) ?? null
  const porId = useMemo(() => new Map((estudo.banco ?? []).map((q) => [q.id, q])), [estudo.banco])
  const edital =
    objetivo?.edital && 'materias' in objetivo.edital ? (objetivo.edital as PacoteDeEdital) : null
  const daMateria =
    s?.materia && edital
      ? (edital.materias.find((m) => semAcento(m.nome).trim() === semAcento(s.materia!).trim()) ??
        null)
      : null

  if (!s)
    return (
      <Tela abas={false}>
        <Topo titulo="Set" />
        {sets ? (
          <Texto tom="medio">Esse set não está mais no seu banco.</Texto>
        ) : (
          <ActivityIndicator color={t.destaque} />
        )}
      </Tela>
    )

  const a = andamentoDoSet(s, ult)
  const faltam = quaisFaltam(s, ult)
  const errou = quaisErrou(s, ult)
  const quando = quandoChegou(s.chegouEm)
  const abrir = (questoes: string[], detalhe: string): void => {
    if (!questoes.length) return
    const passo: Passo = { motivo: 'materia', titulo: s.titulo, detalhe, questoes }
    estudo.abrir(passo, false)
    router.push('/estudar')
  }

  return (
    <Tela abas={false}>
      <Topo titulo={s.titulo} />
      <Numero tom="medio" style={{ fontSize: 12, lineHeight: 18 }}>
        {[
          `${a.total} ${a.total === 1 ? 'questão' : 'questões'}`,
          origemEscrita(s),
          quando
            ? `chegou ${quando === 'hoje' || quando === 'ontem' ? quando : `em ${quando}`}`
            : null,
          a.feitas ? `${a.feitas} respondidas, ${a.certas} certas` : 'nenhuma respondida'
        ]
          .filter(Boolean)
          .join(' · ')}
      </Numero>

      {faltam.length ? (
        <Botao
          titulo={
            a.feitas ? `Continuar · faltam ${faltam.length}` : `Começar · ${faltam.length} questões`
          }
          aoTocar={() => abrir(faltam, a.feitas ? 'continuar' : '')}
        />
      ) : (
        <Botao titulo="Treinar de novo" aoTocar={() => abrir(s.ids, 'de novo')} />
      )}
      {errou.length ? (
        <Secundario
          titulo={`Refazer ${errou.length === 1 ? 'a que errei' : `as ${errou.length} que errei`}`}
          aoTocar={() => abrir(errou, 'refazer erros')}
        />
      ) : null}
      {daMateria ? (
        <Secundario titulo="Mais deste assunto" icone aoTocar={() => setPedir(true)} />
      ) : null}

      <Rotulo tom="fraco" style={{ fontSize: 12 }}>
        Questões
      </Rotulo>
      <View style={{ gap: 6 }}>
        {s.ids.map((qid, i) => {
          const q = porId.get(qid)
          const r = ult.get(qid)
          return (
            <View
              key={qid}
              accessible
              accessibilityLabel={`Questão ${i + 1}: ${r ? (r.certa ? 'acertou' : 'errou') : 'não respondida'}`}
              style={[estilos.questao, { borderColor: t.borda, backgroundColor: t.painel }]}
            >
              <Numero tom="fraco" style={{ width: 26, fontSize: 12 }}>
                {String(i + 1).padStart(2, '0')}
              </Numero>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Texto numberOfLines={2} style={{ fontSize: 14, lineHeight: 19 }}>
                  {q?.enunciado.replace(/\s+/g, ' ').trim() ?? '—'}
                </Texto>
                {q?.topico ? (
                  <Numero tom="fraco" numberOfLines={1} style={{ fontSize: 11 }}>
                    {q.topico}
                  </Numero>
                ) : null}
              </View>
              <Numero
                style={{
                  fontSize: 12,
                  color: r ? (r.certa ? t.verde : t.vermelho) : t.fraco
                }}
              >
                {r ? (r.certa ? 'certa' : 'errou') : '—'}
              </Numero>
            </View>
          )
        })}
      </View>

      <Modal
        visible={pedir && !!daMateria && !gerar.recebido}
        transparent
        animationType="fade"
        onRequestClose={() => setPedir(false)}
      >
        {daMateria && pedir ? (
          <FolhaGerar
            materia={daMateria}
            assunto={s.assunto}
            banca={edital?.banca || objetivo?.banca || null}
            fechar={() => setPedir(false)}
          />
        ) : null}
      </Modal>
    </Tela>
  )
}

function Secundario({
  titulo,
  aoTocar,
  icone
}: {
  titulo: string
  aoTocar: () => void
  icone?: boolean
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
      {icone ? <Icone nome="faisca" cor={t.destaque} tamanho={16} /> : null}
      <Texto style={{ fontSize: 15 }}>{titulo}</Texto>
    </Pressable>
  )
}

const estilos = StyleSheet.create({
  questao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 56,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1
  },
  secundario: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center'
  }
})
