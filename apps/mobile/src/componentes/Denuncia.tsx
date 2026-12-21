import type { QuestaoDoBanco } from '@estudaai/core/banco'
import { useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { MOTIVOS, useGerar, type MotivoDaDenuncia } from '../dados/Gerar'
import { useTema } from '../tema/TemaProvider'
import { FONTES, RAIO } from '../tema/tokens'
import { Icone } from './Icone'
import { Botao } from './Painel'
import { Numero, Rotulo, Texto } from './Texto'

/** questão do banco compartilhado (id do banco): dá para denunciar */
export const doBancoCompartilhado = (q: QuestaoDoBanco): boolean => !!q.origem

/** O selo da questão gerada por IA (a sua, ou em teste) e a bandeira de
 *  denunciar. Questão curada do GitHub não tem nada disso. */
export function SeloDaQuestao({
  q,
  denunciada,
  aoDenunciar
}: {
  q: QuestaoDoBanco
  denunciada: boolean
  /** sem isso, sem a bandeira: a denúncia fica no menu ⋯ da questão */
  aoDenunciar?: () => void
}): React.JSX.Element | null {
  const { t } = useTema()
  const { eMinha, compartilha } = useGerar()
  if (!doBancoCompartilhado(q)) return null
  const minha = eMinha(q.id) || q.situacao === 'privada'
  const selo =
    q.origem !== 'ia_do_aluno'
      ? null
      : minha
        ? {
            texto: 'DA SUA IA',
            meta:
              q.situacao === 'privada'
                ? compartilha === false
                  ? 'só você vê'
                  : 'só você vê até responder'
                : 'em teste no banco, sem o seu nome',
            borda: t.borda,
            fundo: t.painel,
            cor: t.medio
          }
        : q.situacao === 'em_teste'
          ? {
              texto: 'EM TESTE',
              meta: `${q.respondidaPor ?? 0} responderam · ${q.acertosDeTodos ?? 0} acertaram`,
              borda: t.ambarBorda,
              fundo: t.ambarFundo,
              cor: t.ambar
            }
          : null
  // sem selo, sem nota e sem bandeira: nada a mostrar, nem a linha
  if (!selo && !denunciada && !aoDenunciar) return null
  return (
    <View style={estilos.linha}>
      {selo ? (
        <View style={[estilos.selo, { borderColor: selo.borda, backgroundColor: selo.fundo }]}>
          <Text style={[estilos.textoDoSelo, { color: selo.cor }]}>{selo.texto}</Text>
        </View>
      ) : null}
      <Numero tom="fraco" numberOfLines={1} style={{ flex: 1, fontSize: 11 }}>
        {denunciada ? 'denunciada' : (selo?.meta ?? '')}
      </Numero>
      {aoDenunciar ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Denunciar a questão"
          accessibilityState={{ disabled: denunciada }}
          disabled={denunciada}
          onPress={aoDenunciar}
          style={[
            estilos.bandeira,
            { borderColor: t.borda, backgroundColor: t.painel, opacity: denunciada ? 0.4 : 1 }
          ]}
        >
          <Icone nome="bandeira" cor={t.medio} tamanho={18} />
        </Pressable>
      ) : null}
    </View>
  )
}

/** O que tem de errado? → denunciar → próxima */
export function FolhaDeDenuncia({
  q,
  aberta,
  fechar,
  denunciada,
  proxima
}: {
  q: QuestaoDoBanco
  aberta: boolean
  fechar: () => void
  denunciada: () => void
  proxima: () => void
}): React.JSX.Element {
  const { t } = useTema()
  const { denunciar, eMinha } = useGerar()
  const [motivo, setMotivo] = useState<MotivoDaDenuncia | null>(null)
  const [estado, setEstado] = useState<'escolher' | 'enviando' | 'enviada' | 'erro'>('escolher')
  const minha = q.origem === 'ia_do_aluno' && (eMinha(q.id) || q.situacao === 'privada')

  const regra = minha
    ? 'Foi a sua IA que gerou: denunciando, ela sai do seu treino e do banco na hora.'
    : q.origem !== 'ia_do_aluno'
      ? 'Ela sai do seu treino. Com 3 denúncias, volta para revisão.'
      : q.situacao === 'publica'
        ? 'Com 3 denúncias ela sai do banco. Questão que a turma erra mais numa outra letra também sai sozinha.'
        : 'Com 2 denúncias ela sai do banco. Questão que a turma erra mais numa outra letra também sai sozinha.'
  const obrigado = minha
    ? 'Tirada do seu treino e do banco. Ela não volta, nem se outra IA gerar igual.'
    : 'Obrigado. Ela sai do seu treino; com mais denúncias, sai do banco para todos.'

  const sair = (): void => {
    setMotivo(null)
    setEstado('escolher')
    fechar()
  }
  const enviar = async (): Promise<void> => {
    if (!motivo || estado === 'enviando') return
    setEstado('enviando')
    const ok = await denunciar(q, motivo)
    setEstado(ok ? 'enviada' : 'erro')
    if (ok) denunciada()
  }

  return (
    <Modal visible={aberta} transparent animationType="fade" onRequestClose={sair}>
      <View style={estilos.veu}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar"
          style={{ flex: 1 }}
          onPress={sair}
        />
        <View style={[estilos.folha, { backgroundColor: t.folha, borderColor: t.borda }]}>
          <View style={[estilos.alca, { backgroundColor: t.trilho }]} />
          {estado === 'enviada' ? (
            <>
              <View style={[estilos.linha, { gap: 8 }]}>
                <Icone nome="feito" cor={t.verde} tamanho={18} />
                <Rotulo tom="verde" style={{ fontSize: 13 }}>
                  Denúncia enviada
                </Rotulo>
              </View>
              <Texto style={{ fontSize: 16, lineHeight: 24 }}>{obrigado}</Texto>
              <Botao
                titulo="Próxima questão"
                aoTocar={() => {
                  sair()
                  proxima()
                }}
              />
            </>
          ) : (
            <>
              <Text accessibilityRole="header" style={[estilos.titulo, { color: t.texto }]}>
                O que tem de errado?
              </Text>
              <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
                {MOTIVOS.map((m) => {
                  const on = motivo === m
                  return (
                    <Pressable
                      key={m}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      aria-checked={on}
                      onPress={() => setMotivo(m)}
                      style={[
                        estilos.motivo,
                        {
                          borderColor: on ? t.bordaForte : t.borda,
                          borderWidth: on ? 1.5 : 1,
                          backgroundColor: on ? t.destaqueFundo : t.painel
                        }
                      ]}
                    >
                      <View
                        style={[
                          estilos.radio,
                          on
                            ? { borderWidth: 6, borderColor: t.destaque }
                            : { borderWidth: 1.5, borderColor: t.fraco }
                        ]}
                      />
                      <Texto style={{ fontSize: 15 }}>{m}</Texto>
                    </Pressable>
                  )
                })}
              </View>
              <Botao
                titulo={estado === 'enviando' ? 'Enviando…' : 'Denunciar'}
                aoTocar={() => void enviar()}
                desligado={!motivo || estado === 'enviando'}
              />
              {estado === 'erro' ? (
                <Texto tom="vermelho" style={{ fontSize: 14 }}>
                  Não deu para enviar. Confira a internet e tente de novo.
                </Texto>
              ) : null}
              <Texto tom="fraco" style={{ fontSize: 13, lineHeight: 19 }}>
                {regra}
              </Texto>
            </>
          )}
        </View>
      </View>
    </Modal>
  )
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 },
  selo: {
    minHeight: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1,
    justifyContent: 'center'
  },
  textoDoSelo: { fontFamily: FONTES.titulo, fontSize: 12, letterSpacing: 1.5 },
  bandeira: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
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
    alignSelf: 'center'
  },
  alca: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3 },
  titulo: { fontFamily: FONTES.titulo, fontSize: 24, lineHeight: 28 },
  motivo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 14
  },
  radio: { width: 18, height: 18, borderRadius: 9 }
})
