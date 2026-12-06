'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

const STEPS = Array.from({ length: 21 }, (_, i) => i * 5); // 0,5,...,100
const PRESETS = [
  { label: '50 / 20 / 30', e: 50, i: 20 },
  { label: '60 / 20 / 20', e: 60, i: 20 },
  { label: '50 / 30 / 20', e: 50, i: 30 },
  { label: '70 / 10 / 20', e: 70, i: 10 },
];

const brl = (n: number) =>
  n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const input =
  'w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm placeholder:text-slate-500 outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20';
const select = input + ' appearance-none';
const label = 'mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400';

export default function Metas() {
  const [income, setIncome] = useState('');
  const [e, setE] = useState(50);
  const [i, setI] = useState(20);
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const f = 100 - e - i; // sempre válido: soma = 100
  const inc = Number(income.replace(',', '.')) || 0;

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) {
        setLoading(false);
        return;
      }
      const { data } = await supabase
        .from('budget_settings')
        .select('*')
        .eq('user_id', u.user.id)
        .maybeSingle();
      if (data) {
        setIncome(String(data.monthly_income ?? ''));
        setE(data.essential_pct);
        setI(data.investment_pct);
      }
      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    if (!msg || msg === 'Salvando...') return;
    const t = setTimeout(() => setMsg(''), 4000);
    return () => clearTimeout(t);
  }, [msg]);

  // ao mudar essencial, reduz investimento se estourar 100
  function changeE(v: number) {
    setE(v);
    if (v + i > 100) setI(100 - v);
  }

  async function save() {
    setMsg('Salvando...');
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return setMsg('Erro: faça login.');
    const { error } = await supabase.from('budget_settings').upsert(
      {
        user_id: u.user.id,
        monthly_income: inc,
        essential_pct: e,
        investment_pct: i,
        free_pct: f,
      },
      { onConflict: 'user_id' }
    );
    setMsg(error ? 'Erro: ' + error.message : 'Metas salvas ✅');
  }

  const parts = [
    { key: 'essential', label: 'Essencial', icon: '🏠', pct: e, bar: 'bg-blue-500', text: 'text-blue-300', bg: 'bg-blue-500/10' },
    { key: 'investment', label: 'Investimento', icon: '📈', pct: i, bar: 'bg-emerald-500', text: 'text-emerald-300', bg: 'bg-emerald-500/10' },
    { key: 'free', label: 'Livre', icon: '🎉', pct: f, bar: 'bg-amber-500', text: 'text-amber-300', bg: 'bg-amber-500/10' },
  ];

  const isError = msg.startsWith('Erro');

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-2xl space-y-5 px-4 py-6 sm:px-6">
        {/* Cabeçalho */}
        <header>
          <Link href="/dashboard" className="text-xs text-slate-400 hover:text-slate-200">
            ← Dashboard
          </Link>
          <h1 className="text-2xl font-bold tracking-tight">Metas</h1>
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

        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((k) => (
              <div key={k} className="h-28 animate-pulse rounded-2xl bg-slate-900" />
            ))}
          </div>
        ) : (
          <>
            {/* Renda */}
            <section className="space-y-3 rounded-2xl border border-white/10 bg-slate-900 p-5">
              <div>
                <span className={label}>Renda mensal (R$)</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={income}
                  onChange={(x) => setIncome(x.target.value)}
                  className={input}
                />
              </div>
              {inc === 0 && (
                <p className="text-xs text-amber-300">
                  Informe sua renda para ver os valores de cada fatia.
                </p>
              )}
            </section>

            {/* Presets */}
            <section className="space-y-3 rounded-2xl border border-white/10 bg-slate-900 p-5">
              <h2 className="font-semibold">Divisão sugerida</h2>
              <p className="-mt-2 text-xs text-slate-400">Essencial / Investimento / Livre</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {PRESETS.map((p) => {
                  const active = p.e === e && p.i === i;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setE(p.e);
                        setI(p.i);
                      }}
                      className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                        active
                          ? 'border-emerald-400/60 bg-emerald-500 text-slate-950'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <div>
                  <span className={label}>Essencial (%)</span>
                  <select
                    value={e}
                    onChange={(x) => changeE(Number(x.target.value))}
                    className={select}
                  >
                    {STEPS.map((s) => (
                      <option key={s} value={s} className="text-black">
                        {s}%
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className={label}>Investimento (%)</span>
                  <select
                    value={i}
                    onChange={(x) => setI(Number(x.target.value))}
                    className={select}
                  >
                    {STEPS.filter((s) => s <= 100 - e).map((s) => (
                      <option key={s} value={s} className="text-black">
                        {s}%
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="text-xs text-slate-400">
                O <b className="text-amber-300">Livre</b> é calculado automaticamente: {f}%.
              </p>
            </section>

            {/* Resultado */}
            <section className="space-y-4 rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900 to-slate-900/40 p-5">
              <h2 className="font-semibold">Seu plano mensal</h2>
              <div className="flex h-3 overflow-hidden rounded-full bg-white/10">
                {parts.map((p) => (
                  <div
                    key={p.key}
                    className={`${p.bar} transition-all`}
                    style={{ width: `${p.pct}%` }}
                  />
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {parts.map((p) => (
                  <div key={p.key} className={`rounded-xl ${p.bg} p-3 text-center`}>
                    <div className="text-lg">{p.icon}</div>
                    <div className={`text-xs ${p.text}`}>{p.label}</div>
                    <div className="text-lg font-bold">{p.pct}%</div>
                    <div className="text-xs text-slate-300">{brl((inc * p.pct) / 100)}</div>
                  </div>
                ))}
              </div>
            </section>

            <button
              onClick={save}
              className="w-full rounded-xl bg-emerald-500 py-3.5 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
            >
              Salvar metas
            </button>
          </>
        )}

        {/* Links rápidos */}
        <nav className="grid grid-cols-3 gap-2 text-center text-sm">
          {[
            { href: '/dashboard', label: 'Dashboard', icon: '📊' },
            { href: '/lancamentos', label: 'Lançamentos', icon: '🧾' },
            { href: '/investimentos', label: 'Investimentos', icon: '💰' },
          ].map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="rounded-xl border border-white/10 bg-slate-900 p-3 transition hover:border-white/20"
            >
              <div className="text-xl">{l.icon}</div>
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </main>
  );
}
