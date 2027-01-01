'use client';
/*
  RODE ANTES NO SQL EDITOR:

  alter table public.recurring_transactions
    add column if not exists bank_id uuid references public.banks(id) on delete set null,
    add column if not exists card_id uuid references public.cards(id) on delete set null,
    add column if not exists variable_amount boolean not null default false;
*/
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import Icon from '@/components/Icon';
import { brl, usePrivacy } from '@/lib/privacy';
import EyeToggle from '@/components/EyeToggle';

type Cat = { id: string | number; name: string; kind?: string; bucket?: string };
type Bank = { id: string; name: string };
type CardRow = {
  id: string;
  bank_id: string;
  name_on_card: string;
  last4: string;
  parent_card_id: string | null;
};
type Rec = {
  id: string;
  description: string;
  amount_cents: number;
  category_id: string | number | null;
  payment_method: string;
  day_of_month: number;
  active: boolean;
  last_generated_month: string | null;
  type?: string;
  bank_id?: string | null;
  card_id?: string | null;
  variable_amount?: boolean | null;
  categories?: { name: string; bucket?: string } | { name: string; bucket?: string }[] | null;
};

const PAY_LABEL: Record<string, string> = {
  credito: 'Crédito',
  debito: 'Débito',
  pix: 'Pix',
  dinheiro: 'Dinheiro',
  boleto: 'Boleto',
};
const PAY_INCOME: Record<string, string> = {
  conta_salario: 'Conta salário',
  pix: 'Pix',
  dinheiro: 'Dinheiro',
};
const ALL_PAY: Record<string, string> = { ...PAY_LABEL, ...PAY_INCOME };
const CARD_PAY = ['credito', 'debito'];
const PAGE_SIZE = 10;
const pad = (n: number) => String(n).padStart(2, '0');
const monthStart = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
const fmtInput = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

function dateForDay(day: number) {
  const now = new Date();
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(Math.min(day, last))}`;
}

const input =
  'w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm placeholder:text-slate-500 outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20';
const select = input + ' appearance-none';
const label = 'mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400';

function VarToggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-white/5 px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium">Valor varia todo mês</p>
        <p className="text-xs text-slate-400">
          O valor acima é só uma estimativa. Você informa o valor real ao gerar do mês.
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Valor varia todo mês"
        onClick={() => onChange(!on)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? 'bg-emerald-500' : 'bg-white/15'}`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${on ? 'left-[22px]' : 'left-0.5'}`}
        />
      </button>
    </div>
  );
}

export default function Recorrentes() {
  usePrivacy();
  const [cats, setCats] = useState<Cat[]>([]);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [cards, setCards] = useState<CardRow[]>([]);
  const [recs, setRecs] = useState<Rec[]>([]);
  const [monthKeys, setMonthKeys] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState('');
  const [day, setDay] = useState('1');
  const [cat, setCat] = useState('');
  const [pay, setPay] = useState('credito');
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [variable, setVariable] = useState(false);
  const [msg, setMsg] = useState('');
  const [bucketFilter, setBucketFilter] = useState<'all' | 'essential' | 'free'>('all');
  const [catFilter, setCatFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [payFilter, setPayFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'date' | 'amount'>('date');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('asc');
  const [filterOpen, setFilterOpen] = useState(false);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [delRec, setDelRec] = useState<Rec | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Edição completa
  const [editRec, setEditRec] = useState<Rec | null>(null);
  const [eKind, setEKind] = useState<'expense' | 'income'>('expense');
  const [eDesc, setEDesc] = useState('');
  const [eAmount, setEAmount] = useState('');
  const [eDay, setEDay] = useState('1');
  const [eCat, setECat] = useState('');
  const [ePay, setEPay] = useState('credito');
  const [eBank, setEBank] = useState('');
  const [eCard, setECard] = useState('');
  const [eVariable, setEVariable] = useState(false);

  // Valores do mês (recorrências variáveis)
  const [varOpen, setVarOpen] = useState(false);
  const [varValues, setVarValues] = useState<Record<string, string>>({});
  const [varErr, setVarErr] = useState('');

  const start = monthStart();
  const monthLabel = new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

  const load = useCallback(async () => {
    const { data: c } = await supabase.from('categories').select('id, name, bucket, kind').order('name');
    setCats((c as Cat[]) ?? []);
    const { data: b } = await supabase.from('banks').select('id, name').order('name');
    setBanks((b as Bank[]) ?? []);
    const { data: cd } = await supabase
      .from('cards')
      .select('id, bank_id, name_on_card, last4, parent_card_id')
      .order('name_on_card');
    setCards((cd as CardRow[]) ?? []);
    const { data, error } = await supabase
      .from('recurring_transactions')
      .select('*, categories(name, bucket)')
      .order('day_of_month');
    if (error) setMsg('Erro: ' + error.message);
    else setRecs((data as Rec[]) ?? []);
    const now = new Date();
    const nextMonth = monthStart(new Date(now.getFullYear(), now.getMonth() + 1, 1));
    const { data: tx } = await supabase
      .from('transactions')
      .select('type, description')
      .gte('date', monthStart())
      .lt('date', nextMonth);
    setMonthKeys(
      new Set(
        (tx ?? []).map(
          (t: { type: string | null; description: string | null }) =>
            `${t.type ?? 'expense'}|${(t.description ?? '').trim().toLowerCase()}`
        )
      )
    );
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!msg || msg === 'Salvando...' || msg === 'Gerando...') return;
    const t = setTimeout(() => setMsg(''), 4000);
    return () => clearTimeout(t);
  }, [msg]);

  const keyOf = (r: Rec) => `${r.type ?? 'expense'}|${r.description.trim().toLowerCase()}`;
  const isDone = (r: Rec) =>
    (!!r.last_generated_month && r.last_generated_month >= start) || monthKeys.has(keyOf(r));
  const pending = recs.filter((r) => r.active && !isDone(r));
  const variablePending = pending.filter((r) => r.variable_amount);
  const fixedPending = pending.filter((r) => !r.variable_amount);
  const isInc = (r: Rec) => r.type === 'income';
  const sumOf = (list: Rec[]) => list.reduce((s, r) => s + r.amount_cents, 0) / 100;
  const activeRecs = recs.filter((r) => r.active);
  const incomeTotal = sumOf(activeRecs.filter(isInc));
  const expenseTotal = sumOf(activeRecs.filter((r) => !isInc(r)));
  const pendingInc = pending.filter(isInc).length;
  const pendingExp = pending.length - pendingInc;
  const catOptions = cats.filter((c) => (kind === 'income' ? c.kind === 'income' : c.kind !== 'income'));
  const eCatOptions = cats.filter((c) => (eKind === 'income' ? c.kind === 'income' : c.kind !== 'income'));
  const eCardOptions = cards.filter((c) => c.bank_id === eBank);

  const bankName = (id?: string | null) => banks.find((b) => b.id === id)?.name;
  const cardLabel = (id?: string | null) => {
    const c = cards.find((x) => x.id === id);
    return c ? `${c.name_on_card} •••• ${c.last4}${c.parent_card_id ? ' virtual' : ''}` : '';
  };

  function reset() {
    setDesc(''); setAmount(''); setDay('1'); setCat(''); setPay('credito'); setKind('expense');
    setVariable(false);
    setOpen(false);
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(amount.replace(',', '.'));
    if (!desc.trim()) return setMsg('Erro: informe a descrição.');
    if (!value || value <= 0) return setMsg('Erro: informe um valor válido.');
    if (!cat) return setMsg('Erro: escolha uma categoria.');
    const d = Number(day);
    if (!d || d < 1 || d > 31) return setMsg('Erro: o dia deve ser de 1 a 31.');

    setMsg('Salvando...');
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return setMsg('Erro: faça login.');
    const { error } = await supabase.from('recurring_transactions').insert({
      user_id: u.user.id,
      type: kind,
      description: desc.trim(),
      amount_cents: Math.round(value * 100),
      category_id: cat,
      payment_method: pay,
      day_of_month: d,
      variable_amount: variable,
    });
    if (error) return setMsg('Erro: ' + error.message);
    reset();
    setMsg('Salvo com sucesso ✅');
    load();
  }

  async function toggle(r: Rec) {
    const { error } = await supabase
      .from('recurring_transactions').update({ active: !r.active }).eq('id', r.id);
    if (error) return setMsg('Erro: ' + error.message);
    load();
  }

  async function removeRec() {
    if (!delRec) return;
    setDeleting(true);
    const { error } = await supabase
      .from('recurring_transactions').delete().eq('id', delRec.id);
    setDeleting(false);
    if (error) return setMsg('Erro: ' + error.message);
    setDelRec(null);
    setMsg('Recorrência removida ✅');
    load();
  }

  function openEdit(r: Rec) {
    setEditRec(r);
    setEKind(isInc(r) ? 'income' : 'expense');
    setEDesc(r.description);
    setEAmount(fmtInput(r.amount_cents));
    setEDay(String(r.day_of_month));
    setECat(r.category_id != null ? String(r.category_id) : '');
    setEPay(r.payment_method);
    setEBank(r.bank_id ?? '');
    setECard(r.card_id ?? '');
    setEVariable(!!r.variable_amount);
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editRec) return;
    const value = Number(eAmount.replace(',', '.'));
    if (!eDesc.trim()) return setMsg('Erro: informe a descrição.');
    if (!value || value <= 0) return setMsg('Erro: informe um valor válido.');
    if (!eCat) return setMsg('Erro: escolha uma categoria.');
    const d = Number(eDay);
    if (!Number.isInteger(d) || d < 1 || d > 31) return setMsg('Erro: o dia deve ser de 1 a 31.');

    const useCard = eKind === 'expense' && CARD_PAY.includes(ePay) && !!eBank && !!eCard;
    setMsg('Salvando...');
    const { error } = await supabase
      .from('recurring_transactions')
      .update({
        type: eKind,
        description: eDesc.trim(),
        amount_cents: Math.round(value * 100),
        category_id: eCat,
        payment_method: ePay,
        day_of_month: d,
        bank_id: eBank || null,
        card_id: useCard ? eCard : null,
        variable_amount: eVariable,
      })
      .eq('id', editRec.id);
    if (error) return setMsg('Erro: ' + error.message);
    setEditRec(null);
    setMsg('Recorrência atualizada ✅');
    load();
  }

  const filterCatOptions = cats.filter((c) => bucketFilter === 'all' || c.bucket === bucketFilter);
  const filteredAll = recs
    .filter((r) => {
      const c = Array.isArray(r.categories) ? r.categories[0] : r.categories;
      if (typeFilter === 'income' && !isInc(r)) return false;
      if (typeFilter === 'expense' && isInc(r)) return false;
      if (payFilter !== 'all' && r.payment_method !== payFilter) return false;
      if (bucketFilter !== 'all' && c?.bucket !== bucketFilter) return false;
      if (catFilter !== 'all' && String(r.category_id) !== catFilter) return false;
      return true;
    })
    .sort((a, b) => {
      const dir = sortDir === 'asc' ? 1 : -1;
      if (sortBy === 'amount') return (a.amount_cents - b.amount_cents) * dir;
      return (a.day_of_month - b.day_of_month) * dir;
    });
  const pageItems = filteredAll.slice(0, visible);
  const activeCount =
    (bucketFilter !== 'all' ? 1 : 0) +
    (catFilter !== 'all' ? 1 : 0) +
    (typeFilter !== 'all' ? 1 : 0) +
    (payFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'date' || sortDir !== 'asc' ? 1 : 0);
  const filtering = payFilter !== 'all' || bucketFilter !== 'all' || catFilter !== 'all' || typeFilter !== 'all';

  function clearFilters() {
    setBucketFilter('all');
    setCatFilter('all');
    setTypeFilter('all');
    setPayFilter('all');
    setSortBy('date');
    setSortDir('asc');
  }

  // Volta para os primeiros itens ao mudar filtros ou ordenação
  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [bucketFilter, catFilter, typeFilter, payFilter, sortBy, sortDir]);

  // Carrega mais ao chegar no fim da lista
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || loading || visible >= filteredAll.length) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) setVisible((v) => v + PAGE_SIZE);
      },
      { rootMargin: '200px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [visible, filteredAll.length, loading]);

  // Fecha os pop-ups com Esc
  useEffect(() => {
    if (!filterOpen && !editRec && !delRec && !varOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFilterOpen(false);
        setEditRec(null);
        setDelRec(null);
        setVarOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [filterOpen, editRec, delRec, varOpen]);

  async function generate(items: { r: Rec; cents: number }[]) {
    setMsg('Gerando...');
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return setMsg('Erro: faça login.');

    const rows = items.map(({ r, cents }) => ({
      user_id: u.user!.id,
      type: r.type ?? 'expense',
      date: dateForDay(r.day_of_month),
      description: r.description,
      amount_cents: cents,
      category_id: r.category_id,
      payment_method: r.payment_method,
      bank_id: r.bank_id ?? null,
      card_id: r.card_id ?? null,
    }));
    const { error } = await supabase.from('transactions').insert(rows);
    if (error) return setMsg('Erro: ' + error.message);

    const { error: e2 } = await supabase
      .from('recurring_transactions')
      .update({ last_generated_month: start })
      .in('id', items.map(({ r }) => r.id));
    if (e2) return setMsg('Erro: lançamentos criados, mas falhou ao marcar: ' + e2.message);

    setMsg(`${rows.length} lançamento(s) gerado(s) ✅`);
    load();
  }

  function openGenerate() {
    if (pending.length === 0) return setMsg('Nada pendente neste mês.');
    if (variablePending.length === 0) {
      generate(pending.map((r) => ({ r, cents: r.amount_cents })));
      return;
    }
    setVarValues({});
    setVarErr('');
    setVarOpen(true);
  }

  function confirmVariable(e: React.FormEvent) {
    e.preventDefault();
    const items: { r: Rec; cents: number }[] = [];
    for (const r of pending) {
      if (r.variable_amount) {
        const raw = (varValues[r.id] ?? '').trim();
        if (!raw) continue; // em branco: continua pendente
        const v = Number(raw.replace(',', '.'));
        if (!Number.isFinite(v) || v <= 0) return setVarErr(`Valor inválido em "${r.description}".`);
        items.push({ r, cents: Math.round(v * 100) });
      } else {
        items.push({ r, cents: r.amount_cents });
      }
    }
    if (items.length === 0) return setVarErr('Informe ao menos um valor.');
    setVarOpen(false);
    generate(items);
  }

  const isError = msg.startsWith('Erro');

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-2xl space-y-5 px-4 py-6 sm:px-6">
        {/* Cabeçalho */}
        <header className="flex items-center gap-2">
          <div className="mr-auto">
            <Link href="/dashboard" className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200">
              <Icon name="arrow-left" size={16} /> Dashboard
            </Link>
            <h1 className="text-2xl font-bold tracking-tight">Recorrentes</h1>
          </div>
          <EyeToggle />
          <button
            type="button"
            onClick={() => setFilterOpen(true)}
            aria-label="Filtros"
            className="relative flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-slate-900 text-slate-200 transition hover:bg-white/10"
          >
            <Icon name="acao-filtro" size={28} className="rounded-full" />
            {activeCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-500 px-1 text-[11px] font-bold text-slate-950">
                {activeCount}
              </span>
            )}
          </button>
        </header>

        {/* Aviso */}
        {msg && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm ${isError
              ? 'border-red-400/30 bg-red-500/10 text-red-300'
              : 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
              }`}
          >
            <span className="flex items-center gap-2">
              {!isError && msg !== 'Salvando...' && msg !== 'Gerando...' && <Icon name="acao-sucesso" size={20} />}
              <span>{msg.replace(/\s*✅/g, '')}</span>
            </span>
          </div>
        )}

        {/* Resumo + gerar */}
        <section className="space-y-4 rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900 to-slate-900/40 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-wide text-slate-400">Saldo mensal ativo</p>
              <p className={`mt-1 text-3xl font-bold ${incomeTotal - expenseTotal < 0 ? 'text-red-400' : ''}`}>
                {brl(incomeTotal - expenseTotal)}
              </p>
            </div>
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs capitalize text-slate-300">
              {monthLabel}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-emerald-500/10 p-3">
              <p className="text-xs text-emerald-300">Receitas</p>
              <p className="mt-0.5 font-semibold text-emerald-300">{brl(incomeTotal)}</p>
              <p className="text-[11px] text-slate-400">{pendingInc} pendente{pendingInc === 1 ? '' : 's'}</p>
            </div>
            <div className="rounded-xl bg-red-500/10 p-3">
              <p className="text-xs text-red-300">Despesas</p>
              <p className="mt-0.5 font-semibold text-red-300">{brl(expenseTotal)}</p>
              <p className="text-[11px] text-slate-400">{pendingExp} pendente{pendingExp === 1 ? '' : 's'}</p>
            </div>
          </div>

          <p className="text-[11px] text-slate-400">
            Os totais usam o valor estimado das recorrências de valor variável.
          </p>

          <button
            onClick={openGenerate}
            disabled={pending.length === 0}
            className="w-full rounded-xl bg-emerald-500 py-3.5 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
          >
            {pending.length === 0
              ? (
                <span className="inline-flex items-center justify-center gap-2">
                  <Icon name="acao-sucesso" size={20} /> Tudo gerado neste mês
                </span>
              )
              : `Gerar do mês (${pending.length} pendente${pending.length === 1 ? '' : 's'})`}
          </button>
          {variablePending.length > 0 && (
            <p className="-mt-2 text-center text-xs text-amber-200">
              {variablePending.length} com valor variável: você informa o valor ao gerar.
            </p>
          )}
        </section>

        {/* Formulário de nova recorrência */}
        {open && (
          <form
            onSubmit={add}
            className="space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-5"
          >
            <h2 className="font-semibold">Nova recorrência</h2>

            <div className="grid grid-cols-2 gap-2 rounded-xl bg-white/5 p-1">
              {(['expense', 'income'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setKind(k);
                    setCat('');
                    setPay(k === 'income' ? 'conta_salario' : 'credito');
                  }}
                  className={`rounded-lg py-2.5 text-sm font-semibold transition ${kind === k
                    ? k === 'expense'
                      ? 'bg-red-500 text-white'
                      : 'bg-emerald-500 text-slate-950'
                    : 'text-slate-300 hover:bg-white/5'
                    }`}
                >
                  {k === 'expense' ? 'Despesa' : 'Receita'}
                </button>
              ))}
            </div>

            <div>
              <span className={label}>Descrição</span>
              <input placeholder="Ex.: Netflix" value={desc}
                onChange={(e) => setDesc(e.target.value)} className={input} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className={label}>{variable ? 'Valor estimado (R$)' : 'Valor (R$)'}</span>
                <input placeholder="0,00" inputMode="decimal" value={amount}
                  onChange={(e) => setAmount(e.target.value)} className={input} />
              </div>
              <div>
                <span className={label}>Dia do mês</span>
                <input type="number" min={1} max={31} placeholder="1" value={day}
                  onChange={(e) => setDay(e.target.value)} className={input} />
              </div>
            </div>

            <VarToggle on={variable} onChange={setVariable} />

            <div>
              <span className={label}>Categoria</span>
              <select value={cat} onChange={(e) => setCat(e.target.value)} className={select}>
                <option value="" className="text-black">Selecione...</option>
                {catOptions.map((c) => (
                  <option key={c.id} value={String(c.id)} className="text-black">{c.name}</option>
                ))}
              </select>
            </div>

            <div>
              <span className={label}>Pagamento</span>
              <div className={`grid ${kind === 'income' ? 'grid-cols-3' : 'grid-cols-5'} gap-2 rounded-xl bg-white/5 p-1`}>
                {Object.entries(kind === 'income' ? PAY_INCOME : PAY_LABEL).map(([k, v]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setPay(k)}
                    className={`rounded-lg py-2 text-xs font-medium transition sm:text-sm ${pay === k ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
                      }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button type="submit"
                className="flex-1 rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400">
                Adicionar
              </button>
              <button type="button" onClick={reset}
                className="rounded-xl border border-white/10 px-5 text-sm text-slate-300 transition hover:bg-white/5">
                Cancelar
              </button>
            </div>
          </form>
        )}

        {/* Pop-up: informar valores do mês */}
        {varOpen && (
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 pb-24 backdrop-blur-sm"
            onClick={() => setVarOpen(false)}
          >
            <form
              onSubmit={confirmVariable}
              onClick={(e) => e.stopPropagation()}
              className="max-h-full w-full max-w-md space-y-4 overflow-y-auto overflow-x-hidden rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl"
            >
              <div className="flex items-center gap-3">
                <Icon name="nav-recorrentes" size={40} />
                <div className="min-w-0">
                  <h2 className="font-semibold">Valores de {monthLabel}</h2>
                  <p className="text-xs text-slate-400">
                    Informe o valor real de cada uma. Em branco, continua pendente.
                  </p>
                </div>
              </div>

              {varErr && (
                <div className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
                  {varErr}
                </div>
              )}

              <div className="space-y-3">
                {variablePending.map((r) => (
                  <div key={r.id} className="rounded-xl bg-white/5 p-3">
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <p className="min-w-0 truncate text-sm font-medium">{r.description}</p>
                      <span className="shrink-0 text-xs text-slate-400">
                        Dia {r.day_of_month} · estimado {brl(r.amount_cents / 100)}
                      </span>
                    </div>
                    <input
                      inputMode="decimal"
                      placeholder={fmtInput(r.amount_cents)}
                      value={varValues[r.id] ?? ''}
                      onChange={(e) => setVarValues((v) => ({ ...v, [r.id]: e.target.value }))}
                      className={input}
                      aria-label={`Valor de ${r.description}`}
                    />
                  </div>
                ))}
              </div>

              {fixedPending.length > 0 && (
                <p className="text-xs text-slate-400">
                  {fixedPending.length} recorrência{fixedPending.length === 1 ? '' : 's'} de valor fixo
                  {fixedPending.length === 1 ? ' será gerada' : ' serão geradas'} junto.
                </p>
              )}

              <div className="flex gap-2 pt-1">
                <button type="submit"
                  className="flex-1 rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400">
                  Gerar
                </button>
                <button type="button" onClick={() => setVarOpen(false)}
                  className="rounded-xl border border-white/10 px-5 text-sm text-slate-300 transition hover:bg-white/5">
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Pop-up de edição completa */}
        {editRec && (
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={() => setEditRec(null)}
          >
            <form
              onSubmit={saveEdit}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto overflow-x-hidden rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl"
            >
              <div className="flex items-center gap-3">
                <Icon name="nav-recorrentes" size={40} />
                <h2 className="font-semibold">Editar recorrência</h2>
              </div>

              {isError && (
                <div className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
                  {msg}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 rounded-xl bg-white/5 p-1">
                {(['expense', 'income'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      if (k === eKind) return;
                      setEKind(k);
                      setECat('');
                      setEPay(k === 'income' ? 'conta_salario' : 'credito');
                      setECard('');
                    }}
                    className={`rounded-lg py-2.5 text-sm font-semibold transition ${eKind === k
                      ? k === 'expense'
                        ? 'bg-red-500 text-white'
                        : 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:bg-white/5'
                      }`}
                  >
                    {k === 'expense' ? 'Despesa' : 'Receita'}
                  </button>
                ))}
              </div>

              <div>
                <span className={label}>Descrição</span>
                <input value={eDesc} onChange={(e) => setEDesc(e.target.value)} className={input} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className={label}>{eVariable ? 'Valor estimado (R$)' : 'Valor (R$)'}</span>
                  <input inputMode="decimal" value={eAmount}
                    onChange={(e) => setEAmount(e.target.value)} className={input} />
                </div>
                <div>
                  <span className={label}>Dia do mês</span>
                  <input type="number" min={1} max={31} value={eDay}
                    onChange={(e) => setEDay(e.target.value)} className={input} />
                </div>
              </div>
              <p className="-mt-2 text-xs text-slate-400">
                Vale para os próximos lançamentos. O que já foi gerado neste mês não muda.
              </p>

              <VarToggle on={eVariable} onChange={setEVariable} />

              <div>
                <span className={label}>Categoria</span>
                <select value={eCat} onChange={(e) => setECat(e.target.value)} className={select}>
                  <option value="" className="text-black">Selecione...</option>
                  {eCatOptions.map((c) => (
                    <option key={c.id} value={String(c.id)} className="text-black">{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <span className={label}>Pagamento</span>
                <div className={`grid ${eKind === 'income' ? 'grid-cols-3' : 'grid-cols-5'} gap-2 rounded-xl bg-white/5 p-1`}>
                  {Object.entries(eKind === 'income' ? PAY_INCOME : PAY_LABEL).map(([k, v]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setEPay(k);
                        if (!CARD_PAY.includes(k)) setECard('');
                      }}
                      className={`rounded-lg py-2 text-xs font-medium transition sm:text-sm ${ePay === k ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
                        }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className={label}>Banco</span>
                <select
                  value={eBank}
                  onChange={(e) => {
                    setEBank(e.target.value);
                    setECard('');
                  }}
                  className={select}
                >
                  <option value="" className="text-black">Nenhum</option>
                  {banks.map((b) => (
                    <option key={b.id} value={b.id} className="text-black">{b.name}</option>
                  ))}
                </select>
              </div>

              {eKind === 'expense' && CARD_PAY.includes(ePay) && eBank && (
                <div>
                  <span className={label}>Cartão</span>
                  <select value={eCard} onChange={(e) => setECard(e.target.value)} className={select}>
                    <option value="" className="text-black">Nenhum</option>
                    {eCardOptions.map((c) => (
                      <option key={c.id} value={c.id} className="text-black">
                        {c.name_on_card} •••• {c.last4}{c.parent_card_id ? ' virtual' : ''}
                      </option>
                    ))}
                  </select>
                  {eCardOptions.length === 0 && (
                    <p className="mt-1 text-xs text-slate-400">Esse banco não tem cartões cadastrados.</p>
                  )}
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button type="submit"
                  className="flex-1 rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400">
                  Salvar
                </button>
                <button type="button" onClick={() => setEditRec(null)}
                  className="rounded-xl border border-white/10 px-5 text-sm text-slate-300 transition hover:bg-white/5">
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Pop-up de remoção */}
        {delRec && (
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={() => setDelRec(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl"
            >
              <div className="flex items-center gap-3">
                <Icon name="acao-excluir" size={40} />
                <div className="min-w-0">
                  <h2 className="font-semibold">Remover recorrência?</h2>
                  <p className="truncate text-xs text-slate-400">
                    {delRec.description} · {brl(delRec.amount_cents / 100)}
                  </p>
                </div>
              </div>
              <p className="text-sm text-slate-300">
                Ela não será mais gerada nos próximos meses. Os lançamentos já criados continuam.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={removeRec}
                  disabled={deleting}
                  className="flex-1 rounded-xl bg-red-500 py-3 text-sm font-semibold text-white transition hover:bg-red-400 disabled:opacity-50"
                >
                  {deleting ? 'Removendo...' : 'Remover'}
                </button>
                <button
                  type="button"
                  onClick={() => setDelRec(null)}
                  className="rounded-xl border border-white/10 px-5 text-sm text-slate-300 transition hover:bg-white/5"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Pop-up de filtros */}
        {filterOpen && (
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={() => setFilterOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Filtros</h2>
                <button type="button" onClick={clearFilters} className="text-xs text-emerald-300 hover:underline">
                  Limpar
                </button>
              </div>

              <div>
                <span className={label}>Tipo de gasto</span>
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-white/5 p-1">
                  {([['all', 'Todos'], ['essential', 'Essencial'], ['free', 'Livre']] as const).map(([k, v]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setBucketFilter(k);
                        setCatFilter('all');
                      }}
                      className={`rounded-lg py-2 text-sm font-medium transition ${bucketFilter === k ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
                        }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className={label}>Categoria</span>
                <select
                  value={catFilter}
                  onChange={(e) => setCatFilter(e.target.value)}
                  aria-label="Filtrar por categoria"
                  className={select}
                >
                  <option value="all" className="text-black">Todas as categorias</option>
                  {filterCatOptions.map((c) => (
                    <option key={c.id} value={String(c.id)} className="text-black">{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <span className={label}>Forma de pagamento</span>
                <select
                  value={payFilter}
                  onChange={(e) => setPayFilter(e.target.value)}
                  aria-label="Filtrar por forma de pagamento"
                  className={select}
                >
                  <option value="all" className="text-black">Todas as formas</option>
                  {Object.entries(ALL_PAY).map(([k, v]) => (
                    <option key={k} value={k} className="text-black">{v}</option>
                  ))}
                </select>
              </div>

              <div>
                <span className={label}>Movimentação</span>
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-white/5 p-1">
                  {([['all', 'Todas'], ['expense', 'Despesa'], ['income', 'Receita']] as const).map(([k, v]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setTypeFilter(k)}
                      className={`rounded-lg py-2 text-sm font-medium transition ${typeFilter === k ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
                        }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className={label}>Classificar por</span>
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-white/5 p-1">
                  {([['date', 'Data'], ['amount', 'Valor']] as const).map(([k, v]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setSortBy(k)}
                      className={`rounded-lg py-2 text-sm font-medium transition ${sortBy === k ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
                        }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl bg-white/5 p-1">
                  {([['asc', sortBy === 'date' ? 'Início do mês' : 'Menor valor'], ['desc', sortBy === 'date' ? 'Fim do mês' : 'Maior valor']] as const).map(([k, v]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setSortDir(k)}
                      className={`rounded-lg py-2 text-sm font-medium transition ${sortDir === k ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
                        }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
              >
                Ver {filteredAll.length} recorrência{filteredAll.length === 1 ? '' : 's'}
              </button>
            </div>
          </div>
        )}

        {filtering && (
          <p className="text-center text-xs text-slate-400">
            {filteredAll.length} de {recs.length} recorrência{recs.length === 1 ? '' : 's'} com os filtros aplicados
          </p>
        )}

        {/* Lista */}
        <section className="space-y-3">
          {loading ? (
            [0, 1, 2].map((k) => (
              <div key={k} className="h-24 animate-pulse rounded-2xl bg-slate-900" />
            ))
          ) : (
            <>
              {pageItems.map((r) => {
                const c = Array.isArray(r.categories) ? r.categories[0] : r.categories;
                const done = isDone(r);
                const isVar = !!r.variable_amount;
                const st = !r.active
                  ? { text: 'Desativado', cls: 'bg-white/10 text-slate-300' }
                  : done
                    ? { text: 'Gerado', cls: 'bg-emerald-500/15 text-emerald-300' }
                    : isVar
                      ? { text: 'Aguardando valor', cls: 'bg-amber-500/15 text-amber-300' }
                      : { text: 'Pendente', cls: 'bg-amber-500/15 text-amber-300' };
                const bName = bankName(r.bank_id);
                const cName = cardLabel(r.card_id);
                return (
                  <article key={r.id}
                    className={`rounded-2xl border border-white/10 bg-slate-900 p-4 transition hover:border-white/20 ${r.active ? '' : 'opacity-60'
                      }`}>
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-sm font-bold text-emerald-300">
                        {pad(r.day_of_month)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="truncate font-semibold">{r.description}</h3>
                          <span className={`shrink-0 font-bold ${isInc(r) ? 'text-emerald-300' : ''}`}>
                            {isVar ? '≈ ' : ''}{isInc(r) ? '+' : ''}{brl(r.amount_cents / 100)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400">
                          Todo dia {r.day_of_month} · {c?.name ?? '—'} · {ALL_PAY[r.payment_method] ?? r.payment_method}
                        </p>
                        {(bName || cName) && (
                          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-400">
                            <Icon name={cName ? 'acao-cartao' : 'perfil-bancos'} size={14} />
                            <span className="truncate">{[bName, cName].filter(Boolean).join(' · ')}</span>
                          </p>
                        )}

                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${st.cls}`}>
                            {st.text === 'Gerado' && <Icon name="acao-sucesso" size={14} />}
                            {st.text}
                          </span>
                          {isVar && (
                            <span className="inline-flex items-center rounded-full bg-sky-500/15 px-2.5 py-1 text-xs font-medium text-sky-300">
                              Valor variável
                            </span>
                          )}
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-4">
                            <button onClick={() => openEdit(r)} className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white">
                              <Icon name="acao-editar" size={18} /> Editar
                            </button>
                            <button onClick={() => setDelRec(r)} className="inline-flex items-center gap-1.5 text-red-300 hover:text-red-200">
                              <Icon name="acao-excluir" size={18} /> Remover
                            </button>
                          </div>
                          <div className="flex items-center gap-2 text-slate-300">
                            <span>{r.active ? 'Recorrente' : 'Não recorrente'}</span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={r.active}
                              aria-label="Recorrente"
                              onClick={() => toggle(r)}
                              className={`relative h-6 w-11 shrink-0 rounded-full transition ${r.active ? 'bg-emerald-500' : 'bg-white/15'}`}
                            >
                              <span
                                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${r.active ? 'left-[22px]' : 'left-0.5'}`}
                              />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}

              {visible < filteredAll.length && (
                <div ref={sentinelRef} className="py-4 text-center text-xs text-slate-500">
                  Carregando mais...
                </div>
              )}

              {filteredAll.length === 0 && (
                <div className="rounded-2xl border border-dashed border-white/15 p-10 text-center">
                  <div className="flex justify-center"><Icon name="nav-recorrentes" size={48} /></div>
                  <p className="mt-2 font-medium">
                    {filtering ? 'Nenhuma recorrência com esses filtros' : 'Nenhuma recorrência ainda'}
                  </p>
                  <p className="text-sm text-slate-400">Suas assinaturas e contas fixas aparecerão aqui.</p>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
