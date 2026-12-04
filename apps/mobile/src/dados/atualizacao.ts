import Constants from 'expo-constants'
import { File, Paths } from 'expo-file-system'
import { getContentUriAsync } from 'expo-file-system/legacy'
import { startActivityAsync } from 'expo-intent-launcher'
import { useCallback, useEffect, useState } from 'react'
import { Platform } from 'react-native'

const RELEASE = 'https://github.com/matheus-vmattos/EstudaAIapp/releases/download/android-teste'

/** número deste APK; 0 no desenvolvimento e na web (não se atualiza) */
const BUILD_ATUAL = Number(Constants.expoConfig?.extra?.build ?? 0)

export type EstadoDaAtualizacao = 'nada' | 'disponivel' | 'baixando' | 'erro'

/** Confere ao abrir se saiu APK novo; `atualizar` baixa e abre o instalador */
export function useAtualizacao(): { estado: EstadoDaAtualizacao; atualizar: () => void } {
  const [estado, setEstado] = useState<EstadoDaAtualizacao>('nada')

  useEffect(() => {
    if (Platform.OS !== 'android' || BUILD_ATUAL <= 0) return
    let vivo = true
    fetch(`${RELEASE}/versao.json`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((v: { build?: unknown } | null) => {
        if (vivo && typeof v?.build === 'number' && v.build > BUILD_ATUAL) setEstado('disponivel')
      })
      .catch(() => {}) // sem internet ou release sendo trocado: tenta na próxima abertura
    return () => {
      vivo = false
    }
  }, [])

  const atualizar = useCallback(() => {
    setEstado('baixando')
    void (async () => {
      try {
        const apk = await File.downloadFileAsync(
          `${RELEASE}/EstudaAI.apk`,
          new File(Paths.cache, 'EstudaAI.apk'),
          { idempotent: true }
        )
        await startActivityAsync('android.intent.action.VIEW', {
          data: await getContentUriAsync(apk.uri),
          type: 'application/vnd.android.package-archive',
          flags: 1 // FLAG_GRANT_READ_URI_PERMISSION: o instalador lê o arquivo
        })
        setEstado('disponivel')
      } catch {
        setEstado('erro')
      }
    })()
  }, [])

  return { estado, atualizar }
}
