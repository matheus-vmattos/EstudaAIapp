/** Os textos do aviso da fila de envio (canvas aprovado: "Sem internet ·
 *  fila de envio"). Pílula curta na questão e no cartão, cartão maior no
 *  Início, folha de confirmação ao sair da conta. */

import type { Contagem } from './fila'

export type EstadoDoAviso = 'semInternet' | 'enviando' | 'enviado' | 'naoEnviou'

export interface TextosDoAviso {
  curto: string
  titulo: string
  texto: string
}

const de = (n: number, um: string, varios: string): string => `${n} ${n === 1 ? um : varios}`

/** "3 respostas e 2 revisões", "1 resposta", "2 revisões" */
export function lista(respostas: number, revisoes: number): string {
  const partes = [
    respostas ? de(respostas, 'resposta', 'respostas') : '',
    revisoes ? de(revisoes, 'revisão', 'revisões') : ''
  ].filter(Boolean)
  return partes.join(' e ')
}

/** "3 respostas", "2 revisões" ou "5 itens" (as duas juntas) */
function curta(respostas: number, revisoes: number): { texto: string; um: boolean } {
  const n = respostas + revisoes
  if (respostas && revisoes) return { texto: de(n, 'item', 'itens'), um: false }
  return { texto: lista(respostas, revisoes), um: n === 1 }
}

export function textosDoAviso(estado: EstadoDoAviso, c: Contagem): TextosDoAviso {
  const um = c.itens === 1
  switch (estado) {
    case 'semInternet': {
      const k = curta(c.respostas, c.revisoes)
      const itens = k.texto.endsWith('itens') || k.texto.endsWith('item')
      return {
        curto: `Sem internet · ${k.texto} ${
          itens ? (k.um ? 'guardado' : 'guardados') : k.um ? 'guardada' : 'guardadas'
        } aqui`,
        titulo: 'Sem internet',
        texto: um
          ? `${lista(c.respostas, c.revisoes)} está guardada neste celular. Vai sozinha quando a internet voltar; pode continuar estudando.`
          : `${lista(c.respostas, c.revisoes)} estão guardadas neste celular. Vão sozinhas quando a internet voltar; pode continuar estudando.`
      }
    }
    case 'enviando':
      return {
        curto: `Enviando ${de(c.itens, 'item', 'itens')}…`,
        titulo: 'Enviando',
        texto: `${lista(c.respostas, c.revisoes)} indo para a sua conta.`
      }
    case 'enviado':
      return {
        curto: 'Tudo enviado',
        titulo: 'Tudo enviado',
        texto: 'O que você fez sem internet já está na sua conta. Este aviso some sozinho.'
      }
    case 'naoEnviou': {
      const l = lista(c.respostasRecusadas, c.revisoesRecusadas)
      const uma = c.recusados === 1
      const titulo = `${l} ${uma ? 'não foi enviada' : 'não foram enviadas'}`
      return {
        curto: titulo,
        titulo,
        texto: `A internet voltou, mas a sua conta recusou ${l} (o app tentou 3 vezes). ${
          uma ? 'Ela continua guardada' : 'Elas continuam guardadas'
        } aqui.`
      }
    }
  }
}

/** A folha ao tocar em "Sair da conta" com a fila cheia. */
export function textosDeSair(c: Contagem): { titulo: string; texto: string; perder: string } {
  const um = c.itens === 1
  return {
    titulo: `Sair com ${de(c.itens, 'item', 'itens')} sem enviar?`,
    texto: `${lista(c.respostas, c.revisoes)} ${
      um ? 'está' : 'estão'
    } só neste celular. Se você sair agora, ${
      um ? 'ela se perde' : 'elas se perdem'
    }. Conecte à internet e espere o envio (leva segundos).`,
    perder: um ? 'Sair e perder o item' : `Sair e perder os ${c.itens}`
  }
}
