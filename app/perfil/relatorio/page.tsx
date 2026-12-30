'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
// ajuste se o seu cliente Supabase estiver em outro caminho
import { supabase } from '@/lib/supabase';
import { brl, usePrivacy } from '@/lib/privacy';

const SECTIONS = { dashboard: 'Dashboard', lancamentos: 'Lançamentos', recorrentes: 'Recorrentes', investimentos: 'Investimentos' };
type Key = keyof typeof SECTIONS;

const money = (c: number) => brl((Number(c) || 0) / 100);
const day = (d?: string) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '-');
const total = (l: any[]) => l.reduce((s, x) => s + (Number(x.amount_cents) || 0), 0);
const catOf = (x: any) => x.categories?.name ?? 'Sem categoria';

function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  if (!rows.length) return <p className="text-sm text-slate-500">Nada para mostrar.</p>;
  return (
    <table className="w-full text-left text-xs">
      <thead>
        <tr className="border-b border-slate-300">{head.map((h) => <th key={h} className="py-1 pr-2">{h}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-b border-slate-100">{r.map((c, j) => <td key={j} className="py-1 pr-2">{c}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Relatorio() {
  const { hidden, toggle } = usePrivacy();
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [full, setFull] = useState(false);
  const [sel, setSel] = useState<Key[]>(Object.keys(SECTIONS) as Key[]);
  const [data, setData] = useState<{ tx: any[]; rec: any[]; inv: any[] }>({ tx: [], rec: [], inv: [] });
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  const start = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}-01`;
  const label = month.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.all([
      supabase.from('transactions').select('*, categories(name, bucket)').eq('ref_month', start).order('date'),
      supabase.from('recurring_transactions').select('*, categories(name, bucket)').eq('active', true).order('day_of_month'),
      supabase.from('investments').select('*').order('applied_at'),
    ]).then(([t, r, i]) => {
      if (!alive) return;
      setErr(t.error?.message ?? r.error?.message ?? i.error?.message ?? '');
      setData({ tx: t.data ?? [], rec: r.data ?? [], inv: i.data ?? [] });
      setLoading(false);
    });
    return () => { alive = false; };
  }, [start]);

  const { tx, rec, inv } = data;
  const paid = tx.filter((t) => t.status !== 'pending');
  const inc = total(paid.filter((t) => t.type === 'income'));
  const exp = total(paid.filter((t) => t.type !== 'income'));
  const pend = tx.filter((t) => t.status === 'pending');
  const byCat: Record<string, number> = {};
  paid.filter((t) => t.type !== 'income').forEach((t) => {
    byCat[catOf(t)] = (byCat[catOf(t)] ?? 0) + (Number(t.amount_cents) || 0);
  });
  const all = sel.length === Object.keys(SECTIONS).length;

  return (
    <main className="min-h-screen bg-slate-950 px-4 pb-28 pt-4 text-slate-100">
      <style>{`@media print {
        body * { visibility: hidden; }
        #report, #report * { visibility: visible; }
        #report { position: absolute; left: 0; top: 0; width: 100%; }
        main { padding: 0 !important; background: #fff !important; }
        tr { break-inside: avoid; }
      }`}</style>

      <div className="mx-auto max-w-2xl space-y-4">
        <div className="space-y-4 print:hidden">
          <header>
            <Link href="/perfil" className="text-xs text-slate-400">← Perfil</Link>
            <h1 className="text-2xl font-bold">Relatório</h1>
          </header>

          <div className="flex items-center justify-between rounded-2xl bg-slate-900 p-2">
            <button onClick={() => shift(-1)} aria-label="Mês anterior" className="px-4 py-2">◀</button>
            <span className="font-semibold capitalize">{label}</span>
            <button onClick={() => shift(1)} aria-label="Próximo mês" className="px-4 py-2">▶</button>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-xl bg-white/5 p-1">
            {[false, true].map((v) => (
              <button key={String(v)} onClick={() => setFull(v)}
                className={`rounded-lg py-2 text-sm ${full === v ? 'bg-emerald-500 font-semibold text-slate-950' : ''}`}>
                {v ? 'Completo' : 'Essencial'}
              </button>
            ))}
          </div>

          <div className="space-y-2 rounded-2xl bg-slate-900 p-4 text-sm">
            <label className="flex gap-3 font-semibold">
              <input type="checkbox" checked={all} onChange={() => setSel(all ? [] : (Object.keys(SECTIONS) as Key[]))} />
              Marcar todas
            </label>
            {(Object.keys(SECTIONS) as Key[]).map((k) => (
              <label key={k} className="flex gap-3">
                <input type="checkbox" checked={sel.includes(k)}
                  onChange={() => setSel(sel.includes(k) ? sel.filter((s) => s !== k) : [...sel, k])} />
                {SECTIONS[k]}
              </label>
            ))}
            <label className="flex gap-3 border-t border-white/10 pt-2">
              <input type="checkbox" checked={hidden} onChange={toggle} />
              Ocultar valores
            </label>
          </div>

          <button onClick={() => window.print()} disabled={loading || !!err || !sel.length}
            className="w-full rounded-xl bg-emerald-500 py-3 font-semibold text-slate-950 disabled:opacity-50">
            {loading ? 'Carregando...' : 'Salvar em PDF'}
          </button>
          {err && <p className="text-sm text-red-400">Erro: {err}</p>}
        </div>

        {!loading && !err && (
          <div id="report" className="space-y-5 rounded-2xl bg-white p-5 text-slate-900">
            <h2 className="text-lg font-bold capitalize">Relatório de {label}</h2>

            {sel.includes('dashboard') && (
              <section className="space-y-2">
                <h3 className="font-semibold">Dashboard</h3>
                <p className="text-sm">
                  Receitas: {money(inc)} · Gastos: {money(exp)} · Saldo: {money(inc - exp)}<br />
                  A pagar: {money(total(pend.filter((t) => t.type !== 'income')))} · A receber: {money(total(pend.filter((t) => t.type === 'income')))}
                </p>
                <Table head={['Categoria', 'Gasto']}
                  rows={Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([n, v]) => [n, money(v)])} />
              </section>
            )}

            {sel.includes('lancamentos') && (
              <section className="space-y-2">
                <h3 className="font-semibold">Lançamentos</h3>
                <p className="text-sm">{tx.length} lançamentos · {pend.length} pendentes</p>
                {full && (
                  <Table head={['Data', 'Descrição', 'Categoria', 'Situação', 'Valor']}
                    rows={tx.map((t) => [day(t.date), t.description || '-', t.type === 'income' ? 'Receita' : catOf(t),
                      t.status === 'pending' ? 'Pendente' : 'Pago', money(t.amount_cents)])} />
                )}
              </section>
            )}

            {sel.includes('recorrentes') && (
              <section className="space-y-2">
                <h3 className="font-semibold">Recorrentes</h3>
                <p className="text-sm">
                  {rec.length} ativas · Despesas: {money(total(rec.filter((r) => r.type !== 'income')))} · Receitas: {money(total(rec.filter((r) => r.type === 'income')))}
                </p>
                {full && (
                  <Table head={['Dia', 'Descrição', 'Tipo', 'Valor']}
                    rows={rec.map((r) => [r.day_of_month, r.description || catOf(r), r.type === 'income' ? 'Receita' : 'Despesa',
                      r.amount_cents ? money(r.amount_cents) : 'Variável'])} />
                )}
              </section>
            )}

            {sel.includes('investimentos') && (
              <section className="space-y-2">
                <h3 className="font-semibold">Investimentos</h3>
                <p className="text-sm">{inv.length} aplicações · Total: {money(total(inv))} (posição atual)</p>
                {full && (
                  <Table head={['Nome', 'Aplicação', 'Resgate', 'Valor']}
                    rows={inv.map((i) => [i.name, day(i.applied_at), day(i.redeem_at), money(i.amount_cents)])} />
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
