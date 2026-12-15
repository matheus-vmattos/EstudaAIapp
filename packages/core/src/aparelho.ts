/** O que o app guarda no aparelho e o que sai dele quando a pessoa sai da
 *  conta. Sai a cópia dos dados dela que a internet devolve no próximo
 *  login (anotações, questões do banco com as privadas dela, o objetivo, as
 *  respostas e revisões, os exercícios do professor, as turmas) e a fila do que ainda
 *  não foi enviado (sair com a fila cheia pede confirmação antes). Fica o que é
 *  do aparelho (tema, velocidade da voz, o que estava aberto), o conteúdo
 *  público (banco e cartões prontos) e o que só existe aqui (pedidos à IA
 *  ainda sem resposta, quais questões vieram da IA dela). */
export const DA_CONTA = [
  'notas:',
  'compartilhado:',
  'objetivo:',
  'estudo:',
  'revisoes:',
  'fila:',
  'exercicios:',
  'lacuna:',
  'turmas:'
] as const
/** só existem no aparelho: saem apenas quando a conta é apagada, e só os
 *  dos objetivos dela (outra conta no mesmo aparelho guarda os seus) */
export const SO_DAQUI = ['pedidos:', 'minhas:'] as const

/** `notas:abertos:` é só o que estava aberto na árvore: fica */
export function chavesDaConta(
  chaves: readonly string[],
  { objetivosApagados = [] }: { objetivosApagados?: readonly string[] } = {}
): string[] {
  const soDaqui = new Set(objetivosApagados.flatMap((o) => SO_DAQUI.map((p) => p + o)))
  return chaves.filter(
    (c) =>
      soDaqui.has(c) || (DA_CONTA.some((p) => c.startsWith(p)) && !c.startsWith('notas:abertos:'))
  )
}
