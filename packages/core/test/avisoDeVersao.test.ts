import { describe, expect, it } from 'vitest'
import { mostrarAvisoDeVersao, silenciarAte } from '../src/avisoDeVersao'

const agora = new Date('2026-12-18T12:00:00Z')

describe('aviso de versão nova', () => {
  it('mostra quando saiu um APK mais novo', () => {
    expect(mostrarAvisoDeVersao({ atual: 118, publicada: 120, silencioAte: null, agora })).toBe(
      true
    )
  })
  it('não mostra na mesma versão, numa mais velha ou sem resposta válida', () => {
    expect(mostrarAvisoDeVersao({ atual: 120, publicada: 120, silencioAte: null, agora })).toBe(
      false
    )
    expect(mostrarAvisoDeVersao({ atual: 120, publicada: 119, silencioAte: null, agora })).toBe(
      false
    )
    expect(mostrarAvisoDeVersao({ atual: 120, publicada: '121', silencioAte: null, agora })).toBe(
      false
    )
    expect(mostrarAvisoDeVersao({ atual: 0, publicada: 121, silencioAte: null, agora })).toBe(false)
  })
  it('"Depois" silencia 3 dias, mesmo com outras versões saindo', () => {
    const ate = silenciarAte(agora)
    const amanha = new Date('2026-12-19T12:00:00Z')
    expect(
      mostrarAvisoDeVersao({ atual: 118, publicada: 125, silencioAte: ate, agora: amanha })
    ).toBe(false)
    const depois = new Date('2026-12-21T12:00:01Z')
    expect(
      mostrarAvisoDeVersao({ atual: 118, publicada: 125, silencioAte: ate, agora: depois })
    ).toBe(true)
  })
  it('silêncio guardado estragado não esconde o aviso para sempre', () => {
    expect(mostrarAvisoDeVersao({ atual: 118, publicada: 120, silencioAte: 'lixo', agora })).toBe(
      true
    )
  })
})
