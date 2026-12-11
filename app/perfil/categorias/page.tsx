'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import Icon from '@/components/Icon';

type Bucket = 'essential' | 'investment' | 'free';
type Kind = 'expense' | 'income';
type Cat = { id: string; name: string; bucket: Bucket; kind: string | null };

const BUCKETS: { key: Bucket; label: string; cls: string; icon: string }[] = [
  { key: 'essential', label: 'Essencial', cls: 'bg-blue-500/15 text-blue-300', icon: 'bucket-essencial' },
  { key: 'free', label: 'Livre', cls: 'bg-amber-500/15 text-amber-300', icon: 'bucket-livre' },
  { key: 'investment', label: 'Investimento', cls: 'bg-emerald-500/15 text-emerald-300', icon: 'bucket-investimento' },
];

const input =
  'w-full rounded-xl border border-white/10 bg-white/5 min-h-[46px] min-w-0 max-w-full appearance-none px-4 py-3 text-base sm:text-sm placeholder:text-slate-500 outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20';
const label = 'mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400';
const btn =
  'rounded-xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50';

export default function Categorias() {
  const [cats, setCats] = useState<Cat[]>([]);
  const [loading, setLoading] = useState(true);
  const [kind, setKind] = useState<Kind>('expense');
  const [name, setName] = useState('');
  const [bucket, setBucket] = useState<Bucket>('essential');
  const [editing, setEditing] = useState<Cat | null>(null);
  const [editName, setEditName] = useState('');
  const [editBucket, setEditBucket] = useState<Bucket>('essential');
  const [toDelete, setToDelete] = useState<Cat | null>(null);
  const [usage, setUsage] = useState<number | null>(null);
  const [dest, setDest] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [returnTo, setReturnTo] = useState('');
  const router = useRouter();

  const isError = msg.startsWith('Erro');
  const isIncome = kind === 'income';

  async function load() {
    const { data, error } = await supabase
      .from('categories')
      .select('id, name, bucket, kind')
      .order('name');
    if (error) setMsg('Erro: ' + error.message);
    setCats((data as Cat[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  // Veio de Lançar/Lançamentos: abre no tipo certo e volta ao salvar
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get('kind') === 'income') setKind('income');
    const r = p.get('returnTo');
    if (r && r.startsWith('/') && !r.startsWith('//')) setReturnTo(r);
  }, []);

  useEffect(() => {
    if (!editing && !toDelete) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        setEditing(null);
        setToDelete(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing, toDelete, busy]);

  const list = cats.filter((c) => (c.kind ?? 'expense') === kind);
  const nameTaken = (n: string, exceptId?: string) =>
    cats.some((c) => c.id !== exceptId && c.name.trim().toLowerCase() === n.trim().toLowerCase());

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return setMsg('Erro: informe o nome da categoria.');
    if (nameTaken(n)) return setMsg('Erro: já existe uma categoria com esse nome.');
    setBusy(true);
    const { error } = await supabase
      .from('categories')
      .insert({ name: n, bucket: isIncome ? 'free' : bucket, kind });
    setBusy(false);
    if (error) {
      return setMsg(
        error.code === '23505' ? 'Erro: já existe uma categoria com esse nome.' : 'Erro: ' + error.message
      );
    }
    setName('');
    if (returnTo) {
      router.push(returnTo);
      return;
    }
    setMsg('Categoria adicionada ✅');
    load();
  }

  function openEdit(c: Cat) {
    setMsg('');
    setEditing(c);
    setEditName(c.name);
    setEditBucket(c.bucket);
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const n = editName.trim();
    if (!n) return setMsg('Erro: informe o nome da categoria.');
    if (nameTaken(n, editing.id)) return setMsg('Erro: já existe uma categoria com esse nome.');
    setBusy(true);
    const patch: Record<string, string> = { name: n };
    if ((editing.kind ?? 'expense') !== 'income') patch.bucket = editBucket;
    const { error } = await supabase.from('categories').update(patch).eq('id', editing.id);
    setBusy(false);
    if (error) {
      return setMsg(
        error.code === '23505' ? 'Erro: já existe uma categoria com esse nome.' : 'Erro: ' + error.message
      );
    }
    setEditing(null);
    setMsg('Categoria atualizada ✅');
    load();
  }

  async function askDelete(c: Cat) {
    setMsg('');
    setToDelete(c);
    setUsage(null);
    setDest('');
    const [a, b] = await Promise.all([
      supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('category_id', c.id),
      supabase.from('recurring_transactions').select('id', { count: 'exact', head: true }).eq('category_id', c.id),
    ]);
    setUsage((a.count ?? 0) + (b.count ?? 0));
  }

  async function confirmDelete() {
    if (!toDelete || usage === null) return;
    if (usage > 0 && !dest) return setMsg('Erro: escolha para qual categoria mover os lançamentos.');
    setBusy(true);
    setMsg('');

    if (usage > 0) {
      const r1 = await supabase.from('transactions').update({ category_id: dest }).eq('category_id', toDelete.id);
      if (r1.error) {
        setBusy(false);
        return setMsg('Erro: ' + r1.error.message);
      }
      const r2 = await supabase
        .from('recurring_transactions')
        .update({ category_id: dest })
        .eq('category_id', toDelete.id);
      if (r2.error) {
        setBusy(false);
        return setMsg('Erro: ' + r2.error.message);
      }
    }

    const { error } = await supabase.from('categories').delete().eq('id', toDelete.id);
    setBusy(false);
    if (error) {
      return setMsg(
        error.code === '23503'
          ? 'Erro: a categoria ainda está em uso e não pôde ser excluída.'
          : 'Erro: ' + error.message
      );
    }
    setToDelete(null);
    setMsg('Categoria excluída ✅');
    load();
  }

  const destOptions = toDelete
    ? cats.filter((c) => c.id !== toDelete.id && (c.kind ?? 'expense') === (toDelete.kind ?? 'expense'))
    : [];

  return (
    <main className="min-h-screen bg-slate-950 pb-28 text-slate-100">
      <div className="mx-auto max-w-2xl space-y-5 px-4 py-6 sm:px-6">
        <header>
          <Link href={returnTo || '/perfil'} className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200">
            <Icon name="arrow-left" size={16} /> {returnTo ? 'Voltar' : 'Perfil'}
          </Link>
          <h1 className="text-2xl font-bold tracking-tight">Categorias</h1>
        </header>

        {msg && !editing && !toDelete && (
          <div
            className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
              isError
                ? 'border-red-400/30 bg-red-500/10 text-red-300'
                : 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
            }`}
          >
            {!isError && <Icon name="acao-sucesso" size={20} />}
            <span>{msg.replace(/\s*✅/g, '')}</span>
          </div>
        )}

        {/* Despesa / Receita */}
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-white/5 p-1">
          {([['expense', 'Despesas'], ['income', 'Receitas']] as const).map(([k, v]) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setKind(k);
                setMsg('');
              }}
              className={`rounded-lg py-2 text-sm font-medium transition ${
                kind === k ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
              }`}
            >
              {v}
            </button>
          ))}
        </div>

        {/* Nova categoria */}
        <form onSubmit={add} className="space-y-3 rounded-2xl border border-white/10 bg-slate-900 p-4">
          <h2 className="font-semibold">Nova categoria de {isIncome ? 'receita' : 'despesa'}</h2>
          <div>
            <span className={label}>Nome</span>
            <input
              className={input}
              placeholder={isIncome ? 'Ex.: Freelance' : 'Ex.: Mercado'}
              value={name}
              onChange={(x) => setName(x.target.value)}
              maxLength={40}
            />
          </div>
          {!isIncome && (
            <div>
              <span className={label}>Grupo</span>
              <div className="grid grid-cols-3 gap-2 rounded-xl bg-white/5 p-1">
                {BUCKETS.map((b) => (
                  <button
                    key={b.key}
                    type="button"
                    onClick={() => setBucket(b.key)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg px-1 py-2 text-xs font-medium transition sm:text-sm ${
                      bucket === b.key ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <Icon name={b.icon} size={18} /> {b.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <button type="submit" disabled={busy} className={btn + ' w-full'}>
            {busy && !editing && !toDelete ? 'Salvando...' : 'Adicionar categoria'}
          </button>
        </form>

        {/* Lista */}
        {loading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-2xl bg-slate-900" />
            ))}
          </div>
        ) : list.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-sm text-slate-400">
            Nenhuma categoria de {isIncome ? 'receita' : 'despesa'} ainda.
          </div>
        ) : (
          <ul className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-slate-900">
            {list.map((c) => {
              const b = BUCKETS.find((x) => x.key === c.bucket);
              return (
                <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{c.name}</p>
                    {!isIncome && b && (
                      <span className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${b.cls}`}>
                        <Icon name={b.icon} size={14} /> {b.label}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openEdit(c)}
                    aria-label={`Editar ${c.name}`}
                    className="flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-white/10"
                  >
                    <Icon name="acao-editar" size={24} />
                  </button>
                  <button
                    type="button"
                    onClick={() => askDelete(c)}
                    aria-label={`Excluir ${c.name}`}
                    className="flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-red-500/15"
                  >
                    <Icon name="acao-excluir" size={24} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Editar */}
      {editing && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => !busy && setEditing(null)}
        >
          <form
            onSubmit={saveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl"
          >
            <h2 className="text-lg font-bold">Editar categoria</h2>
            {isError && (
              <div className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
                {msg}
              </div>
            )}
            <div>
              <span className={label}>Nome</span>
              <input
                className={input}
                value={editName}
                onChange={(x) => setEditName(x.target.value)}
                maxLength={40}
                autoFocus
              />
            </div>
            {(editing.kind ?? 'expense') !== 'income' && (
              <div>
                <span className={label}>Grupo</span>
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-white/5 p-1">
                  {BUCKETS.map((b) => (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => setEditBucket(b.key)}
                      className={`flex items-center justify-center gap-1.5 rounded-lg px-1 py-2 text-xs font-medium transition sm:text-sm ${
                        editBucket === b.key ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      <Icon name={b.icon} size={18} /> {b.label}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Mudar o grupo altera como os gastos dessa categoria aparecem no Dashboard.
                </p>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setEditing(null)}
                disabled={busy}
                className="rounded-xl border border-white/10 px-4 py-3 text-sm font-medium transition hover:bg-white/5"
              >
                Cancelar
              </button>
              <button type="submit" disabled={busy} className={btn}>
                {busy ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Excluir */}
      {toDelete && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => !busy && setToDelete(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl"
          >
            <h2 className="text-lg font-bold">Excluir “{toDelete.name}”?</h2>

            {isError && (
              <div className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
                {msg}
              </div>
            )}

            {usage === null ? (
              <p className="text-sm text-slate-400">Verificando uso...</p>
            ) : usage === 0 ? (
              <p className="text-sm text-slate-300">Essa categoria não tem lançamentos. A exclusão não pode ser desfeita.</p>
            ) : (
              <div className="space-y-2">
                <p className="text-sm text-amber-200">
                  Essa categoria está em {usage} lançamento{usage === 1 ? '' : 's'} (incluindo recorrentes). Escolha
                  para qual categoria movê-los antes de excluir.
                </p>
                <select className={input} value={dest} onChange={(x) => setDest(x.target.value)}>
                  <option value="" className="text-black">Mover para...</option>
                  {destOptions.map((c) => (
                    <option key={c.id} value={c.id} className="text-black">
                      {c.name}
                    </option>
                  ))}
                </select>
                {destOptions.length === 0 && (
                  <p className="text-xs text-red-300">Crie outra categoria antes, para receber os lançamentos.</p>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setToDelete(null)}
                disabled={busy}
                className="rounded-xl border border-white/10 px-4 py-3 text-sm font-medium transition hover:bg-white/5"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={busy || usage === null || (usage > 0 && !dest)}
                className="rounded-xl bg-red-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-red-400 disabled:opacity-50"
              >
                {busy ? 'Excluindo...' : 'Excluir'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
