'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import Icon from '@/components/Icon';

type Cat = { id: string | number; name: string; kind?: string; bucket?: string };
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
  categories?: { name: string; bucket?: string } | { name: string; bucket?: string }[] | null;
};

const PAY_LABEL: Record<string, string> = {
  credito: 'Crédito',
  debito: 'Débito',
  pix: 'Pix',
  dinheiro: 'Dinheiro',
};
const PAY_INCOME: Record<string, string> = {
  conta_salario: 'Conta salário',
  pix: 'Pix',
  dinheiro: 'Dinheiro',
};
const ALL_PAY: Record<string, string> = { ...PAY_LABEL, ...PAY_INCOME };
const PAGE_SIZE = 10;
const brl = (n: number) =>
  n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pad = (n: number) => String(n).padStart(2, '0');
const monthStart = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;

function dateForDay(day: number) {
  const now = new Date();
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(Math.min(day, last))}`;
}

const input =
  'w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm placeholder:text-slate-500 outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20';
const select = input + ' appearance-none';
const label = 'mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400';

export default function Recorrentes() {
  const [cats, setCats] = useState<Cat[]>([]);
  const [recs, setRecs] = useState<Rec[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState('');
  const [day, setDay] = useState('1');
  const [cat, setCat] = useState('');
  const [pay, setPay] = useState('credito');
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [msg, setMsg] = useState('');
  const [bucketFilter, setBucketFilter] = useState<'all' | 'essential' | 'free'>('all');
  const [catFilter, setCatFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [sortBy, setSortBy] = useState<'date' | 'amount'>('date');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('asc');
  const [filterOpen, setFilterOpen] = useState(false);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [editRec, setEditRec] = useState<Rec | null>(null);
  const [editDay, setEditDay] = useState('1');
  const [delRec, setDelRec] = useState<Rec | null>(null);
  const [deleting, setDeleting] = useState(false);

  const start = monthStart();
  const monthLabel = new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

  const load = useCallback(async () => {
    const { data: c } = await supabase.from('categories').select('id, name, bucket, kind').order('name');
    setCats((c as Cat[]) ?? []);
    const { data, error } = await supabase
      .from('recurring_transactions')
      .select('*, categories(name, bucket)')
      .order('day_of_month');
    if (error) setMsg('Erro: ' + error.message);
    else setRecs((data as Rec[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!msg || msg === 'Salvando...' || msg === 'Gerando...') return;
    const t = setTimeout(() => setMsg(''), 4000);
    return () => clearTimeout(t);
  }, [msg]);

  const pending = recs.filter(
    (r) => r.active && (!r.last_generated_month || r.last_generated_month < start)
  );
  const isInc = (r: Rec) => r.type === 'income';
  const sumOf = (list: Rec[]) => list.reduce((s, r) => s + r.amount_cents, 0) / 100;
  const activeRecs = recs.filter((r) => r.active);
  const incomeTotal = sumOf(activeRecs.filter(isInc));
  const expenseTotal = sumOf(activeRecs.filter((r) => !isInc(r)));
  const pendingInc = pending.filter(isInc).length;
  const pendingExp = pending.length - pendingInc;
  const catOptions = cats.filter((c) => (kind === 'income' ? c.kind === 'income' : c.kind !== 'income'));

  function reset() {
    setDesc(''); setAmount(''); setDay('1'); setCat(''); setPay('credito'); setKind('expense');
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
    setEditDay(String(r.day_of_month));
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editRec) return;
    const d = Number(editDay);
    if (!Number.isInteger(d) || d < 1 || d > 31) return setMsg('Erro: o dia deve ser de 1 a 31.');
    setMsg('Salvando...');
    const { error } = await supabase
      .from('recurring_transactions').update({ day_of_month: d }).eq('id', editRec.id);
    if (error) return setMsg('Erro: ' + error.message);
    setEditRec(null);
    setMsg('Dia atualizado ✅');
    load();
  }

  const filterCatOptions = cats.filter((c) => bucketFilter === 'all' || c.bucket === bucketFilter);
  const filteredAll = recs
    .filter((r) => {
      const c = Array.isArray(r.categories) ? r.categories[0] : r.categories;
      if (typeFilter === 'income' && !isInc(r)) return false;
      if (typeFilter === 'expense' && isInc(r)) return false;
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
    (sortBy !== 'date' || sortDir !== 'asc' ? 1 : 0);
  const filtering = bucketFilter !== 'all' || catFilter !== 'all' || typeFilter !== 'all';

  function clearFilters() {
    setBucketFilter('all');
    setCatFilter('all');
    setTypeFilter('all');
    setSortBy('date');
    setSortDir('asc');
  }

  // Volta para os primeiros itens ao mudar filtros ou ordenação
  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [bucketFilter, catFilter, typeFilter, sortBy, sortDir]);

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
    if (!filterOpen && !editRec && !delRec) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFilterOpen(false);
        setEditRec(null);
        setDelRec(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [filterOpen, editRec, delRec]);

  async function generate() {
    if (pending.length === 0) return setMsg('Nada pendente neste mês.');
    setMsg('Gerando...');
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return setMsg('Erro: faça login.');

    const rows = pending.map((r) => ({
      user_id: u.user!.id,
      type: r.type ?? 'expense',
      date: dateForDay(r.day_of_month),
      description: r.description,
      amount_cents: r.amount_cents,
      category_id: r.category_id,
      payment_method: r.payment_method,
    }));
    const { error } = await supabase.from('transactions').insert(rows);
    if (error) return setMsg('Erro: ' + error.message);

    const { error: e2 } = await supabase
      .from('recurring_transactions')
      .update({ last_generated_month: start })
      .in('id', pending.map((r) => r.id));
    if (e2) return setMsg('Erro: lançamentos criados, mas falhou ao marcar: ' + e2.message);

    setMsg(`${rows.length} lançamento(s) gerado(s) ✅`);
    load();
  }

  const isError = msg.startsWith('Erro');

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-2xl space-y-5 px-4 py-6 sm:px-6">
        {/* Cabeçalho */}
        <header className="flex items-center justify-between">
          <div>
            <Link href="/dashboard" className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200">
              <Icon name="arrow-left" size={16} /> Dashboard
            </Link>
            <h1 className="text-2xl font-bold tracking-tight">Recorrentes</h1>
          </div>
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
            className={`rounded-xl border px-4 py-3 text-sm ${
              isError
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

          <button
            onClick={generate}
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
        </section>

        {/* Formulário */}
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
                  className={`rounded-lg py-2.5 text-sm font-semibold transition ${
                    kind === k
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
                <span className={label}>Valor (R$)</span>
                <input placeholder="0,00" inputMode="decimal" value={amount}
                  onChange={(e) => setAmount(e.target.value)} className={input} />
              </div>
              <div>
                <span className={label}>Dia do mês</span>
                <input type="number" min={1} max={31} placeholder="1" value={day}
                  onChange={(e) => setDay(e.target.value)} className={input} />
              </div>
            </div>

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
              <div className={`grid ${kind === 'income' ? 'grid-cols-3' : 'grid-cols-4'} gap-2 rounded-xl bg-white/5 p-1`}>
                {Object.entries(kind === 'income' ? PAY_INCOME : PAY_LABEL).map(([k, v]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setPay(k)}
                    className={`rounded-lg py-2 text-xs font-medium transition sm:text-sm ${
                      pay === k ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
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

        {/* Pop-up de edição */}
        {editRec && (
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={() => setEditRec(null)}
          >
            <form
              onSubmit={saveEdit}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl"
            >
              <div className="flex items-center gap-3">
                <Icon name="nav-recorrentes" size={40} />
                <div className="min-w-0">
                  <h2 className="font-semibold">Editar recorrência</h2>
                  <p className="truncate text-xs text-slate-400">
                    {editRec.description} · {brl(editRec.amount_cents / 100)}
                  </p>
                </div>
              </div>

              <div>
                <span className={label}>Dia do mês</span>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={editDay}
                  onChange={(e) => setEditDay(e.target.value)}
                  className={input}
                  autoFocus
                />
                <p className="mt-1 text-xs text-slate-400">
                  Vale para os próximos lançamentos. O que já foi gerado neste mês não muda.
                </p>
              </div>

              <div className="flex gap-2 pt-1">
                <button type="submit"
                  className="flex-1 rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400">
                  Atualizar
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
                      className={`rounded-lg py-2 text-sm font-medium transition ${
                        bucketFilter === k ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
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
                <span className={label}>Movimentação</span>
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-white/5 p-1">
                  {([['all', 'Todas'], ['expense', 'Despesa'], ['income', 'Receita']] as const).map(([k, v]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setTypeFilter(k)}
                      className={`rounded-lg py-2 text-sm font-medium transition ${
                        typeFilter === k ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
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
                      className={`rounded-lg py-2 text-sm font-medium transition ${
                        sortBy === k ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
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
                      className={`rounded-lg py-2 text-sm font-medium transition ${
                        sortDir === k ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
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
                const done = !!r.last_generated_month && r.last_generated_month >= start;
                const st = !r.active
                  ? { text: 'Desativado', cls: 'bg-white/10 text-slate-300' }
                  : done
                  ? { text: 'Gerado', cls: 'bg-emerald-500/15 text-emerald-300' }
                  : { text: 'Pendente', cls: 'bg-amber-500/15 text-amber-300' };
                return (
                  <article key={r.id}
                    className={`rounded-2xl border border-white/10 bg-slate-900 p-4 transition hover:border-white/20 ${
                      r.active ? '' : 'opacity-60'
                    }`}>
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-sm font-bold text-emerald-300">
                        {pad(r.day_of_month)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="truncate font-semibold">{r.description}</h3>
                          <span className={`shrink-0 font-bold ${isInc(r) ? 'text-emerald-300' : ''}`}>
                            {isInc(r) ? '+' : ''}{brl(r.amount_cents / 100)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400">
                          Todo dia {r.day_of_month} · {c?.name ?? '—'} · {ALL_PAY[r.payment_method] ?? r.payment_method}
                        </p>

                        <div className="mt-2">
                          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${st.cls}`}>
                            {st.text === 'Gerado' && <Icon name="acao-sucesso" size={14} />}
                            {st.text}
                          </span>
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
