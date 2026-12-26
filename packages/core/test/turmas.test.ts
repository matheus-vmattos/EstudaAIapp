import { describe, expect, it } from 'vitest'
import type { Questao } from '../src/tipos'
import {
  prefixoDoGrupo,
  apelidoSugerido,
  cartoesDosGrupos,
  cartoesDoTexto,
  codigoDoTexto,
  codigoNaTela,
  desempenhoDosAlunos,
  doProfessor,
  quantasQuestoes,
  quantosCartoes,
  lerAtividadeDaIa,
  linkDoConvite,
  pedidoDeAtividade,
  prazoEm,
  questaoEscrita,
  resumoDaAtividade,
  situacaoDoAluno,
  textoDaMaisErrada,
  validadeDoConvite,
  type RespostaDeAluno
} from '../src/turmas'

const q = (gabarito: string, comentarios?: Record<string, string>): Questao => ({
  enunciado: '?',
  alternativas: ['A', 'B', 'C', 'D', 'E'].map((letra) => ({ letra, texto: letra })),
  gabarito,
  resolucao: '',
  ...(comentarios ? { comentarios } : {})
})

const r = (
  user_id: string,
  n: number,
  letra: string | null,
  certa: boolean,
  atividade_id = 'a1'
): RespostaDeAluno => ({
  atividade_id,
  user_id,
  n,
  letra,
  certa
})

describe('convite', () => {
  it('lê o código do jeito que a pessoa colar', () => {
    expect(codigoDoTexto('k7q2-mb3x')).toBe('K7Q2MB3X')
    expect(codigoDoTexto(' K7Q2 MB3X ')).toBe('K7Q2MB3X')
    expect(codigoDoTexto(linkDoConvite('K7Q2MB3X'))).toBe('K7Q2MB3X')
    expect(codigoDoTexto('Entre na turma: https://x/turmas/entrar?codigo=K7Q2MB3X')).toBe(
      'K7Q2MB3X'
    )
    // letras que confundem (0, 1, I, L, O) não existem no código
    expect(codigoDoTexto('K7Q2MB30')).toBeNull()
    expect(codigoDoTexto('curto')).toBeNull()
    expect(codigoNaTela('K7Q2MB3X')).toBe('K7Q2-MB3X')
  })

  it('diz quando vence', () => {
    const agora = new Date('2026-12-15T12:00:00Z')
    expect(validadeDoConvite(null, agora)).toBe('não vence')
    expect(validadeDoConvite('2026-12-15T11:00:00Z', agora)).toBe('venceu')
    expect(validadeDoConvite('2026-12-15T20:00:00Z', agora)).toBe('vence hoje')
    expect(validadeDoConvite('2026-12-16T13:00:00Z', agora)).toBe('vence amanhã')
    expect(validadeDoConvite('2026-12-22T12:00:00Z', agora)).toBe('vence em 7 dias')
  })

  it('sugere um apelido curto', () => {
    expect(apelidoSugerido('Fernanda Souza Lima')).toBe('Fernanda L.')
    expect(apelidoSugerido('Alice')).toBe('Alice')
    expect(apelidoSugerido('  ')).toBe('')
  })
})

describe('desempenho', () => {
  const atividade = {
    id: 'a1',
    nome: 'Frações',
    criada_em: '2026-12-10',
    questoes: [q('B', { C: 'multiplicou em cruz, como na divisão' }), q('A')]
  }
  const respostas = [
    r('f', 0, 'B', true),
    r('f', 1, 'A', true),
    r('a', 0, 'C', false),
    r('a', 1, null, false),
    r('b', 0, 'C', false),
    r('b', 1, 'A', true)
  ]

  it('resume a atividade: quem fez, média e a mais errada com o engano', () => {
    const s = resumoDaAtividade(atividade, respostas, 4)
    expect(s).toMatchObject({ fizeram: 3, alunos: 4, media: 50 })
    expect(s.maisErrada).toEqual({
      n: 0,
      erros: 2,
      letra: 'C',
      quantos: 2,
      engano: 'multiplicou em cruz, como na divisão'
    })
    expect(textoDaMaisErrada(s.maisErrada!)).toBe(
      'Mais errada: questão 1 (2 alunos erraram). 2 marcaram C: multiplicou em cruz, como na divisão'
    )
  })

  it('sem entregas, sem média nem mais errada', () => {
    expect(resumoDaAtividade(atividade, [], 3)).toEqual({
      fizeram: 0,
      alunos: 3,
      media: null,
      maisErrada: null
    })
  })

  it('só em branco: diz a questão sem letra', () => {
    const s = resumoDaAtividade(atividade, [r('a', 1, null, false)], 1)
    expect(textoDaMaisErrada(s.maisErrada!)).toBe('Mais errada: questão 2 (1 aluno errou).')
  })

  it('ordena os alunos pelo acerto e diz o que cada um errou', () => {
    const membros = ['f', 'a', 'b', 'p'].map((user_id) => ({
      user_id,
      apelido: { f: 'Fernanda', a: 'Alice', b: 'Bruno', p: 'Pedro' }[user_id]!,
      situacao: 'dentro' as const,
      entrou_em: ''
    }))
    const d = desempenhoDosAlunos(
      [...membros, { ...membros[0], user_id: 'x', situacao: 'pedido' }],
      [atividade],
      respostas
    )
    expect(d.map((x) => [x.apelido, x.pct])).toEqual([
      ['Fernanda', 100],
      ['Bruno', 50],
      ['Alice', 0],
      ['Pedro', null]
    ])
    expect(situacaoDoAluno(d[0])).toBe('acertou tudo em Frações')
    expect(situacaoDoAluno(d[2])).toBe('errou 1 e 2 em Frações')
    expect(situacaoDoAluno(d[3])).toBe('ainda não fez nenhuma')
  })
})

describe('nova atividade', () => {
  it('o pedido leva o tema, a quantidade e o público', () => {
    const p = pedidoDeAtividade({
      tema: 'Multiplicação de frações',
      quantidade: 10,
      publico: 'alunos do 8º ano'
    })
    expect(p).toContain(
      'Crie 10 questões inéditas sobre "Multiplicação de frações" para alunos do 8º ano'
    )
    expect(p).toContain('"gabarito"')
  })

  it('lê a resposta da IA e recusa certo/errado', () => {
    const alts = { A: '1', B: '2', C: '3', D: '4', E: '5' }
    const ok = lerAtividadeDaIa(
      '```json\n' +
        JSON.stringify({
          tema: 'x',
          questoes: [{ enunciado: 'e', alternativas: alts, gabarito: 'c', resolucao: 'r' }]
        }) +
        '\n```'
    )
    expect(ok.ok && ok.questoes[0].gabarito).toBe('C')
    const ce = lerAtividadeDaIa(
      JSON.stringify({
        questoes: [
          {
            enunciado: 'e',
            alternativas: { C: 'Certo', E: 'Errado' },
            gabarito: 'C',
            resolucao: 'r'
          }
        ]
      })
    )
    expect(ce.ok).toBe(false)
  })

  it('confere a questão escrita na mão', () => {
    const base = {
      enunciado: '2 × 3?',
      alternativas: ['5', '6', '7', '8', '9'],
      gabarito: 'B',
      comentario: ''
    }
    expect(questaoEscrita(base)).toMatchObject({
      ok: true,
      questao: { gabarito: 'B', resolucao: '' }
    })
    expect(questaoEscrita({ ...base, alternativas: ['5', '6', '', '8', '9'] })).toEqual({
      ok: false,
      erro: 'Escreva a alternativa C.'
    })
    expect(questaoEscrita({ ...base, gabarito: null }).ok).toBe(false)
    expect(questaoEscrita({ ...base, enunciado: ' ' }).ok).toBe(false)
  })
})

describe('cartões da turma', () => {
  it('viram cartões da revisão com id estável', () => {
    const cs = cartoesDosGrupos(
      [
        {
          id: 'g1',
          nome: 'Frações',
          cartoes: [
            { frente: ' 2/3 × 4/5? ', verso: '8/15' },
            { frente: '', verso: 'x' }
          ]
        }
      ],
      () => 'Matemática · 8º B'
    )
    expect(cs).toEqual([
      {
        id: 'turma-g1#0',
        materia: 'Frações',
        lugar: ['Matemática · 8º B'],
        tipo: 'basico',
        frente: '2/3 × 4/5?',
        verso: '8/15'
      }
    ])
  })

  it('o começo do id separa grupos de mesmo nome', () => {
    const cs = cartoesDosGrupos(
      [
        { id: 'g1', nome: 'Frações', cartoes: [{ frente: 'a', verso: 'b' }] },
        { id: 'g12', nome: 'Frações', cartoes: [{ frente: 'c', verso: 'd' }] }
      ],
      () => 'Turma'
    )
    expect(cs.filter((c) => c.id.startsWith(prefixoDoGrupo('g1'))).map((c) => c.frente)).toEqual([
      'a'
    ])
  })

  it('colados um por linha', () => {
    expect(
      cartoesDoTexto('2/3 × 4/5 = 8/15\nCapital do ES | Vitória\nsem separador\n\na\tb')
    ).toEqual({
      cartoes: [
        { frente: '2/3 × 4/5', verso: '8/15' },
        { frente: 'Capital do ES', verso: 'Vitória' },
        { frente: 'a', verso: 'b' }
      ],
      fora: 1
    })
  })
})

describe('textos da turma', () => {
  it('nome do professor sem "do o professor"', () => {
    expect(doProfessor('o professor')).toBe('do professor')
    expect(doProfessor(null)).toBe('do professor')
    expect(doProfessor('  ')).toBe('do professor')
    expect(doProfessor('Ana Lima')).toBe('de Ana Lima')
  })
  it('singular e plural', () => {
    expect(quantosCartoes(1)).toBe('1 cartão')
    expect(quantosCartoes(3)).toBe('3 cartões')
    expect(quantasQuestoes(1)).toBe('1 questão')
    expect(quantasQuestoes(0)).toBe('0 questões')
  })
})

describe('prazoEm', () => {
  it('sem prazo é null; 3 e 7 dias contam no dia do aparelho, virando mês e ano', () => {
    expect(prazoEm('sem')).toBeNull()
    expect(prazoEm('3', new Date(2026, 1, 26, 23, 59))).toBe('2026-03-01')
    expect(prazoEm('7', new Date(2026, 11, 26, 0, 1))).toBe('2027-01-02')
  })
})
