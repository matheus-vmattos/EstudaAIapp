import { describe, expect, it } from 'vitest'
import {
  haQuantoTempo,
  normalizarUrl,
  semAcento,
  tipoDoLink,
  maisAntigo,
  mesmoNome
} from '../src/texto'

describe('texto', () => {
  it('busca sem acento', () => {
    expect(semAcento('Concordância VERBAL')).toBe('concordancia verbal')
  })
  it('normaliza links e recusa o que não é web', () => {
    expect(normalizarUrl('youtube.com/watch?v=1')).toBe('https://youtube.com/watch?v=1')
    expect(normalizarUrl('javascript:alert(1)')).toBeNull()
    expect(normalizarUrl('file:///C:/x.pdf')).toBeNull()
    expect(normalizarUrl('pronomes')).toBeNull()
  })
  it('reconhece o tipo do link', () => {
    expect(tipoDoLink('https://www.youtube.com/watch?v=1')).toBe('video')
    expect(tipoDoLink('https://youtu.be/abc')).toBe('video')
    expect(tipoDoLink('https://site.gov.br/lei.PDF')).toBe('pdf')
    expect(tipoDoLink('https://planalto.gov.br')).toBe('site')
  })
  it('diz há quanto tempo', () => {
    const agora = Date.now()
    expect(haQuantoTempo(agora - 2 * 86400000, agora)).toBe('há 2 dias')
    expect(haQuantoTempo(agora - 5 * 60000, agora)).toBe('há 5 min')
  })
})

describe('nomes e datas comparados milhares de vezes', () => {
  it('o mesmo nome apesar de acento, maiúscula e espaço nas pontas', () => {
    expect(mesmoNome('Português', ' portugues ')).toBe(true)
    // a segunda vez vem da memória e dá o mesmo
    expect(mesmoNome('Português', ' portugues ')).toBe(true)
    expect(mesmoNome('Português', 'Matemática')).toBe(false)
  })
  it('a data mais antiga vem primeiro, com o fuso do banco ou do aparelho', () => {
    const datas = ['2026-12-10T10:00:00Z', '2025-01-01T00:00:00+00:00', '2026-12-09T23:59:59.123Z']
    expect([...datas].sort(maisAntigo)).toEqual([datas[1], datas[2], datas[0]])
  })
})
