/** Como a IA entrega a resposta do pedido. No celular, um bloco de código
 *  enorme na conversa é ruim de copiar: o pedido manda um ARQUIVO, que o
 *  aluno compartilha com o EstudaAI (o app lê e apaga a cópia dele). O plano
 *  B, para a IA que não cria arquivo, é o bloco numa linha só: a caixa fica
 *  baixa e o botão Copiar fica à vista. */

export const ARQUIVO_DA_RESPOSTA = 'estudaai-questoes.json'

/** o fim do pedido, antes do formato; `oQue`: o que o aluno não pode ver
 *  (ex.: "as questões nem o gabarito") */
/** a frase que todo pedido do app leva (de antes e de agora); a resposta da
 *  IA, só JSON, não tem */
const DO_PEDIDO = 'NÃO pode ver as respostas'

/** O texto é o próprio pedido (ainda na área de transferência, ou colado por
 *  engano), não a resposta: o exemplo do formato tem "pedido", "questoes" e
 *  "gabarito", e passaria por resposta. */
export const ehOPedido = (texto: string): boolean => texto.includes(DO_PEDIDO)

export const comoEntregar = (oQue: string): string =>
  `O estudante vai resolver depois e ${DO_PEDIDO}. Na conversa, não escreva ${oQue}.
Entregue o JSON como um ARQUIVO para baixar, chamado ${ARQUIVO_DA_RESPOSTA}, e na conversa escreva só uma linha avisando que o arquivo está pronto.
Se você não puder criar arquivos, responda SOMENTE com UM bloco de código json com o JSON inteiro numa linha só (sem quebras de linha), sem texto antes ou depois.
O formato:`

/** O arquivo compartilhado está no cache do app? Então é a cópia que o
 *  Android entregou ao EstudaAI e pode ser apagada; fora dele (Downloads, a
 *  pasta de outro app) não é nossa. */
export function eCopiaDoApp(caminho: string, cache: string): boolean {
  const limpo = (u: string): string => {
    let t = u
    try {
      t = decodeURI(u)
    } catch {
      // URI malformada: compara como veio
    }
    return t.replace(/^file:\/+/, '/').replace(/\/+$/, '')
  }
  const pasta = limpo(cache)
  const alvo = limpo(caminho)
  return !!pasta && pasta !== '/' && alvo.startsWith(pasta + '/') && !alvo.includes('/../')
}
