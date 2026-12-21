import { describe, expect, it } from 'vitest'
import { chavesDaConta } from '../src/aparelho'

const GUARDADO = [
  'notas:obj1',
  'compartilhado:obj1',
  'objetivo:u1',
  'estudo:obj1',
  'revisoes:obj1',
  'fila:u1',
  'montar:obj1',
  'notas:abertos:mat1',
  'estudaai:tema',
  'voz:velocidade',
  'banco:banestes',
  'cartoes:banestes',
  'cartoes:tempos',
  'pedidos:obj1',
  'revisoes-locais:u1',
  'revisoes-locais:u2',
  'minhas:obj1',
  'pedidos:obj2',
  'minhas:obj2',
  'sb-lfczclhgkntraakcsifn-auth-token'
]

describe('o que sai do aparelho ao sair da conta', () => {
  it('conta apagada: sai também o que só existia no aparelho, só dos objetivos dela', () => {
    // obj2 é de outra conta que usa o mesmo aparelho: os pedidos dela ficam
    expect(chavesDaConta(GUARDADO, { objetivosApagados: ['obj1'], contaApagada: 'u1' })).toEqual([
      'notas:obj1',
      'compartilhado:obj1',
      'objetivo:u1',
      'estudo:obj1',
      'revisoes:obj1',
      'fila:u1',
      'montar:obj1',
      'pedidos:obj1',
      'revisoes-locais:u1',
      'minhas:obj1'
    ])
  })

  it('apaga a cópia dos dados da conta e a fila', () => {
    expect(chavesDaConta(GUARDADO)).toEqual([
      'notas:obj1',
      'compartilhado:obj1',
      'objetivo:u1',
      'estudo:obj1',
      'revisoes:obj1',
      'fila:u1',
      'montar:obj1'
    ])
  })

  it('sem nada guardado, nada a apagar', () => {
    expect(chavesDaConta([])).toEqual([])
  })
})
