import { doProfessor } from '@estudaai/core/turmas'
import { useFocusEffect, useRouter, type Href } from 'expo-router'
import { useCallback } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { Botao, Painel } from '../../componentes/Painel'
import { Tela } from '../../componentes/Tela'
import { Numero, Rotulo, Texto } from '../../componentes/Texto'
import { AvisosQueChegaram, Linha, Secundario, setsNaoAbertos } from '../../componentes/Turmas'
import { useTurmas } from '../../dados/Turmas'
import { useTema } from '../../tema/TemaProvider'

const plural = (n: number, um: string, varios: string): string => `${n} ${n === 1 ? um : varios}`

/** Aba Turmas (canvas "Aba Turmas e Início de evolução", tela 3): o que
 *  chegou, as turmas que você ensina e as que participa, criar e entrar. */
export default function AbaTurmas(): React.JSX.Element {
  const { t } = useTema()
  const router = useRouter()
  const { turmas, erro, atualizarSeVelho, vistos } = useTurmas()

  // ao voltar para a aba, os números (pedidos, para fazer) se atualizam;
  // mostra o que já tem e só busca de novo se passou um minuto
  useFocusEffect(
    useCallback(() => {
      atualizarSeVelho()
    }, [atualizarSeVelho])
  )

  const ensina = (turmas ?? []).filter((x) => x.papel === 'professor')
  const participa = (turmas ?? []).filter((x) => x.papel === 'aluno')
  const abrir = (id: string): void =>
    router.push({ pathname: '/turmas/[id]', params: { id } } as unknown as Href)

  return (
    <Tela>
      <View style={estilos.topo}>
        <Rotulo tom="texto" style={{ fontSize: 20, letterSpacing: 3 }}>
          Turmas
        </Rotulo>
      </View>

      <AvisosQueChegaram />

      {!turmas ? (
        <ActivityIndicator color={t.destaque} />
      ) : (
        <>
          {erro ? <Texto tom="ambar">{erro}</Texto> : null}
          {ensina.length ? (
            <View style={{ gap: 6 }}>
              <Rotulo tom="fraco" style={{ fontSize: 13 }}>
                Você ensina
              </Rotulo>
              <Painel style={{ gap: 0, paddingVertical: 2 }}>
                {ensina.map((x) => (
                  <Linha
                    key={x.id}
                    rotulo={`Abrir ${x.nome}`}
                    titulo={x.nome}
                    sub={`${plural(x.alunos ?? 0, 'aluno', 'alunos')} · ${plural(
                      x.atividades ?? 0,
                      'atividade',
                      'atividades'
                    )}`}
                    direita={
                      x.pedidos ? (
                        <Numero tom="ambar" style={{ fontSize: 13 }}>
                          {plural(x.pedidos, 'pedido', 'pedidos')}
                        </Numero>
                      ) : undefined
                    }
                    aoTocar={() => abrir(x.id)}
                  />
                ))}
              </Painel>
            </View>
          ) : null}
          {participa.length ? (
            <View style={{ gap: 6 }}>
              <Rotulo tom="fraco" style={{ fontSize: 13 }}>
                Você participa
              </Rotulo>
              <Painel style={{ gap: 0, paddingVertical: 2 }}>
                {participa.map((x) => {
                  const sets = setsNaoAbertos(x, vistos)
                  const espera = [
                    x.para_fazer ? `${x.para_fazer} para fazer` : '',
                    sets ? plural(sets, 'set novo', 'sets novos') : ''
                  ].filter(Boolean)
                  return x.situacao === 'pedido' ? (
                    <Linha
                      key={x.id}
                      titulo={x.nome}
                      sub={`Pedido enviado. Esperando ${x.professor ?? 'o professor'} aceitar.`}
                    />
                  ) : (
                    <Linha
                      key={x.id}
                      rotulo={`Abrir ${x.nome}`}
                      titulo={x.nome}
                      sub={`${doProfessor(x.professor)}${espera.length ? '' : ' · em dia'}`}
                      direita={
                        espera.length ? (
                          <Numero tom="ambar" style={{ fontSize: 13, textAlign: 'right' }}>
                            {espera.join('\n')}
                          </Numero>
                        ) : undefined
                      }
                      aoTocar={() => abrir(x.id)}
                    />
                  )
                })}
              </Painel>
            </View>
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

const estilos = StyleSheet.create({
  topo: { flexDirection: 'row', alignItems: 'center', minHeight: 44 }
})
