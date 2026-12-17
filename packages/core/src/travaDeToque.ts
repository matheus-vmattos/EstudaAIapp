/** Trava de toque: quando um botão muda de função no mesmo lugar (Conferir
 *  vira Mapa, a questão seguinte aparece embaixo do dedo, o mapa abre com
 *  "Terminar sessão"), o segundo toque de um toque duplo ou de uma mão que
 *  treme cai na função nova. Depois de cada mudança, os toques nesses
 *  botões ficam ignorados por um instante. */
export const TRAVA_DE_TOQUE_MS = 500

export interface TravaDeToque {
  /** a tela acabou de mudar */
  marcar(): void
  /** o toque vale (não caiu logo depois de uma mudança) */
  pode(): boolean
}

export function criarTravaDeToque(
  ms: number = TRAVA_DE_TOQUE_MS,
  agora: () => number = Date.now
): TravaDeToque {
  let ultima = -Infinity
  return {
    marcar: () => {
      ultima = agora()
    },
    pode: () => agora() - ultima >= ms
  }
}
