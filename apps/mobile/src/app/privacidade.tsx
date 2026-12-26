import { CONTATO, Documento, type SecaoDoDocumento } from '../componentes/Documento'

// Conferido no texto compilado da LGPD (Lei nº 13.709/2018) no planalto.gov.br:
// art. 5º, VI e VII (controlador, operador); art. 7º, I, V e IX (bases legais);
// art. 14, caput e §§ 1º, 2º, 3º, 4º, 5º e 6º (crianças); art. 18 (direitos); nome da ANPD dado pela Lei nº 15.352/2026.
const SECOES: SecaoDoDocumento[] = [
  {
    titulo: 'Quem cuida dos seus dados',
    texto: [
      `O EstudaAI é mantido por Matheus Mattos, que é o controlador dos seus dados pessoais (quem decide como eles são tratados) e também o encarregado: fale direto pelo e-mail ${CONTATO}.`
    ]
  },
  {
    titulo: 'O que coletamos',
    texto: [
      '• Conta: seu e-mail e, se entrar com o Google, o nome e a foto que o Google envia. A senha é guardada cifrada pelo serviço de login; ninguém a vê.',
      '• Estudo: o objetivo que você escolheu (prova, data, nota mínima, ritmo e lembrete), suas respostas às questões (qual alternativa, se acertou e quanto tempo levou), os dias em que estudou e as sugestões que você dispensou.',
      '• Questões da sua IA: as que você cola no app ficam na sua conta, com as denúncias que você fizer e a sua escolha de compartilhar ou não.',
      '• Exercícios do professor: as listas que você coloca no app (pergunta, resposta, unidade e dica) e as respostas digitadas a cada uma (se acertou e quanto tempo levou). Ficam só na sua conta: nunca entram no banco de questões. A foto da folha não passa pelo app.',
      '• Anotações e áudios: o que você escreve na aba Anotações e as explicações que você grava. O microfone só liga quando você toca em Gravar; o áudio fica só na sua conta, ninguém mais ouve, e sai quando você o apaga ou apaga a conta.',
      '• Responder falando (opcional, desligado até você ligar): com a voz ligada na questão, o microfone fica aberto para entender comandos curtos (“repetir”, a letra, “conferir”). O reconhecimento é feito pelo serviço de voz do seu aparelho (no Android, em geral o do Google; no iPhone, o da Apple; no site, o do navegador), que pode processar o áudio nos servidores dele. O EstudaAI não grava nem guarda o áudio nem o texto ouvido: só usa o comando na hora. A exceção é opcional: em “Ensinar a minha voz”, o texto que o celular entendeu quando você disse cada letra fica guardado só neste aparelho, até você apagar.',
      '• No aparelho: a sessão de login, uma cópia das questões e os pedidos à sua IA que ainda esperam resposta, para abrir rápido e funcionar com internet fraca.',
      'A leitura em voz alta usa a voz do próprio aparelho: o texto não sai dele. Não coletamos localização, contatos nem documentos.'
    ]
  },
  {
    titulo: 'Para que usamos',
    texto: [
      '• Para o app funcionar: entrar na sua conta, montar o plano, escolher o próximo passo, estimar a nota e contar a sequência. Base legal: execução do contrato com você (LGPD, art. 7º, V).',
      '• Para manter o serviço seguro e corrigir erros. Base legal: legítimo interesse (art. 7º, IX), sem usar mais dados que o necessário.',
      'Não vendemos seus dados e não os usamos para propaganda. Hoje o app não mostra anúncios; se um dia mostrar, esta política muda antes, e anúncio personalizado só com o seu consentimento (art. 7º, I).'
    ]
  },
  {
    titulo: 'Com quem compartilhamos',
    texto: [
      'Só com quem opera o serviço por nós (operadores, na LGPD), cada um para a sua parte:',
      '• Supabase: banco de dados e login, com os dados guardados em São Paulo (Brasil).',
      '• Google: só se você escolher entrar com o Google.',
      '• GitHub: hospeda o site e as questões. Ao abrir o site ou baixar as questões, ele recebe dados técnicos de acesso, como o endereço IP.',
      'O Google e o GitHub podem tratar esses dados fora do Brasil, com as garantias dos contratos deles.',
      'O pedido que você cola na sua IA vai para a empresa dela (Anthropic, OpenAI ou outra), pela sua conta e pelas regras dela; o EstudaAI não envia nada a ela.',
      'Questões da sua IA: com o compartilhar ligado (Perfil › Questões da sua IA), as que passam na conferência entram no banco do app para quem estuda o mesmo edital, sem o seu nome. Quem gerou cada questão fica guardado só para as regras de qualidade (a sua denúncia tira a sua questão na hora) e nunca aparece para outras pessoas.'
    ]
  },
  {
    titulo: 'Por quanto tempo',
    texto: [
      'Enquanto sua conta existir. Em Perfil › Apagar conta, você apaga a conta, e com ela todos os dados de estudo (anotações e áudios incluídos) e de login, na hora. Se preferir, peça pelo e-mail de contato e apagamos em até 15 dias.',
      'As questões da sua IA que já estavam em teste ou públicas no banco continuam lá, sem nenhum vínculo com você; as que só você via são apagadas com a conta.'
    ]
  },
  {
    titulo: 'Seus direitos',
    texto: [
      'Pela LGPD (art. 18), você pode pedir a qualquer momento:',
      '• confirmação de que tratamos seus dados e acesso a eles;',
      '• correção do que estiver incompleto, errado ou desatualizado;',
      '• anonimização, bloqueio ou eliminação do que for desnecessário ou excessivo;',
      '• portabilidade para outro serviço;',
      '• eliminação dos dados e informação sobre com quem foram compartilhados;',
      '• revogação do consentimento, quando ele for a base.',
      `Peça pelo e-mail ${CONTATO}; respondemos em até 15 dias. Você também pode reclamar à Agência Nacional de Proteção de Dados (ANPD).`
    ]
  },
  {
    titulo: 'Crianças',
    texto: [
      'Criança (até 12 anos incompletos) não tem conta própria. Para ela fazer no app a tarefa da escola, um dos pais ou o responsável usa a conta dele, escolhe “Uma criança” em Exercícios do professor e marca, em destaque, que autoriza o app a guardar o que ela estudar (LGPD, art. 14, § 1º). Guardamos a data dessa autorização.',
      'Da criança, ficam só o nome (pode ser só o primeiro) e o ano escolar, além dos exercícios e das respostas dela. Nada além do necessário para a tarefa funcionar (art. 14, § 4º), tudo no melhor interesse dela (art. 14, caput).',
      'Na conta de criança: letra maior, sem a aba Links e sem botões que abrem sites fora do app. Os dados dela nunca são compartilhados com outras pessoas nem com terceiros, e não são usados para propaganda.',
      'O responsável pode ver, corrigir e apagar tudo a qualquer momento: apagar uma lista apaga as respostas dela, e apagar a conta apaga tudo. Os outros direitos estão em “Seus direitos” acima.'
    ]
  },
  {
    titulo: 'Segurança',
    texto: [
      'A conexão é cifrada (HTTPS) e cada pessoa só acessa as próprias linhas do banco: a regra fica no próprio banco, não só no app. Se acontecer um incidente que possa trazer risco a você, avisamos você e a ANPD.'
    ]
  },
  {
    titulo: 'Mudanças',
    texto: [
      'Se esta política mudar, a data no topo muda e, se a mudança for importante, avisamos no app antes de ela valer.'
    ]
  }
]

export default function Privacidade(): React.JSX.Element {
  return <Documento titulo="Política de Privacidade" atualizado="09/12/2026" secoes={SECOES} />
}
