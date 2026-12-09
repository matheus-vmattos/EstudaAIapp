import { describe, expect, it } from 'vitest'
import { lista, textosDeSair, textosDoAviso } from '../src/avisoDaFila'
import type { Contagem } from '../src/fila'

const c = (respostas: number, revisoes: number, rr = 0, rv = 0): Contagem => ({
  respostas,
  revisoes,
  itens: respostas + revisoes,
  respostasRecusadas: rr,
  revisoesRecusadas: rv,
  recusados: rr + rv
})

describe('textos do aviso da fila', () => {
  it('lista em português', () => {
    expect(lista(3, 2)).toBe('3 respostas e 2 revisões')
    expect(lista(1, 0)).toBe('1 resposta')
    expect(lista(0, 1)).toBe('1 revisão')
  })

  it('como no canvas', () => {
    expect(textosDoAviso('semInternet', c(3, 0)).curto).toBe(
      'Sem internet · 3 respostas guardadas aqui'
    )
    expect(textosDoAviso('semInternet', c(3, 2)).texto).toBe(
      '3 respostas e 2 revisões estão guardadas neste celular. Vão sozinhas quando a internet voltar; pode continuar estudando.'
    )
    expect(textosDoAviso('enviando', c(3, 2)).curto).toBe('Enviando 5 itens…')
    expect(textosDoAviso('enviando', c(3, 2)).texto).toBe(
      '3 respostas e 2 revisões indo para a sua conta.'
    )
    const nao = textosDoAviso('naoEnviou', c(3, 0, 1))
    expect(nao.titulo).toBe('1 resposta não foi enviada')
    expect(nao.texto).toBe(
      'A internet voltou, mas a sua conta recusou 1 resposta (o app tentou 3 vezes). Ela continua guardada aqui.'
    )
    expect(textosDeSair(c(3, 2))).toEqual({
      titulo: 'Sair com 5 itens sem enviar?',
      texto:
        '3 respostas e 2 revisões estão só neste celular. Se você sair agora, elas se perdem. Conecte à internet e espere o envio (leva segundos).',
      perder: 'Sair e perder os 5'
    })
  })

  it('singular e misturado', () => {
    expect(textosDoAviso('semInternet', c(1, 0)).curto).toBe(
      'Sem internet · 1 resposta guardada aqui'
    )
    expect(textosDoAviso('semInternet', c(1, 0)).texto).toMatch(
      /^1 resposta está guardada.*Vai sozinha/
    )
    expect(textosDoAviso('semInternet', c(2, 1)).curto).toBe(
      'Sem internet · 3 itens guardados aqui'
    )
    expect(textosDoAviso('semInternet', c(0, 2)).curto).toBe(
      'Sem internet · 2 revisões guardadas aqui'
    )
    expect(textosDoAviso('enviando', c(0, 1)).curto).toBe('Enviando 1 item…')
    expect(textosDoAviso('naoEnviou', c(2, 2, 2, 1)).titulo).toBe(
      '2 respostas e 1 revisão não foram enviadas'
    )
    expect(textosDeSair(c(0, 1))).toMatchObject({
      titulo: 'Sair com 1 item sem enviar?',
      perder: 'Sair e perder o item'
    })
    expect(textosDeSair(c(0, 1)).texto).toMatch(/^1 revisão está só.*ela se perde/)
  })
})
