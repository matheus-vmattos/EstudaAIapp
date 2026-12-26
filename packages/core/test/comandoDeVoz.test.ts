import { describe, expect, it } from 'vitest'
import { comandoNoParcial, entenderComando, normalizarFala, pareceEco } from '../src/comandoDeVoz'

const LETRAS = ['A', 'B', 'C', 'D', 'E']
const ctx = { letras: LETRAS }

describe('voltar', () => {
  it('"voltar", "volta", "questão anterior" voltam; "volta a ler" continua', () => {
    for (const f of ['voltar', 'volta', 'volte', 'questão anterior'])
      expect(entenderComando([f], ctx)).toEqual({ tipo: 'voltar' })
    expect(entenderComando(['volta a ler'], ctx)).toEqual({ tipo: 'continuar' })
    expect(entenderComando(['volte a ler'], ctx)).toEqual({ tipo: 'continuar' })
  })
  it('no parcial, "volta" espera (pode virar "volta a ler"); "voltar" age', () => {
    for (const f of ['volta', 'volte', 'volta a', 'volte a'])
      expect(comandoNoParcial([f], ctx)?.esperar).toBe(true)
    expect(comandoNoParcial(['voltar'], ctx)).toEqual({
      comando: { tipo: 'voltar' },
      esperar: false
    })
  })
})

describe('certo ou errado', () => {
  const ce = { letras: ['C', 'E'] }
  it('"certo" e "errado" (e jeitos de dizer) marcam C e E', () => {
    for (const f of ['certo', 'Certa', 'é certo', 'está errado', 'falso', 'verdadeiro'])
      expect(entenderComando([f], ce)).toEqual({
        tipo: 'letra',
        letra: /err|fals/.test(f.toLowerCase()) ? 'E' : 'C'
      })
    // "cê" e "é" continuam valendo
    expect(entenderComando(['é'], ce)).toEqual({ tipo: 'letra', letra: 'E' })
  })
  it('na múltipla escolha, "certo" não é a letra C', () => {
    expect(entenderComando(['certo'], ctx)).toBeNull()
  })
  it('logo depois da voz perguntar "Certo ou errado?", o eco não marca', () => {
    expect(entenderComando(['certo'], { ...ce, letrasLidas: ['C', 'E'] })).toBeNull()
  })
  it('por cima da leitura: a palavra que a voz não está dizendo vale', () => {
    expect(
      entenderComando(['o copom define a meta errado'], {
        ...ce,
        lendoAgora: 'O Copom define a meta da taxa Selic.'
      })
    ).toEqual({ tipo: 'letra', letra: 'E' })
  })
  it('respondeu colado na pergunta: "certo ou errado certo" é a pessoa', () => {
    const logo = { ...ce, letrasLidas: ['C', 'E'] }
    expect(entenderComando(['certo ou errado certo'], logo)).toEqual({ tipo: 'letra', letra: 'C' })
    expect(entenderComando(['certo ou errado errado'], logo)).toEqual({ tipo: 'letra', letra: 'E' })
    // só a pergunta: eco, mesmo com "certo" como outra transcrição
    expect(entenderComando(['certo ou errado'], logo)).toBeNull()
    expect(entenderComando(['certo ou errado', 'certo'], logo)).toBeNull()
  })
  it('no parcial, age na hora (não espera como a letra solta)', () => {
    expect(comandoNoParcial(['certo'], ce)).toEqual({
      comando: { tipo: 'letra', letra: 'C' },
      esperar: false
    })
  })
})

describe('entenderComando', () => {
  it('repetir em várias formas', () => {
    for (const f of ['repetir', 'Repete', 'repita por favor', 'de novo', 'outra vez'])
      expect(entenderComando([f], ctx)).toEqual({ tipo: 'repetir' })
  })

  it('a letra: sozinha, "letra X" e "alternativa X"', () => {
    expect(entenderComando(['D'], ctx)).toEqual({ tipo: 'letra', letra: 'D' })
    expect(entenderComando(['dê'], ctx)).toEqual({ tipo: 'letra', letra: 'D' })
    expect(entenderComando(['letra c'], ctx)).toEqual({ tipo: 'letra', letra: 'C' })
    expect(entenderComando(['Alternativa B.'], ctx)).toEqual({ tipo: 'letra', letra: 'B' })
    expect(entenderComando(['é'], ctx)).toEqual({ tipo: 'letra', letra: 'E' })
  })

  it('letra que a questão não tem não vale', () => {
    expect(entenderComando(['letra e'], { letras: ['A', 'B', 'C', 'D'] })).toBeNull()
  })

  it('os outros comandos', () => {
    expect(entenderComando(['desfazer'], ctx)).toEqual({ tipo: 'desfazer' })
    expect(entenderComando(['conferir'], ctx)).toEqual({ tipo: 'conferir' })
    expect(entenderComando(['próxima'], ctx)).toEqual({ tipo: 'proxima' })
    expect(entenderComando(['pausa'], ctx)).toEqual({ tipo: 'pausar' })
    expect(entenderComando(['continua'], ctx)).toEqual({ tipo: 'continuar' })
    expect(entenderComando(['terminar'], ctx)).toEqual({ tipo: 'terminar' })
    expect(entenderComando(['pode encerrar'], ctx)).toEqual({ tipo: 'terminar' })
    expect(entenderComando(['concluir'], ctx)).toEqual({ tipo: 'terminar' })
  })

  it('conversa e frase longa não viram nada', () => {
    expect(entenderComando(['vou descer no próximo ponto ali'], ctx)).toBeNull()
    expect(entenderComando(['oi tudo bem'], ctx)).toBeNull()
    expect(entenderComando([''], ctx)).toBeNull()
    expect(entenderComando([], ctx)).toBeNull()
  })

  it('eco: o que a voz do app está lendo é ignorado', () => {
    const lendo = 'O texto a seguir repete a ideia. Alternativa B. 150 mil'
    expect(entenderComando(['repete a ideia'], { ...ctx, lendoAgora: lendo })).toBeNull()
    expect(
      entenderComando(['alternativa b'], { ...ctx, lendoAgora: lendo, letrasLidas: ['B'] })
    ).toBeNull()
    // a letra lida há pouco, dita sozinha, é a voz do app
    expect(entenderComando(['b'], { ...ctx, letrasLidas: ['B'] })).toBeNull()
    // a voz está na B e a pessoa diz D: vale
    expect(entenderComando(['d'], { ...ctx, letrasLidas: ['B'], lendoAgora: lendo })).toEqual({
      tipo: 'letra',
      letra: 'D'
    })
    // a voz diz só "Bê.": "letra B" é a pessoa, mesmo com a B sendo lida
    expect(entenderComando(['letra b'], { ...ctx, letrasLidas: ['B'], lendoAgora: lendo })).toEqual(
      { tipo: 'letra', letra: 'B' }
    )
    expect(entenderComando(['letra b'], ctx)).toEqual({ tipo: 'letra', letra: 'B' })
    // "opção B" a voz não diz: vale mesmo com a B sendo lida
    expect(entenderComando(['opção b'], { ...ctx, letrasLidas: ['B'], lendoAgora: lendo })).toEqual(
      { tipo: 'letra', letra: 'B' }
    )
  })

  it('na dúvida entre duas letras, pergunta', () => {
    expect(entenderComando(['bê', 'dê'], ctx)).toEqual({
      tipo: 'duvida',
      letras: ['B', 'D'],
      ouvido: 'be'
    })
    // dita com "opção"/"letra" também: o celular ficou em dúvida, pergunta
    expect(entenderComando(['opção b', 'opção d'], ctx)).toEqual({
      tipo: 'duvida',
      letras: ['B', 'D'],
      ouvido: 'opcao b'
    })
    expect(entenderComando(['letra b'], ctx)).toEqual({ tipo: 'letra', letra: 'B' })
  })
})

describe('falas que o app ignorava', () => {
  const letra = (l: string): object => ({ tipo: 'letra', letra: l })
  it('a melhor transcrição não é nada: vale a outra que é um comando claro', () => {
    expect(entenderComando(['lebre', 'letra b'], ctx)).toEqual(letra('B'))
    expect(entenderComando(['vê', 'bê'], ctx)).toEqual(letra('B'))
    expect(entenderComando(['repelir', 'repetir'], ctx)).toEqual({ tipo: 'repetir' })
    expect(entenderComando(['lebre', 'letra b', 'letra d'], ctx)).toMatchObject({
      tipo: 'duvida',
      letras: ['B', 'D']
    })
  })
  it('mas não inventa: letra solta, encerrar, conversa e eco ficam de fora', () => {
    expect(entenderComando(['tá', 'a'], ctx)).toBeNull()
    expect(entenderComando(['oi', 'bê'], ctx)).toBeNull()
    expect(entenderComando(['oi tudo bem', 'letra b'], ctx)).toBeNull()
    expect(entenderComando(['determinar', 'terminar'], ctx)).toBeNull()
    expect(entenderComando(['vou descer no próximo ponto', 'letra b'], ctx)).toBeNull()
    expect(
      entenderComando(['a taxa selic', 'letra c'], { ...ctx, lendoAgora: 'A taxa Selic é' })
    ).toBeNull()
    expect(
      entenderComando(['bê', 'letra b'], { ...ctx, letrasLidas: ['B'], lendoAgora: 'Bê. 10' })
    ).toBeNull()
  })
  it('com cortesia em volta, frase longa vale', () => {
    for (const f of [
      'eu acho que é a letra b',
      'a resposta é a letra b',
      'marca a letra b por favor'
    ])
      expect(entenderComando([f], ctx)).toEqual(letra('B'))
    expect(entenderComando(['pode repetir a questão por favor'], ctx)).toEqual({ tipo: 'repetir' })
    expect(entenderComando(['vamos para a próxima questão agora'], ctx)).toEqual({
      tipo: 'proxima'
    })
    expect(entenderComando(['eu quero terminar essa questão agora'], ctx)).toBeNull()
    // as transcrições discordam da letra: pergunta, como na frase curta
    expect(
      entenderComando(['eu acho que é a letra b', 'eu acho que é a letra d'], ctx)
    ).toMatchObject({ tipo: 'duvida', letras: ['B', 'D'] })
  })
  it('falar da letra sem escolher não marca', () => {
    for (const f of [
      'não é a letra b',
      'eu acho que não é a letra b',
      'tira a letra b',
      'letra de música',
      'letra a ou letra b'
    ])
      expect(entenderComando([f], ctx)).toBeNull()
  })
  it('jeitos que o celular escreve a letra depois de "letra"', () => {
    expect(entenderComando(['letra há'], ctx)).toEqual(letra('A'))
    expect(entenderComando(['letra ver'], ctx)).toEqual(letra('B'))
    expect(entenderComando(['letra bem'], ctx)).toEqual(letra('B'))
    expect(entenderComando(['letra ser'], ctx)).toEqual(letra('C'))
    // "letra p" soa como B e como D: pergunta; com outra transcrição, ela resolve
    expect(entenderComando(['letra p'], ctx)).toMatchObject({ tipo: 'duvida', letras: ['B', 'D'] })
    expect(entenderComando(['letra p', 'letra b'], ctx)).toEqual(letra('B'))
  })
  it('"pular" e "pare"', () => {
    expect(entenderComando(['pula'], ctx)).toEqual({ tipo: 'proxima' })
    expect(entenderComando(['pare'], ctx)).toEqual({ tipo: 'pausar' })
    expect(entenderComando(['para'], ctx)).toEqual({ tipo: 'pausar' })
  })
  it('mais transcrições não viram mais perguntas: a dúvida olha as 3 primeiras', () => {
    expect(entenderComando(['letra b', 'letra bê', 'a letra b', 'letra d'], ctx)).toEqual(
      letra('B')
    )
  })
  it('o eco de "Resposta certa: letra Bê." não marca B na questão seguinte', () => {
    const c = { letras: LETRAS, lendoAgora: 'Errou. Resposta certa: letra Bê. assegurar a meta' }
    expect(entenderComando(['resposta certa letra b'], c)).toBeNull()
    expect(entenderComando(['errou resposta certa letra b assegurar a meta'], c)).toBeNull()
    expect(entenderComando(['letra b'], c)).toEqual(letra('B'))
  })
  it('no parcial: "a letra b" age já; o que veio de outra transcrição espera', () => {
    expect(comandoNoParcial(['a letra b'], ctx)).toEqual({ comando: letra('B'), esperar: false })
    expect(comandoNoParcial(['lebre', 'letra b'], ctx)).toEqual({
      comando: letra('B'),
      esperar: true
    })
    expect(comandoNoParcial(['letra ver'], ctx)?.esperar).toBe(true)
  })
  it('pareceEco: a maior parte das palavras é da voz do app', () => {
    const lendo = 'O Copom define a meta da taxa Selic.'
    expect(pareceEco('o copom define a meta', lendo)).toBe(true)
    expect(pareceEco('acho que vi errado', lendo)).toBe(false)
  })
})

describe('normalizarFala', () => {
  it('sem acento, pontuação e caixa', () => {
    expect(normalizarFala('  Próxima, por favor! ')).toBe('proxima por favor')
  })

  describe('falando por cima da voz do app', () => {
    const lendo = 'A taxa Selic é definida pelo Copom a cada reunião. Letra B. O Banco Central'
    const c = { letras: LETRAS, lendoAgora: lendo, letrasLidas: ['B'] }

    it('acha o comando no meio do eco', () => {
      expect(entenderComando(['a taxa selic é definida pelo copom repetir'], c)).toEqual({
        tipo: 'repetir'
      })
      expect(entenderComando(['definida pelo copom a cada reunião pausa'], c)).toEqual({
        tipo: 'pausar'
      })
    })

    it('letra só com "letra X" ou "opção X", e não a que a voz leu', () => {
      expect(entenderComando(['selic é definida pelo copom letra d'], c)).toEqual({
        tipo: 'letra',
        letra: 'D'
      })
      expect(entenderComando(['selic é definida pelo copom letra b'], c)).toBeNull()
      expect(entenderComando(['selic é definida pelo copom opção b'], c)).toEqual({
        tipo: 'letra',
        letra: 'B'
      })
      // letra solta na mistura pode ser o artigo
      expect(entenderComando(['a taxa selic é definida pelo copom d'], c)).toBeNull()
    })

    it('comando de duas palavras com palavra que a voz lê', () => {
      const j = { letras: LETRAS, lendoAgora: 'A taxa de juros é definida pelo Copom.' }
      expect(entenderComando(['a taxa de juros é definida pelo copom de novo'], j)).toEqual({
        tipo: 'repetir'
      })
      expect(entenderComando(['a taxa de juros é definida pelo copom volta a ler'], j)).toEqual({
        tipo: 'continuar'
      })
    })

    it('duas letras possíveis na mistura: pergunta', () => {
      const j = { letras: LETRAS, lendoAgora: 'A taxa de juros é definida pelo Copom.' }
      expect(
        entenderComando(
          [
            'a taxa de juros é definida pelo copom letra c',
            'a taxa de juros é definida pelo copom letra d'
          ],
          j
        )
      ).toEqual({
        tipo: 'duvida',
        letras: ['C', 'D'],
        ouvido: 'a taxa de juros e definida pelo copom letra c'
      })
    })

    it('eco puro, ou com muita sobra, não vira nada', () => {
      expect(entenderComando(['a taxa selic é definida pelo copom a cada reunião'], c)).toBeNull()
      expect(entenderComando(['a taxa selic é definida vou descer no próximo ponto'], c)).toBeNull()
    })

    it('sem a voz lendo, frase longa continua sendo conversa', () => {
      expect(entenderComando(['acho que vou repetir o prato hoje'], ctx)).toBeNull()
    })
  })
})

describe('explicar', () => {
  it('pede a explicação completa', () => {
    for (const f of ['explicar', 'explica', 'Explique'])
      expect(entenderComando([f], ctx)).toEqual({ tipo: 'explicar' })
  })
})

describe('comandoNoParcial (agir antes do fim da frase)', () => {
  it('comando inteiro age já', () => {
    expect(comandoNoParcial(['repetir'], ctx)).toEqual({
      comando: { tipo: 'repetir' },
      esperar: false
    })
    expect(comandoNoParcial(['próxima'], ctx)).toEqual({
      comando: { tipo: 'proxima' },
      esperar: false
    })
    expect(comandoNoParcial(['letra D'], ctx)).toEqual({
      comando: { tipo: 'letra', letra: 'D' },
      esperar: false
    })
  })
  it('letra solta espera: pode ser o começo de outra coisa', () => {
    expect(comandoNoParcial(['de'], ctx)).toEqual({
      comando: { tipo: 'letra', letra: 'D' },
      esperar: true
    })
    expect(comandoNoParcial(['B'], ctx)?.esperar).toBe(true)
  })
  it('"de novo" no parcial seguinte é repetir, não D', () => {
    expect(comandoNoParcial(['de novo'], ctx)?.comando).toEqual({ tipo: 'repetir' })
  })
  it('alternativas que discordam viram dúvida, não marcam', () => {
    expect(comandoNoParcial(['letra b', 'letra d'], ctx)?.comando).toEqual({
      tipo: 'duvida',
      letras: ['B', 'D'],
      ouvido: 'letra b'
    })
  })
  it('frase longa espera a frase final', () => {
    expect(comandoNoParcial(['volta a ler'], ctx)).toBeNull()
    expect(comandoNoParcial(['a taxa selic é'], ctx)).toBeNull()
  })
  it('o eco da letra que a voz acabou de ler não age', () => {
    expect(comandoNoParcial(['bê'], { letras: LETRAS, letrasLidas: ['B'] })).toBeNull()
  })
})
