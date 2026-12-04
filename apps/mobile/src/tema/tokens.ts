/** Cores dos dois temas aprovados no canvas (03/12/2026).
 *  Escuro: espaço/vastidão, ciano como ação. Claro: metálico, dourado como ação.
 *  Toda tela pega cor daqui; nada de hex solto em componente. */
export type NomeDoTema = 'escuro' | 'claro'

export interface Tokens {
  nome: NomeDoTema
  /** cor de base do fundo (atrás do gradiente) */
  fundo: string
  /** gradiente do fundo, de cima para baixo */
  fundoGradiente: readonly [string, string, ...string[]]
  painel: string
  barra: string
  folha: string
  borda: string
  bordaForte: string
  texto: string
  medio: string
  fraco: string
  trilho: string
  /** botão principal: gradiente e texto sobre ele */
  acao: readonly [string, string, ...string[]]
  acaoTexto: string
  destaque: string
  destaqueFundo: string
  verde: string
  verdeFundo: string
  vermelho: string
  vermelhoFundo: string
  ambar: string
  ambarFundo: string
  ambarBorda: string
  /** brilho em números grandes (só no escuro) */
  brilho: string | null
  estrelas: boolean
  barraDeStatus: 'light' | 'dark'
}

export const TEMAS: Record<NomeDoTema, Tokens> = {
  escuro: {
    nome: 'escuro',
    fundo: '#03050A',
    fundoGradiente: ['#0B0A1E', '#03050A', '#03080C'],
    painel: 'rgba(12,18,30,0.66)',
    barra: 'rgba(5,8,14,0.85)',
    folha: 'rgba(10,15,26,0.96)',
    borda: 'rgba(140,210,255,0.16)',
    bordaForte: 'rgba(63,224,245,0.7)',
    texto: '#E8F0F6',
    medio: '#B0BFCC',
    fraco: '#8496A8',
    trilho: 'rgba(140,210,255,0.16)',
    acao: ['#6BEDFB', '#27C3DA'],
    acaoTexto: '#02161A',
    destaque: '#3FE0F5',
    destaqueFundo: 'rgba(63,224,245,0.12)',
    verde: '#39F59A',
    verdeFundo: 'rgba(57,245,154,0.10)',
    vermelho: '#FF6B7A',
    vermelhoFundo: 'rgba(255,107,122,0.10)',
    ambar: '#FFB547',
    ambarFundo: 'rgba(255,181,71,0.07)',
    ambarBorda: 'rgba(255,181,71,0.35)',
    brilho: 'rgba(63,224,245,0.35)',
    estrelas: true,
    barraDeStatus: 'light'
  },
  claro: {
    nome: 'claro',
    fundo: '#E6E7E5',
    fundoGradiente: ['#F7F7F4', '#E6E7E5', '#D8D9DA'],
    painel: 'rgba(255,255,255,0.62)',
    barra: 'rgba(246,246,243,0.88)',
    folha: 'rgba(248,248,246,0.97)',
    borda: 'rgba(30,34,40,0.14)',
    bordaForte: 'rgba(169,126,37,0.85)',
    texto: '#14161A',
    medio: '#3E434A',
    fraco: '#585E67',
    trilho: 'rgba(30,34,40,0.12)',
    acao: ['#E9CD86', '#C89D3E', '#A97E25'],
    acaoTexto: '#1B1404',
    destaque: '#77540F',
    destaqueFundo: 'rgba(200,157,62,0.16)',
    verde: '#17703F',
    verdeFundo: 'rgba(23,112,63,0.10)',
    vermelho: '#B3261E',
    vermelhoFundo: 'rgba(179,38,30,0.08)',
    ambar: '#8A5300',
    ambarFundo: 'rgba(200,130,0,0.08)',
    ambarBorda: 'rgba(160,100,0,0.35)',
    brilho: null,
    estrelas: false,
    barraDeStatus: 'dark'
  }
}

export const FONTES = {
  texto: 'Barlow_400Regular',
  textoMedio: 'Barlow_500Medium',
  titulo: 'BarlowCondensed_600SemiBold',
  numero: 'JetBrainsMono_400Regular'
} as const

export const RAIO = { pequeno: 10, medio: 16, grande: 20, cartao: 26 } as const
