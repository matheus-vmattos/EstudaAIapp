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
      'Use um e-mail seu e guarde a senha. A conta é pessoal: não compartilhe. Você responde pelo que for feito nela.',
      'Criança (até 12 anos incompletos) não abre conta. Para ela fazer a tarefa da escola no app, um dos pais ou o responsável usa a própria conta, autoriza em Exercícios do professor e acompanha o uso.'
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
    titulo: 'Questões geradas pela sua IA',
    texto: [
      'Você pode gerar questões com a sua própria IA (Claude, ChatGPT ou outra), pela sua conta nela. O EstudaAI monta o pedido e confere o formato do que volta, mas não confere o conteúdo: questão gerada por IA pode ter erro. Por isso ela aparece marcada e pode ser denunciada.',
      'Ao guardar as questões no app, você permite que o EstudaAI as use no banco de questões, sem o seu nome, para quem estuda o mesmo edital. Elas entram em teste e só ficam públicas depois de respondidas por 20 pessoas sem denúncia; denunciada, ou errada pela turma numa outra letra, ela sai do banco. Dá para desligar em Perfil › Questões da sua IA: desligado, as novas ficam só com você.',
      'Não cole no app conteúdo que você não pode compartilhar.',
      'Exercícios do professor: quando a folha não traz a resposta, quem responde é a sua IA, e ela pode errar. A resposta dela fica marcada até um adulto conferir. Esses exercícios ficam só com você.'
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
  return <Documento titulo="Termos de Uso" atualizado="09/12/2026" secoes={SECOES} />
}
