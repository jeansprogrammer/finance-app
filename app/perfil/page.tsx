'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useNotifications } from '@/lib/notifications';
import Icon from '@/components/Icon';

type View = 'home' | 'edit' | 'metas' | 'notif' | 'privacy' | 'policy' | 'help';

const STEPS = Array.from({ length: 21 }, (_, i) => i * 5);
const PRESETS = [
  { label: '50 / 20 / 30', e: 50, i: 20 },
  { label: '60 / 20 / 20', e: 60, i: 20 },
  { label: '50 / 30 / 20', e: 50, i: 30 },
  { label: '70 / 10 / 20', e: 70, i: 10 },
];
const TITLES: Record<View, string> = {
  home: 'Perfil',
  edit: 'Editar perfil',
  metas: 'Minhas metas',
  notif: 'Notificações',
  privacy: 'Privacidade',
  policy: 'Política de privacidade',
  help: 'Ajuda',
};
const QUICK_START = [
  ['perfil-metas', 'Defina sua renda e metas', 'Perfil → Minhas metas. Informe a renda mensal e escolha a divisão.'],
  ['perfil-bancos', 'Cadastre bancos e cartões', 'Perfil → Bancos e cartões, para indicar como cada gasto foi pago e o dia de fechamento da fatura.'],
  ['nav-lancar', 'Registre seus lançamentos', 'Use o botão central “Lançar” sempre que gastar ou receber. Tudo nasce como pago; marque como não pago se ainda faltar.'],
  ['nav-recorrentes', 'Automatize o que se repete', 'Cadastre contas fixas em Recorrentes e gere os lançamentos do mês.'],
  ['nav-investir', 'Acompanhe investimentos', 'Em Investir, registre valor, data de aplicação e condição de resgate.'],
];

const HELP: { id: string; icon: string; title: string; items: [string, string][] }[] = [
  {
    id: 'start',
    icon: '🚀',
    title: 'Primeiros passos',
    items: [
      ['Como o app está organizado?', 'A barra inferior leva às telas principais: Início (resumo do mês), Lançamentos (histórico), Lançar (botão central para registrar rápido), Recorrentes e Investir. O Perfil fica na sua foto, no canto superior direito, e reúne conta, metas, categorias e configurações.'],
      ['Por onde devo começar?', '1) Defina a renda e a divisão em Minhas metas. 2) Cadastre seus bancos e cartões. 3) Comece a registrar os lançamentos. Em poucos dias o Início já mostra um retrato real do mês.'],
      ['Como revejo o tutorial do app?', 'Perfil → Ajuda → “Rever tutorial do app”. O passo a passo percorre as telas e destaca cada recurso. Você pode voltar, avançar ou fechar quando quiser.'],
      ['Preciso lançar tudo na hora?', 'Não, mas quanto mais perto do gasto você registrar, menos esquece. Você pode informar a data do lançamento, inclusive de dias anteriores.'],
      ['Como escondo os valores na tela?', 'Toque no ícone de olho no topo de Início, Lançamentos, Recorrentes ou Investimentos. Os valores viram “R$ ••••” e a escolha fica salva para todas essas telas. Toque de novo para mostrar.'],
    ],
  },
  {
    id: 'tx',
    icon: 'nav-lancamentos',
    title: 'Lançamentos',
    items: [
      ['Como lanço um gasto ou uma receita?', 'Toque em “Lançar” (botão central) e escolha despesa, receita ou investimento. Informe descrição, valor, data, categoria, forma de pagamento e banco (e o cartão, se for crédito), e salve. O lançamento nasce como pago ou recebido.'],
      ['Como edito um lançamento?', 'Em Lançamentos, toque em “Editar” no item, ajuste o que precisar e toque em “Atualizar”. Se for uma parcela, também dá para mudar a quantidade de parcelas.'],
      ['Como excluo um lançamento?', 'Toque em “Excluir” no item e confirme no pop-up. Em compras parceladas, escolha excluir só aquela parcela ou “Todas”. A exclusão não pode ser desfeita.'],
      ['Como vejo outro mês?', 'Use as setas ◀ ▶ do seletor de mês no topo da tela Lançamentos.'],
      ['Como encontro um lançamento específico?', 'Use a barra de busca para procurar por descrição, categoria, banco, forma de pagamento, valor ou data. O botão de filtros filtra por tipo de gasto, categoria, receita ou despesa e situação (“Pendentes”), e ordena por data ou valor. Com filtro ou busca ativos, o app mostra quantos itens aparecem do total.'],
      ['Posso transformar um lançamento em recorrente?', 'Sim. Ao editar um lançamento, ligue a chave “Tornar recorrente”. Ele passa a ser lançado todo mês, no mesmo dia.'],
      ['Como marco um lançamento como não pago ou não recebido?', 'Na lista, toque em “Marcar como não pago” (despesa) ou “Marcar como não recebido” (receita). Você também pode desligar a chave “Já foi pago/recebido” ao lançar ou editar. Para quitar depois, toque em “Marcar como pago” ou “Marcar como recebido”.'],
      ['O que acontece com um lançamento pendente?', 'Ele não entra nas somas de Gastos, Receitas e Saldo, nem no gasto do Início. Continua aparecendo nos meses seguintes, com o aviso “Não paga” ou “Não recebida”, até você marcar como pago ou recebido. No filtro Situação → Pendentes você vê só esses itens.'],
      ['Como parcelo uma compra?', 'No botão Lançar, escolha crédito, Pix, dinheiro ou boleto, depois o número de Parcelas e a Parcela atual, e informe o valor de cada parcela. O app cria um lançamento por mês, com descrição como “Compra (2/6)”.'],
      ['Como edito ou excluo parcelas?', 'Toque em “Editar” em uma parcela para mudar a quantidade. O total é redistribuído: ao reduzir, as últimas parcelas são excluídas; ao aumentar, novas são criadas nos meses seguintes. Ao excluir, escolha apagar só aquela parcela ou “Todas”.'],
      ['Por que uma compra no cartão aparece no mês seguinte?', 'Se o cartão tem dia de fechamento e a compra foi feita depois dele, ela entra na fatura do mês seguinte. O item mostra “Fatura de (mês)”. O dia de fechamento é definido em Perfil → Bancos e cartões.'],
      ['Como crio uma categoria nova?', 'Ao lançar, escolha “＋ Adicionar categoria” na lista de categorias, ou vá em Perfil → Categorias. Lá você também edita e exclui, movendo os lançamentos para outra categoria quando necessário.'],
    ],
  },
  {
    id: 'rec',
    icon: 'nav-recorrentes',
    title: 'Recorrentes',
    items: [
      ['O que são lançamentos recorrentes?', 'São receitas ou despesas que se repetem todo mês, como aluguel, internet, assinaturas e salário.'],
      ['Como cadastro uma conta fixa?', 'Em Recorrentes, adicione a conta com descrição, valor, tipo (receita ou despesa), forma de pagamento e o dia do mês em que acontece.'],
      ['Como os lançamentos do mês são criados?', 'Use “Gerar do mês” em Recorrentes. O app cria os lançamentos pendentes do mês, sem duplicar os já gerados. Nas recorrências de valor variável, ele pede o valor real de cada uma antes de gerar; as deixadas em branco continuam pendentes.'],
      ['Como altero ou removo uma recorrência?', 'Toque em “Editar” para mudar descrição, valor, dia, categoria, pagamento, banco e cartão. Para remover, toque em “Remover” e confirme. O que já foi gerado continua no histórico.'],
      ['O que é valor variável?', 'É para contas que mudam todo mês, como luz, água ou um salário variável. Ligue “Valor varia todo mês” ao cadastrar: o valor informado vira só uma estimativa e você digita o valor real ao gerar do mês.'],
      ['Posso pausar uma recorrência?', 'Sim. Use a chave “Recorrente” no item. Desativada, ela deixa de ser gerada e de aparecer nos meses, mas continua cadastrada.'],
      ['Onde vejo as recorrências no mês?', 'Elas aparecem em Lançamentos com o aviso “Recorrente · gerenciar”, mesmo antes de serem geradas. Se o lançamento do mês já existir, ele aparece no lugar.'],
    ],
  },
  {
    id: 'inv',
    icon: 'nav-investir',
    title: 'Investimentos',
    items: [
      ['Como registro um investimento?', 'Em Investir, toque em “Lançar” e informe nome, valor aplicado, data da aplicação e condição de resgate (liquidez).'],
      ['Como acompanho os resgates?', 'Os resgates dos próximos 30 dias aparecem em destaque na tela Investir, para você se planejar.'],
      ['O que é liquidez?', 'É a facilidade de resgatar o dinheiro. Liquidez diária permite resgatar a qualquer momento; no vencimento, só na data final do título.'],
      ['Como edito ou excluo um investimento?', 'Toque em “Editar” para ajustar os dados ou em “Excluir” para remover, confirmando no pop-up.'],
      ['Como o investimento aparece no Início?', 'O valor aplicado no mês entra no grupo Investimento do Início e conta para a meta de investimento.'],
    ],
  },
  {
    id: 'goals',
    icon: 'perfil-metas',
    title: 'Metas e Início',
    items: [
      ['O que são Essencial, Investimento e Livre?', 'É a divisão da sua renda: Essencial cobre contas e necessidades; Investimento é o que você separa para o futuro; Livre é para lazer e gastos pessoais.'],
      ['Como defino minhas metas?', 'Perfil → Minhas metas. Informe a renda mensal, escolha um modelo pronto (ex.: 50 / 20 / 30) ou ajuste as porcentagens e toque em “Salvar metas”.'],
      ['O que o Início mostra?', 'Um resumo do mês: renda (definida em Minhas metas), gasto, saldo, seus cartões com o limite usado, o gráfico por categoria e o andamento de Essencial, Investimento e Livre. Só despesas pagas entram no gasto; as pendentes ficam de fora.'],
      ['Os números do Início parecem errados. O que fazer?', 'Confira o mês selecionado e se os lançamentos têm o tipo correto (receita ou despesa). Lembre que lançamentos “não pagos” não entram no gasto. Depois, veja se a renda mensal em Minhas metas está atualizada.'],
    ],
  },
  {
    id: 'banks',
    icon: 'perfil-bancos',
    title: 'Bancos e cartões',
    items: [
      ['Para que serve cadastrar bancos e cartões?', 'Para indicar como cada gasto foi pago e acompanhar seus meios de pagamento em um só lugar.'],
      ['Como cadastro um cartão?', 'Perfil → Bancos e cartões. Adicione o banco e, depois, o cartão físico ou virtual.'],
      ['Posso ter cartão físico e virtual?', 'Sim. O app permite cadastrar os dois tipos no mesmo banco. O cartão virtual usa o limite do cartão físico principal.'],
      ['O que é o dia de fechamento?', 'É o dia em que a fatura do cartão fecha. Compras no crédito feitas depois dele entram na fatura do mês seguinte. Informe no cartão físico; o virtual segue o mesmo dia.'],
      ['Onde vejo o limite usado?', 'No Início, em “Meus cartões”, e em Perfil → Bancos e cartões. O valor usado soma as compras no crédito do mês, inclusive as ainda não pagas.'],
    ],
  },
  {
    id: 'account',
    icon: 'perfil-privacidade',
    title: 'Conta e segurança',
    items: [
      ['Como troco minha foto e meu nome?', 'Perfil → Editar perfil. Toque em “Trocar foto” (imagem de até 2 MB) e altere o nome exibido.'],
      ['Como altero meu e-mail?', 'Perfil → Privacidade → E-mail. Informe o novo e-mail e confirme pelo link enviado a ele. Até confirmar, o e-mail antigo continua valendo.'],
      ['Como altero minha senha?', 'Perfil → Privacidade → Senha. Informe a senha atual e a nova (mínimo de 6 caracteres).'],
      ['Esqueci minha senha atual. E agora?', 'Em Privacidade, toque em “Não sei minha senha atual”. Enviaremos um código para o seu e-mail, que você usa para definir a nova senha.'],
      ['Como saio da conta?', 'Perfil → “Sair da conta” e confirme no pop-up.'],
    ],
  },
  {
    id: 'prefs',
    icon: 'perfil-notificacoes',
    title: 'Notificações e tema',
    items: [
      ['Como ativo ou desativo as notificações?', 'Perfil → Notificações, e use o botão de liga/desliga. Com elas ativas, você recebe um lembrete diário após as 20h para registrar seus lançamentos.'],
      ['As notificações estão bloqueadas. Como libero?', 'O app não consegue reativar sozinho. Abra as configurações do site no navegador, permita as notificações e volte ao app.'],
      ['Não recebo notificações no iPhone.', 'No iPhone, instale o app na Tela de Início: Compartilhar → Adicionar à Tela de Início. Depois abra por esse ícone e ative em Perfil → Notificações.'],
      ['Como mudo para o tema claro ou escuro?', 'No Perfil, use a chave de tema. Na primeira vez, o app segue o tema do seu dispositivo; depois, vale a sua escolha.'],
    ],
  },
  {
    id: 'fix',
    icon: '🛠️',
    title: 'Problemas comuns',
    items: [
      ['Salvei algo e não apareceu.', 'Verifique o mês selecionado na tela e os filtros ativos. O lançamento pode estar em outro mês, ser ocultado por um filtro ou, se foi no cartão depois do fechamento, estar na fatura do mês seguinte.'],
      ['Um lançamento não entrou no total do mês.', 'Provavelmente ele está marcado como não pago ou não recebido. Lançamentos pendentes ficam fora das somas. Marque como pago ou recebido para incluí-lo.'],
      ['Aparece um lançamento de mês anterior no meu mês.', 'É um lançamento pendente: ele continua aparecendo nos meses seguintes até ser pago ou recebido. Marque como pago ou recebido para ele sair da lista de pendentes.'],
      ['Apareceu uma mensagem de erro ao salvar.', 'Confira se preencheu os campos obrigatórios (como valor, data e tipo) e se a conexão com a internet está ativa. Tente de novo em seguida.'],
      ['A tela está desatualizada.', 'Feche e abra o app ou recarregue a página. Se for o app instalado, feche-o por completo e abra novamente.'],
    ],
  },
];

const PRIVACY_EMAIL = 'jeansilva20042019@gmail.com';

const POLICY: [string, string][] = [
  [
    '1. Quem somos',
    'Este aplicativo é uma ferramenta de controle financeiro pessoal. Esta política explica como seus dados são coletados, usados e protegidos, em conformidade com a Lei Geral de Proteção de Dados (LGPD, Lei nº 13.709/2018).',
  ],
  [
    '2. Dados que coletamos',
    'Dados da conta: e-mail, senha (armazenada de forma criptografada), nome exibido e foto de perfil, quando você os informa.\n\nDados financeiros que você cadastra: lançamentos (receitas e despesas, com valor, data, categoria e descrição), contas recorrentes, bancos e cartões, investimentos (valor, data de aplicação e condição de resgate) e metas (renda mensal e divisão percentual).\n\nPreferências: tema claro ou escuro e a escolha sobre notificações.',
  ],
  [
    '3. Como usamos seus dados',
    'Usamos os dados apenas para o funcionamento do app: autenticar você, exibir seu resumo mensal, calcular metas, gerar lançamentos recorrentes, acompanhar investimentos e enviar lembretes, se você ativar. Não vendemos, alugamos nem compartilhamos seus dados com terceiros para fins de publicidade.',
  ],
  [
    '4. Onde os dados ficam',
    'Seus dados são armazenados no Supabase (autenticação, banco de dados e armazenamento de fotos). O acesso é restrito à sua conta: cada usuário só consegue ver e alterar as próprias informações. A hospedagem do aplicativo é feita na Vercel.',
  ],
  [
    '5. Serviços de terceiros',
    'O app depende do Supabase e da Vercel para funcionar. Esses serviços tratam dados conforme suas próprias políticas de privacidade. O app não utiliza ferramentas de publicidade nem de rastreamento para venda de dados.',
  ],
  [
    '6. Notificações',
    'As notificações são opcionais. Se você ativar, o navegador pede sua permissão e o app envia um lembrete diário para registrar seus lançamentos. Você pode desativar a qualquer momento em Perfil → Notificações ou nas configurações do navegador.',
  ],
  [
    '7. Armazenamento no dispositivo',
    'O app guarda no seu dispositivo apenas informações necessárias ao funcionamento, como a sessão de login e a preferência de tema. Esses dados são removidos ao sair da conta ou limpar os dados do navegador.',
  ],
  [
    '8. Segurança',
    'Adotamos medidas técnicas para proteger seus dados, como conexão criptografada (HTTPS), senhas protegidas e controle de acesso por usuário. Nenhum sistema é totalmente imune a riscos, por isso recomendamos usar uma senha forte e não a compartilhar. Evite cadastrar números completos de cartão ou senhas bancárias nas descrições.',
  ],
  [
    '9. Seus direitos',
    'Pela LGPD, você pode solicitar a confirmação do tratamento, o acesso, a correção, a portabilidade e a exclusão dos seus dados, além de revogar consentimentos. Você pode corrigir nome, foto, e-mail e senha em Perfil. Para os demais pedidos, entre em contato pelo e-mail abaixo.',
  ],
  [
    '10. Retenção e exclusão',
    'Mantemos seus dados enquanto sua conta estiver ativa. Ao solicitar a exclusão da conta, seus dados pessoais e financeiros são removidos, salvo se a lei exigir a guarda de alguma informação.',
  ],
  [
    '11. Crianças e adolescentes',
    'O app não é direcionado a menores de 18 anos. Se for usado por um menor, recomendamos o acompanhamento de um responsável.',
  ],
  [
    '12. Alterações desta política',
    'Esta política pode ser atualizada para refletir melhorias no app ou mudanças na lei. A data da última atualização fica no topo desta página.',
  ],
];

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const card = 'space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-5';
const input =
  'w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm placeholder:text-slate-500 outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20';
const select = input + ' appearance-none';
const label = 'mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400';
const btn =
  'w-full rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50';

function Toggle({ on, onChange, name }: { on: boolean; onChange: (v: boolean) => void; name: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={name}
      onClick={() => onChange(!on)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? 'bg-emerald-500' : 'bg-white/15'}`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${on ? 'left-[22px]' : 'left-0.5'}`}
      />
    </button>
  );
}

function Row({
  icon, text, onClick, right, danger,
}: { icon: string; text: string; onClick?: () => void; right?: React.ReactNode; danger?: boolean }) {
  const cls = `flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm transition ${
    onClick ? 'hover:bg-white/5' : ''
  } ${danger ? 'text-red-300' : ''}`;
  const content = (
    <>
      <Icon name={icon} size={24} />
      <span className="flex-1 font-medium">{text}</span>
      {right ?? (onClick && !danger ? <Icon name="arrow-right" size={16} /> : null)}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className={cls}>{content}</button>
  ) : (
    <div className={cls}>{content}</div>
  );
}

export default function Perfil() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<View>('home');
  const [loading, setLoading] = useState(true);
  const [uid, setUid] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState('');
  const [uploading, setUploading] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [pwd, setPwd] = useState('');
  const [pwd2, setPwd2] = useState('');
  const [oldPwd, setOldPwd] = useState('');
  const [forgot, setForgot] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [income, setIncome] = useState('');
  const [e, setE] = useState(50);
  const [i, setI] = useState(20);
  const [msg, setMsg] = useState('');
  const [light, setLight] = useState(false);
  const { perm, on: notifOn, toggle: toggleNotifications } = useNotifications();
  const [confirmOut, setConfirmOut] = useState(false);
  const [helpQ, setHelpQ] = useState('');

  const f = 100 - e - i;
  const inc = Number(income.replace(',', '.')) || 0;
  const isError = msg.startsWith('Erro');
  const hq = norm(helpQ.trim());
  const helpGroups = HELP.map((g) => ({
    ...g,
    items: hq ? g.items.filter(([a, b]) => norm(a + ' ' + b).includes(hq)) : g.items,
  })).filter((g) => g.items.length > 0);

  useEffect(() => {
    setLight(document.documentElement.classList.contains('light'));

    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) {
        router.replace('/');
        return;
      }
      setUid(u.user.id);
      setEmail(u.user.email ?? '');
      setName(u.user.user_metadata?.full_name ?? '');
      setAvatar(u.user.user_metadata?.avatar_url ?? '');

      const { data } = await supabase
        .from('budget_settings').select('*').eq('user_id', u.user.id).maybeSingle();
      if (data) {
        setIncome(String(data.monthly_income ?? ''));
        setE(data.essential_pct);
        setI(data.investment_pct);
      }
      setLoading(false);
    })();
  }, [router]);

  useEffect(() => {
    if (!msg || msg === 'Salvando...') return;
    const t = setTimeout(() => setMsg(''), 4000);
    return () => clearTimeout(t);
  }, [msg]);

  function go(v: View) {
    resetPwdFlow();
    setMsg('');
    setView(v);
    setHelpQ('');
    window.scrollTo({ top: 0 });
  }

  function startTour() {
    window.dispatchEvent(new Event('start-tour'));
  }

  function toggleTheme(v: boolean) {
    setLight(v);
    localStorage.setItem('theme', v ? 'light' : 'dark');
    document.documentElement.classList.toggle('light', v);
    document.documentElement.style.colorScheme = v ? 'light' : 'dark';
  }

  async function saveName() {
    const { error } = await supabase.auth.updateUser({ data: { full_name: name.trim() } });
    setMsg(error ? 'Erro: ' + error.message : 'Nome salvo ✅');
  }

  async function uploadAvatar(ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return setMsg('Erro: escolha uma imagem.');
    if (file.size > 2 * 1024 * 1024) return setMsg('Erro: a imagem deve ter até 2 MB.');

    setUploading(true);
    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    const path = `${uid}/avatar.${ext}`;
    const { error } = await supabase.storage.from('avatars').upload(path, file, { upsert: true });
    if (error) {
      setUploading(false);
      return setMsg('Erro: ' + error.message);
    }
    const url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl + `?t=${Date.now()}`;
    const { error: e2 } = await supabase.auth.updateUser({ data: { avatar_url: url } });
    setUploading(false);
    if (e2) return setMsg('Erro: ' + e2.message);
    setAvatar(url);
    setMsg('Foto atualizada ✅');
  }

  async function saveEmail() {
    const v = newEmail.trim();
    if (!v || v === email) return setMsg('Erro: informe um e-mail diferente.');
    const { error } = await supabase.auth.updateUser({ email: v });
    if (error) return setMsg('Erro: ' + error.message);
    setNewEmail('');
    setMsg('Enviamos um link de confirmação para o novo e-mail ✅');
  }

  function resetPwdFlow() {
    setOldPwd('');
    setPwd('');
    setPwd2('');
    setCode('');
    setForgot(false);
    setCodeSent(false);
  }

  async function sendCode() {
    setBusy(true);
    const { error } = await supabase.auth.reauthenticate();
    setBusy(false);
    if (error) return setMsg('Erro: ' + error.message);
    setCodeSent(true);
    setMsg('Enviamos um código para ' + email + ' ✅');
  }

  async function savePassword() {
    if (forgot) {
      if (!code.trim()) return setMsg('Erro: informe o código recebido por e-mail.');
    } else if (!oldPwd) {
      return setMsg('Erro: informe a senha atual.');
    }
    if (pwd.length < 6) return setMsg('Erro: a senha precisa ter ao menos 6 caracteres.');
    if (pwd !== pwd2) return setMsg('Erro: as senhas não conferem.');

    setBusy(true);
    if (!forgot) {
      const { error } = await supabase.auth.signInWithPassword({ email, password: oldPwd });
      if (error) {
        setBusy(false);
        return setMsg('Erro: senha atual incorreta.');
      }
    }
    const { error } = await supabase.auth.updateUser(
      forgot ? { password: pwd, nonce: code.trim() } : { password: pwd }
    );
    setBusy(false);
    if (error) return setMsg('Erro: ' + (forgot ? 'código inválido ou expirado.' : error.message));
    resetPwdFlow();
    setMsg('Senha alterada ✅');
  }

  function changeE(v: number) {
    setE(v);
    if (v + i > 100) setI(100 - v);
  }

  async function saveMetas() {
    setMsg('Salvando...');
    const { error } = await supabase.from('budget_settings').upsert(
      { user_id: uid, monthly_income: inc, essential_pct: e, investment_pct: i, free_pct: f },
      { onConflict: 'user_id' }
    );
    setMsg(error ? 'Erro: ' + error.message : 'Metas salvas ✅');
  }

  async function logout() {
    await supabase.auth.signOut();
    router.replace('/');
  }

  const parts = [
    { key: 'e', label: 'Essencial', icon: 'bucket-essencial', pct: e, bar: 'bg-blue-500', text: 'text-blue-300', bg: 'bg-blue-500/10' },
    { key: 'i', label: 'Investimento', icon: 'bucket-investimento', pct: i, bar: 'bg-emerald-500', text: 'text-emerald-300', bg: 'bg-emerald-500/10' },
    { key: 'f', label: 'Livre', icon: 'bucket-livre', pct: f, bar: 'bg-amber-500', text: 'text-amber-300', bg: 'bg-amber-500/10' },
  ];

  const initial = (name || email).charAt(0).toUpperCase();

  return (
    <main className="min-h-screen bg-slate-950 pb-24 text-slate-100">
      <div className="mx-auto max-w-2xl space-y-5 px-4 py-6 sm:px-6">
        <header>
          {view === 'home' ? (
            <p className="text-xs text-slate-400">Conta e preferências</p>
          ) : (
            <button onClick={() => go('home')} className="text-xs text-slate-400 hover:text-slate-200">
              <span className="inline-flex items-center gap-1">
                <Icon name="arrow-left" size={16} />
                Perfil
              </span>
            </button>
          )}
          <h1 className="text-2xl font-bold tracking-tight">{TITLES[view]}</h1>
        </header>

        {msg && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm ${
              isError
                ? 'border-red-400/30 bg-red-500/10 text-red-300'
                : 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
            }`}
          >
            <span className="flex items-center gap-2">
              {!isError && msg !== 'Salvando...' && <Icon name="acao-sucesso" size={20} />}
              <span>{msg.replace(' ✅', '')}</span>
            </span>
          </div>
        )}

        <input ref={fileRef} type="file" accept="image/*" hidden onChange={uploadAvatar} />

        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((k) => (
              <div key={k} className="h-28 animate-pulse rounded-2xl bg-slate-900" />
            ))}
          </div>
        ) : (
          <>
            {/* ===== HOME ===== */}
            {view === 'home' && (
              <>
                {/* Identidade */}
                <section className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900 to-slate-900/40 p-6 text-center">
                  <div className="relative h-24 w-24 rounded-full">
                    <span className="block h-full w-full overflow-hidden rounded-full border border-white/10 bg-emerald-500/15">
                      {avatar ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={avatar} alt="Foto de perfil" className="h-full w-full object-cover" />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-4xl font-bold text-emerald-300">
                          {initial}
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xl font-bold">{name || 'Sem nome'}</p>
                    <p className="truncate text-sm text-slate-400">{email}</p>
                  </div>
                </section>

                {/* Ações principais */}
                <section className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => go('edit')}
                    className="rounded-2xl border border-white/10 bg-slate-900 p-4 text-center transition hover:border-white/20"
                  >
                    <div className="flex justify-center"><Icon name="perfil-editar" size={36} /></div>
                    <div className="mt-1 text-sm font-semibold">Editar perfil</div>
                  </button>
                  <button
                    onClick={() => go('metas')}
                    className="rounded-2xl border border-white/10 bg-slate-900 p-4 text-center transition hover:border-white/20"
                  >
                    <div className="flex justify-center"><Icon name="perfil-metas" size={36} /></div>
                    <div className="mt-1 text-sm font-semibold">Minhas metas</div>
                  </button>
                </section>

                {/* Configurações e conta */}
                <section className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-slate-900">
                  <Row icon="perfil-bancos" text="Bancos e cartões (físico e virtual)" onClick={() => router.push('/perfil/bancos')} />
                  <Row icon="perfil-categorias" text="Categorias" onClick={() => router.push('/perfil/categorias')} />
                  <Row icon="perfil-politica" text="Gerar relatório" onClick={() => router.push('/perfil/relatorio')} />
                  <Row icon="perfil-notificacoes" text="Notificações" onClick={() => go('notif')} />
                  <Row icon="perfil-privacidade" text="Privacidade" onClick={() => go('privacy')} />
                  <Row icon="perfil-politica" text="Política de privacidade" onClick={() => go('policy')} />
                  <Row
                    icon={light ? 'perfil-tema-claro' : 'perfil-tema-escuro'}
                    text={light ? 'Tema claro' : 'Tema escuro'}
                    right={<Toggle on={light} onChange={toggleTheme} name="Alternar tema claro" />}
                  />
                  <Row icon="perfil-ajuda" text="Ajuda" onClick={() => go('help')} />
                  <Row icon="perfil-sair" text="Sair da conta" onClick={() => setConfirmOut(true)} danger />
                </section>
              </>
            )}

            {/* ===== EDITAR PERFIL ===== */}
            {view === 'edit' && (
              <section className={card}>
                <div className="flex items-center gap-4">
                  <div className="h-20 w-20 shrink-0 overflow-hidden rounded-full border border-white/10 bg-emerald-500/15">
                    {avatar ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={avatar} alt="Foto de perfil" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-3xl font-bold text-emerald-300">
                        {initial}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    className="rounded-xl border border-white/10 px-4 py-2.5 text-sm font-medium transition hover:bg-white/5 disabled:opacity-50"
                  >
                    {uploading ? 'Enviando...' : 'Trocar foto'}
                  </button>
                </div>
                <div>
                  <span className={label}>Nome exibido</span>
                  <input className={input} placeholder="Seu nome" value={name}
                    onChange={(x) => setName(x.target.value)} />
                </div>
                <button onClick={saveName} className={btn}>Salvar</button>
              </section>
            )}

            {/* ===== METAS ===== */}
            {view === 'metas' && (
              <section className={card}>
                <div>
                  <span className={label}>Renda mensal (R$)</span>
                  <input className={input} type="number" min={0} step="0.01" inputMode="decimal"
                    placeholder="0,00" value={income} onChange={(x) => setIncome(x.target.value)} />
                </div>

                <div>
                  <span className={label}>Divisão (Essencial / Investimento / Livre)</span>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {PRESETS.map((p) => {
                      const active = p.e === e && p.i === i;
                      return (
                        <button key={p.label} type="button"
                          onClick={() => { setE(p.e); setI(p.i); }}
                          className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                            active
                              ? 'border-emerald-400/60 bg-emerald-500 text-slate-950'
                              : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                          }`}>
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className={label}>Essencial (%)</span>
                    <select className={select} value={e} onChange={(x) => changeE(Number(x.target.value))}>
                      {STEPS.map((s) => <option key={s} value={s} className="text-black">{s}%</option>)}
                    </select>
                  </div>
                  <div>
                    <span className={label}>Investimento (%)</span>
                    <select className={select} value={i} onChange={(x) => setI(Number(x.target.value))}>
                      {STEPS.filter((s) => s <= 100 - e).map((s) => (
                        <option key={s} value={s} className="text-black">{s}%</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex h-3 overflow-hidden rounded-full bg-white/10">
                  {parts.map((p) => (
                    <div key={p.key} className={`${p.bar} transition-all`} style={{ width: `${p.pct}%` }} />
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {parts.map((p) => (
                    <div key={p.key} className={`rounded-xl ${p.bg} p-3 text-center`}>
                      <div className="flex justify-center"><Icon name={p.icon} size={28} /></div>
                      <div className={`text-xs ${p.text}`}>{p.label}</div>
                      <div className="text-lg font-bold">{p.pct}%</div>
                      <div className="text-xs text-slate-300">{brl((inc * p.pct) / 100)}</div>
                    </div>
                  ))}
                </div>
                <button onClick={saveMetas} className={btn}>Salvar metas</button>
              </section>
            )}

            {/* ===== NOTIFICAÇÕES ===== */}
            {view === 'notif' && (
              <section className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-slate-900">
                <Row icon="perfil-notificacoes" text="Receber notificações"
                  right={<Toggle on={notifOn} onChange={() => toggleNotifications()} name="Receber notificações" />} />
                <p className="px-4 py-3 text-xs text-slate-400">
                  {perm === 'denied'
                    ? 'Bloqueadas no navegador. Libere nas configurações do site para ativar.'
                    : perm === 'unsupported'
                    ? 'Este navegador não suporta notificações. No iPhone, instale o app na Tela de Início (Compartilhar → Adicionar à Tela de Início).'
                    : notifOn
                    ? 'Ativadas. Você recebe um lembrete diário após as 20h.'
                    : 'Desativadas. Ligue o botão para receber lembretes.'}
                </p>
              </section>
            )}

            {/* ===== PRIVACIDADE ===== */}
            {view === 'privacy' && (
              <>
                <section className={card}>
                  <h2 className="font-semibold">E-mail</h2>
                  <p className="-mt-2 text-xs text-slate-400">Atual: {email}</p>
                  <div>
                    <span className={label}>Novo e-mail</span>
                    <input className={input} type="email" autoComplete="email"
                      value={newEmail} onChange={(x) => setNewEmail(x.target.value)} />
                  </div>
                  <button onClick={saveEmail} className={btn}>Alterar e-mail</button>
                  <p className="text-xs text-slate-400">Você receberá um link de confirmação.</p>
                </section>

                <section className={card}>
                  <h2 className="font-semibold">Senha</h2>

                  {!forgot ? (
                    <div>
                      <span className={label}>Senha atual</span>
                      <input className={input} type="password" autoComplete="current-password"
                        value={oldPwd} onChange={(x) => setOldPwd(x.target.value)} />
                      <button
                        type="button"
                        onClick={() => { setForgot(true); setMsg(''); }}
                        className="mt-1 text-xs text-emerald-300 hover:underline"
                      >
                        Não sei minha senha atual
                      </button>
                    </div>
                  ) : (
                    <>
                      {!codeSent ? (
                        <>
                          <p className="text-xs text-slate-400">
                            Enviaremos um código de confirmação para {email}.
                          </p>
                          <button onClick={sendCode} disabled={busy} className={btn}>
                            {busy ? 'Enviando...' : 'Enviar código'}
                          </button>
                        </>
                      ) : (
                        <div>
                          <span className={label}>Código recebido por e-mail</span>
                          <input className={input} inputMode="numeric" autoComplete="one-time-code"
                            placeholder="Código" value={code} onChange={(x) => setCode(x.target.value)} />
                          <button
                            type="button"
                            onClick={sendCode}
                            disabled={busy}
                            className="mt-1 text-xs text-emerald-300 hover:underline"
                          >
                            Reenviar código
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => { setForgot(false); setCodeSent(false); setCode(''); setMsg(''); }}
                        className="block text-xs text-slate-400 hover:text-slate-200"
                      >
                        ← Lembrei a senha atual
                      </button>
                    </>
                  )}

                  {(!forgot || codeSent) && (
                  <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className={label}>Nova senha</span>
                      <input className={input} type="password" autoComplete="new-password"
                        value={pwd} onChange={(x) => setPwd(x.target.value)} />
                    </div>
                    <div>
                      <span className={label}>Confirmar</span>
                      <input className={input} type="password" autoComplete="new-password"
                        value={pwd2} onChange={(x) => setPwd2(x.target.value)} />
                    </div>
                  </div>
                  <button onClick={savePassword} disabled={busy} className={btn}>
                    {busy ? 'Salvando...' : 'Alterar senha'}
                  </button>
                  </>
                  )}
                </section>
              </>
            )}

            {/* ===== POLÍTICA DE PRIVACIDADE ===== */}
            {view === 'policy' && (
              <>
                <p className="px-1 text-xs text-slate-400">Última atualização: dezembro de 2026</p>

                {POLICY.map(([t, d]) => (
                  <section key={t} className={card}>
                    <h2 className="font-semibold">{t}</h2>
                    {d.split('\n\n').map((p) => (
                      <p key={p} className="text-sm leading-relaxed text-slate-400">{p}</p>
                    ))}
                  </section>
                ))}

                <section className={card}>
                  <h2 className="font-semibold">13. Contato</h2>
                  <p className="text-sm leading-relaxed text-slate-400">
                    Dúvidas ou pedidos sobre seus dados? Escreva para{' '}
                    <a href={`mailto:${PRIVACY_EMAIL}`} className="text-emerald-300 hover:underline">
                      {PRIVACY_EMAIL}
                    </a>
                    .
                  </p>
                </section>
              </>
            )}

            {/* ===== AJUDA ===== */}
            {view === 'help' && (
              <>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2">
                    <Icon name="acao-busca" size={20} />
                  </span>
                  <input
                    className={input + ' pl-11'}
                    type="search"
                    placeholder="Buscar na ajuda (ex.: senha, recorrente, cartão)"
                    value={helpQ}
                    onChange={(x) => setHelpQ(x.target.value)}
                  />
                </div>

                {!hq && (
                  <button
                    type="button"
                    onClick={startTour}
                    className="flex w-full items-center gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4 text-left transition hover:bg-emerald-500/15"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-xl">
                      <Icon name="acao-bussola" size={24} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">Rever tutorial do app</span>
                      <span className="block text-xs text-slate-400">
                        Passo a passo pelas telas, mostrando cada recurso.
                      </span>
                    </span>
                    <Icon name="arrow-right" size={16} />
                  </button>
                )}

                {!hq && (
                  <section className={card}>
                    <div>
                      <h2 className="font-semibold">Guia rápido</h2>
                      <p className="text-xs text-slate-400">Cinco passos para deixar o app pronto para uso.</p>
                    </div>
                    <ol className="space-y-3">
                      {QUICK_START.map(([icon, t, d], n) => (
                        <li key={t} className="flex items-start gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-lg">
                            <Icon name={icon} size={24} />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-medium">{n + 1}. {t}</p>
                            <p className="text-xs text-slate-400">{d}</p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </section>
                )}

                {helpGroups.length === 0 && (
                  <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center">
                    <div className="flex justify-center"><Icon name="acao-busca" size={40} /></div>
                    <p className="mt-2 font-medium">Nada encontrado</p>
                    <p className="text-sm text-slate-400">Tente outra palavra, como “senha”, “cartão” ou “meta”.</p>
                  </div>
                )}

                {helpGroups.map((g) => (
                  <section key={g.id} className="space-y-2">
                    <h2 className="flex items-center gap-2 px-1 pt-2 text-sm font-semibold text-slate-300">
                      <Icon name={g.icon} size={22} />
                      {g.title}
                    </h2>
                    {g.items.map(([q, a]) => (
                      <details
                        key={`${g.id}-${q}-${hq ? 1 : 0}`}
                        open={!!hq}
                        className="group overflow-hidden rounded-2xl border border-white/10 bg-slate-900"
                      >
                        <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 text-sm font-medium transition hover:bg-white/5 [&::-webkit-details-marker]:hidden">
                          <span className="flex-1">{q}</span>
                          <span className="transition group-open:rotate-90"><Icon name="arrow-right" size={14} /></span>
                        </summary>
                        <p className="border-t border-white/10 px-4 py-3 text-sm leading-relaxed text-slate-400">{a}</p>
                      </details>
                    ))}
                  </section>
                ))}
              </>
            )}
          </>
        )}
      </div>
      {confirmOut && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 px-4 backdrop-blur-sm"
          onClick={() => setConfirmOut(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-title"
            onClick={(ev) => ev.stopPropagation()}
            className="w-full max-w-sm space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-6 text-center shadow-xl shadow-black/30"
          >
            <div className="flex justify-center"><Icon name="perfil-sair" size={48} /></div>
            <div>
              <h2 id="logout-title" className="text-lg font-bold">Sair da conta?</h2>
              <p className="mt-1 text-sm text-slate-400">
                Você precisará entrar novamente para acessar suas finanças.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                autoFocus
                onClick={() => setConfirmOut(false)}
                className="rounded-xl border border-white/10 py-3 text-sm font-medium text-slate-300 transition hover:bg-white/5"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={logout}
                className="rounded-xl bg-red-500 py-3 text-sm font-semibold text-white transition hover:bg-red-400"
              >
                Sair
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
