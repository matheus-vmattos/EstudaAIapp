import { describe, expect, it } from 'vitest'
import {
  apagarPerto,
  caminhoDoTraco,
  comLinha,
  comTraco,
  desfazer,
  limpar,
  podeDesfazer,
  QUADRO_VAZIO,
  quadroVazio,
  semLinha,
  type Traco
} from '../src/quadro'

const reta: Traco = { pontos: [0, 0, 100, 0], cor: 'tinta' }
const outra: Traco = { pontos: [0, 50, 100, 50], cor: 'vermelho' }

describe('quadro de contas', () => {
  it('traço e linha entram; vazio não entra', () => {
    let q = comTraco(QUADRO_VAZIO, reta)
    q = comLinha(q, { texto: '2000 × 1,1', cor: 'tinta' })
    q = comLinha(q, { texto: '   ', cor: 'tinta' })
    q = comTraco(q, { pontos: [], cor: 'tinta' })
    expect(q.tracos).toHaveLength(1)
    expect(q.linhas).toHaveLength(1)
    expect(q.passos).toHaveLength(2)
  })

  it('a borracha tira só o traço que ela toca', () => {
    let q = comTraco(comTraco(QUADRO_VAZIO, reta), outra)
    q = apagarPerto(q, 50, 8)
    expect(q.tracos).toEqual([outra])
    expect(apagarPerto(q, 50, 25)).toBe(q)
    expect(desfazer(q).tracos).toEqual([reta, outra])
  })

  it('apaga a linha digitada e o desfazer a põe no mesmo lugar', () => {
    let q = QUADRO_VAZIO
    for (const texto of ['a1', 'b2', 'c3']) q = comLinha(q, { texto, cor: 'tinta' })
    q = semLinha(q, 1)
    expect(q.linhas.map((l) => l.texto)).toEqual(['a1', 'c3'])
    expect(desfazer(q).linhas.map((l) => l.texto)).toEqual(['a1', 'b2', 'c3'])
    expect(semLinha(q, 9)).toBe(q)
  })

  it('desfazer volta passo a passo, inclusive o limpar', () => {
    let q = comTraco(QUADRO_VAZIO, reta)
    q = comLinha(q, { texto: '1+1', cor: 'destaque' })
    q = limpar(q)
    expect(quadroVazio(q)).toBe(true)
    q = desfazer(q)
    expect(q.tracos).toHaveLength(1)
    expect(q.linhas).toHaveLength(1)
    q = desfazer(desfazer(q))
    expect(quadroVazio(q)).toBe(true)
    expect(podeDesfazer(q)).toBe(false)
    expect(desfazer(q)).toBe(q)
    expect(limpar(q)).toBe(q)
  })

  it('caminho SVG do traço', () => {
    expect(caminhoDoTraco([])).toBe('')
    expect(caminhoDoTraco([1, 2])).toBe('M1 2L1.1 2.1')
    expect(caminhoDoTraco([0, 0, 10, 10])).toBe('M0 0L10 10')
    expect(caminhoDoTraco([0, 0, 10, 0, 10, 10])).toBe('M0 0Q10 0 10 5L10 10')
  })
})
