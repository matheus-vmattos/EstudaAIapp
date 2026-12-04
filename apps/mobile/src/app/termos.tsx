import { CONTATO, Documento, type SecaoDoDocumento } from '../componentes/Documento'

const SECOES: SecaoDoDocumento[] = [
  {
    titulo: 'O que é o EstudaAI',
    texto: [
      'Um app para estudar para provas: monta um plano pelo peso de cada matéria, sugere o próximo passo, traz questões no estilo da banca e lê em voz alta. Ao criar a conta ou entrar, você aceita estes termos e a Política de Privacidade.'
    ]
  },
  {
    titulo: 'Sua conta',
    texto: [
      'Use um e-mail seu e guarde a senha. A conta é pessoal: não compartilhe. Você responde pelo que for feito nela.'
    ]
  },
  {
    titulo: 'O conteúdo de estudo',
    texto: [
      'As questões e resumos são preparados com ajuda de inteligência artificial e conferidos nas fontes oficiais (leis, normas do Banco Central, editais). Mesmo assim, podem ter erros ou ficar desatualizados quando a lei muda. Achou um erro? Avise pelo e-mail abaixo: corrigimos e avisamos quem estudou aquilo.',
      'O app é um apoio ao estudo. A fonte que vale é sempre o edital e a lei. Não garantimos aprovação em nenhuma prova.',
      'O EstudaAI não tem ligação com bancas, órgãos ou instituições cujos concursos aparecem no app.'
    ]
  },
  {
    titulo: 'Uso permitido',
    texto: [
      'Use o app para estudar. Não é permitido copiar o conteúdo em massa para revender ou publicar, tentar acessar dados de outras pessoas ou atrapalhar o funcionamento do serviço.'
    ]
  },
  {
    titulo: 'Preço',
    texto: [
      'Hoje o EstudaAI é gratuito. Se um dia houver plano pago ou anúncios, avisamos antes, e o que você já tem não some sem aviso.'
    ]
  },
  {
    titulo: 'Mudanças e fim da conta',
    texto: [
      'O app está em desenvolvimento e pode mudar. Você pode deixar de usar e apagar a conta quando quiser, em Perfil › Apagar conta. Podemos suspender uma conta que viole estes termos, com aviso por e-mail.'
    ]
  },
  {
    titulo: 'Responsabilidade',
    texto: [
      'Fazemos o possível para o app funcionar bem, mas ele pode ficar fora do ar ou ter falhas. Nos limites da lei, não respondemos por resultado em prova nem por decisões tomadas só com base no app.'
    ]
  },
  {
    titulo: 'Lei e contato',
    texto: [
      `Valem as leis do Brasil, incluindo o Código de Defesa do Consumidor e a LGPD. Dúvidas, erros ou pedidos: ${CONTATO}.`
    ]
  }
]

export default function Termos(): React.JSX.Element {
  return <Documento titulo="Termos de Uso" atualizado="04/12/2026" secoes={SECOES} />
}
