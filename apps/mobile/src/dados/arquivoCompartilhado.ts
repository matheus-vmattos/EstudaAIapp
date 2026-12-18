import { File, Paths } from 'expo-file-system'
import type { ShareIntentFile } from 'expo-share-intent'
import { eCopiaDoApp } from '@estudaai/core/entrega'

/** O arquivo que a IA criou e o aluno compartilhou com o EstudaAI. O Android
 *  entrega uma cópia na pasta de cache do app: ela é lida e apagada na hora,
 *  para não acumular a cada pedido. O original (no app da IA ou em
 *  Downloads) não é do EstudaAI, e o Android não deixa apagar. */

/** resposta de 10 a 30 questões tem dezenas de KB; mais que isso não é dela */
const MAX_BYTES = 2_000_000

const ehTexto = (f: ShareIntentFile): boolean =>
  /\.(json|txt)$/i.test(f.fileName ?? '') ||
  /^(application\/(json|octet-stream)|text\/)/i.test(f.mimeType ?? '')

export type LidoDoArquivo = { texto: string; apagado: boolean } | { erro: string }

export async function lerEApagar(
  arquivos: ShareIntentFile[] | null,
  /** guarda o que foi lido antes de a cópia sumir (o app pode reabrir no meio) */
  antesDeApagar?: (texto: string) => Promise<void>
): Promise<LidoDoArquivo | null> {
  const f = (arquivos ?? []).find(ehTexto)
  if (!f?.path) return null
  const arquivo = new File(f.path.startsWith('file://') ? f.path : `file://${f.path}`)
  let texto: string | null = null
  try {
    if (arquivo.exists && arquivo.size <= MAX_BYTES) texto = await arquivo.text()
  } catch {
    // ilegível: cai no aviso abaixo
  }
  if (texto !== null && antesDeApagar) await antesDeApagar(texto).catch(() => undefined)
  let apagado = false
  if (eCopiaDoApp(arquivo.uri, Paths.cache.uri)) {
    try {
      if (arquivo.exists) arquivo.delete()
      apagado = true
    } catch {
      // o cache o Android limpa sozinho quando precisa
    }
  }
  if (texto === null)
    return {
      erro: 'Não deu para abrir o arquivo. Na sua IA, toque em Copiar na resposta e cole aqui.'
    }
  return { texto, apagado }
}
