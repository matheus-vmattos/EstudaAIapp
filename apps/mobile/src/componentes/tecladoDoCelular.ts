import { useEffect, useRef, useState } from 'react'
import { Keyboard, Platform, type View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

/** O teclado do celular aberto, e quanto ele cobre da tela. Mede de
 *  verdade: com a janela de ponta a ponta o Android não encolhe a tela
 *  sozinho, e aí o quadro e o Conferir sobem por conta própria. */
export function useTecladoDoCelular(): {
  raiz: React.RefObject<React.ComponentRef<typeof View> | null>
  aberto: boolean
  cobre: number
} {
  const raiz = useRef<React.ComponentRef<typeof View>>(null)
  const insets = useSafeAreaInsets()
  const [estado, setEstado] = useState({ aberto: false, cobre: 0 })
  useEffect(() => {
    if (Platform.OS === 'web') return
    const mostra = Keyboard.addListener('keyboardDidShow', (e) => {
      const topoDoTeclado = e.endCoordinates.screenY
      const vista = raiz.current
      if (!vista) return setEstado({ aberto: true, cobre: 0 })
      vista.measureInWindow((_x, y, _l, a) => {
        const cobre = Math.max(0, Math.round(y + a - topoDoTeclado - insets.bottom))
        setEstado({ aberto: true, cobre })
      })
    })
    const some = Keyboard.addListener('keyboardDidHide', () =>
      setEstado({ aberto: false, cobre: 0 })
    )
    return () => {
      mostra.remove()
      some.remove()
    }
  }, [insets.bottom])
  return { raiz, ...estado }
}
