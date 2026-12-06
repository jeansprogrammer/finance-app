'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

type Bucket = 'essential' | 'investment' | 'free';

const BUCKETS: { key: Bucket; label: string; icon: string; bar: string; dot: string }[] = [
  { key: 'essential', label: 'Essencial', icon: '🏠', bar: 'bg-blue-500', dot: 'bg-blue-500' },
  { key: 'investment', label: 'Investimento', icon: '📈', bar: 'bg-emerald-500', dot: 'bg-emerald-500' },
  { key: 'free', label: 'Livre', icon: '🎉', bar: 'bg-amber-500', dot: 'bg-amber-500' },
];

const brl = (n: number) =>
  n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;

export default function Dashboard() {
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [income, setIncome] = useState(0);
  const [pct, setPct] = useState<Record<Bucket, number>>({ essential: 50, investment: 20, free: 30 });
  const [real, setReal] = useState<Record<Bucket, number>>({ essential: 0, investment: 0, free: 0 });
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  useEffect(() => {
    (async () => {
      setLoading(true);
      setErr('');
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) {
        setErr('Faça login para ver o dashboard.');
        setLoading(false);
        return;
      }

      const { data: s } = await supabase
        .from('budget_settings').select('*').eq('user_id', u.user.id).maybeSingle();
      if (s) {
        setIncome(Number(s.monthly_income) || 0);
        setPct({ essential: s.essential_pct, investment: s.investment_pct, free: s.free_pct });
      }

      const start = iso(month);
      const end = iso(new Date(month.getFullYear(), month.getMonth() + 1, 1));
      const { data: tx, error } = await supabase
        .from('transactions')
        .select('amount_cents, categories(bucket)')
        .eq('type', 'expense')
        .gte('date', start)
        .lt('date', end);
      if (error) {
        setErr(error.message);
        setLoading(false);
        return;
      }

      const sum: Record<Bucket, number> = { essential: 0, investment: 0, free: 0 };
      (tx ?? []).forEach((t: any) => {
        const c = Array.isArray(t.categories) ? t.categories[0] : t.categories;
        if (c?.bucket in sum) sum[c.bucket as Bucket] += (Number(t.amount_cents) || 0) / 100;
      });
      setReal(sum);
      setLoading(false);
    })();
  }, [month]);

  const shift = (n: number) =>
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));

  const totalReal = real.essential + real.investment + real.free;
  const balance = income - totalReal;
  const scale = Math.max(income, totalReal, 1);
  const rawLabel = month.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const monthLabel = rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1);

  function status(key: Bucket, planned: number, r: number) {
    if (key === 'investment') {
      return planned > 0 && r >= planned
        ? { text: 'Meta atingida', cls: 'bg-emerald-500/15 text-emerald-300' }
        : { text: 'Em andamento', cls: 'bg-blue-500/15 text-blue-300' };
    }
    if (planned > 0 && r > planned) return { text: 'Estourou', cls: 'bg-red-500/15 text-red-300' };
    if (planned > 0 && r >= planned * 0.9) return { text: 'No limite', cls: 'bg-amber-500/15 text-amber-300' };
    return { text: 'Dentro do plano', cls: 'bg-emerald-500/15 text-emerald-300' };
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
    <div className="mx-auto max-w-2xl space-y-5 px-4 py-6 sm:px-6">
      {/* Cabeçalho */}
      <header className="flex items-center justify-between">
        <div>
          <p className="text-xs text-slate-400">Visão geral</p>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        </div>
        <Link href="/lancamentos" className="rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400">
          + Lançar
        </Link>
      </header>

      {/* Seletor de mês */}
      <div className="flex items-center justify-between rounded-full border border-white/10 bg-slate-900 p-1">
        <button onClick={() => shift(-1)} aria-label="Mês anterior"
          className="h-9 w-9 rounded-full hover:bg-white/10">◀</button>
        <span className="font-semibold">{monthLabel}</span>
        <button onClick={() => shift(1)} aria-label="Próximo mês"
          className="h-9 w-9 rounded-full hover:bg-white/10">▶</button>
      </div>

      {err && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
          {err}
        </div>
      )}

      {!err && income === 0 && !loading && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200">
          <span>Defina sua renda para ver o planejamento.</span>
          <Link href="/metas" className="shrink-0 rounded-full bg-amber-500 px-3 py-1 font-semibold text-black">
            Ir para Metas
          </Link>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-900" />
          ))}
        </div>
      ) : (
        <>
          {/* Resumo */}
          <section className="space-y-4 rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900 to-slate-900/40 p-5">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <div className="text-xs opacity-60">Renda</div>
                <div className="font-bold">{brl(income)}</div>
              </div>
              <div>
                <div className="text-xs opacity-60">Gasto</div>
                <div className="font-bold">{brl(totalReal)}</div>
              </div>
              <div>
                <div className="text-xs opacity-60">Saldo</div>
                <div className={`font-bold ${balance < 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                  {brl(balance)}
                </div>
              </div>
            </div>

            <div className="flex h-3 overflow-hidden rounded-full bg-white/10">
              {BUCKETS.map(({ key, bar }) => (
                <div key={key} className={bar}
                  style={{ width: `${(real[key] / scale) * 100}%` }} />
              ))}
            </div>
            <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs opacity-80">
              {BUCKETS.map(({ key, label, dot }) => (
                <span key={key} className="flex items-center gap-1">
                  <span className={`h-2 w-2 rounded-full ${dot}`} />
                  {label}: {brl(real[key])}
                </span>
              ))}
            </div>
          </section>

          {/* Cards por categoria */}
          {BUCKETS.map(({ key, label, icon, bar }) => {
            const planned = (income * pct[key]) / 100;
            const r = real[key];
            const over = key !== 'investment' && planned > 0 && r > planned;
            const used = planned > 0 ? Math.round((r / planned) * 100) : 0;
            const width = planned > 0 ? Math.min((r / planned) * 100, 100) : 0;
            const st = status(key, planned, r);
            return (
              <section key={key} className="space-y-3 rounded-2xl border border-white/10 bg-slate-900 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{icon}</span>
                    <b>{label}</b>
                    <span className="text-xs opacity-60">{pct[key]}% da renda</span>
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.cls}`}>
                    {st.text}
                  </span>
                </div>

                <div>
                  <div className="h-3 overflow-hidden rounded-full bg-white/10">
                    <div style={{ width: `${width}%` }}
                      className={`h-full rounded-full transition-all ${over ? 'bg-red-500' : bar}`} />
                  </div>
                  <div className="mt-1 text-right text-xs opacity-70">{used}% usado</div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <div className="text-xs opacity-60">Planejado</div>
                    <div className="font-semibold">{brl(planned)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs opacity-60">Real</div>
                    <div className={`font-semibold ${over ? 'text-red-400' : ''}`}>{brl(r)}</div>
                  </div>
                </div>

                <div className="text-sm opacity-70">
                  {key === 'investment'
                    ? (planned > 0 && r >= planned ? 'Meta do mês cumprida 🎉' : `Faltam ${brl(Math.max(planned - r, 0))} para a meta`)
                    : (over ? `Estourou ${brl(r - planned)}` : `Ainda resta ${brl(Math.max(planned - r, 0))}`)}
                </div>
              </section>
            );
          })}
        </>
      )}

      {/* Links rápidos */}
      <nav className="grid grid-cols-2 gap-2 text-center text-sm sm:grid-cols-4">
        {[
          { href: '/lancamentos', label: 'Lançamentos', icon: '🧾' },
          { href: '/recorrentes', label: 'Recorrentes', icon: '🔁' },
          { href: '/investimentos', label: 'Investimentos', icon: '💰' },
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
