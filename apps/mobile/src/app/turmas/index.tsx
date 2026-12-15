import { useRouter, type Href } from 'expo-router'
import { useEffect } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { Painel } from '../../componentes/Painel'
import { Botao } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Rotulo, Texto } from '../../componentes/Texto'
import { Linha, Secundario, Topo } from '../../componentes/Turmas'
import { useTurmas } from '../../dados/Turmas'
import { useTema } from '../../tema/TemaProvider'

/** Turmas (canvas "Turmas · professor e alunos", tela 1): as que você
 *  ensina e as que participa, criar e entrar com convite. */
export default function Turmas(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { turmas, erro, recarregar } = useTurmas()

  // ao voltar de uma turma, os números (pedidos, para fazer) se atualizam
  useEffect(() => {
    recarregar()
  }, [recarregar])

  const ensina = (turmas ?? []).filter((x) => x.papel === 'professor')
  const participa = (turmas ?? []).filter((x) => x.papel === 'aluno')

  return (
    <Tela abas={false}>
      <Topo titulo="Turmas" />
      {!turmas ? (
        <ActivityIndicator color={t.destaque} />
      ) : (
        <>
          {erro ? <Texto tom="ambar">{erro}</Texto> : null}
          {ensina.length ? (
            <Painel style={{ gap: 0, paddingVertical: 4 }}>
              <Rotulo tom="fraco" style={{ fontSize: 12, paddingTop: 10 }}>
                Você ensina
              </Rotulo>
              {ensina.map((x) => (
                <Linha
                  key={x.id}
                  titulo={x.nome}
                  sub={`${x.alunos ?? 0} ${x.alunos === 1 ? 'aluno' : 'alunos'} · ${x.atividades ?? 0} ${
                    x.atividades === 1 ? 'atividade' : 'atividades'
                  }${x.pedidos ? ` · ${x.pedidos} para aceitar` : ''}`}
                  tomDoSub={x.pedidos ? 'ambar' : 'fraco'}
                  aoTocar={() => router.push(`/turmas/${x.id}` as Href)}
                />
              ))}
            </Painel>
          ) : null}
          {participa.length ? (
            <Painel style={{ gap: 0, paddingVertical: 4 }}>
              <Rotulo tom="fraco" style={{ fontSize: 12, paddingTop: 10 }}>
                Você participa
              </Rotulo>
              {participa.map((x) =>
                x.situacao === 'pedido' ? (
                  <Linha
                    key={x.id}
                    titulo={x.nome}
                    sub={`Pedido enviado. Esperando ${x.professor ?? 'o professor'} aceitar.`}
                  />
                ) : (
                  <Linha
                    key={x.id}
                    titulo={x.nome}
                    sub={`do ${x.professor ?? 'professor'}${
                      x.para_fazer ? ` · ${x.para_fazer} para fazer` : ' · em dia'
                    }`}
                    tomDoSub={x.para_fazer ? 'ambar' : 'fraco'}
                    aoTocar={() => router.push(`/turmas/${x.id}` as Href)}
                  />
                )
              )}
            </Painel>
          ) : null}

          <View style={{ gap: 10 }}>
            <Botao titulo="Criar turma" aoTocar={() => router.push('/turmas/nova' as Href)} />
            <Secundario
              titulo="Entrar com convite"
              icone="links"
              aoTocar={() => router.push('/turmas/entrar' as Href)}
            />
          </View>
          {!turmas.length ? (
            <Painel>
              <Texto tom="medio" style={{ fontSize: 15, lineHeight: 22 }}>
                <Texto style={{ fontSize: 15 }}>Qualquer pessoa pode criar uma turma</Texto>:
                professor, tutor, monitor ou um grupo de estudo. Quem cria passa atividades e vê
                como cada um foi; quem entra faz as atividades e troca cartões com a turma.
              </Texto>
            </Painel>
          ) : null}
        </>
      )}
    </Tela>
  )
}
