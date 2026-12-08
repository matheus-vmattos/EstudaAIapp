import { describe, expect, it } from 'vitest'
import {
  agruparLinks,
  filtrarLinks,
  linkCerto,
  linkDoCompartilhado,
  siteDoLink,
  tipoDoLink,
  type LinkGuardado,
  type MateriaDoLink
} from '../src/links'

describe('link certo', () => {
  it.each([
    ['youtube.com/watch?v=1', 'https://youtube.com/watch?v=1'],
    [
      '  https://WWW.Planalto.gov.br/ccivil_03/leis/l4595.htm ',
      'https://www.planalto.gov.br/ccivil_03/leis/l4595.htm'
    ],
    ['http://site.com.br', 'http://site.com.br/'],
    ['https://youtu.be/abc#t=30', 'https://youtu.be/abc#t=30']
  ])('%s → %s', (bruto, certo) => {
    expect(linkCerto(bruto)).toBe(certo)
  })
  it.each([
    '',
    'pronomes',
    'javascript:alert(1)',
    'file:///C:/x.pdf',
    'ftp://a.com/x',
    'site .com',
    'https://.com'
  ])('recusa %j', (bruto) => {
    expect(linkCerto(bruto)).toBeNull()
  })
})

describe('tipo e site', () => {
  it.each([
    ['https://www.youtube.com/watch?v=1', 'video'],
    ['https://m.youtube.com/watch?v=1', 'video'],
    ['https://youtu.be/abc', 'video'],
    ['https://www.bcb.gov.br/content/x/Resolucao.PDF', 'pdf'],
    ['https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm', 'lei'],
    ['https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?n=4966', 'lei'],
    ['https://conteudo.cvm.gov.br/legislacao/resolucoes/resol175.html', 'lei'],
    ['https://notyoutube.com/x', 'site'],
    ['https://planalto.gov.br.golpe.com/x', 'site']
  ] as const)('%s → %s', (url, tipo) => {
    expect(tipoDoLink(url)).toBe(tipo)
  })
  it('site sem www', () => {
    expect(siteDoLink('https://www.planalto.gov.br/x')).toBe('planalto.gov.br')
  })
})

describe('lista', () => {
  const materias: MateriaDoLink[] = [
    { id: 'pt', nome: 'Português', peso: 0.11 },
    { id: 'cb', nome: 'Conhecimentos Bancários', peso: 0.25 },
    { id: 'mt', nome: 'Matemática', peso: 0.11 }
  ]
  const l = (
    id: string,
    materiaId: string | null,
    titulo: string,
    url: string,
    criadoEm: string
  ): LinkGuardado => ({
    id,
    materiaId,
    titulo,
    url,
    tipo: tipoDoLink(url),
    criadoEm
  })
  const links = [
    l('1', 'pt', 'Crase', 'https://youtube.com/a', '2026-12-01'),
    l('2', 'cb', 'Lei 4.595', 'https://www.planalto.gov.br/l4595.htm', '2026-12-01'),
    l('3', null, 'Edital', 'https://banestes.com.br/edital.pdf', '2026-12-02'),
    l('4', 'cb', 'Pix', 'https://youtube.com/pix', '2026-12-03'),
    l('5', 'apagada', 'Órfão', 'https://x.com/', '2026-12-04')
  ]
  it('agrupa pelo peso, mais novo primeiro, sem matéria no fim', () => {
    const g = agruparLinks(links, materias)
    expect(g.map((x) => x.materia?.id ?? null)).toEqual(['cb', 'pt', null])
    expect(g[0].links.map((x) => x.id)).toEqual(['4', '2'])
    expect(g[2].links.map((x) => x.id)).toEqual(['5', '3'])
  })
  it('filtra por tipo e busca sem acento', () => {
    expect(filtrarLinks(links, materias, '', 'video').map((x) => x.id)).toEqual(['1', '4'])
    expect(filtrarLinks(links, materias, 'bancarios', null).map((x) => x.id)).toEqual(['2', '4'])
    expect(filtrarLinks(links, materias, 'planalto', null).map((x) => x.id)).toEqual(['2'])
    expect(filtrarLinks(links, materias, 'sem materia', null).map((x) => x.id)).toEqual(['3', '5'])
    expect(filtrarLinks(links, materias, 'orfao', 'pdf')).toEqual([])
  })
})

describe('link compartilhado', () => {
  it.each([
    [null, 'https://youtu.be/abc?si=x', null, 'https://youtu.be/abc?si=x', ''],
    [
      'https://youtu.be/abc',
      'https://youtu.be/abc',
      'Juros compostos em 10 min',
      'https://youtu.be/abc',
      'Juros compostos em 10 min'
    ],
    [
      null,
      'Assista a "Pix: tudo" no YouTube https://youtu.be/p',
      null,
      'https://youtu.be/p',
      'Pix: tudo'
    ],
    [null, 'Watch "Crase" on YouTube https://youtu.be/c', null, 'https://youtu.be/c', 'Crase'],
    [
      null,
      'Lei do SFN - https://www.planalto.gov.br/l4595.htm',
      null,
      'https://www.planalto.gov.br/l4595.htm',
      'Lei do SFN'
    ]
  ])('%s | %s | %s', (webUrl, texto, titulo, url, nome) => {
    expect(linkDoCompartilhado(webUrl, texto, titulo)).toEqual({ url, nome })
  })
  it('sem link, nada', () => {
    expect(linkDoCompartilhado(null, 'só um texto', null)).toBeNull()
  })
})
