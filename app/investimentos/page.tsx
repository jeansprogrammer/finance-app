'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import Icon from '@/components/Icon';
import { brl, usePrivacy } from '@/lib/privacy';
import EyeToggle from '@/components/EyeToggle';

type Inv = {
  id: string;
  name: string;
  institution: string | null;
  kind: string | null;
  amount_cents: number;
  applied_at: string;
  liquidity: 'immediate' | 'maturity';
  redeem_at: string | null;
  notes: string | null;
  bank_id: string | null;
  redeemed_at?: string | null;
};

type Bank = { id: string; name: string };

const ALERT_DAYS = 30;
const fmt = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('pt-BR');
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const daysUntil = (d: string) =>
  Math.round(
    (new Date(d + 'T00:00:00').getTime() - new Date(todayStr() + 'T00:00:00').getTime()) / 86400000
  );

const input =
  'w-full rounded-xl border border-white/10 bg-white/5 min-h-[46px] min-w-0 max-w-full appearance-none px-4 py-3 text-base sm:text-sm placeholder:text-slate-500 outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20';
const label = 'mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400';

export default function Investimentos() {
  usePrivacy();
  const [items, setItems] = useState<Inv[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [banks, setBanks] = useState<Bank[]>([]);
  const [bankId, setBankId] = useState('');
  const [kind, setKind] = useState('');
  const [amount, setAmount] = useState('');
  const [applied, setApplied] = useState('');
  const [liq, setLiq] = useState<'immediate' | 'maturity'>('immediate');
  const [redeem, setRedeem] = useState('');
  const [notes, setNotes] = useState('');
  const [msg, setMsg] = useState('');
  const [delTarget, setDelTarget] = useState<Inv | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const DRAFT_KEY = 'draft:investimento';
  const pendingBanks = useRef<string[] | null>(null);
  const [mode, setMode] = useState<'edit' | 'redeem' | 'reapply'>('edit');
  const [redeemedOn, setRedeemedOn] = useState('');

  function goAddBank() {
    sessionStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        editing, name, bankId, kind, amount, applied, liq, redeem, notes, mode, redeemedOn,
        banksBefore: banks.map((b) => b.id),
      })
    );
    router.push('/perfil/bancos?returnTo=' + encodeURIComponent('/investimentos'));
  }

  const load = useCallback(async () => {
    const [inv, bk] = await Promise.all([
      supabase.from('investments').select('*').order('applied_at', { ascending: false }),
      supabase.from('banks').select('id, name').order('name'),
    ]);
    if (inv.error) setMsg('Erro: ' + inv.error.message);
    else setItems((inv.data as Inv[]) ?? []);
    if (bk.error) setMsg('Erro: ' + bk.error.message);
    else setBanks((bk.data as Bank[]) ?? []);
  }, []);

  useEffect(() => {
    setApplied(todayStr());
    load();
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return;
    sessionStorage.removeItem(DRAFT_KEY);
    try {
      const d = JSON.parse(raw);
      setEditing(d.editing ?? null);
      setName(d.name ?? '');
      setBankId(d.bankId ?? '');
      setKind(d.kind ?? '');
      setAmount(d.amount ?? '');
      setApplied(d.applied || todayStr());
      setLiq(d.liq ?? 'immediate');
      setRedeem(d.redeem ?? '');
      setNotes(d.notes ?? '');
      setMode(d.mode ?? 'edit');
      setRedeemedOn(d.redeemedOn ?? '');
      pendingBanks.current = d.banksBefore ?? [];
      setOpen(true);
    } catch { }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  // Seleciona automaticamente o banco recém-cadastrado ao voltar
  useEffect(() => {
    if (!pendingBanks.current || banks.length === 0) return;
    const novo = banks.find((b) => !pendingBanks.current!.includes(b.id));
    if (novo) setBankId(novo.id);
    pendingBanks.current = null;
  }, [banks]);

  useEffect(() => {
    if (!msg || msg === 'Salvando...') return;
    const t = setTimeout(() => setMsg(''), 4000);
    return () => clearTimeout(t);
  }, [msg]);

  function reset() {
    setMode('edit');
    setEditing(null);
    setName('');
    setBankId('');
    setKind('');
    setAmount('');
    setApplied(todayStr());
    setLiq('immediate');
    setRedeem('');
    setNotes('');
    setOpen(false);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(amount.replace(',', '.'));
    if (!name.trim()) return setMsg('Erro: informe o nome.');
    if (!bankId) return setMsg('Erro: selecione o banco.');
    if (!value || value <= 0) return setMsg('Erro: informe um valor válido.');
    if (liq === 'maturity') {
      if (!redeem) return setMsg('Erro: informe a data de resgate.');
      if (redeem < applied) return setMsg('Erro: o resgate não pode ser antes da aplicação.');
    }
    if (mode === 'redeem' && (!redeemedOn || redeemedOn < applied)) return setMsg('Erro: informe uma data de resgate válida.');
    setMsg('Salvando...');

    const payload = {
      name: name.trim(),
      bank_id: bankId,
      institution: banks.find((b) => b.id === bankId)?.name ?? null,
      kind: kind.trim() || null,
      amount_cents: Math.round(value * 100),
      applied_at: applied,
      liquidity: liq,
      redeem_at: liq === 'maturity' ? redeem : null,
      notes: notes.trim() || null,
      ...(mode === 'redeem' ? { redeemed_at: redeemedOn } : mode === 'reapply' ? { redeemed_at: null } : {}),
    };

    const { error } =
      editing !== null
        ? await supabase.from('investments').update(payload).eq('id', editing)
        : await supabase.from('investments').insert(payload);
    if (error) return setMsg('Erro: ' + error.message);

    setMsg('Salvo com sucesso ✅');
    reset();
    load();
  }

  function edit(i: Inv) {
    setEditing(i.id);
    setMode('edit');
    setName(i.name);
    setBankId(i.bank_id ?? '');
    setKind(i.kind ?? '');
    setAmount(String(i.amount_cents / 100));
    setApplied(i.applied_at);
    setLiq(i.liquidity);
    setRedeem(i.redeem_at ?? '');
    setNotes(i.notes ?? '');
    setOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function act(i: Inv, m: 'redeem' | 'reapply') {
    edit(i);
    setMode(m);
    if (m === 'redeem') setRedeemedOn(todayStr());
    else {
      setApplied(todayStr());
      setRedeem('');
    }
  }

  async function confirmRemove() {
    if (!delTarget) return;
    setBusy(true);
    const { error } = await supabase.from('investments').delete().eq('id', delTarget.id);
    setBusy(false);
    setDelTarget(null);
    if (error) return setMsg('Erro: ' + error.message);
    setMsg('Excluído ✅');
    load();
  }

  useEffect(() => {
    if (!open && !delTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (delTarget) {
        if (!busy) setDelTarget(null);
      } else {
        reset();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const bankName = (i: Inv) =>
    banks.find((b) => b.id === i.bank_id)?.name ?? i.institution;

  const isLocked = (i: Inv) =>
    !i.redeemed_at && i.liquidity === 'maturity' && !!i.redeem_at && daysUntil(i.redeem_at) > 0;

  const total = items.filter((i) => !i.redeemed_at).reduce((s, i) => s + i.amount_cents, 0);
  const locked = items.filter(isLocked).reduce((s, i) => s + i.amount_cents, 0);
  const available = total - locked;
  const lockedPct = total > 0 ? Math.round((locked / total) * 100) : 0;

  const upcoming = items
    .filter((i) => !i.redeemed_at && i.liquidity === 'maturity' && i.redeem_at)
    .map((i) => ({ i, d: daysUntil(i.redeem_at as string) }))
    .filter((x) => x.d <= ALERT_DAYS)
    .sort((a, b) => a.d - b.d);

  const dueText = (d: number) =>
    d < 0 ? `venceu há ${-d} dia(s)` : d === 0 ? 'vence hoje' : `em ${d} dia(s)`;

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
            <h1 className="text-2xl font-bold tracking-tight">Investimentos</h1>
          </div>
          <EyeToggle />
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
              {!isError && msg !== 'Salvando...' && <Icon name="acao-sucesso" size={20} />}
              <span>{msg.replace(/\s*✅/g, '')}</span>
            </span>
          </div>
        )}

        {/* Resumo */}
        <section className="rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900 to-slate-900/40 p-5">
          <p className="text-xs uppercase tracking-wide text-slate-400">Total aplicado</p>
          <p className="mt-1 text-3xl font-bold">{brl(total / 100)}</p>

          <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-amber-400 transition-all"
              style={{ width: `${lockedPct}%` }}
            />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-emerald-500/10 p-3">
              <p className="flex items-center gap-1.5 text-xs text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400" /> Disponível
              </p>
              <p className="mt-0.5 font-semibold text-emerald-300">{brl(available / 100)}</p>
            </div>
            <div className="rounded-xl bg-amber-500/10 p-3">
              <p className="flex items-center gap-1.5 text-xs text-amber-300">
                <span className="h-2 w-2 rounded-full bg-amber-400" /> Preso ({lockedPct}%)
              </p>
              <p className="mt-0.5 font-semibold text-amber-300">{brl(locked / 100)}</p>
            </div>
          </div>
        </section>

        {/* Resgates próximos */}
        {upcoming.length > 0 && (
          <section className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-300">
              <Icon name="acao-lembrete" size={20} /> Resgates nos próximos {ALERT_DAYS} dias
            </h2>
            <ul className="space-y-1.5">
              {upcoming.map(({ i, d }) => (
                <li key={i.id} className="flex justify-between gap-3 text-sm">
                  <span className="truncate">
                    {i.name} · <span className="text-slate-300">{brl(i.amount_cents / 100)}</span>
                  </span>
                  <span className="shrink-0 text-amber-200">
                    {dueText(d)} ({fmt(i.redeem_at as string)})
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Pop-up de atualização */}
        {open && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] backdrop-blur-sm"
            onClick={reset}
          >
            <form
              onSubmit={save}
              onClick={(e) => e.stopPropagation()}
              className="max-h-full w-full max-w-md space-y-4 overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl"
            >
              <h2 className="text-lg font-semibold">
                {mode === 'redeem' ? 'Registrar resgate' : mode === 'reapply' ? 'Reaplicar investimento' : editing !== null ? 'Editar investimento' : 'Novo investimento'}
              </h2>

              {isError && (
                <p className="rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                  {msg}
                </p>
              )}

              <div>
                <span className={label}>Nome</span>
                <input placeholder="Ex.: CDB 120% CDI" value={name}
                  onChange={(e) => setName(e.target.value)} className={input} />
              </div>

              <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
                <div>
                  <span className={label}>Banco</span>
                  <select
                    value={bankId}
                    onChange={(e) =>
                      e.target.value === '__new__' ? goAddBank() : setBankId(e.target.value)
                    }
                    className={input}
                  >
                    <option value="" className="bg-slate-900">Selecione</option>
                    {banks.map((b) => (
                      <option key={b.id} value={b.id} className="bg-slate-900">{b.name}</option>
                    ))}
                    <option value="__new__" className="bg-slate-900">＋ Adicionar banco</option>
                  </select>
                  {banks.length === 0 && (
                    <button type="button" onClick={goAddBank} className="mt-1 block text-xs text-emerald-300">
                      Cadastre um banco primeiro
                    </button>
                  )}
                </div>
                <div>
                  <span className={label}>Tipo</span>
                  <input placeholder="CDB, LCI..." value={kind}
                    onChange={(e) => setKind(e.target.value)} className={input} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
                <div>
                  <span className={label}>{mode === 'redeem' ? 'Valor resgatado (R$)' : 'Valor (R$)'}</span>
                  <input placeholder="0,00" inputMode="decimal" value={amount}
                    onChange={(e) => setAmount(e.target.value)} className={input} />
                </div>
                <div>
                  <span className={label}>Data de aplicação</span>
                  <input type="date" value={applied}
                    onChange={(e) => setApplied(e.target.value)} className={input} />
                </div>
              </div>

              <div>
                <span className={label}>Resgate</span>
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-white/5 p-1">
                  {(['immediate', 'maturity'] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setLiq(v)}
                      className={`rounded-lg py-2 text-sm font-medium transition ${liq === v ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
                        }`}
                    >
                      {v === 'immediate' ? 'Imediato' : 'Com data'}
                    </button>
                  ))}
                </div>
              </div>

              {liq === 'maturity' && (
                <div>
                  <span className={label}>Data de resgate</span>
                  <input type="date" value={redeem}
                    onChange={(e) => setRedeem(e.target.value)} className={input} />
                </div>
              )}

              {mode === 'redeem' && (
                <div>
                  <span className={label}>Resgatado em</span>
                  <input type="date" value={redeemedOn}
                    onChange={(e) => setRedeemedOn(e.target.value)} className={input} />
                </div>
              )}

              <div>
                <span className={label}>Observações</span>
                <input placeholder="Opcional" value={notes}
                  onChange={(e) => setNotes(e.target.value)} className={input} />
              </div>

              <div className="flex gap-2 pt-1">
                <button type="submit"
                  className="flex-1 rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400">
                  {editing !== null ? 'Atualizar' : 'Adicionar'}
                </button>
                <button type="button" onClick={reset}
                  className="rounded-xl border border-white/10 px-5 text-sm text-slate-300 transition hover:bg-white/5">
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Lista */}
        <section className="space-y-3">
          {items.map((i) => {
            const lockedNow = isLocked(i);
            const d = i.redeem_at ? daysUntil(i.redeem_at) : null;
            return (
              <article key={i.id}
                className="rounded-2xl border border-white/10 bg-slate-900 p-4 transition hover:border-white/20">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 font-bold text-emerald-300">
                    {i.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="truncate font-semibold">{i.name}</h3>
                      <span className="shrink-0 font-bold">{brl(i.amount_cents / 100)}</span>
                    </div>
                    <p className="text-xs text-slate-400">
                      {[bankName(i), i.kind].filter(Boolean).join(' · ') || 'Sem banco'}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`rounded-full px-2.5 py-1 font-medium ${lockedNow
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-emerald-500/15 text-emerald-300'
                          }`}
                      >
                        {i.redeemed_at ? 'Resgatado em ' + fmt(i.redeemed_at) : lockedNow ? 'Preso · ' + dueText(d as number) : 'Disponível'}
                      </span>
                      <span className="text-slate-400">Aplicado em {fmt(i.applied_at)}</span>
                      {i.liquidity === 'maturity' && i.redeem_at && (
                        <span className="text-slate-400">· Resgate {fmt(i.redeem_at)}</span>
                      )}
                    </div>

                    {i.notes && <p className="mt-2 text-xs italic text-slate-500">{i.notes}</p>}

                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                      {!i.redeemed_at && (
                        <button onClick={() => act(i, 'redeem')} className="rounded-full bg-amber-500/15 px-3 py-1.5 font-medium text-amber-300 hover:bg-amber-500/25">
                          Resgatado
                        </button>
                      )}
                      <button onClick={() => act(i, 'reapply')} className="mr-auto rounded-full bg-emerald-500/15 px-3 py-1.5 font-medium text-emerald-300 hover:bg-emerald-500/25">
                        Reaplicado
                      </button>
                      <button onClick={() => edit(i)} className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white">
                        <Icon name="acao-editar" size={18} /> Editar
                      </button>
                      <button onClick={() => setDelTarget(i)} className="inline-flex items-center gap-1.5 text-red-400 hover:text-red-300">
                        <Icon name="acao-excluir" size={18} /> Excluir
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}

          {items.length === 0 && (
            <div className="rounded-2xl border border-dashed border-white/15 p-10 text-center">
              <div className="flex justify-center"><Icon name="acao-investimento" size={48} /></div>
              <p className="mt-2 font-medium">Nenhum investimento ainda</p>
              <p className="text-sm text-slate-400">Use o botão Lançar para cadastrar o primeiro.</p>
            </div>
          )}
        </section>

        {/* Pop-up de exclusão */}
        {delTarget && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={() => !busy && setDelTarget(null)}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-500/15 text-lg">
                  <Icon name="acao-excluir" size={40} />
                </div>
                <div>
                  <h2 className="font-semibold">Excluir investimento?</h2>
                  <p className="text-xs text-slate-400">Essa ação não pode ser desfeita.</p>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm">
                <div className="truncate font-medium">{delTarget.name}</div>
                <div className="mt-1 flex items-center justify-between text-xs text-slate-400">
                  <span>Aplicado em {fmt(delTarget.applied_at)}</span>
                  <span className="font-bold text-emerald-300">{brl(delTarget.amount_cents / 100)}</span>
                </div>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={confirmRemove}
                  disabled={busy}
                  className="flex-1 rounded-xl bg-red-500 py-3 text-sm font-semibold text-white transition hover:bg-red-400 disabled:opacity-60"
                >
                  {busy ? 'Excluindo...' : 'Excluir'}
                </button>
                <button
                  type="button"
                  onClick={() => setDelTarget(null)}
                  disabled={busy}
                  className="rounded-xl border border-white/10 px-5 text-sm text-slate-300 transition hover:bg-white/5 disabled:opacity-60"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
