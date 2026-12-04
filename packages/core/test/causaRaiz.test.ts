import { describe, expect, it } from 'vitest'
import { MAPA_DE_BASES, noDoTopico, sugerirCausaRaiz } from '../src/causaRaiz'

describe('mapa de bases', () => {
  it('toda base aponta para um nó que existe e não há ciclo', () => {
    const ids = new Set(MAPA_DE_BASES.map((n) => n.id))
    for (const n of MAPA_DE_BASES)
      for (const b of n.base) expect(ids, `${n.id} → ${b}`).toContain(b)
    const visitar = (id: string, caminho: string[]): void => {
      expect(caminho, `ciclo em ${[...caminho, id].join(' → ')}`).not.toContain(id)
      for (const b of MAPA_DE_BASES.find((n) => n.id === id)!.base) visitar(b, [...caminho, id])
    }
    for (const n of MAPA_DE_BASES) visitar(n.id, [])
  })

  it('casa os tópicos escritos nas questões', () => {
    const casos: [string, string][] = [
      ['Juros compostos', 'juros-compostos'],
      ['Desconto simples: comercial x racional', 'desconto-simples'],
      ['Sistemas de amortização: Price', 'amortizacao'],
      ['Taxas: proporcional, equivalente, nominal e real', 'taxas'],
      ['Regra de três inversa', 'regra-de-tres'],
      ['Direta ou inversa?', 'regra-de-tres'],
      ['Porcentagem, acréscimos e descontos', 'porcentagem'],
      ['Equação de primeiro grau', 'equacao-1-grau']
    ]
    for (const [t, id] of casos) expect(noDoTopico(t)?.id, t).toBe(id)
    expect(noDoTopico('Crase')).toBeUndefined()
  })
})

describe('sugerirCausaRaiz', () => {
  it('errou juros compostos e nunca mediu potenciação: sugere potenciação', () => {
    const s = sugerirCausaRaiz({
      'Juros compostos': { certas: 1, total: 5 },
      'Porcentagem, acréscimos e descontos': { certas: 9, total: 10 }
    })
    expect(s?.topico.id).toBe('juros-compostos')
    expect(s?.causa.id).toBe('potenciacao')
    expect(s?.naCausa).toBeNull()
    expect(s?.frase).toBe(
      'Você errou 4 de 5 em Juros compostos. A causa pode estar antes: Potenciação (ainda não foi medida).'
    )
  })

  it('base fraca medida vem antes da não medida, e desce mais um nível', () => {
    const s = sugerirCausaRaiz({
      'Juros simples': { certas: 1, total: 6 },
      Porcentagem: { certas: 1, total: 4 },
      Frações: { certas: 0, total: 3 },
      'Regra de três': { certas: 4, total: 4 }
    })
    // juros simples → porcentagem (fraca) → frações (fraca, mais fundo)
    expect(s?.causa.id).toBe('fracoes')
    expect(s?.naCausa).toEqual({ certas: 0, total: 3 })
  })

  it('pouco erro não sugere nada; bases firmes também não', () => {
    expect(sugerirCausaRaiz({ 'Juros compostos': { certas: 1, total: 3 } })).toBeNull()
    expect(
      sugerirCausaRaiz({
        'Juros compostos': { certas: 1, total: 6 },
        Porcentagem: { certas: 5, total: 5 },
        Potenciação: { certas: 5, total: 5 }
      })
    ).toBeNull()
  })

  it('não repete o que a pessoa dispensou', () => {
    const s = sugerirCausaRaiz(
      { 'Juros compostos': { certas: 1, total: 5 } },
      { dispensadas: ['potenciacao'] }
    )
    expect(s?.causa.id).toBe('porcentagem')
  })
})
