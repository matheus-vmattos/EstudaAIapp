/** A faixa "Nova versão do app": cada mudança publica um APK novo, então
 *  o aviso voltaria várias vezes por dia. "Depois" silencia por uns dias,
 *  mesmo que saiam outras versões nesse meio-tempo. */
export const DIAS_EM_SILENCIO = 3

/** até quando fica quieto, a partir de agora (ISO) */
export function silenciarAte(agora: Date, dias = DIAS_EM_SILENCIO): string {
  return new Date(agora.getTime() + dias * 86_400_000).toISOString()
}

/** mostra a faixa? só com versão mais nova e fora do silêncio */
export function mostrarAvisoDeVersao(a: {
  atual: number
  publicada: unknown
  silencioAte: string | null
  agora: Date
}): boolean {
  if (a.atual <= 0 || typeof a.publicada !== 'number' || a.publicada <= a.atual) return false
  const ate = a.silencioAte ? Date.parse(a.silencioAte) : NaN
  return !(ate > a.agora.getTime())
}
