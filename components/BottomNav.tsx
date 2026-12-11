'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import Icon from '@/components/Icon';

const LEFT = [
  { href: '/dashboard', label: 'Início', icon: 'nav-inicio' },
  { href: '/lancamentos', label: 'Lançamentos', icon: 'nav-lancamentos' },
];
const RIGHT = [
  { href: '/recorrentes', label: 'Recorrentes', icon: 'nav-recorrentes' },
  { href: '/investimentos', label: 'Investir', icon: 'nav-investir' },
];
const ROUTES = ['/dashboard', '/lancamentos', '/recorrentes', '/investimentos', '/perfil'];
const DRAFT_KEY = 'launch-draft';
const NEW_BANK = '__new__';

type Draft = {
  kind: 'expense' | 'income' | 'investment';
  returnTo: string;
  knownBanks: string[];
  desc: string;
  amount: string;
  date: string;
  cat: string;
  pay: string;
  total: number;
  current: number;
  recurring: boolean;
  paid?: boolean;
  invName: string;
  bank: string;
  invKind: string;
  liquidity: 'immediate' | 'maturity';
  redeemAt: string;
  notes: string;
  card: string;
  knownCats?: string[];
};

type Kind = 'expense' | 'income' | 'investment';

const ACTIONS: { kind: Kind; label: string; icon: string; cls: string }[] = [
  { kind: 'expense', label: 'Nova despesa', icon: 'acao-despesa', cls: 'bg-red-500/15 text-red-300' },
  { kind: 'income', label: 'Nova receita', icon: 'acao-receita', cls: 'bg-emerald-500/15 text-emerald-300' },
  { kind: 'investment', label: 'Novo investimento', icon: 'acao-investimento', cls: 'bg-blue-500/15 text-blue-300' },
];
const TARGET: Record<Kind, string> = {
  expense: '/lancamentos',
  income: '/lancamentos',
  investment: '/investimentos',
};
const PAY: Record<string, string> = { credito: 'Crédito', debito: 'Débito', pix: 'Pix', dinheiro: 'Dinheiro' };
const PAY_INCOME: Record<string, string> = { conta_salario: 'Conta salário', pix: 'Pix', dinheiro: 'Dinheiro' };
// Formas de pagamento que permitem parcelar
const SPLIT_PAY = ['credito', 'pix', 'dinheiro'];
const pad2 = (n: number) => String(n).padStart(2, '0');
const addMonths = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  const last = new Date(y, m - 1 + n + 1, 0).getDate();
  const t = new Date(y, m - 1 + n, 1);
  return `${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(Math.min(d, last))}`;
};
const FIELD =
  'block w-full min-w-0 max-w-full appearance-none rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-base sm:text-sm placeholder:text-slate-500 outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20';
const LABEL = 'mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400';
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function BottomNav() {
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const [modal, setModal] = useState<Kind | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);

  useEffect(() => setMenu(false), [pathname]);
  useEffect(() => {
    if (pathname.startsWith('/perfil')) return;
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return;
    sessionStorage.removeItem(DRAFT_KEY);
    try {
      const d = JSON.parse(raw) as Draft;
      if (d.returnTo === pathname) {
        setDraft(d);
        setModal(d.kind);
      }
    } catch { }
  }, [pathname]);
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu]);

  if (!ROUTES.some((r) => pathname.startsWith(r))) return null;

  const item = (i: { href: string; label: string; icon: string }) => {
    const active = pathname.startsWith(i.href);
    return (
      <Link
        key={i.href}
        href={i.href}
        aria-current={active ? 'page' : undefined}
        className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium transition ${active ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
          }`}
      >
        <Icon name={i.icon} size={26} className={active ? 'rounded-lg' : 'rounded-lg opacity-70'} />
        {i.label}
        <span className={`mt-0.5 h-0.5 w-6 rounded-full ${active ? 'bg-emerald-400' : 'bg-transparent'}`} />
      </Link>
    );
  };

  return (
    <>
      {/* Menu do botão Lançar */}
      {menu && (
        <div className="fixed inset-0 z-[60]">
          <button
            type="button"
            aria-label="Fechar"
            onClick={() => setMenu(false)}
            className="absolute inset-0 bg-black/60"
          />
          <div className="absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+6rem)] mx-auto w-[calc(100%-2rem)] max-w-sm space-y-2 rounded-2xl border border-white/10 bg-slate-900 p-3 text-slate-100 shadow-2xl">
            <p className="px-2 pb-1 text-xs font-medium uppercase tracking-wide text-slate-400">O que deseja lançar?</p>
            {ACTIONS.map((a) => (
              <button
                key={a.kind}
                type="button"
                onClick={() => {
                  setMenu(false);
                  setModal(a.kind);
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold transition hover:bg-white/5"
              >
                <Icon name={a.icon} size={40} />
                {a.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {modal && (
        <LaunchModal
          kind={modal}
          draft={draft}
          onClose={() => {
            setModal(null);
            setDraft(null);
          }}
        />
      )}

      <nav className="fixed inset-x-0 bottom-0 z-[70] border-t border-white/10 bg-slate-900/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto grid max-w-2xl grid-cols-5">
          {LEFT.map(item)}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setMenu((v) => !v)}
              aria-expanded={menu}
              aria-label="Lançar"
              className="-mt-6 flex h-16 w-16 items-center justify-center rounded-full shadow-xl shadow-emerald-500/30 ring-4 ring-slate-950 transition active:scale-95"
            >
              <Icon name="nav-lancar" size={64} className={`rounded-full transition-transform ${menu ? 'rotate-45' : ''}`} />
              <span className="sr-only">Lançar</span>
            </button>
          </div>
          {RIGHT.map(item)}
        </div>
      </nav>
    </>
  );
}

function LaunchModal({ kind, draft, onClose }: { kind: Kind; draft: Draft | null; onClose: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const isInv = kind === 'investment';
  const [cats, setCats] = useState<{ id: string | number; name: string; bucket: string; kind?: string }[]>([]);
  const [desc, setDesc] = useState(draft?.desc ?? '');
  const [amount, setAmount] = useState(draft?.amount ?? '');
  const [date, setDate] = useState(draft?.date ?? today());
  const [cat, setCat] = useState(draft?.cat ?? '');
  const [pay, setPay] = useState(draft?.pay ?? (kind === 'income' ? 'conta_salario' : 'credito'));
  const [total, setTotal] = useState(draft?.total ?? 1);
  const [current, setCurrent] = useState(draft?.current ?? 1);
  const [recurring, setRecurring] = useState(draft?.recurring ?? false);
  const [paid, setPaid] = useState(draft?.paid ?? true);
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [invName, setInvName] = useState(draft?.invName ?? '');
  const [bank, setBank] = useState(draft?.bank ?? '');
  const [invKind, setInvKind] = useState(draft?.invKind ?? '');
  const [liquidity, setLiquidity] = useState<'immediate' | 'maturity'>(draft?.liquidity ?? 'immediate');
  const [redeemAt, setRedeemAt] = useState(draft?.redeemAt ?? '');
  const [notes, setNotes] = useState(draft?.notes ?? '');
  const [card, setCard] = useState(draft?.card ?? '');
  const [banks, setBanks] = useState<{ id: string; name: string }[]>([]);
  const [cards, setCards] = useState<{ id: string; bank_id: string; name_on_card: string; last4: string }[]>([]);

  const parcelado = kind === 'expense' && SPLIT_PAY.includes(pay) && total > 1;
  const recorrente = kind !== 'investment' && recurring && !parcelado;

  const meta = ACTIONS.find((a) => a.kind === kind)!;

  useEffect(() => {
    if (isInv) return;
    supabase
      .from('categories')
      .select('id, name, bucket, kind')
      .order('name')
      .then(({ data }) => {
        const list = data ?? [];
        setCats(list);
        const fresh = draft?.knownCats && list.find((c) => !draft.knownCats!.includes(String(c.id)));
        if (fresh) setCat(String(fresh.id));
      });
  }, [isInv]);

  useEffect(() => {
    supabase
      .from('banks')
      .select('id, name')
      .order('name')
      .then(({ data }) => {
        const list = data ?? [];
        setBanks(list);
        const fresh = draft?.knownBanks && list.find((b) => !draft.knownBanks.includes(b.id));
        if (fresh) {
          setBank(fresh.id);
          setCard('');
        }
      });
    supabase
      .from('cards')
      .select('id, bank_id, name_on_card, last4')
      .order('created_at')
      .then(({ data }) => setCards(data ?? []));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(amount.replace(',', '.'));
    if (!isInv && !desc.trim()) return setMsg('Informe a descrição.');
    if (isInv && !invName.trim()) return setMsg('Informe o nome do investimento.');
    if (!value || value <= 0) return setMsg('Informe um valor válido.');
    if (!date) return setMsg('Informe a data.');
    if (!bank) return setMsg('Escolha o banco.');
    if (kind === 'expense' && pay === 'credito' && bankCards.length > 0 && !card) return setMsg('Escolha o cartão.');
    if (!isInv && !cat) return setMsg('Escolha uma categoria.');
    if (parcelado && current > total) return setMsg('A parcela atual não pode ser maior que o total.');
    if (isInv && liquidity === 'maturity') {
      if (!redeemAt) return setMsg('Informe a data de resgate.');
      if (redeemAt < date) return setMsg('O resgate não pode ser antes da aplicação.');
    }

    setSaving(true);
    setMsg('');
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) {
      setSaving(false);
      return setMsg('Faça login.');
    }
    const cents = Math.round(value * 100);
    const base = {
      user_id: u.user.id,
      type: kind,
      description: desc.trim(),
      amount_cents: cents,
      category_id: cat || null,
      payment_method: pay,
      bank_id: bank,
      card_id: kind === 'expense' && pay === 'credito' ? card || null : null,
      paid,
    };
    let rows: Record<string, unknown>[];
    if (isInv) {
      rows = [
        {
          user_id: u.user.id,
          name: invName.trim(),
          institution: banks.find((b) => b.id === bank)?.name ?? null,
          bank_id: bank,
          kind: invKind.trim() || null,
          amount_cents: cents,
          applied_at: date,
          liquidity,
          redeem_at: liquidity === 'maturity' ? redeemAt : null,
          notes: notes.trim() || null,
        },
      ];
    } else if (parcelado) {
      const group = crypto.randomUUID();
      rows = Array.from({ length: total - current + 1 }, (_, k) => ({
        ...base,
        date: addMonths(date, k),
        description: `${desc.trim()} (${current + k}/${total})`,
        installment_group: group,
        installment_number: current + k,
        installment_total: total,
      }));
    } else {
      rows = [{ ...base, date }];
    }
    const { error } = await supabase.from(isInv ? 'investments' : 'transactions').insert(rows);
    if (error) {
      setSaving(false);
      return setMsg(error.message);
    }
    if (recorrente) {
      const { error: e2 } = await supabase.from('recurring_transactions').insert({
        user_id: u.user.id,
        type: kind,
        description: desc.trim(),
        amount_cents: cents,
        category_id: cat,
        payment_method: pay,
        day_of_month: Number(date.slice(8, 10)),
        last_generated_month: `${date.slice(0, 7)}-01`,
        bank_id: base.bank_id,
        card_id: base.card_id,
      });
      if (e2) {
        setSaving(false);
        return setMsg('Lançado, mas falhou ao criar a recorrência: ' + e2.message);
      }
    }
    setSaving(false);

    onClose();
    const to = TARGET[kind];
    if (pathname.startsWith(to)) window.location.reload();
    else router.push(to);
  }

  function addBank() {
    const d: Draft = {
      kind,
      returnTo: pathname,
      knownBanks: banks.map((b) => b.id),
      desc,
      amount,
      date,
      cat,
      pay,
      total,
      current,
      recurring,
      paid,
      invName,
      bank,
      invKind,
      liquidity,
      redeemAt,
      notes,
      card,
    };
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    onClose();
    router.push(`/perfil/bancos?returnTo=${encodeURIComponent(pathname)}`);
  }

  function addCategory() {
    const d: Draft = {
      kind,
      returnTo: pathname,
      knownBanks: banks.map((b) => b.id),
      knownCats: cats.map((c) => String(c.id)),
      desc,
      amount,
      date,
      cat: '',
      pay,
      total,
      current,
      recurring,
      paid,
      invName,
      bank,
      invKind,
      liquidity,
      redeemAt,
      notes,
      card,
    };
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    onClose();
    router.push(`/perfil/categorias?kind=${kind}&returnTo=${encodeURIComponent(pathname)}`);
  }

  const bankCards = cards.filter((c) => c.bank_id === bank);
  const bankField = (
    <div>
      <span className={LABEL}>Banco</span>
      <select
        value={bank}
        onChange={(e) => {
          if (e.target.value === NEW_BANK) return addBank();
          setBank(e.target.value);
          setCard('');
        }}
        className={FIELD + ' appearance-none'}
      >
        <option value="" className="text-black">Selecione...</option>
        {banks.map((b) => (
          <option key={b.id} value={b.id} className="text-black">{b.name}</option>
        ))}
        <option value={NEW_BANK} className="text-black">＋ Adicionar banco</option>
      </select>
    </div>
  );
  const cardField =
    kind === 'expense' && pay === 'credito' && bankCards.length > 0 ? (
      <div>
        <span className={LABEL}>Cartão</span>
        <select value={card} onChange={(e) => setCard(e.target.value)} className={FIELD + ' appearance-none'}>
          <option value="" className="text-black">Selecione...</option>
          {bankCards.map((c) => (
            <option key={c.id} value={c.id} className="text-black">{c.name_on_card} •••• {c.last4}</option>
          ))}
        </select>
      </div>
    ) : null;

  const options =
    kind === 'income'
      ? cats.filter((c) => c.kind === 'income')
      : cats.filter((c) => c.kind !== 'income' && c.bucket !== 'investment');

  const paidLabel = kind === 'income' ? 'Recebida' : 'Paga';

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center">
      <button type="button" aria-label="Fechar" onClick={onClose} className="absolute inset-0 bg-black/70" />
      <form
        onSubmit={submit}
        className="relative max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto overflow-x-hidden rounded-t-3xl border border-white/10 bg-slate-900 p-5 text-slate-100 shadow-2xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Icon name={meta.icon} size={40} />
            <h2 className="text-lg font-bold">{meta.label}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="h-9 w-9 rounded-full text-slate-400 hover:bg-white/10">
            ✕
          </button>
        </div>

        {msg && (
          <div className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">{msg}</div>
        )}

        {isInv && (
          <div>
            <span className={LABEL}>Nome</span>
            <input value={invName} onChange={(e) => setInvName(e.target.value)} placeholder="Ex.: CDB Banco X" className={FIELD} />
          </div>
        )}

        {!isInv && (
          <div>
            <span className={LABEL}>Descrição</span>
            <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Ex.: Mercado" className={FIELD} />
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <span className={LABEL}>{parcelado ? 'Valor da parcela (R$)' : 'Valor (R$)'}</span>
            <input
              inputMode="decimal"
              placeholder="0,00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={FIELD}
              autoFocus
            />
          </div>
          <div className="min-w-0">
            <span className={LABEL}>{isInv ? 'Data da aplicação' : 'Data'}</span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={FIELD + ' min-h-[50px] [&::-webkit-date-and-time-value]:text-left'}
            />
          </div>
        </div>

        {isInv && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                {bankField}
              </div>
              <div className="min-w-0">
                <span className={LABEL}>Tipo</span>
                <input value={invKind} onChange={(e) => setInvKind(e.target.value)} placeholder="Ex.: CDB, Ações" className={FIELD} />
              </div>
            </div>

            <div>
              <span className={LABEL}>Liquidez</span>
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-white/5 p-1">
                {([['immediate', 'Imediata'], ['maturity', 'No vencimento']] as const).map(([k, v]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setLiquidity(k)}
                    className={`rounded-lg py-2 text-xs font-medium transition sm:text-sm ${liquidity === k ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
                      }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            {liquidity === 'maturity' && (
              <div>
                <span className={LABEL}>Data de resgate</span>
                <input
                  type="date"
                  min={date}
                  value={redeemAt}
                  onChange={(e) => setRedeemAt(e.target.value)}
                  className={FIELD + ' min-h-[50px] [&::-webkit-date-and-time-value]:text-left'}
                />
              </div>
            )}

            <div>
              <span className={LABEL}>Observações</span>
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Opcional" className={FIELD} />
            </div>
          </>
        )}

        {!isInv && (
          <>
            <div>
              <span className={LABEL}>Categoria</span>
              <select
                value={cat}
                onChange={(e) => {
                  if (e.target.value === '__new__') return addCategory();
                  setCat(e.target.value);
                }}
                className={FIELD + ' appearance-none'}
              >
                <option value="" className="text-black">Selecione...</option>
                {[...options, { id: '__new__', name: '＋ Adicionar categoria' }].map((c) => (
                  <option key={c.id} value={String(c.id)} className="text-black">{c.name}</option>
                ))}
              </select>
            </div>

            <div>
              <span className={LABEL}>Pagamento</span>
              <div className={`grid ${kind === 'income' ? 'grid-cols-3' : 'grid-cols-4'} gap-2 rounded-xl bg-white/5 p-1`}>
                {Object.entries(kind === 'income' ? PAY_INCOME : PAY).map(([k, v]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      setPay(k);
                      if (!SPLIT_PAY.includes(k)) {
                        setTotal(1);
                        setCurrent(1);
                      }
                    }}
                    className={`rounded-lg py-2 text-xs font-medium transition sm:text-sm ${pay === k ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
                      }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
            {bankField}
            {cardField}
            {kind === 'expense' && SPLIT_PAY.includes(pay) && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className={LABEL}>Parcelas</span>
                  <select
                    value={total}
                    onChange={(e) => {
                      const t = Number(e.target.value);
                      setTotal(t);
                      setCurrent((c) => Math.min(c, t));
                    }}
                    className={FIELD + ' appearance-none'}
                  >
                    {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n} className="text-black">
                        {n === 1 ? 'À vista (1x)' : `${n}x`}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className={LABEL}>Parcela atual</span>
                  <select
                    value={current}
                    disabled={total === 1}
                    onChange={(e) => setCurrent(Number(e.target.value))}
                    className={FIELD + ' appearance-none disabled:opacity-50'}
                  >
                    {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n} className="text-black">
                        {n} de {total}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Pago / Recebido */}
            <div className="flex items-center justify-between gap-3 rounded-xl bg-white/5 p-3">
              <div>
                <span className="text-sm font-medium">{paidLabel}</span>
                <p className="text-xs text-slate-400">
                  {paid
                    ? kind === 'income'
                      ? 'Entra nas Receitas do mês.'
                      : 'Entra nos Gastos do mês.'
                    : 'Pendente: não entra nas somas até ser marcada.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={paid}
                aria-label={paidLabel}
                onClick={() => setPaid((v) => !v)}
                className={`relative h-6 w-11 shrink-0 rounded-full transition ${paid ? 'bg-emerald-500' : 'bg-white/15'}`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${paid ? 'left-[22px]' : 'left-0.5'}`}
                />
              </button>
            </div>

            {!parcelado && (
              <div className="space-y-3 rounded-xl bg-white/5 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">{kind === 'income' ? 'Receita recorrente' : 'Despesa recorrente'}</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={recurring}
                    aria-label={kind === 'income' ? 'Receita recorrente' : 'Despesa recorrente'}
                    onClick={() => setRecurring((v) => !v)}
                    className={`relative h-6 w-11 shrink-0 rounded-full transition ${recurring ? 'bg-emerald-500' : 'bg-white/15'}`}
                  >
                    <span
                      className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${recurring ? 'left-[22px]' : 'left-0.5'}`}
                    />
                  </button>
                </div>
                {recurring && (
                  <p className="text-xs text-slate-400">
                    Será lançada todo dia {Number(date.slice(8, 10)) || '—'} de cada mês. Gerencie em Recorrentes.
                  </p>
                )}
              </div>
            )}
          </>
        )}

        <div className="flex gap-2 pt-1">
          <button
            type="submit"
            disabled={saving}
            className="flex-1 rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {saving ? 'Salvando...' : 'Lançar'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/10 px-5 text-sm text-slate-300 transition hover:bg-white/5"
          >
            Cancelar
          </button>
        </div>
      </form>
    </div>
  );
}
