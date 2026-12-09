import { describe, expect, it } from 'vitest'
import {
  guardarEstudo,
  juntarDias,
  juntarRespostas,
  LIMITE_DA_COPIA,
  lerEstudo,
  type RespostaComId
} from '../src/copiaLocal'

const r = (
  id: string,
  quando: string,
  materia = 'Português',
  questaoId = 'q' + id
): RespostaComId => ({
  id,
  questaoId,
  materia,
  topico: id === '2' ? 'Crase' : null,
  certa: id !== '3',
  quando
})

describe('cópia do estudo no aparelho', () => {
  it('guarda e lê de volta igual', () => {
    const c = {
      respostas: [
        r('1', '2026-12-01T10:00:00.123Z'),
        r('6f1c2a3b-0d4e-4f5a-8b6c-7d8e9f0a1b2c', '2026-12-01T11:00:00.000Z'),
        r('2', '2026-12-02T10:00:00.000Z', 'Matemática'),
        r('3', '2026-12-03T10:00:00.000Z')
      ],
      dias: ['2026-12-03', '2026-12-01'],
      dispensadas: ['causa-1']
    }
    expect(lerEstudo(guardarEstudo(c))).toEqual(c)
  })

  it('20 mil respostas (5 mil questões) cabem numa entrada do Android', () => {
    const muitas = Array.from({ length: 20_000 }, (_, i) =>
      r(
        `${String(i).padStart(8, '0')}-aaaa-4bbb-8ccc-dddddddddddd`,
        new Date(Date.UTC(2026, 0, 1) + i * 60_000).toISOString(),
        ['Português', 'Matemática', 'Conhecimentos Bancários'][i % 3],
        `${String(i % 5000).padStart(8, '0')}-1111-4222-8333-444444444444`
      )
    )
    const texto = guardarEstudo({ respostas: muitas, dias: [], dispensadas: [] })
    expect(texto.length).toBeLessThan(LIMITE_DA_COPIA)
    expect(lerEstudo(texto)!.respostas).toHaveLength(20_000)
  })

  it('cópia estranha não serve', () => {
    expect(lerEstudo(null)).toBeNull()
    expect(lerEstudo('{x')).toBeNull()
    expect(lerEstudo('{"v":2}')).toBeNull()
    const c = lerEstudo(
      '{"v":2,"q":["q"],"m":["A"],"t":[],"r":[["1",0,0,-1,1,0],["2"],["3",0,9,-1,1,0],["4",7,0,-1,1,0]]}'
    )
    expect(c!.respostas.map((x) => x.id)).toEqual(['1'])
    expect(c!.dias).toEqual([])
  })

  it('junta sem repetir o id e ordena por quando', () => {
    const a = [r('1', '2026-12-01T10:00:00Z'), r('3', '2026-12-03T10:00:00Z')]
    const b = [r('2', '2026-12-02T10:00:00Z'), r('1', '2026-12-01T10:00:00Z')]
    expect(juntarRespostas(a, b).map((x) => x.id)).toEqual(['1', '2', '3'])
  })

  it('dias sem repetir, do mais novo', () => {
    expect(juntarDias(['2026-12-01', '2026-12-03'], ['2026-12-03', '2026-12-02'])).toEqual([
      '2026-12-03',
      '2026-12-02',
      '2026-12-01'
    ])
  })
})
