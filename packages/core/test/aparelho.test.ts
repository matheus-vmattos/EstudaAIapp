import { describe, expect, it } from 'vitest'
import { chavesDaConta } from '../src/aparelho'

const GUARDADO = [
  'notas:obj1',
  'compartilhado:obj1',
  'notas:abertos:mat1',
  'estudaai:tema',
  'voz:velocidade',
  'banco:banestes',
  'cartoes:banestes',
  'cartoes:tempos',
  'pedidos:obj1',
  'minhas:obj1',
  'sb-lfczclhgkntraakcsifn-auth-token'
]

describe('o que sai do aparelho ao sair da conta', () => {
  it('conta apagada: sai também o que só existia no aparelho', () => {
    expect(chavesDaConta(GUARDADO, { contaApagada: true })).toEqual([
      'notas:obj1',
      'compartilhado:obj1',
      'pedidos:obj1',
      'minhas:obj1'
    ])
  })

  it('apaga a cópia das anotações e do banco com as privadas', () => {
    expect(
      chavesDaConta([
        'notas:obj1',
        'compartilhado:obj1',
        'notas:abertos:mat1',
        'estudaai:tema',
        'voz:velocidade',
        'banco:banestes',
        'cartoes:banestes',
        'cartoes:tempos',
        'pedidos:obj1',
        'minhas:obj1',
        'sb-lfczclhgkntraakcsifn-auth-token'
      ])
    ).toEqual(['notas:obj1', 'compartilhado:obj1'])
  })

  it('sem nada guardado, nada a apagar', () => {
    expect(chavesDaConta([])).toEqual([])
  })
})
