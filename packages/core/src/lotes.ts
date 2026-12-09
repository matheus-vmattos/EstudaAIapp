/** O servidor (PostgREST do Supabase, `max_rows`) devolve no máximo 1.000
 *  linhas por pedido, sem dar erro: pedir `.limit(20000)` traz 1.000 e o resto
 *  some calado. Aqui a leitura vem em lotes, com `.range(de, ate)`, até acabar.
 *
 *  `pedir(de, ate)` monta o pedido daquele trecho (índices inclusivos), SEMPRE
 *  com uma ordem que não empata (ex.: a data e depois o id); sem isso o mesmo
 *  registro pode vir em dois lotes, ou em nenhum. `lote` não pode passar do
 *  `max_rows` do servidor: um lote que volta menor que o pedido é o último. */

export interface Resposta<T> {
  data: T[] | null
  error: { message: string } | null
}

export const LOTE_DO_SERVIDOR = 1000

export async function lerEmLotes<T>(
  pedir: (de: number, ate: number) => PromiseLike<Resposta<T>>,
  { lote = LOTE_DO_SERVIDOR, maximo = 200_000 }: { lote?: number; maximo?: number } = {}
): Promise<Resposta<T>> {
  const tudo: T[] = []
  for (let de = 0; de < maximo; de += lote) {
    const { data, error } = await pedir(de, Math.min(de + lote, maximo) - 1)
    if (error) return { data: null, error }
    const linhas = data ?? []
    tudo.push(...linhas)
    if (linhas.length < lote) break
  }
  return { data: tudo, error: null }
}
