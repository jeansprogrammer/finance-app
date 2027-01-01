'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

type Bank = { id: string; name: string; purpose: string | null; pix_key: string | null };
type DbCard = { id: string; bank_id: string; name_on_card: string; last4: string; expiry: string; limit_cents: number; parent_card_id: string | null; closing_day: number | null };
type Draft = { id?: string; key: string; virtual: boolean; parentKey: string; name_on_card: string; last4: string; expiry: string; limit: string; closing: string };
type Form = { id?: string; name: string; purpose: string; pix: string; cards: Draft[] };

const FIELD =
  'w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm placeholder:text-slate-500 outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20';
const LABEL = 'mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400';
const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtExp = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};
const emptyCard = (virtual = false, parentKey = ''): Draft => ({
  key: Math.random().toString(36).slice(2),
  virtual,
  parentKey,
  name_on_card: '',
  last4: '',
  expiry: '',
  limit: '',
    closing: '',
});

export default function BancosPage() {
  const [banks, setBanks] = useState<Bank[]>([]);
  const [cards, setCards] = useState<DbCard[]>([]);
  const [used, setUsed] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<Form | null>(null);
  const [del, setDel] = useState<Bank | null>(null);
  const [copied, setCopied] = useState('');
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [returnTo, setReturnTo] = useState('');
  const router = useRouter();

  const load = useCallback(async () => {
    const n = new Date();
    const start = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-01`;
    const [b, c, t] = await Promise.all([
      supabase.from('banks').select('id, name, purpose, pix_key').order('name'),
            supabase.from('cards').select('id, bank_id, name_on_card, last4, expiry, limit_cents, parent_card_id, closing_day').order('created_at'),
      supabase
        .from('transactions')
        .select('card_id, amount_cents')
        .eq('type', 'expense')
        .eq('payment_method', 'credito')
        .not('card_id', 'is', null)
        .gte('date', start),
    ]);
    const sum: Record<string, number> = {};
    (t.data ?? []).forEach((r) => {
      sum[r.card_id as string] = (sum[r.card_id as string] ?? 0) + r.amount_cents;
    });
    setBanks(b.data ?? []);
    setCards(c.data ?? []);
    setUsed(sum);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setForm(null);
        setDel(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function openEdit(b?: Bank) {
    setMsg('');
    setForm(
      b
        ? {
            id: b.id,
            name: b.name,
            purpose: b.purpose ?? '',
            pix: b.pix_key ?? '',
            cards: cards
              .filter((c) => c.bank_id === b.id)
              .map((c) => ({
                id: c.id,
                name_on_card: c.name_on_card,
                last4: c.last4,
                expiry: c.expiry,
                limit: c.parent_card_id ? '' : (c.limit_cents / 100).toFixed(2).replace('.', ','),
                key: c.id,
                closing: c.closing_day ? String(c.closing_day) : '',
                virtual: !!c.parent_card_id,
                parentKey: c.parent_card_id ?? '',
              })),
          }
        : { name: '', purpose: '', pix: '', cards: [] },
    );
  }

  useEffect(() => {
    const r = new URLSearchParams(window.location.search).get('returnTo');
    if (r && r.startsWith('/') && !r.startsWith('//')) {
      setReturnTo(r);
      openEdit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setCard = (i: number, patch: Partial<Draft>) =>
    setForm((f) => f && { ...f, cards: f.cards.map((c, k) => (k === i ? { ...c, ...patch } : c)) });

  function setKind(i: number, virtual: boolean) {
    setForm((f) => {
      if (!f || f.cards[i].virtual === virtual) return f;
      const parent = f.cards.find((p, k) => k !== i && !p.virtual);
      return {
        ...f,
        cards: f.cards.map((c, k) =>
          k === i ? { ...c, virtual, parentKey: virtual ? parent?.key ?? '' : '', limit: virtual ? '' : c.limit } : c,
        ),
      };
    });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    if (!form.name.trim()) return setMsg('Informe o nome do banco.');
    for (const c of form.cards) {
      if (!c.name_on_card.trim()) return setMsg('Informe o nome no cartão.');
      if (!/^\d{4}$/.test(c.last4)) return setMsg('Informe os 4 últimos dígitos do cartão.');
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(c.expiry)) return setMsg('Validade no formato MM/AA.');
      if (c.virtual) {
        if (!form.cards.some((p) => !p.virtual && p.key === c.parentKey)) {
          return setMsg('Escolha o cartão principal do cartão virtual.');
        }
        continue;
      }
      const l = Number(c.limit.replace(',', '.'));
      if (!Number.isFinite(l) || l < 0 || c.limit === '') return setMsg('Informe o limite total do cartão.');

      if (c.closing !== '') {
        const d = Number(c.closing);
        if (!Number.isInteger(d) || d < 1 || d > 31) return setMsg('Dia do fechamento deve ser de 1 a 31.');
      }

    }
    setSaving(true);
    setMsg('');
    const payload = {
      name: form.name.trim(),
      purpose: form.purpose.trim() || null,
      pix_key: form.pix.trim() || null,
    };
    let bankId = form.id;
    if (bankId) {
      const { error } = await supabase.from('banks').update(payload).eq('id', bankId);
      if (error) {
        setSaving(false);
        return setMsg(error.message);
      }
    } else {
      const { data, error } = await supabase.from('banks').insert(payload).select('id').single();
      if (error || !data) {
        setSaving(false);
        return setMsg(error?.message ?? 'Erro ao salvar.');
      }
      bankId = data.id as string;
    }
    const removed = cards.filter((c) => c.bank_id === bankId && !form.cards.some((d) => d.id === c.id)).map((c) => c.id);
    if (removed.length) await supabase.from('cards').delete().in('id', removed);
    const idOf: Record<string, string> = {};
    form.cards.forEach((c) => {
      if (c.id) idOf[c.key] = c.id;
    });
    const toRow = (c: Draft) => ({
      bank_id: bankId,
      name_on_card: c.name_on_card.trim(),
      last4: c.last4,
      expiry: c.expiry,
      limit_cents: c.virtual ? 0 : Math.round(Number(c.limit.replace(',', '.')) * 100),
      parent_card_id: c.virtual ? idOf[c.parentKey] ?? null : null,
            closing_day: (() => {
        const src = c.virtual ? form.cards.find((p) => !p.virtual && p.key === c.parentKey) : c;
        return src && src.closing ? Number(src.closing) : null;
      })(),
    });
    for (const c of form.cards.filter((c) => !c.virtual)) {
      if (c.id) {
        await supabase.from('cards').update(toRow(c)).eq('id', c.id);
      } else {
        const { data, error } = await supabase.from('cards').insert(toRow(c)).select('id').single();
        if (error || !data) {
          setSaving(false);
          return setMsg(error?.message ?? 'Erro ao salvar o cartão.');
        }
        idOf[c.key] = data.id as string;
      }
    }
    const virtuals = form.cards.filter((c) => c.virtual);
    for (const c of virtuals.filter((c) => c.id)) {
      await supabase.from('cards').update(toRow(c)).eq('id', c.id!);
    }
    const fresh = virtuals.filter((c) => !c.id).map(toRow);
    if (fresh.length) {
      const { error } = await supabase.from('cards').insert(fresh);
      if (error) {
        setSaving(false);
        return setMsg(error.message);
      }
    }
    setSaving(false);
    if (returnTo && !form.id && bankId) {
      const sep = returnTo.includes('?') ? '&' : '?';
      router.push(`${returnTo}${sep}newBank=${bankId}`);
      return;
    }
    setForm(null);
    load();
  }

  async function remove() {
    if (!del) return;
    setSaving(true);
    await supabase.from('banks').delete().eq('id', del.id);
    setSaving(false);
    setDel(null);
    load();
  }

  function openCard(bankId: string) {
    router.push(`/lancamentos?pay=credito&bank=${bankId}`);
  }

  async function copy(b: Bank) {
    if (!b.pix_key) return;
    await navigator.clipboard.writeText(b.pix_key);
    setCopied(b.id);
    setTimeout(() => setCopied(''), 1500);
  }

  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 pb-8 pt-6 text-slate-100">
      <div className="flex items-center justify-between">
        <div>
          <Link href={returnTo || '/perfil'} className="text-xs text-slate-400 hover:text-slate-200">
            {returnTo ? '← Voltar' : '← Perfil'}
          </Link>
          <h1 className="text-2xl font-bold">Bancos</h1>
        </div>
        <button
          onClick={() => openEdit()}
          className="rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
        >
          + Novo banco
        </button>
      </div>

      {loading && <p className="text-sm text-slate-400">Carregando...</p>}
      {!loading && banks.length === 0 && (
        <div className="rounded-2xl border border-white/10 bg-slate-900 p-6 text-center text-sm text-slate-400">
          Nenhum banco cadastrado.
        </div>
      )}

      {banks.map((b) => (
        <section key={b.id} className="space-y-3 rounded-2xl border border-white/10 bg-slate-900 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-lg font-bold">🏦 {b.name}</h2>
              {b.purpose && <p className="text-sm text-slate-400">{b.purpose}</p>}
            </div>
            <div className="flex shrink-0 gap-2 text-xs">
              <button onClick={() => openEdit(b)} className="rounded-lg border border-white/10 px-3 py-1.5 hover:bg-white/5">Editar</button>
              <button onClick={() => setDel(b)} className="rounded-lg border border-red-400/30 px-3 py-1.5 text-red-300 hover:bg-red-500/10">Excluir</button>
            </div>
          </div>

          {b.pix_key && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-2">
              <div className="min-w-0">
                <span className={LABEL}>Chave Pix</span>
                <p className="truncate text-sm">{b.pix_key}</p>
              </div>
              <button
                onClick={() => copy(b)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  copied === b.id ? 'bg-emerald-500 text-slate-950' : 'bg-white/10 hover:bg-white/15'
                }`}
              >
                {copied === b.id ? 'Copiado ✓' : '📋 Copiar'}
              </button>
            </div>
          )}

          {cards
            .filter((c) => c.bank_id === b.id && !c.parent_card_id)
            .map((c) => {
              const virt = cards.filter((v) => v.parent_card_id === c.id);
              const u = (used[c.id] ?? 0) + virt.reduce((s, v) => s + (used[v.id] ?? 0), 0);
              const pct = c.limit_cents > 0 ? Math.min(100, (u / c.limit_cents) * 100) : 0;
              return (
                <div
                  key={c.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openCard(b.id)}
                  onKeyDown={(e) => e.key === 'Enter' && openCard(b.id)}
                  className="cursor-pointer space-y-2 rounded-xl border border-white/10 bg-slate-800/60 p-3 transition hover:border-white/20"
                >
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold">💳 •••• {c.last4}</span>
                    <span className="text-slate-400">Val. {c.expiry}</span>
                  </div>
                  <p className="text-xs uppercase tracking-wide text-slate-400">{c.name_on_card}</p>
                  {c.closing_day && <p className="text-xs text-slate-400">Fatura fecha dia {c.closing_day}</p>}
                  <div className="h-2 overflow-hidden rounded-full bg-white/10">
                    <div className={`h-full ${pct > 85 ? 'bg-red-400' : 'bg-emerald-400'}`} style={{ width: `${pct}%` }} />
                  </div>
                  <div className="flex justify-between text-xs text-slate-300">
                    <span>Utilizado: {brl(u)}</span>
                    <span>Disponível: {brl(Math.max(0, c.limit_cents - u))}</span>
                    <span>Total: {brl(c.limit_cents)}</span>
                  </div>
                  {virt.length > 0 && (
                    <div className="space-y-1.5 border-t border-white/10 pt-2">
                      <p className="text-[11px] uppercase tracking-wide text-slate-400">
                        Cartões virtuais · usam o limite acima
                      </p>
                      {virt.map((v) => (
                        <div key={v.id} className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-3 py-2 text-xs">
                          <span className="font-semibold">📱 •••• {v.last4}</span>
                          <span className="text-slate-400">Val. {v.expiry}</span>
                          <span className="text-slate-300">Usado: {brl(used[v.id] ?? 0)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
        </section>
      ))}

      {form && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center">
          <button type="button" aria-label="Fechar" onClick={() => setForm(null)} className="absolute inset-0 bg-black/70" />
          <form
            onSubmit={save}
            className="relative max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-3xl border border-white/10 bg-slate-900 p-5 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">{form.id ? 'Editar banco' : 'Novo banco'}</h2>
              <button type="button" onClick={() => setForm(null)} aria-label="Fechar" className="h-9 w-9 rounded-full text-slate-400 hover:bg-white/10">✕</button>
            </div>
            {msg && <div className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">{msg}</div>}

            <div>
              <span className={LABEL}>Nome do banco</span>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex.: Nubank" className={FIELD} autoFocus />
            </div>
            <div>
              <span className={LABEL}>Finalidade</span>
              <input value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} placeholder="Ex.: Conta salário, reserva" className={FIELD} />
            </div>
            <div>
              <span className={LABEL}>Chave Pix</span>
              <input value={form.pix} onChange={(e) => setForm({ ...form, pix: e.target.value })} placeholder="Opcional" className={FIELD} />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className={LABEL + ' mb-0'}>Cartões</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, cards: [...form.cards, emptyCard()] })}
                    className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/15"
                  >
                    + Cartão
                  </button>
                  <button
                    type="button"
                    disabled={!form.cards.some((c) => !c.virtual)}
                    onClick={() => {
                      const p = form.cards.find((c) => !c.virtual);
                      setForm({ ...form, cards: [...form.cards, emptyCard(true, p?.key ?? '')] });
                    }}
                    className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/15 disabled:opacity-40"
                  >
                    + Virtual
                  </button>
                </div>
              </div>
              {form.cards.map((c, i) => (
                <div key={c.key} className="space-y-3 rounded-xl border border-white/10 bg-white/5 p-3">
                  <div className="flex justify-between">
                    <span className="text-sm font-semibold">{c.virtual ? '📱 Cartão virtual' : '💳 Cartão físico'}</span>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, cards: form.cards.filter((x, k) => k !== i && x.parentKey !== c.key) })}
                      className="text-xs text-red-300 hover:underline"
                    >
                      Remover
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1 rounded-xl bg-white/5 p-1">
                    <button
                      type="button"
                      onClick={() => setKind(i, false)}
                      className={`rounded-lg py-2 text-xs font-semibold transition ${!c.virtual ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'}`}
                    >
                      💳 Físico
                    </button>
                    <button
                      type="button"
                      disabled={
                        !form.cards.some((p, k) => k !== i && !p.virtual) ||
                        form.cards.some((x) => x.virtual && x.parentKey === c.key)
                      }
                      onClick={() => setKind(i, true)}
                      className={`rounded-lg py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${c.virtual ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'}`}
                    >
                      📱 Virtual
                    </button>
                  </div>
                  {!c.virtual && !form.cards.some((p, k) => k !== i && !p.virtual) && (
                    <p className="text-[11px] text-slate-400">
                      Para tornar virtual, o banco precisa de outro cartão físico (o principal).
                    </p>
                  )}
                  <input value={c.name_on_card} onChange={(e) => setCard(i, { name_on_card: e.target.value.toUpperCase() })} placeholder="Nome no cartão" className={FIELD} />
                  <div className="grid grid-cols-2 gap-3">
                    <input inputMode="numeric" maxLength={4} value={c.last4} onChange={(e) => setCard(i, { last4: e.target.value.replace(/\D/g, '') })} placeholder="Últimos 4 dígitos" className={FIELD} />
                    <input inputMode="numeric" value={c.expiry} onChange={(e) => setCard(i, { expiry: fmtExp(e.target.value) })} placeholder="Validade MM/AA" className={FIELD} />
                  </div>
                  {c.virtual ? (
                    <div>
                      <span className={LABEL}>Cartão principal (limite compartilhado)</span>
                      <select
                        value={c.parentKey}
                        onChange={(e) => setCard(i, { parentKey: e.target.value })}
                        className={FIELD + ' appearance-none'}
                      >
                        <option value="" className="text-black">Selecione...</option>
                        {form.cards
                          .filter((p) => !p.virtual)
                          .map((p) => (
                            <option key={p.key} value={p.key} className="text-black">
                              {p.last4 ? `•••• ${p.last4}` : 'Cartão novo'}
                              {p.name_on_card ? ` · ${p.name_on_card}` : ''}
                            </option>
                          ))}
                      </select>
                    </div>
                  ) : (
                                        <div className="grid grid-cols-2 gap-3">
                      <input inputMode="decimal" value={c.limit} onChange={(e) => setCard(i, { limit: e.target.value })} placeholder="Limite total (R$)" className={FIELD} />
                      <input
                        inputMode="numeric"
                        maxLength={2}
                        value={c.closing}
                        onChange={(e) => setCard(i, { closing: e.target.value.replace(/\D/g, '') })}
                        placeholder="Dia do fechamento"
                        aria-label="Dia do fechamento da fatura"
                        className={FIELD}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex gap-2 pt-1">
              <button type="submit" disabled={saving} className="flex-1 rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50">
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
              <button type="button" onClick={() => setForm(null)} className="rounded-xl border border-white/10 px-5 text-sm text-slate-300 transition hover:bg-white/5">
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}

      {del && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <button type="button" aria-label="Fechar" onClick={() => setDel(null)} className="absolute inset-0 bg-black/70" />
          <div className="relative w-full max-w-sm space-y-4 rounded-3xl border border-white/10 bg-slate-900 p-5 shadow-2xl">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-red-500/15 text-lg">🗑️</span>
              <h2 className="text-lg font-bold">Excluir banco?</h2>
            </div>
            <p className="text-sm text-slate-300">
              <b>{del.name}</b> e seus cartões serão removidos. Os lançamentos continuam, mas ficam sem banco.
            </p>
            <div className="flex gap-2">
              <button onClick={remove} disabled={saving} className="flex-1 rounded-xl bg-red-500 py-3 text-sm font-semibold text-white transition hover:bg-red-400 disabled:opacity-50">
                {saving ? 'Excluindo...' : 'Excluir'}
              </button>
              <button onClick={() => setDel(null)} className="rounded-xl border border-white/10 px-5 text-sm text-slate-300 transition hover:bg-white/5">
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
