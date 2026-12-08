import { describe, expect, it } from 'vitest'
import { escreverNumero, fazerConta, lerNumero } from '../src/conta'

const r = (s: string): string | null => {
  const c = fazerConta(s)
  return c.ok ? c.texto : null
}

describe('fazerConta', () => {
  it('juros compostos do jeito que se escreve no papel', () => {
    expect(r('2000 × 1,1^2')).toBe('2.420')
    expect(r('2000 × 1,1')).toBe('2.200')
    expect(r('2.000 x 1,1 x 1,1')).toBe('2.420')
    expect(r('2000*1.1^2')).toBe('2.420')
    expect(r('(1 + 0,05)^12')).toBe('1,7959')
  })

  it('porcentagem como na calculadora', () => {
    expect(r('2000 + 10%')).toBe('2.200')
    expect(r('2000 − 10%')).toBe('1.800')
    expect(r('200 × 15%')).toBe('30')
    expect(r('15%')).toBe('0,15')
    expect(r('2000 + 10% × 2')).toBe('2.000,2')
  })

  it('precedência do papel', () => {
    expect(r('2 + 3 × 4')).toBe('14')
    expect(r('-2^2')).toBe('-4')
    expect(r('2^3^2')).toBe('512')
    expect(r('10 ÷ 4')).toBe('2,5')
    expect(r('10 : 4')).toBe('2,5')
    expect(r('1/3')).toBe('0,333333')
    expect(r('0,1 + 0,2')).toBe('0,3')
    expect(r('(2 + 3')).toBe('5')
  })

  it('o que vem depois do = é anotação', () => {
    expect(r('2000 × 1,1 = 2200')).toBe('2.200')
    expect(r('= 5')).toBeNull()
  })

  it('linha incompleta ou estranha não dá resultado', () => {
    for (const s of ['', '   ', '2 +', '×3', 'abc', '10 ÷ 0', '2)', '10^400', '1,2,3', '()'])
      expect(r(s)).toBeNull()
  })
})

describe('números', () => {
  it('lê milhar com ponto e decimal com vírgula', () => {
    expect(lerNumero('1.234.567,89')).toBe(1234567.89)
    expect(lerNumero('2.000')).toBe(2000)
    expect(lerNumero('1.5')).toBe(1.5)
    expect(lerNumero('1,5')).toBe(1.5)
    expect(lerNumero('12.34.5')).toBeNull()
  })
  it('escreve como no Brasil', () => {
    expect(escreverNumero(1234567.891)).toBe('1.234.567,891')
    expect(escreverNumero(-1800)).toBe('-1.800')
    expect(escreverNumero(0.05)).toBe('0,05')
    expect(escreverNumero(-0.0000001)).toBe('0')
  })
})
