'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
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

  // monta o PDF a partir da prévia (#report)
  async function savePdf() {
    try {
      setErr('');
      const doc = new jsPDF({ unit: 'mm', format: 'a4' });
      let y = 15;
      document.querySelectorAll<HTMLElement>('#report h2, #report h3, #report p, #report table').forEach((el) => {
        if (el instanceof HTMLTableElement) {
          autoTable(doc, { html: el, startY: y, styles: { fontSize: 8 }, headStyles: { fillColor: [15, 23, 42] } });
          y = (doc as any).lastAutoTable.finalY + 8;
          return;
        }
        const size = el.tagName === 'H2' ? 16 : el.tagName === 'H3' ? 13 : 10;
        doc.setFontSize(size);
        doc.setFont('helvetica', el.tagName === 'P' ? 'normal' : 'bold');
        const lines: string[] = doc.splitTextToSize(el.innerText, 182);
        const height = lines.length * size * 0.45 + 3;
        if (y + height > 282) { doc.addPage(); y = 15; }
        doc.text(lines, 14, y);
        y += height;
      });

      const name = `relatorio-${start.slice(0, 7)}.pdf`;
      const file = new File([doc.output('blob')], name, { type: 'application/pdf' });
      if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
      } else {
        doc.save(name);
      }
    } catch (e: any) {
      if (e?.name !== 'AbortError') alert('Erro ao gerar o PDF: ' + e?.message);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 px-4 pb-28 pt-4 text-slate-100">

      <div className="mx-auto max-w-2xl space-y-4">
        <div className="space-y-4">
          <header>
            <Link href="/perfil" className="text-xs text-slate-400">← Perfil</Link>
            <h1 className="text-2xl font-bold">Relatório</h1>
          </header>

          <div className="flex items-center justify-between rounded-2xl bg-slate-900 p-2">
            <button onClick={() => shift(-1)} aria-label="Mês anterior" className="px-4 py-2">◀</button>
            <span className="font-semibold capitalize">{label}</span>
            <button onClick={() => shift(1)} aria-label="Próximo mês" className="px-4 py-2">▶</button>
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

          <button onClick={savePdf} disabled={loading || !!err || !sel.length}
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
                <Table head={['Data', 'Descrição', 'Categoria', 'Situação', 'Valor']}
                  rows={tx.map((t) => [day(t.date), t.description || '-', t.type === 'income' ? 'Receita' : catOf(t),
                    t.status === 'pending' ? 'Pendente' : 'Pago', money(t.amount_cents)])} />
              </section>
            )}

            {sel.includes('recorrentes') && (
              <section className="space-y-2">
                <h3 className="font-semibold">Recorrentes</h3>
                <p className="text-sm">
                  {rec.length} ativas · Despesas: {money(total(rec.filter((r) => r.type !== 'income')))} · Receitas: {money(total(rec.filter((r) => r.type === 'income')))}
                </p>
                <Table head={['Dia', 'Descrição', 'Tipo', 'Valor']}
                  rows={rec.map((r) => [r.day_of_month, r.description || catOf(r), r.type === 'income' ? 'Receita' : 'Despesa',
                    r.amount_cents ? money(r.amount_cents) : 'Variável'])} />
              </section>
            )}

            {sel.includes('investimentos') && (
              <section className="space-y-2">
                <h3 className="font-semibold">Investimentos</h3>
                <p className="text-sm">{inv.length} aplicações · Total: {money(total(inv))} (posição atual)</p>
                <Table head={['Nome', 'Aplicação', 'Resgate', 'Valor']}
                  rows={inv.map((i) => [i.name, day(i.applied_at), day(i.redeem_at), money(i.amount_cents)])} />
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
