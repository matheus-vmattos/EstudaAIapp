/** O que não aparece no Início (cartões, anotações, turmas) espera o app
 *  abrir: um instante depois da abertura e, então, um momento parado. Depois
 *  dos primeiros segundos não espera mais nada. */

const inicio = Date.now()
const ESPERA_MS = 1500
const JA_ABRIU_MS = 4000

function quandoParado(): Promise<void> {
  // requestIdleCallback existe no navegador e no React Native
  const ric = (
    globalThis as {
      requestIdleCallback?: (f: () => void, o: { timeout: number }) => number
    }
  ).requestIdleCallback
  return new Promise((pronto) => {
    if (ric) ric(() => pronto(), { timeout: 2000 })
    else setTimeout(pronto, 0)
  })
}

export function depoisDaAbertura(): Promise<void> {
  const passou = Date.now() - inicio
  if (passou >= JA_ABRIU_MS) return Promise.resolve()
  return new Promise<void>((pronto) => setTimeout(pronto, Math.max(0, ESPERA_MS - passou))).then(
    quandoParado
  )
}
