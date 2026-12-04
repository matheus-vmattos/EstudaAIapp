import { Painel } from './Painel'
import { Tela } from './Tela'
import { Rotulo, Texto, Titulo } from './Texto'

/** aba que ainda vai ganhar a tela do canvas */
export function EmConstrucao({
  titulo,
  plano
}: {
  titulo: string
  plano: string
}): React.JSX.Element {
  return (
    <Tela>
      <Titulo>{titulo}</Titulo>
      <Painel>
        <Rotulo>Em construção</Rotulo>
        <Texto tom="medio">{plano}</Texto>
      </Painel>
    </Tela>
  )
}
