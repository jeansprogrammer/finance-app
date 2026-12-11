'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import Image from 'next/image';
import Icon from '@/components/Icon';

type Bucket = 'essential' | 'investment' | 'free';

const BUCKETS: { key: Bucket; label: string; icon: string; bar: string; dot: string }[] = [
  { key: 'essential', label: 'Essencial', icon: 'bucket-essencial', bar: 'bg-blue-500', dot: 'bg-blue-500' },
  { key: 'investment', label: 'Investimento', icon: 'bucket-investimento', bar: 'bg-emerald-500', dot: 'bg-emerald-500' },
  { key: 'free', label: 'Livre', icon: 'bucket-livre', bar: 'bg-amber-500', dot: 'bg-amber-500' },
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
                className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition ${
                  active === i ? 'bg-white/10' : 'hover:bg-white/5'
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

type BankRow = { id: string; name: string };
type CardRow = {
  id: string;
  bank_id: string;
  name_on_card: string;
  last4: string;
  expiry: string;
  limit_cents: number;
  parent_card_id: string | null;
};

const CARD_THEMES = [
  'from-emerald-500 via-emerald-600 to-teal-900',
  'from-violet-500 via-purple-600 to-indigo-900',
  'from-blue-500 via-blue-600 to-indigo-900',
  'from-amber-500 via-orange-600 to-rose-900',
  'from-pink-500 via-rose-600 to-fuchsia-900',
  'from-cyan-500 via-sky-600 to-blue-900',
];
const GAP = 12;

function CardsCarousel() {
  const [banks, setBanks] = useState<BankRow[]>([]);
  const [cards, setCards] = useState<CardRow[]>([]);
  const [used, setUsed] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [idx, setIdx] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef({ down: false, moved: false, x: 0, left: 0 });

  useEffect(() => {
    (async () => {
      const n = new Date();
      const start = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-01`;
      const [b, c, t] = await Promise.all([
        supabase.from('banks').select('id, name').order('name'),
        supabase
          .from('cards')
          .select('id, bank_id, name_on_card, last4, expiry, limit_cents, parent_card_id')
          .order('created_at'),
        supabase
          .from('transactions')
          .select('card_id, amount_cents')
          .eq('type', 'expense')
          .eq('payment_method', 'credito')
          .not('card_id', 'is', null)
          .gte('date', start),
      ]);
      const sum: Record<string, number> = {};
      (t.data ?? []).forEach((r: any) => {
        sum[r.card_id] = (sum[r.card_id] ?? 0) + (Number(r.amount_cents) || 0);
      });
      setBanks((b.data as BankRow[]) ?? []);
      setCards((c.data as CardRow[]) ?? []);
      setUsed(sum);
      setLoading(false);
    })();
  }, []);

  const bankName = (id: string) => banks.find((b) => b.id === id)?.name ?? 'Banco';
  const bankIndex = (id: string) => Math.max(0, banks.findIndex((b) => b.id === id));
  const list = [...cards].sort(
    (a, b) =>
      bankName(a.bank_id).localeCompare(bankName(b.bank_id)) ||
      Number(!!a.parent_card_id) - Number(!!b.parent_card_id)
  );

  const step = () => {
    const first = ref.current?.children[0] as HTMLElement | undefined;
    return first ? first.offsetWidth + GAP : 1;
  };

  function goTo(i: number) {
    const el = ref.current;
    if (!el || list.length === 0) return;
    const k = Math.min(Math.max(i, 0), list.length - 1);
    el.scrollTo({ left: k * step(), behavior: 'smooth' });
    setIdx(k);
  }

  function onScroll() {
    const el = ref.current;
    if (!el || drag.current.down) return;
    setIdx(Math.min(Math.max(Math.round(el.scrollLeft / step()), 0), list.length - 1));
  }

  // Arrastar com o mouse (no toque, o scroll nativo já funciona)
  function onMouseDown(e: React.MouseEvent) {
    const el = ref.current;
    if (!el) return;
    drag.current = { down: true, moved: false, x: e.clientX, left: el.scrollLeft };
    el.style.scrollSnapType = 'none';
  }
  function onMouseMove(e: React.MouseEvent) {
    const el = ref.current;
    if (!el || !drag.current.down) return;
    const dx = e.clientX - drag.current.x;
    if (Math.abs(dx) > 5) drag.current.moved = true;
    el.scrollLeft = drag.current.left - dx;
  }
  function endDrag() {
    const el = ref.current;
    if (!el || !drag.current.down) return;
    drag.current.down = false;
    el.style.scrollSnapType = '';
    if (drag.current.moved) goTo(Math.round(el.scrollLeft / step()));
    setTimeout(() => {
      drag.current.moved = false;
    }, 0);
  }

  function onCardClick() {
    if (drag.current.moved || list.length < 2) return;
    goTo(idx + 1 >= list.length ? 0 : idx + 1);
  }

  const brlC = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  return (
    <section className="space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Meus cartões</h2>
        {list.length > 0 && (
          <span className="text-xs text-slate-400">
            {idx + 1} de {list.length}
          </span>
        )}
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-white/5" />
      ) : list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center">
          <div className="flex justify-center"><Icon name="acao-cartao" size={48} /></div>
          <p className="mt-2 text-sm font-medium">Nenhum cartão cadastrado</p>
          <p className="text-xs text-slate-400">Cadastre seus bancos e cartões para vê-los aqui.</p>
        </div>
      ) : (
        <>
          <div
            ref={ref}
            onScroll={onScroll}
            onMouseDown={onMouseDown}
            onMouseMove={onMouseMove}
            onMouseUp={endDrag}
            onMouseLeave={endDrag}
            className="relative flex cursor-grab select-none snap-x snap-mandatory gap-3 overflow-x-auto after:w-[40%] after:shrink-0 after:content-[''] active:cursor-grabbing [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {list.map((c) => {
              const virtual = !!c.parent_card_id;
              const parent = virtual ? cards.find((p) => p.id === c.parent_card_id) : null;
              const u = virtual
                ? used[c.id] ?? 0
                : (used[c.id] ?? 0) +
                  cards.filter((v) => v.parent_card_id === c.id).reduce((s, v) => s + (used[v.id] ?? 0), 0);
              const pct = !virtual && c.limit_cents > 0 ? Math.min(100, (u / c.limit_cents) * 100) : 0;
              return (
                <div
                  key={c.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Cartão ${bankName(c.bank_id)} final ${c.last4}. Toque para ver o próximo`}
                  onClick={onCardClick}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight' || e.key === 'Enter') onCardClick();
                    if (e.key === 'ArrowLeft') goTo(idx - 1);
                  }}
                  style={{ color: '#fff' }}
                  className={`relative flex aspect-[1.586/1] w-[57%] min-w-[220px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-xl bg-gradient-to-br p-3 shadow-lg shadow-black/30 ${
                    CARD_THEMES[bankIndex(c.bank_id) % CARD_THEMES.length]
                  }`}
                >
                  <div className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-black/10" />
                  <div className="pointer-events-none absolute -bottom-10 -left-6 h-28 w-28 rounded-full bg-black/10" />

                  <div className="relative flex items-start justify-between gap-2">
                    <span className="truncate text-sm font-bold tracking-tight">{bankName(c.bank_id)}</span>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/25 px-2 py-0.5 text-[9px] font-semibold">
                      {virtual ? (
                        <>
                          <Icon name="acao-celular" size={12} /> Virtual
                        </>
                      ) : (
                        'Crédito'
                      )}
                    </span>
                  </div>

                  <div className="relative space-y-2">
                    <div className="h-5 w-7 rounded bg-amber-300/90 shadow-inner" />
                    <p className="font-mono text-xs tracking-[0.12em] sm:text-sm">•••• •••• •••• {c.last4}</p>
                  </div>

                  <div className="relative space-y-2">
                    <div className="flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[7px] uppercase tracking-wider opacity-70">Nome</p>
                        <p className="truncate text-[10px] font-semibold uppercase">{c.name_on_card}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-[7px] uppercase tracking-wider opacity-70">Validade</p>
                        <p className="text-[10px] font-semibold">{c.expiry}</p>
                      </div>
                    </div>
                    {virtual ? (
                      <p className="text-[9px] leading-tight opacity-80">
                        Usa o limite do cartão •••• {parent?.last4 ?? '—'} · Usado {brlC(u)}
                      </p>
                    ) : (
                      <div>
                        <div className="h-1 overflow-hidden rounded-full bg-black/25">
                          <div className="h-full rounded-full" style={{ width: `${pct}%`, background: '#fff' }} />
                        </div>
                        <div className="mt-0.5 flex justify-between text-[9px] opacity-85">
                          <span>Usado {brlC(u)}</span>
                          <span>Disp. {brlC(Math.max(0, c.limit_cents - u))}</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {list.length > 1 && (
            <div className="flex justify-center gap-1.5">
              {list.map((c, i) => (
                <button
                  key={c.id}
                  type="button"
                  aria-label={`Ir para o cartão ${i + 1}`}
                  onClick={() => goTo(i)}
                  className={`h-1.5 rounded-full transition-all ${
                    i === idx ? 'w-5 bg-emerald-400' : 'w-1.5 bg-white/20'
                  }`}
                />
              ))}
            </div>
          )}
        </>
      )}

      <Link
        href="/perfil/bancos"
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 py-3 text-center text-sm font-semibold transition hover:bg-white/10"
      >
        <Icon name="perfil-bancos" size={22} /> Ir para bancos e cartões
      </Link>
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
            <Image src="/logo.png" alt="Finanças" width={40} height={40} className="h-10 w-10 rounded-xl object-contain" priority />
            <span className="text-lg font-bold tracking-tight">Finanças</span>
          </Link>
          <Link
            href="/perfil"
            aria-label="Perfil"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-800 text-xl ring-2 ring-white/20 transition hover:bg-slate-700"
          >
            <Icon name="nav-perfil" size={44} className="rounded-full" />
          </Link>
        </nav>

        <header>
          <p className="text-xs text-slate-400">Visão geral</p>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        </header>

        {/* Seletor de mês */}
        <div className="flex items-center justify-between rounded-full border border-white/10 bg-slate-900 p-1">
          <button onClick={() => shift(-1)} aria-label="Mês anterior"
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"><Icon name="arrow-left" size={24} /></button>
          <span className="font-semibold">{monthLabel}</span>
          <button onClick={() => shift(1)} aria-label="Próximo mês"
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"><Icon name="arrow-right" size={24} /></button>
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

            <CardsCarousel />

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
                      <Icon name={icon} size={32} />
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
