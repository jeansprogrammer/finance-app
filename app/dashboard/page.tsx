'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import Image from 'next/image';



type Bucket = 'essential' | 'investment' | 'free';

const BUCKETS: { key: Bucket; label: string; icon: string; bar: string; dot: string }[] = [
  { key: 'essential', label: 'Essencial', icon: '🏠', bar: 'bg-blue-500', dot: 'bg-blue-500' },
  { key: 'investment', label: 'Investimento', icon: '📈', bar: 'bg-emerald-500', dot: 'bg-emerald-500' },
  { key: 'free', label: 'Livre', icon: '🎉', bar: 'bg-amber-500', dot: 'bg-amber-500' },
];

const brl = (n: number) =>
  n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const HREF: Record<Bucket, string> = {
  essential: '/lancamentos?bucket=essential',
  investment: '/investimentos',
  free: '/lancamentos?bucket=free',
};

type CatSlice = { name: string; bucket: Bucket; value: number };
const PALETTE = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#64748b'];

function CategoryChart({ data }: { data: CatSlice[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);

  const top = data.slice(0, 7);
  const rest = data.slice(7).reduce((s, d) => s + d.value, 0);
  const slices: CatSlice[] = rest > 0 ? [...top, { name: 'Outras', bucket: 'free', value: rest }] : top;
  const total = slices.reduce((s, d) => s + d.value, 0);
  const active = hover ?? pinned;

  if (total <= 0) {
    return (
      <section className="rounded-2xl border border-white/10 bg-slate-900 p-5 text-center">
        <h2 className="font-semibold">Gastos por categoria</h2>
        <p className="mt-2 text-sm text-slate-400">Nenhum gasto neste mês.</p>
      </section>
    );
  }

  const R = 40;
  const C = 2 * Math.PI * R;
  let acc = 0;
  const cur = active !== null ? slices[active] : null;

  return (
    <section className="space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-5">
      <h2 className="font-semibold">Gastos por categoria</h2>
      <div className="flex flex-col items-center gap-5 sm:flex-row">
        <div className="relative h-44 w-44 shrink-0">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
            <circle cx="50" cy="50" r={R} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="12" />
            {slices.map((d, i) => {
              const len = (d.value / total) * C;
              const el = (
                <circle
                  key={d.name}
                  cx="50"
                  cy="50"
                  r={R}
                  fill="none"
                  stroke={PALETTE[i % PALETTE.length]}
                  strokeWidth={active === i ? 16 : 12}
                  strokeDasharray={`${Math.max(len - 0.8, 0)} ${C}`}
                  strokeDashoffset={-acc}
                  opacity={active === null || active === i ? 1 : 0.35}
                  className="cursor-pointer transition-all duration-150"
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => setPinned(pinned === i ? null : i)}
                />
              );
              acc += len;
              return el;
            })}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
            {cur ? (
              <>
                <span className="max-w-full truncate text-xs text-slate-400">{cur.name}</span>
                <span className="text-base font-bold">{brl(cur.value)}</span>
                <span className="text-xs text-slate-400">{Math.round((cur.value / total) * 100)}%</span>
              </>
            ) : (
              <>
                <span className="text-xs text-slate-400">Total</span>
                <span className="text-base font-bold">{brl(total)}</span>
              </>
            )}
          </div>
        </div>

        <ul className="w-full flex-1 space-y-1">
          {slices.map((d, i) => (
            <li key={d.name}>
              <button
                type="button"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onClick={() => setPinned(pinned === i ? null : i)}
                className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition ${active === i ? 'bg-white/10' : 'hover:bg-white/5'
                  }`}
              >
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} />
                <span className="min-w-0 flex-1 truncate">{d.name}</span>
                <span className="text-xs text-slate-400">{Math.round((d.value / total) * 100)}%</span>
                <span className="w-24 text-right font-medium">{brl(d.value)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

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
  const [byCat, setByCat] = useState<CatSlice[]>([]);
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
        .select('amount_cents, categories(name, bucket)')
        .eq('type', 'expense')
        .gte('date', start)
        .lt('date', end);
      if (error) {
        setErr(error.message);
        setLoading(false);
        return;
      }

      const sum: Record<Bucket, number> = { essential: 0, investment: 0, free: 0 };
      const cm = new Map<string, CatSlice>();
      (tx ?? []).forEach((t: any) => {
        const c = Array.isArray(t.categories) ? t.categories[0] : t.categories;
        if (!c || c.bucket === 'investment') return;
        const v = (Number(t.amount_cents) || 0) / 100;
        if (c.bucket in sum) sum[c.bucket as Bucket] += v;
        const prev = cm.get(c.name);
        if (prev) prev.value += v;
        else cm.set(c.name, { name: c.name, bucket: c.bucket, value: v });
      });
      const { data: inv, error: invErr } = await supabase
        .from('investments')
        .select('amount_cents')
        .gte('applied_at', start)
        .lt('applied_at', end);
      if (invErr) {
        setErr(invErr.message);
        setLoading(false);
        return;
      }
      const invTotal = (inv ?? []).reduce((s: number, r: any) => s + (Number(r.amount_cents) || 0), 0) / 100;
      sum.investment = invTotal;
      if (invTotal > 0) cm.set('Investimentos', { name: 'Investimentos', bucket: 'investment', value: invTotal });
      setReal(sum);
      setByCat(Array.from(cm.values()).sort((a, b) => b.value - a.value));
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
        {/* Navbar (rola com a página; o perfil flutuante fica no BottomNav) */}
        <nav className="flex items-center justify-between">
          <Link href="/dashboard" className="flex items-center gap-2">
            <Link href="/dashboard" className="flex items-center gap-2">
              <Image src="/logo.png" alt="Finanças" width={40} height={40} className="h-10 w-10 rounded-xl object-contain" priority />
              <span className="text-lg font-bold tracking-tight">Finanças</span>
            </Link>
          </Link>
          <Link
            href="/perfil"
            aria-label="Perfil"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-800 text-xl ring-2 ring-white/20 transition hover:bg-slate-700"
          >
            👤
          </Link>

        </nav>

        <header>
          <p className="text-xs text-slate-400">Visão geral</p>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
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
            <Link href="/perfil" className="shrink-0 rounded-full bg-amber-500 px-3 py-1 font-semibold text-black">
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

            <CategoryChart data={byCat} />

            {/* Cards por categoria */}
            {BUCKETS.map(({ key, label, icon, bar }) => {
              const planned = (income * pct[key]) / 100;
              const r = real[key];
              const over = key !== 'investment' && planned > 0 && r > planned;
              const used = planned > 0 ? Math.round((r / planned) * 100) : 0;
              const width = planned > 0 ? Math.min((r / planned) * 100, 100) : 0;
              const st = status(key, planned, r);
              return (
                <Link key={key} href={HREF[key]} className="block space-y-3 rounded-2xl border border-white/10 bg-slate-900 p-4 transition hover:border-white/20 active:scale-[0.99]">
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
                </Link>
              );
            })}
          </>
        )}


      </div>
    </main>
  );
}
