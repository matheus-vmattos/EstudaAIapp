import AsyncStorage from '@react-native-async-storage/async-storage'
import { mostrarAvisoDeVersao, silenciarAte } from '@estudaai/core/avisoDeVersao'
import Constants from 'expo-constants'
import { File, Paths } from 'expo-file-system'
import { getContentUriAsync } from 'expo-file-system/legacy'
import { startActivityAsync } from 'expo-intent-launcher'
import { useCallback, useEffect, useState } from 'react'
import { Platform } from 'react-native'

const RELEASE = 'https://github.com/matheus-vmattos/EstudaAIapp/releases/download/android-teste'

/** número deste APK; 0 no desenvolvimento e na web (não se atualiza) */
const BUILD_ATUAL = Number(Constants.expoConfig?.extra?.build ?? 0)

/** até quando a faixa fica quieta depois do "Depois" */
const CHAVE_DO_SILENCIO = 'atualizacao:silencio-ate'

export type EstadoDaAtualizacao = 'nada' | 'disponivel' | 'baixando' | 'erro'

/** Confere ao abrir se saiu APK novo; `atualizar` baixa e abre o
 *  instalador; `depois` tira a faixa por uns dias */
export function useAtualizacao(): {
  estado: EstadoDaAtualizacao
  atualizar: () => void
  depois: () => void
} {
  const [estado, setEstado] = useState<EstadoDaAtualizacao>('nada')

  useEffect(() => {
    if (Platform.OS !== 'android' || BUILD_ATUAL <= 0) return
    let vivo = true
    void (async () => {
      try {
        const silencioAte = await AsyncStorage.getItem(CHAVE_DO_SILENCIO).catch(() => null)
        // em silêncio nem pergunta ao servidor
        if (
          !mostrarAvisoDeVersao({
            atual: BUILD_ATUAL,
            publicada: BUILD_ATUAL + 1,
            silencioAte,
            agora: new Date()
          })
        )
          return
        const r = await fetch(`${RELEASE}/versao.json`, { cache: 'no-store' })
        const v = (r.ok ? await r.json() : null) as { build?: unknown } | null
        if (
          vivo &&
          mostrarAvisoDeVersao({
            atual: BUILD_ATUAL,
            publicada: v?.build,
            silencioAte,
            agora: new Date()
          })
        )
          setEstado('disponivel')
      } catch {
        // sem internet ou release sendo trocado: tenta na próxima abertura
      }
    })()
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

  const depois = useCallback(() => {
    setEstado('nada')
    void AsyncStorage.setItem(CHAVE_DO_SILENCIO, silenciarAte(new Date())).catch(() => {})
  }, [])

  return { estado, atualizar, depois }
}
