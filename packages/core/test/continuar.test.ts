import { describe, expect, it } from 'vitest'
import type { QuestaoDoBanco } from '../src/banco'
import { guardarSessao, lerSessao, type SessaoParaContinuar } from '../src/continuar'
import { comOrdem, embaralharAlternativas, letraOriginal } from '../src/embaralhar'

const q = (n: number): QuestaoDoBanco => ({
  id: `q${n}`,
  materia: 'M',
  enunciado: `E${n}`,
  alternativas: ['banco', 'corretora', 'seguradora', 'financeira', 'cooperativa'].map(
    (texto, k) => ({
      letra: 'ABCDE'[k],
      texto
    })
  ),
  gabarito: 'B',
  resolucao: 'porque sim'
})
const banco = [1, 2, 3, 4].map(q)
const sessao = (o: Partial<SessaoParaContinuar> = {}): SessaoParaContinuar => ({
  id: 's1',
  titulo: 'Treinar M',
  questoes: [comOrdem(banco[0], 'CADBE'), banco[1], banco[2]],
  i: 0,
  marcadas: ['D', null, null],
  conferidas: [true, false, false],
  ms: 61_000,
  tempos: [0, 0, 0],
  ...o
})

describe('continuar de onde parou', () => {
  it('volta na próxima em branco, com as alternativas na mesma ordem', () => {
    const s = lerSessao(guardarSessao(sessao()), banco)!
    expect(s.i).toBe(1)
    expect(s.questoes[0].alternativas.map((a) => a.texto)).toEqual([
      'seguradora',
      'banco',
      'financeira',
      'corretora',
      'cooperativa'
    ])
    // a certa (corretora) está na D da tela, e foi a marcada
    expect(s.questoes[0].gabarito).toBe('D')
    expect(s.marcadas).toEqual(['D', null, null])
    expect(letraOriginal(s.questoes[0], 'D')).toBe('B')
    expect(s.ms).toBe(61_000)
  })
  it('nada feito, tudo feito ou uma questão só: não guarda', () => {
    expect(guardarSessao(sessao({ conferidas: [false, false, false] }))).toBeNull()
    expect(
      guardarSessao(sessao({ marcadas: ['A', 'A', 'A'], conferidas: [true, true, true] }))
    ).toBeNull()
    expect(guardarSessao(sessao({ questoes: [banco[0]], conferidas: [true] }))).toBeNull()
  })
  it('vale por 2 dias', () => {
    const t = guardarSessao(sessao(), 0)
    expect(lerSessao(t, banco, 47 * 3_600_000)).not.toBeNull()
    expect(lerSessao(t, banco, 49 * 3_600_000)).toBeNull()
  })
  it('a questão que saiu do banco sai da sessão; a posição acompanha', () => {
    const s = sessao({ i: 2, marcadas: ['A', 'B', null], conferidas: [true, true, false] })
    const v = lerSessao(guardarSessao(s), banco.slice(1))!
    expect(v.questoes.map((x) => x.id)).toEqual(['q2', 'q3'])
    expect(v.i).toBe(1)
    expect(v.marcadas).toEqual(['B', null])
  })
  it('simulado: guarda as marcadas, o tempo e a questão da tela', () => {
    const s = sessao({
      prova: { minutos: 60 },
      i: 1,
      marcadas: ['A', 'E', 'C'],
      conferidas: [false, false, false],
      tempos: [5000, 7000, 1000]
    })
    const v = lerSessao(guardarSessao(s), banco)!
    expect(v).toMatchObject({ i: 1, prova: { minutos: 60 }, tempos: [5000, 7000, 1000] })
    expect(v.marcadas).toEqual(['A', 'E', 'C'])
  })
  it('texto estragado: null', () => {
    for (const t of [null, '', '{', '{"v":1}', '{"v":2,"id":"a","q":[]}'])
      expect(lerSessao(t, banco)).toBeNull()
  })
  it('a ordem aleatória é a mesma que comOrdem refaz', () => {
    const e = embaralharAlternativas(banco[0], () => 0.1)
    expect(e.letrasOriginais).toBeTruthy()
    const v = lerSessao(
      guardarSessao(
        sessao({ questoes: [e, banco[1]], marcadas: ['A', null], conferidas: [true, false] })
      ),
      banco
    )!
    expect(v.questoes[0]).toEqual(e)
  })
  it('ordem que não serve: a questão como é', () => {
    for (const o of ['', 'AB', 'AABCD', 'XYZWK', 'ABCDE'])
      expect(comOrdem(banco[0], o)).toBe(banco[0])
  })
})
