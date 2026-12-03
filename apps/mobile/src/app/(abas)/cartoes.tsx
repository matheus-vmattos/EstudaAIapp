import { agendaNova, formatarIntervalo, previsoes } from '@estudaai/core/flashcards'
import { EmConstrucao } from '../../componentes/EmConstrucao'

export default function Cartoes(): React.JSX.Element {
  // a revisão espaçada vem do pacote comum (a mesma do app de PC)
  const p = previsoes(agendaNova())
  const prazos = [p[1], p[2], p[3], p[4]].map(formatarIntervalo).join(' · ')
  return (
    <EmConstrucao
      titulo="Cartões"
      plano={`Revisão espaçada com áudio na frente e no verso. Um cartão novo volta em: ${prazos} (errei · difícil · bom · fácil).`}
    />
  )
}
