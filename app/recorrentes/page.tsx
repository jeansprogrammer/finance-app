'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

type Cat = { id: string | number; name: string };
type Rec = {
  id: string;
  description: string;
  amount_cents: number;
  category_id: string | number | null;
  payment_method: string;
  day_of_month: number;
  active: boolean;
  last_generated_month: string | null;
  categories?: { name: string } | { name: string }[] | null;
};

const PAY_LABEL: Record<string, string> = {
  credito: 'Crédito',
  debito: 'Débito',
  pix: 'Pix',
  dinheiro: 'Dinheiro',
};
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
  const [msg, setMsg] = useState('');

  const start = monthStart();
  const monthLabel = new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

  const load = useCallback(async () => {
    const { data: c } = await supabase.from('categories').select('id, name').order('name');
    setCats((c as Cat[]) ?? []);
    const { data, error } = await supabase
      .from('recurring_transactions')
      .select('*, categories(name)')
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
  const pendingTotal = pending.reduce((s, r) => s + r.amount_cents, 0) / 100;
  const total = recs.filter((r) => r.active).reduce((s, r) => s + r.amount_cents, 0) / 100;

  function reset() {
    setDesc(''); setAmount(''); setDay('1'); setCat(''); setPay('credito');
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

  async function remove(id: string) {
    if (!confirm('Excluir esta recorrência? Lançamentos já gerados continuam.')) return;
    const { error } = await supabase.from('recurring_transactions').delete().eq('id', id);
    if (error) return setMsg('Erro: ' + error.message);
    setMsg('Excluído ✅');
    load();
  }

  async function generate() {
    if (pending.length === 0) return setMsg('Nada pendente neste mês.');
    setMsg('Gerando...');
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return setMsg('Erro: faça login.');

    const rows = pending.map((r) => ({
      user_id: u.user!.id,
      type: 'expense',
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
            <Link href="/dashboard" className="text-xs text-slate-400 hover:text-slate-200">
              ← Dashboard
            </Link>
            <h1 className="text-2xl font-bold tracking-tight">Recorrentes</h1>
          </div>
          <button
            onClick={() => (open ? reset() : setOpen(true))}
            className="rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
          >
            {open ? 'Fechar' : '+ Novo'}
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
            {msg}
          </div>
        )}

        {/* Resumo + gerar */}
        <section className="space-y-4 rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900 to-slate-900/40 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-wide text-slate-400">Total mensal ativo</p>
              <p className="mt-1 text-3xl font-bold">{brl(total)}</p>
            </div>
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs capitalize text-slate-300">
              {monthLabel}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-amber-500/10 p-3">
              <p className="text-xs text-amber-300">Pendente de gerar</p>
              <p className="mt-0.5 font-semibold text-amber-300">{brl(pendingTotal)}</p>
            </div>
            <div className="rounded-xl bg-emerald-500/10 p-3">
              <p className="text-xs text-emerald-300">Já gerado</p>
              <p className="mt-0.5 font-semibold text-emerald-300">{brl(total - pendingTotal)}</p>
            </div>
          </div>

          <button
            onClick={generate}
            disabled={pending.length === 0}
            className="w-full rounded-xl bg-emerald-500 py-3.5 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
          >
            {pending.length === 0
              ? 'Tudo gerado neste mês ✅'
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
                {cats.map((c) => (
                  <option key={c.id} value={String(c.id)} className="text-black">{c.name}</option>
                ))}
              </select>
            </div>

            <div>
              <span className={label}>Pagamento</span>
              <div className="grid grid-cols-4 gap-2 rounded-xl bg-white/5 p-1">
                {Object.entries(PAY_LABEL).map(([k, v]) => (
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

        {/* Lista */}
        <section className="space-y-3">
          {loading ? (
            [0, 1, 2].map((k) => (
              <div key={k} className="h-24 animate-pulse rounded-2xl bg-slate-900" />
            ))
          ) : (
            <>
              {recs.map((r) => {
                const c = Array.isArray(r.categories) ? r.categories[0] : r.categories;
                const done = !!r.last_generated_month && r.last_generated_month >= start;
                const st = !r.active
                  ? { text: 'Pausado', cls: 'bg-white/10 text-slate-300' }
                  : done
                  ? { text: 'Gerado ✅', cls: 'bg-emerald-500/15 text-emerald-300' }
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
                          <span className="shrink-0 font-bold">{brl(r.amount_cents / 100)}</span>
                        </div>
                        <p className="text-xs text-slate-400">
                          Todo dia {r.day_of_month} · {c?.name ?? '—'} · {PAY_LABEL[r.payment_method] ?? r.payment_method}
                        </p>

                        <div className="mt-2">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${st.cls}`}>
                            {st.text}
                          </span>
                        </div>

                        <div className="mt-3 flex gap-4 text-xs">
                          <button onClick={() => toggle(r)} className="text-slate-300 hover:text-white">
                            {r.active ? '⏸️ Pausar' : '▶️ Ativar'}
                          </button>
                          <button onClick={() => remove(r.id)} className="text-red-400 hover:text-red-300">
                            🗑️ Excluir
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}

              {recs.length === 0 && (
                <div className="rounded-2xl border border-dashed border-white/15 p-10 text-center">
                  <p className="text-3xl">🔁</p>
                  <p className="mt-2 font-medium">Nenhuma recorrência ainda</p>
                  <p className="text-sm text-slate-400">Toque em “+ Novo” para cadastrar uma assinatura ou conta fixa.</p>
                </div>
              )}
            </>
          )}
        </section>

        {/* Links rápidos */}
        <nav className="grid grid-cols-3 gap-2 text-center text-sm">
          {[
            { href: '/dashboard', label: 'Dashboard', icon: '📊' },
            { href: '/lancamentos', label: 'Lançamentos', icon: '🧾' },
            { href: '/metas', label: 'Metas', icon: '🎯' },
          ].map((l) => (
            <Link key={l.href} href={l.href}
              className="rounded-xl border border-white/10 bg-slate-900 p-3 transition hover:border-white/20">
              <div className="text-xl">{l.icon}</div>
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </main>
  );
}


