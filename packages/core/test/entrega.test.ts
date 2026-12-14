import { describe, expect, it } from 'vitest'
import { comoEntregar, eCopiaDoApp } from '../src/entrega'

const CACHE = 'file:///data/user/0/com.estudaai.app/cache/'

describe('eCopiaDoApp', () => {
  it('apaga só a cópia que está no cache do app', () => {
    expect(
      eCopiaDoApp('file:///data/user/0/com.estudaai.app/cache/estudaai-questoes.json', CACHE)
    ).toBe(true)
    expect(eCopiaDoApp('/data/user/0/com.estudaai.app/cache/FILE_1734.json', CACHE)).toBe(true)
    expect(
      eCopiaDoApp('file:///data/user/0/com.estudaai.app/cache/estudaai%20quest%C3%B5es.json', CACHE)
    ).toBe(true)
  })

  it('não mexe no que é de fora: Downloads, outro app, a própria pasta ou subida com ..', () => {
    expect(eCopiaDoApp('file:///storage/emulated/0/Download/estudaai-questoes.json', CACHE)).toBe(
      false
    )
    expect(eCopiaDoApp('file:///data/user/0/com.openai.chatgpt/cache/a.json', CACHE)).toBe(false)
    expect(eCopiaDoApp('file:///data/user/0/com.estudaai.app/cache', CACHE)).toBe(false)
    expect(
      eCopiaDoApp('file:///data/user/0/com.estudaai.app/cache/../files/banco.json', CACHE)
    ).toBe(false)
    expect(eCopiaDoApp('file:///data/user/0/com.estudaai.app/cache2/a.json', CACHE)).toBe(false)
    expect(eCopiaDoApp('file:///qualquer.json', '')).toBe(false)
  })
})

describe('comoEntregar', () => {
  it('pede arquivo e, sem arquivo, o bloco numa linha só', () => {
    const t = comoEntregar('a aula nem as questões')
    expect(t).toContain('não escreva a aula nem as questões.')
    expect(t).toContain('ARQUIVO para baixar, chamado estudaai-questoes.json')
    expect(t).toContain('numa linha só')
  })
})
