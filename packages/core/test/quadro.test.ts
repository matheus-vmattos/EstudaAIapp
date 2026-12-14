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
  trocarLinha,
  alturaDoQuadro,
  soltarQuadro,
  proximoEncaixe,
  QUADRO_MINIMO,
  QUESTAO_MINIMA,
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

  it('corrige uma linha; o desfazer volta o texto; vazio apaga', () => {
    let q = QUADRO_VAZIO
    for (const texto of ['2000 × 1,1', '2200 × 1,1']) q = comLinha(q, { texto, cor: 'destaque' })
    const corrigido = trocarLinha(q, 0, '  2000 × 1,21 ')
    expect(corrigido.linhas[0]).toEqual({ texto: '2000 × 1,21', cor: 'destaque' })
    expect(corrigido.linhas[1].texto).toBe('2200 × 1,1')
    expect(desfazer(corrigido).linhas).toEqual(q.linhas)
    expect(trocarLinha(q, 0, '2000 × 1,1')).toBe(q)
    expect(trocarLinha(q, 9, 'x')).toBe(q)
    const apagado = trocarLinha(q, 1, '   ')
    expect(apagado.linhas.map((l) => l.texto)).toEqual(['2000 × 1,1'])
    expect(desfazer(apagado).linhas).toEqual(q.linhas)
  })
})

describe('tamanho do quadro', () => {
  it('segue a fração da área, sem passar do mínimo nem cobrir a questão', () => {
    expect(alturaDoQuadro(0.5, 600)).toBe(300)
    expect(alturaDoQuadro(0.1, 600)).toBe(QUADRO_MINIMO)
    expect(alturaDoQuadro(1, 600)).toBe(600 - QUESTAO_MINIMA)
    // teclado aberto: a área encolhe e a mesma fração encolhe junto
    expect(alturaDoQuadro(0.5, 460)).toBe(230)
    // área minúscula: o quadro fica no mínimo
    expect(alturaDoQuadro(0.75, 160)).toBe(QUADRO_MINIMO)
  })

  it('ao soltar, encaixa perto de baixo/meio/alto; longe, fica onde soltou', () => {
    expect(soltarQuadro(310, 600)).toBe(0.5)
    expect(soltarQuadro(160, 600)).toBe(0.25)
    expect(soltarQuadro(430, 600)).toBe(0.75)
    expect(soltarQuadro(240, 600)).toBeCloseTo(0.4)
    expect(soltarQuadro(900, 600)).toBe(1)
    expect(soltarQuadro(100, 0)).toBe(0.5)
  })

  it('o leitor de tela anda de encaixe em encaixe', () => {
    expect(proximoEncaixe(0.5, 1)).toBe(0.75)
    expect(proximoEncaixe(0.5, -1)).toBe(0.25)
    expect(proximoEncaixe(0.4, 1)).toBe(0.5)
    expect(proximoEncaixe(0.75, 1)).toBe(0.75)
    expect(proximoEncaixe(0.25, -1)).toBe(0.25)
  })
})
