/** O que o app guarda no aparelho e o que sai dele quando a pessoa sai da
 *  conta. Sai a cópia dos dados dela que a internet devolve no próximo
 *  login (anotações, questões do banco com as privadas dela). Fica o que é
 *  do aparelho (tema, velocidade da voz, o que estava aberto), o conteúdo
 *  público (banco e cartões prontos) e o que só existe aqui (pedidos à IA
 *  ainda sem resposta, quais questões vieram da IA dela). */
export const DA_CONTA = ['notas:', 'compartilhado:'] as const
/** só existem no aparelho: saem apenas quando a conta é apagada */
export const SO_DAQUI = ['pedidos:', 'minhas:'] as const

/** `notas:abertos:` é só o que estava aberto na árvore: fica */
export function chavesDaConta(
  chaves: readonly string[],
  { contaApagada = false }: { contaApagada?: boolean } = {}
): string[] {
  const prefixos: readonly string[] = contaApagada ? [...DA_CONTA, ...SO_DAQUI] : DA_CONTA
  return chaves.filter(
    (c) => prefixos.some((p) => c.startsWith(p)) && !c.startsWith('notas:abertos:')
  )
}
