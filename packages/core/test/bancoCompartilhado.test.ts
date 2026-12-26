import { describe, expect, it } from 'vitest'
import { juntarBanco, type QuestaoDoBanco } from '../src/banco'
import {
  areasDaMateria,
  chaveDeTexto,
  daLinha,
  filtroDasMaterias,
  formatoDaBanca,
  paraGuardar,
  type LinhaDoBanco
} from '../src/bancoCompartilhado'
import { lerRespostaDaIa } from '../src/questoes'

describe('chaveDeTexto (igual a public.chave_de_texto)', () => {
  // os mesmos casos de supabase/testes/banco_de_questoes.sql
  it.each([
    ['Matemática  Financeira', 'matematica financeira'],
    ['LÍNGUA PORTUGUESA', 'lingua portuguesa'],
    [' Ética, Compliance e ESG ', 'etica compliance e esg'],
    ['Noções de Probabilidade/Estatística', 'nocoes de probabilidade estatistica'],
    [null, '']
  ])('%s → %s', (de, para) => {
    expect(chaveDeTexto(de)).toBe(para)
  })

  it('junta grafias diferentes da mesma matéria', () => {
    expect(chaveDeTexto('Conhecimentos Bancários')).toBe(chaveDeTexto('CONHECIMENTOS BANCARIOS'))
  })
})

describe('áreas das matérias', () => {
  it('liga os nomes dos editais às áreas gerais', () => {
    expect(areasDaMateria('Matemática e Raciocínio Lógico')).toEqual(['matematica', 'logica'])
    expect(areasDaMateria('Matemática e suas Tecnologias')).toEqual(['matematica'])
    expect(areasDaMateria('Raciocínio Lógico-Quantitativo')).toEqual(['logica'])
    expect(areasDaMateria('Probabilidade e Estatística')).toEqual(['estatistica'])
    expect(areasDaMateria('Português')).toEqual([])
  })

  it('Matemática Financeira não recebe questão de Matemática básica', () => {
    expect(areasDaMateria('Matemática Financeira')).toEqual(['matematica-financeira'])
  })

  it('o filtro pega pelo nome ou pela área', () => {
    expect(filtroDasMaterias(['Português', 'Matemática e Raciocínio Lógico', 'Português'])).toBe(
      'materia_chave.in.("portugues","matematica e raciocinio logico"),areas.ov.{matematica,logica}'
    )
    expect(filtroDasMaterias(['Português'])).toBe('materia_chave.in.("portugues")')
  })
})

describe('formatoDaBanca', () => {
  it('Cebraspe e Cespe: certo/errado; o resto: A–E', () => {
    expect(formatoDaBanca('Cebraspe')).toBe('certo_errado')
    expect(formatoDaBanca('CESPE/UnB')).toBe('certo_errado')
    expect(formatoDaBanca('FCC')).toBe('multipla')
    expect(formatoDaBanca('')).toBe('multipla')
    expect(formatoDaBanca(null)).toBe('multipla')
  })
})

const RESPOSTA_DA_IA = `Aqui estão:
\`\`\`json
{"questoes":[{
  "enunciado":"Se a variância de um conjunto é 9, o desvio padrão é",
  "alternativas":{"A":"3","B":"4,5","C":"9","D":"18","E":"81"},
  "gabarito":"A",
  "resolucao":"O desvio padrão é a raiz da variância: √9 = 3.",
  "comentarios":{"A":"Certa: √9 = 3.","C":"É a própria variância.","X":"letra que não existe"},
  "enganos":{"A":"não é engano: é o gabarito","C":"parou na variância","E":"elevou ao quadrado"},
  "conceito":"Desvio padrão = √variância.",
  "topico":"Desvio padrão",
  "habilidade":"aplicar regra"
}]}
\`\`\``

describe('paraGuardar', () => {
  const lida = lerRespostaDaIa(RESPOSTA_DA_IA)
  if (!lida.ok) throw new Error(lida.erro)
  const q = {
    ...lida.questoes[0],
    enganos: { A: 'x', C: 'parou na variância', E: 'elevou ao quadrado' }
  }

  it('monta o item do lote com o contexto do aluno', () => {
    const item = paraGuardar(q, {
      tipo: 'vestibular',
      materia: 'Matemática',
      banca: ' Fuvest ',
      nivel: 'medio'
    })
    expect(item).toMatchObject({
      tipo: 'vestibular',
      formato: 'multipla',
      materia: 'Matemática',
      assunto: 'Desvio padrão',
      banca: 'Fuvest',
      catalogo_id: null,
      nivel: 'medio',
      gabarito: 'A',
      alternativas: { A: '3', B: '4,5', C: '9', D: '18', E: '81' },
      habilidade: 'aplicar regra'
    })
  })

  it('tira letras estranhas dos comentários e o "engano" do gabarito', () => {
    const item = paraGuardar(q, { tipo: 'enem', materia: 'Matemática' })
    expect(Object.keys(item?.comentarios ?? {})).toEqual(['A', 'C'])
    expect(item?.enganos).toEqual({ C: 'parou na variância', E: 'elevou ao quadrado' })
  })

  it('certo/errado vira certo_errado', () => {
    const item = paraGuardar(
      {
        enunciado: 'Julgue o item.',
        alternativas: [
          { letra: 'C', texto: 'Certo' },
          { letra: 'E', texto: 'Errado' }
        ],
        gabarito: 'E',
        resolucao: 'Está errado porque sim.'
      },
      { tipo: 'concurso', materia: 'Direito' }
    )
    expect(item?.formato).toBe('certo_errado')
    expect(item?.comentarios).toBeNull()
  })

  it('recusa letras fora do formato', () => {
    expect(
      paraGuardar(
        {
          enunciado: 'x',
          alternativas: [
            { letra: 'A', texto: '1' },
            { letra: 'B', texto: '2' }
          ],
          gabarito: 'A',
          resolucao: 'x'
        },
        { tipo: 'enem', materia: 'X' }
      )
    ).toBeNull()
  })
})

const LINHA: LinhaDoBanco = {
  id: '6f1c2b8e-0000-4000-8000-000000000001',
  tipo: 'concurso',
  formato: 'multipla',
  materia: 'MATEMÁTICA FINANCEIRA',
  materia_chave: 'matematica financeira',
  areas: ['matematica-financeira'],
  assunto: 'Juros compostos',
  banca: 'FCC',
  catalogo_id: 'banestes-tb-2026',
  nivel: 'medio',
  enunciado: 'Um capital de R$ 1.000,00 a 10% a.m. por 2 meses rende de juros compostos',
  alternativas: { A: 'R$ 200,00', B: 'R$ 210,00', C: 'R$ 220,00', D: 'R$ 231,00', E: 'R$ 242,00' },
  gabarito: 'B',
  resolucao: '1.000 × 1,1² = 1.210; juros de R$ 210,00.',
  comentarios: null,
  enganos: { A: 'usou juros simples' },
  conceito: null,
  habilidade: null,
  origem: 'ia_do_aluno',
  situacao: 'em_teste',
  respostas_n: 12,
  acertos_n: 9
}

describe('daLinha', () => {
  it('usa o nome da matéria do edital do aluno', () => {
    const q = daLinha(LINHA, ['Língua Portuguesa', 'Matemática Financeira'])
    expect(q.materia).toBe('Matemática Financeira')
    expect(q.topico).toBe('Juros compostos')
    expect(q.alternativas.map((a) => a.letra).join('')).toBe('ABCDE')
    expect(q).toMatchObject({ situacao: 'em_teste', respondidaPor: 12, acertosDeTodos: 9 })
    expect(q.enganos).toEqual({ A: 'usou juros simples' })
    expect(q.comentarios).toBeUndefined()
  })

  it('questão de base vai para a matéria da mesma área', () => {
    const base = {
      ...LINHA,
      tipo: null,
      materia: 'Matemática',
      materia_chave: 'matematica',
      areas: ['matematica']
    }
    expect(
      daLinha(base, ['Português', 'Matemática e Raciocínio Lógico', 'Matemática Financeira'])
        .materia
    ).toBe('Matemática e Raciocínio Lógico')
    expect(daLinha(base, ['Matemática e suas Tecnologias']).materia).toBe(
      'Matemática e suas Tecnologias'
    )
  })

  it('certo/errado mostra só C e E', () => {
    const q = daLinha(
      {
        ...LINHA,
        formato: 'certo_errado',
        alternativas: { C: 'Certo', E: 'Errado' },
        gabarito: 'C'
      },
      []
    )
    expect(q.alternativas).toEqual([
      { letra: 'C', texto: 'Certo' },
      { letra: 'E', texto: 'Errado' }
    ])
    expect(q.materia).toBe('MATEMÁTICA FINANCEIRA')
  })

  it('junto do conteúdo curado, a curada vence a repetida', () => {
    const curada: QuestaoDoBanco = {
      ...daLinha(LINHA, []),
      id: 'banestes-matfin#3',
      origem: undefined
    }
    const banco = juntarBanco([[curada], [daLinha(LINHA, [])]])
    expect(banco.map((q) => q.id)).toEqual(['banestes-matfin#3'])
  })
})
