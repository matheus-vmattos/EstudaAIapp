import { describe, expect, it } from 'vitest'
import { criarTravaDeToque } from '../src/travaDeToque'

describe('criarTravaDeToque', () => {
  it('ignora o toque logo depois de a tela mudar e libera depois', () => {
    let t = 1000
    const trava = criarTravaDeToque(600, () => t)
    expect(trava.pode()).toBe(true)
    trava.marcar()
    t += 80 // o segundo toque de um toque duplo
    expect(trava.pode()).toBe(false)
    t += 519
    expect(trava.pode()).toBe(false)
    t += 1
    expect(trava.pode()).toBe(true)
  })

  it('cada mudança recomeça a contagem', () => {
    let t = 0
    const trava = criarTravaDeToque(600, () => t)
    trava.marcar()
    t = 500
    trava.marcar()
    t = 900
    expect(trava.pode()).toBe(false)
    t = 1100
    expect(trava.pode()).toBe(true)
  })
})
