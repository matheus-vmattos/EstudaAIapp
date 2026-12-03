import { Stack } from 'expo-router'
import { RascunhoProvider } from '../../dados/Rascunho'
import { useTema } from '../../tema/TemaProvider'

/** cadastro em 3 etapas + o plano pronto; só grava no banco no COMEÇAR */
export default function CadastroLayout(): React.JSX.Element {
  const { t } = useTema()
  return (
    <RascunhoProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.fundo } }} />
    </RascunhoProvider>
  )
}
