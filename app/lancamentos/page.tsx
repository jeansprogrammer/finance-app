'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import SearchBar, { matches, norm } from '@/components/SearchBar';
import BrandAvatar from '@/components/BrandAvatar';
import Icon from '@/components/Icon';
import { brl, usePrivacy } from '@/lib/privacy';
import EyeToggle from '@/components/EyeToggle';

// ===== Ajuste aqui os nomes reais das colunas =====
const COL = { amount: 'amount_cents', date: 'date', desc: 'description' as string | null, cat: 'category_id' };
const SEND_USER_ID = true;
const BANK = { table: 'banks', nameCol: 'name', fk: 'bank_id' };
const CARD = {
  table: 'cards', fk: 'card_id', bankFk: 'bank_id', nameCol: 'name', last4Col: 'last4',
  virtualCol: 'is_virtual', parentCol: 'parent_card_id', // ajuste se o seu SQL usou outros nomes
};
const PAID = 'paid'; // coluna boolean (default true) criada no SQL de pendente/pago
// ==================================================

type Cat = { id: string | number; name: string; bucket: string; kind?: string };
type Tx = Record<string, any>;
type Row = Record<string, any>;
type EditGroup = { group: string; number: number; total: number; sum: number };
const PAY_EXTRA: Record<string, string> = { conta_salario: 'Conta salário' };
const PAY_INCOME: Record<string, string> = { conta_salario: 'Conta salário', pix: 'Pix', dinheiro: 'Dinheiro' };

const BUCKET_LABEL: Record<string, string> = {
  essential: 'Essencial',
  investment: 'Investimento',
  free: 'Livre',
};
const BUCKET_CLS: Record<string, string> = {
  essential: 'bg-blue-500/15 text-blue-300',
  investment: 'bg-emerald-500/15 text-emerald-300',
  free: 'bg-amber-500/15 text-amber-300',
};
const PAY_LABEL: Record<string, string> = {
  credito: 'Crédito',
  debito: 'Débito',
  pix: 'Pix',
  dinheiro: 'Dinheiro',
};
const SPLIT_PAY = ['credito', 'pix', 'dinheiro'];

const pad = (n: number) => String(n).padStart(2, '0');
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const monthIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
const stripN = (s: string) => s.replace(/\s*\(\d+\/\d+\)\s*$/, '').trim();
// soma k meses a uma data ISO, mantendo o dia (ou o último dia do mês, se não existir)
const shiftIso = (iso: string, k: number, day: number) => {
  const [y, m] = iso.split('-').map(Number);
  const last = new Date(y, m - 1 + k + 1, 0).getDate();
  const dt = new Date(y, m - 1 + k, Math.min(day, last));
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
};
const isPending = (t: Tx) => t[PAID] === false;

const input =
  'w-full rounded-xl border border-white/10 bg-white/5 min-h-[46px] min-w-0 max-w-full appearance-none px-4 py-3 text-base sm:text-sm placeholder:text-slate-500 outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20';
const select = input + ' appearance-none';
const label = 'mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400';

export default function Lancamentos() {
  usePrivacy();
  const [month, setMonth] = useState(() => {
    const m = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('month') : null;
    const d = m && /^\d{4}-\d{2}$/.test(m) ? new Date(m + '-01T00:00:00') : new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [cats, setCats] = useState<Cat[]>([]);
  const [txs, setTxs] = useState<Tx[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | number | null>(null);
  const [editGroup, setEditGroup] = useState<EditGroup | null>(null);
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  const [cat, setCat] = useState('');
  const [pay, setPay] = useState('pix');
  const [bank, setBank] = useState('');
  const [card, setCard] = useState('');
  const [editType, setEditType] = useState('expense');
  const [paid, setPaid] = useState(true);
  const [recurring, setRecurring] = useState(false);
  const [recId, setRecId] = useState<string | number | null>(null);
  const [banks, setBanks] = useState<Row[]>([]);
  const [cards, setCards] = useState<Row[]>([]);
  const [msg, setMsg] = useState('');
  const [bucketFilter, setBucketFilter] = useState<'all' | 'essential' | 'free'>('all');
  const [catFilter, setCatFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [payFilter, setPayFilter] = useState('all');
  const [bankFilter, setBankFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'date' | 'amount'>('date');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [filterOpen, setFilterOpen] = useState(false);
  const [pendOpen, setPendOpen] = useState(false);
  const [q, setQ] = useState('');
  const [installments, setInstallments] = useState('1');
  const PAGE_SIZE = 10;
  const [visible, setVisible] = useState(PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [toDelete, setToDelete] = useState<Tx | null>(null);
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();
  const DRAFT_KEY = 'draft:lancamento';
  const pendingBanks = useRef<string[] | null>(null);
  const pendingCats = useRef<string[] | null>(null);

  // Ativa o filtro vindo do Dashboard (?bucket=essential | free)
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const payParam = p.get('pay');
    if (payParam) setPayFilter(payParam);
    const bankParam = p.get('bank');
    if (bankParam) setBankFilter(bankParam);
    const b = p.get('bucket');
    if (b === 'essential' || b === 'free') {
      setBucketFilter(b);
      setCatFilter('all');
    }
  }, []);

  function goAddBank() {
    sessionStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        editing, editGroup, desc, amount, date, cat, pay, bank, card, editType, paid, recurring, installments,
        month: month.getTime(),
        banksBefore: banks.map((b) => String(b.id)),
      })
    );
    router.push('/perfil/bancos?returnTo=' + encodeURIComponent('/lancamentos'));
  }

  function goAddCategory() {
    sessionStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        editing, editGroup, desc, amount, date, cat: '', pay, bank, card, editType, paid, recurring, installments,
        month: month.getTime(),
        banksBefore: banks.map((b) => String(b.id)),
        catsBefore: cats.map((c) => String(c.id)),
      })
    );
    router.push(
      '/perfil/categorias?kind=' + (editType === 'income' ? 'income' : 'expense') +
      '&returnTo=' + encodeURIComponent('/lancamentos')
    );
  }

  // Fecha o pop-up de exclusão com Esc
  useEffect(() => {
    if (!toDelete) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleting) setToDelete(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toDelete, deleting]);

  // Fecha o pop-up com Esc
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') reset();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: c } = await supabase.from('categories').select('id, name, bucket, kind').order('name');
    setCats((c as Cat[]) ?? []);
    const { data: b } = await supabase.from(BANK.table).select('*').order(BANK.nameCol);
    setBanks(b ?? []);
    const { data: cd } = await supabase.from(CARD.table).select('*');
    setCards(cd ?? []);

    const start = monthIso(month);
    const { data, error } = await supabase
      .from('transactions')
      .select('*, categories(name, bucket)')
      .eq('ref_month', start)
      .order(COL.date, { ascending: false });
    if (error) setMsg('Erro: ' + error.message);
    else {
      const real: Tx[] = data ?? [];
      const ym = start.slice(0, 7);
      const lastDay = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
      const descKey = COL.desc ?? 'description';

      // Pendentes (não pagos / não recebidos) de meses anteriores passam para este mês
      let carried: Tx[] = [];
      if (start <= monthIso(new Date())) {
        const { data: pend } = await supabase
          .from('transactions')
          .select('*, categories(name, bucket)')
          .eq(PAID, false)
          .lt('ref_month', start)
          .order(COL.date, { ascending: false });
        carried = (pend ?? []).map((t: Tx) => ({ ...t, _carried: true }));
      }

      const { data: rc } = await supabase
        .from('recurring_transactions')
        .select('*')
        .eq('active', true);
      const projected: Tx[] = (rc ?? [])
        .filter((r: Row) => {
          const from = String(r.start_date ?? r.created_at ?? '').slice(0, 7);
          if (!from || from > ym) return false;
          const type = r.type ?? 'expense';
          const d = String(r.description ?? '').trim().toLowerCase();
          // se o cron já gerou o lançamento real deste mês, não duplica
          return !real.some(
            (t) =>
              (t.type ?? 'expense') === type &&
              String(t[descKey] ?? '').trim().toLowerCase() === d
          );
        })
        .map((r: Row) => {
          const cc = ((c as Cat[] | null) ?? []).find((x) => String(x.id) === String(r.category_id));
          return {
            id: `rec-${r.id}`,
            _projected: true,
            type: r.type ?? 'expense',
            [COL.date]: `${ym}-${pad(Math.min(Number(r.day_of_month), lastDay))}`,
            [descKey]: r.description,
            [COL.amount]: r.amount_cents,
            [COL.cat]: r.category_id,
            payment_method: r.payment_method,
            [BANK.fk]: r.bank_id,
            [CARD.fk]: r.card_id,
            categories: cc ? { name: cc.name, bucket: cc.bucket } : null,
          };
        });
      setTxs([...real, ...carried, ...projected]);
    }

    setLoading(false);
  }, [month]);
  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setDate(today());
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return;
    sessionStorage.removeItem(DRAFT_KEY);
    try {
      const d = JSON.parse(raw);
      setEditing(d.editing ?? null);
      setEditGroup(d.editGroup ?? null);
      setDesc(d.desc ?? '');
      setAmount(d.amount ?? '');
      setDate(d.date || today());
      setCat(d.cat ?? '');
      setPay(d.pay ?? 'pix');
      setBank(d.bank ?? '');
      setCard(d.card ?? '');
      setEditType(d.editType ?? 'expense');
      setPaid(d.paid !== false);
      setRecurring(!!d.recurring);
      setInstallments(d.installments ?? '1');
      if (d.month) setMonth(new Date(d.month));
      pendingBanks.current = d.banksBefore ?? [];
      pendingCats.current = d.catsBefore ?? null;
      setOpen(true);
    } catch { }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Seleciona automaticamente o banco recém-cadastrado ao voltar
  useEffect(() => {
    if (!pendingBanks.current || banks.length === 0) return;
    const novo = banks.find((b) => !pendingBanks.current!.includes(String(b.id)));
    if (novo) {
      setBank(String(novo.id));
      setCard('');
    }
    pendingBanks.current = null;
  }, [banks]);

  // Seleciona automaticamente a categoria recém-criada ao voltar
  useEffect(() => {
    if (!pendingCats.current || cats.length === 0) return;
    const nova = cats.find((c) => !pendingCats.current!.includes(String(c.id)));
    if (nova) setCat(String(nova.id));
    pendingCats.current = null;
  }, [cats]);

  useEffect(() => {
    if (!msg || msg === 'Salvando...') return;
    const t = setTimeout(() => setMsg(''), 4000);
    return () => clearTimeout(t);
  }, [msg]);

  function reset() {
    setEditing(null);
    setEditGroup(null);
    setDesc('');
    setAmount('');
    setDate(today());
    setCat('');
    setPay('pix');
    setBank('');
    setCard('');
    setEditType('expense');
    setPaid(true);
    setRecurring(false);
    setInstallments('1');
    setRecId(null);
    setOpen(false);
  }

  // Marca / desmarca como pago (despesa) ou recebido (receita)
  async function togglePaid(t: Tx) {
    const next = isPending(t); // pendente -> pago
    const income = t.type === 'income';
    const { error } = await supabase.from('transactions').update({ [PAID]: next }).eq('id', t.id);
    if (error) return setMsg('Erro: ' + error.message);
    setMsg(
      next
        ? income ? 'Marcado como recebido ✅' : 'Marcado como pago ✅'
        : income ? 'Marcado como não recebido ✅' : 'Marcado como não pago ✅'
    );
    load();
  }

  // Edita a quantidade de parcelas de um grupo. Os meses são calculados a partir da 1ª parcela.
  async function saveGroup(payload: Record<string, any>): Promise<string | null> {
    if (!editGroup) return null;
    const g = editGroup.group;
    const oldN = editGroup.total;
    const newN = Math.min(Math.max(Number(installments) || 1, 1), 24);
    const nameFallback = cats.find((c) => String(c.id) === cat)?.name || 'Despesa';
    const baseName = desc.trim() || nameFallback;
    const descKey = COL.desc ?? 'description';
    const nameOf = (b: string, i: number) => (newN > 1 ? `${b} (${i}/${newN})` : b);

    // Quantidade igual: só salva esta parcela
    if (newN === oldN) {
      const { error } = await supabase
        .from('transactions')
        .update({ ...payload, [descKey]: nameOf(baseName, editGroup.number) })
        .eq('id', editing);
      return error ? error.message : null;
    }

    const { data: gr, error: ge } = await supabase
      .from('transactions')
      .select('*')
      .eq('installment_group', g)
      .order('installment_number');
    if (ge) return ge.message;
    const rowsG: Row[] = gr ?? [];
    if (!rowsG.length) return 'parcelas não encontradas.';

    const total = rowsG.reduce((s, r) => s + (Number(r[COL.amount]) || 0), 0);
    const base = Math.floor(total / newN);
    const amountOf = (i: number) => (i === newN ? total - base * (newN - 1) : base);

    // 1) Reduziu: exclui as últimas parcelas
    if (rowsG.some((r) => Number(r.installment_number) > newN)) {
      const { error } = await supabase
        .from('transactions')
        .delete()
        .eq('installment_group', g)
        .gt('installment_number', newN);
      if (error) return error.message;
    }

    // 2) Atualiza as parcelas que ficam (novo total, valor e nome n/N)
    const keep = rowsG.filter((r) => Number(r.installment_number) <= newN);
    const results = await Promise.all(
      keep.map((r) => {
        const n = Number(r.installment_number);
        const isCur = String(r.id) === String(editing);
        const b = isCur ? baseName : stripN(String(r[descKey] ?? '')) || nameFallback;
        return supabase
          .from('transactions')
          .update({
            ...(isCur ? payload : {}),
            [COL.amount]: amountOf(n),
            [descKey]: nameOf(b, n),
            installment_group: newN > 1 ? g : null,
            installment_number: newN > 1 ? n : null,
            installment_total: newN > 1 ? newN : null,
          })
          .eq('id', r.id);
      })
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) return failed.error.message;

    // 3) Aumentou: cria as novas parcelas, um mês depois da outra, a partir da 1ª
    const lastN = Math.max(...rowsG.map((r) => Number(r.installment_number) || 0));
    if (newN > lastN) {
      const firstDay = Math.max(...rowsG.map((r) => Number(String(r[COL.date]).slice(8, 10)) || 1));
      const r0 = rowsG[0];
      const first = shiftIso(String(r0[COL.date]), -((Number(r0.installment_number) || 1) - 1), firstDay);
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return 'faça login.';
      const newRows = Array.from({ length: newN - lastN }, (_, k) => {
        const i = lastN + 1 + k;
        return {
          ...payload,
          user_id: u.user!.id,
          type: 'expense',
          [PAID]: true,
          [COL.amount]: amountOf(i),
          [COL.date]: shiftIso(first, i - 1, firstDay),
          [descKey]: nameOf(baseName, i),
          installment_group: g,
          installment_number: i,
          installment_total: newN,
        };
      });
      const { error } = await supabase.from('transactions').insert(newRows);
      if (error) return error.message;
    }
    return null;
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(amount.replace(',', '.'));
    if (!value || value <= 0) return setMsg('Erro: informe um valor válido.');
    if (!cat) return setMsg('Erro: escolha uma categoria.');
    if (!bank) return setMsg('Erro: escolha um banco.');
    if (!isIncome && pay === 'credito' && bankCards.length > 0 && !card) return setMsg('Erro: escolha o cartão.');
    setMsg('Salvando...');

    const payload: Record<string, any> = {
      [COL.amount]: Math.round(value * 100),
      [COL.date]: date,
      [COL.cat]: cat,
      payment_method: pay,
      [BANK.fk]: bank,
      [CARD.fk]: !isIncome && pay === 'credito' ? card || null : null,
      [PAID]: paid,
    };
    if (COL.desc) payload[COL.desc] = desc;

    if (editing !== null) {
      if (editGroup) {
        const err = await saveGroup(payload);
        if (err) return setMsg('Erro: ' + err);
      } else {
        const { error } = await supabase.from('transactions').update(payload).eq('id', editing);
        if (error) return setMsg('Erro: ' + error.message);

        if (recId) {
          const { error: er } = await supabase
            .from('recurring_transactions')
            .update({ active: recurring })
            .eq('id', recId);
          if (er) return setMsg('Erro: lançamento salvo, mas falhou a recorrência: ' + er.message);
        } else if (recurring) {
          const cents = Math.round(value * 100);
          const dayOfMonth = Number(date.slice(8, 10));
          const rdesc = desc.trim() || cats.find((c) => String(c.id) === cat)?.name || 'Recorrente';
          const { data: dup } = await supabase
            .from('recurring_transactions')
            .select('id')
            .eq('type', editType)
            .eq('description', rdesc)
            .eq('amount_cents', cents)
            .eq('day_of_month', dayOfMonth)
            .limit(1);
          if (!dup?.length) {
            const { data: u } = await supabase.auth.getUser();
            if (!u.user) return setMsg('Erro: faça login.');
            const { error: er } = await supabase.from('recurring_transactions').insert({
              user_id: u.user.id,
              type: editType,
              description: rdesc,
              amount_cents: cents,
              category_id: cat,
              payment_method: pay,
              day_of_month: dayOfMonth,
              last_generated_month: `${date.slice(0, 7)}-01`,
              start_date: date,
            });
            if (er) return setMsg('Erro: lançamento salvo, mas falhou a recorrência: ' + er.message);
          }
        }
      }
    } else {
      if (SEND_USER_ID) {
        const { data: u } = await supabase.auth.getUser();
        if (!u.user) return setMsg('Erro: faça login.');
        payload.user_id = u.user.id;
      }
      payload.type = 'expense';
      const n = canSplit ? Math.min(Math.max(Number(installments) || 1, 1), 24) : 1;
      const total = Math.round(value * 100);
      const base = Math.floor(total / n);
      const groupId = n > 1 ? crypto.randomUUID() : null;
      const baseName = desc.trim() || cats.find((c) => String(c.id) === cat)?.name || 'Despesa';
      const [y, m, d] = date.split('-').map(Number);
      const rows = Array.from({ length: n }, (_, i) => {
        const lastDay = new Date(y, m + i, 0).getDate();
        const dt = new Date(y, m - 1 + i, Math.min(d, lastDay));
        return {
          ...payload,
          [COL.amount]: i === n - 1 ? total - base * (n - 1) : base,
          [COL.date]: `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`,
          ...(n > 1
            ? {
              [COL.desc ?? 'description']: `${baseName} (${i + 1}/${n})`,
              installment_group: groupId,
              installment_number: i + 1,
              installment_total: n,
            }
            : {}),
        };
      });
      const { error } = await supabase.from('transactions').insert(rows);
      if (error) return setMsg('Erro: ' + error.message);

    }
    setMsg('Salvo com sucesso ✅');
    reset();
    load();
  }

  function edit(t: Tx) {
    const grouped = !!t.installment_group && Number(t.installment_total) > 0;
    setEditing(t.id);
    const rawDesc = COL.desc ? t[COL.desc] ?? '' : '';
    setDesc(grouped ? stripN(String(rawDesc)) : rawDesc);
    setAmount(String((Number(t[COL.amount]) || 0) / 100));
    setDate(t[COL.date]);
    setCat(String(t[COL.cat] ?? ''));
    setPay(t.payment_method ?? (t.type === 'income' ? 'conta_salario' : 'pix'));
    setBank(String(t[BANK.fk] ?? ''));
    setCard(String(t[CARD.fk] ?? ''));
    setEditType(t.type ?? 'expense');
    setPaid(!isPending(t));
    setRecurring(false);
    setRecId(null);
    setOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (grouped) {
      const total = Number(t.installment_total);
      setEditGroup({
        group: String(t.installment_group),
        number: Number(t.installment_number) || 1,
        total,
        sum: (Number(t[COL.amount]) || 0) * total,
      });
      setInstallments(String(total));
      // soma real do grupo (para mostrar o valor de cada parcela)
      supabase
        .from('transactions')
        .select(COL.amount)
        .eq('installment_group', t.installment_group)
        .then(({ data }) => {
          const sum = (data ?? []).reduce((s: number, r: Row) => s + (Number(r[COL.amount]) || 0), 0);
          if (sum > 0) setEditGroup((g) => (g ? { ...g, sum } : g));
        });
      return;
    }

    setEditGroup(null);
    const rCat = Array.isArray(t.categories) ? t.categories[0] : t.categories;
    const rdesc = String((COL.desc && t[COL.desc]) || '').trim() || rCat?.name || 'Recorrente';
    supabase
      .from('recurring_transactions')
      .select('id, active')
      .eq('type', t.type ?? 'expense')
      .eq('description', rdesc)
      .eq('amount_cents', Number(t[COL.amount]))
      .eq('day_of_month', Number(String(t[COL.date]).slice(8, 10)))
      .limit(1)
      .then(({ data }) => {
        if (data?.[0]) {
          setRecId(data[0].id);
          setRecurring(!!data[0].active);
        }
      });
  }

  async function confirmRemove(all = false) {
    if (!toDelete) return;
    setDeleting(true);
    const del = supabase.from('transactions').delete();
    const { error } =
      all && toDelete.installment_group
        ? await del.eq('installment_group', toDelete.installment_group)
        : await del.eq('id', toDelete.id);
    setDeleting(false);
    setToDelete(null);
    if (error) return setMsg('Erro: ' + error.message);
    setMsg(all ? 'Parcelas excluídas ✅' : 'Excluído ✅');
    load();
  }

  const shift = (n: number) =>
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));
  const monthLabel = month.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

  // Somas: só entram lançamentos pagos / recebidos
  const sumOf = (list: Tx[]) => list.reduce((s, t) => s + (Number(t[COL.amount]) || 0), 0);
  const expenses = sumOf(txs.filter((t) => t.type !== 'income' && !isPending(t)));
  const incomes = sumOf(txs.filter((t) => t.type === 'income' && !isPending(t)));
  const balance = incomes - expenses;
  const pendExpenses = sumOf(txs.filter((t) => t.type !== 'income' && isPending(t)));
  const pendIncomes = sumOf(txs.filter((t) => t.type === 'income' && isPending(t)));
  const pendCount = txs.filter(isPending).length;

  const catOptions = cats.filter((c) => bucketFilter === 'all' || c.bucket === bucketFilter);
  const nq = norm(q.trim());
  const filteredAll = txs
    .filter((t) => {
      const c = Array.isArray(t.categories) ? t.categories[0] : t.categories;
      if (typeFilter === 'income' && t.type !== 'income') return false;
      if (typeFilter === 'expense' && t.type === 'income') return false;
      if (payFilter !== 'all' && t.payment_method !== payFilter) return false;
      if (bankFilter !== 'all' && String(t[BANK.fk]) !== bankFilter) return false;
      if (bucketFilter !== 'all' && c?.bucket !== bucketFilter) return false;
      if (catFilter !== 'all' && String(t[COL.cat]) !== catFilter) return false;
      if (!matches(nq, [
        COL.desc ? t[COL.desc] : '',
        c?.name,
        banks.find((b) => String(b.id) === String(t[BANK.fk]))?.[BANK.nameCol],
        PAY_LABEL[t.payment_method] ?? PAY_EXTRA[t.payment_method] ?? t.payment_method,
        t.type === 'income' ? 'receita' : 'despesa',
        isPending(t) ? (t.type === 'income' ? 'não recebido pendente' : 'não pago pendente') : '',
        brl((Number(t[COL.amount]) || 0) / 100),
        ((Number(t[COL.amount]) || 0) / 100).toFixed(2).replace('.', ','),
        String(t[COL.date]).split('-').reverse().join('/'),
      ])) return false;
      return true;
    })
    .sort((a, b) => {
      const dir = sortDir === 'asc' ? 1 : -1;
      if (sortBy === 'amount') {
        return ((Number(a[COL.amount]) || 0) - (Number(b[COL.amount]) || 0)) * dir;
      }
      return String(a[COL.date]).localeCompare(String(b[COL.date])) * dir;
    });
  const filtered = filteredAll.slice(0, visible);
  const activeCount =
    (bucketFilter !== 'all' ? 1 : 0) +
    (catFilter !== 'all' ? 1 : 0) +
    (typeFilter !== 'all' ? 1 : 0) +
    (payFilter !== 'all' ? 1 : 0) +
    (bankFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'date' || sortDir !== 'desc' ? 1 : 0);
  const filtering = bankFilter !== 'all' || payFilter !== 'all' || bucketFilter !== 'all' || catFilter !== 'all' || typeFilter !== 'all' || nq !== '';

  function clearFilters() {
    setBucketFilter('all');
    setCatFilter('all');
    setTypeFilter('all');
    setPayFilter('all');
    setBankFilter('all');
    setSortBy('date');
    setSortDir('desc');
  }

  // Volta para os 10 primeiros ao mudar mês, filtros ou ordenação
  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [month, bucketFilter, catFilter, typeFilter, payFilter, bankFilter, sortBy, sortDir, q]);

  // Carrega mais 10 ao chegar no fim da lista
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || loading || visible >= filteredAll.length) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) setVisible((v) => v + PAGE_SIZE);
      },
      { rootMargin: '200px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [visible, filteredAll.length, loading]);

  // Pop-up de pendentes: fecha com Esc e quando não sobrar nenhuma pendência
  useEffect(() => {
    if (!pendOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPendOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pendOpen]);

  useEffect(() => {
    if (pendOpen && !loading && pendCount === 0) setPendOpen(false);
  }, [pendOpen, pendCount, loading]);


  // Fecha o filtro com Esc
  useEffect(() => {
    if (!filterOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFilterOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [filterOpen]);

  const isError = msg.startsWith('Erro');
  const isIncome = editType === 'income';
  const canSplit = editing === null && !isIncome && SPLIT_PAY.includes(pay);
  const isGroupEdit = editing !== null && !!editGroup;
  const newCount = Math.min(Math.max(Number(installments) || 1, 1), 24);
  const countChanged = isGroupEdit && !!editGroup && newCount !== editGroup.total;
  const groupTotalValue = editGroup ? editGroup.sum / 100 : 0;
  const totalValue = Number(amount.replace(',', '.')) || 0;
  const formCats = cats.filter((c) =>
    isIncome ? c.kind === 'income' : c.kind !== 'income' && c.bucket !== 'investment'
  );
  const payOptions: Record<string, string> = isIncome
    ? PAY_INCOME
    : isGroupEdit
      ? Object.fromEntries(Object.entries(PAY_LABEL).filter(([k]) => SPLIT_PAY.includes(k)))
      : PAY_LABEL;
  const parentOf = (c: Row) => cards.find((x) => String(x.id) === String(c[CARD.parentCol]));
  const isVirtual = (c?: Row) => !!c && (!!c[CARD.virtualCol] || !!c[CARD.parentCol]);
  const cardBankId = (c: Row) => String(c[CARD.bankFk] ?? parentOf(c)?.[CARD.bankFk] ?? '');
  const groupKey = (c: Row) => String(isVirtual(c) ? c[CARD.parentCol] ?? c.id : c.id);
  const bankCards = cards
    .filter((c) => cardBankId(c) === bank)
    .sort((a, b) =>
      groupKey(a) === groupKey(b)
        ? Number(isVirtual(a)) - Number(isVirtual(b))
        : groupKey(a).localeCompare(groupKey(b))
    );
  const selectedCard = cards.find((x) => String(x.id) === card);
  const bankName = (id: unknown) => banks.find((b) => String(b.id) === String(id))?.[BANK.nameCol];
  const cardLabel = (id: unknown) => {
    const c = cards.find((x) => String(x.id) === String(id));
    return c
      ? `${c[CARD.nameCol] ?? 'Cartão'} •••• ${c[CARD.last4Col] ?? ''}${isVirtual(c) ? ' virtual' : ''}`
      : '';
  };

  const renderCard = (t: Tx, inModal = false) => {
    const c = Array.isArray(t.categories) ? t.categories[0] : t.categories;
    const isIncome = t.type === 'income';
    const pending = isPending(t);
    const title = (COL.desc && t[COL.desc]) || c?.name || (isIncome ? 'Receita' : 'Sem descrição');
    return (
      <article key={t.id}
        className={`rounded-2xl border bg-slate-900 p-4 transition hover:border-white/20 ${pending ? 'border-amber-400/30' : 'border-white/10'}`}>
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-bold ${isIncome ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/10 text-slate-300'
              }`}
          >
            {isIncome ? <Icon name="acao-receita" size={28} /> : <BrandAvatar text={String(title)} className="h-10 w-10" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h3 className="truncate font-semibold">{title}</h3>
              <span className={`shrink-0 font-bold ${pending ? 'text-slate-400' : isIncome ? 'text-emerald-300' : ''}`}>
                {isIncome ? '+' : ''}{brl((Number(t[COL.amount]) || 0) / 100)}
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-400">
                {!t._carried && t.ref_month && String(t.ref_month).slice(0, 7) !== String(t[COL.date]).slice(0, 7) && (
                  <span className="text-slate-500">
                    · Fatura de {new Date(t.ref_month + 'T00:00:00').toLocaleDateString('pt-BR', { month: 'long' })}
                  </span>
                )}
                {new Date(t[COL.date] + 'T00:00:00').toLocaleDateString('pt-BR')}
              </span>
              {isIncome ? (
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 font-medium text-emerald-300">
                  Receita
                </span>
              ) : (
                c && (
                  <span className={`rounded-full px-2.5 py-1 font-medium ${BUCKET_CLS[c.bucket] ?? 'bg-white/10 text-slate-300'}`}>
                    {c.name} · {BUCKET_LABEL[c.bucket] ?? c.bucket}
                  </span>
                )
              )}
              {pending && (
                <span className="rounded-full bg-amber-500/15 px-2.5 py-1 font-medium text-amber-300">
                  {isIncome ? 'Não recebido' : 'Não pago'}
                </span>
              )}
              {t._carried && t.ref_month && (
                <span className="text-amber-300/80">
                  · Pendente de {new Date(t.ref_month + 'T00:00:00').toLocaleDateString('pt-BR', { month: 'long' })}
                </span>
              )}
              {t.payment_method && (
                <span className="text-slate-500">
                  · {PAY_LABEL[t.payment_method] ?? PAY_EXTRA[t.payment_method] ?? t.payment_method}
                </span>
              )}
              {t[BANK.fk] && bankName(t[BANK.fk]) && (
                <span className="text-slate-500">
                  · {bankName(t[BANK.fk])}
                  {t[CARD.fk] && cardLabel(t[CARD.fk]) ? ` (${cardLabel(t[CARD.fk])})` : ''}
                </span>
              )}
            </div>

            {t._projected && (
              <Link href="/recorrentes" className="mt-3 inline-flex items-center gap-1.5 text-xs text-sky-300 hover:underline">
                <Icon name="nav-recorrentes" size={16} /> Recorrente · gerenciar
              </Link>
            )}
            <div className={`mt-3 flex flex-wrap gap-4 text-xs ${t._projected ? 'hidden' : ''}`}>
              <button
                onClick={() => togglePaid(t)}
                className={`inline-flex items-center gap-1.5 font-medium ${pending ? 'text-emerald-300 hover:text-emerald-200' : 'text-amber-300 hover:text-amber-200'}`}
              >
                <Icon name="acao-sucesso" size={18} />
                {pending
                  ? isIncome ? 'Marcar como recebido' : 'Marcar como pago'
                  : isIncome ? 'Marcar como não recebido' : 'Marcar como não pago'}
              </button>
              <button
                onClick={() => {
                  if (inModal) setPendOpen(false);
                  edit(t);
                }}
                className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white"
              >
                <Icon name="acao-editar" size={18} /> Editar
              </button>
              <button onClick={() => setToDelete(t)} className="inline-flex items-center gap-1.5 text-red-400 hover:text-red-300">
                <Icon name="acao-excluir" size={18} /> Excluir
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  };


  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-2xl space-y-5 px-4 py-6 sm:px-6">
        {/* Cabeçalho */}
        <header className="flex items-center gap-2">
          <div className="mr-auto">
            <Link href="/dashboard" className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200">
              <Icon name="arrow-left" size={16} /> Dashboard
            </Link>
            <h1 className="text-2xl font-bold tracking-tight">Lançamentos</h1>
          </div>
          <EyeToggle />
          <button
            type="button"
            onClick={() => setFilterOpen(true)}
            aria-label="Filtros"
            className="relative flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-slate-900 text-slate-200 transition hover:bg-white/10"
          >
            <Icon name="acao-filtro" size={24} />
            {activeCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-500 px-1 text-[11px] font-bold text-slate-950">
                {activeCount}
              </span>
            )}
          </button>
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

        {/* Formulário */}
        {open && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] backdrop-blur-sm"
            onClick={reset}
          >
            <form
              onSubmit={save}
              onClick={(e) => e.stopPropagation()}
              className="max-h-full w-full max-w-md space-y-4 overflow-y-auto overflow-x-hidden overscroll-contain rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl"
            >
              <div className="flex items-center gap-3">
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-full text-lg ${isIncome ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'
                    }`}
                >
                  <Icon name={isIncome ? 'acao-receita' : 'acao-despesa'} size={26} />
                </span>
                <h2 className="text-lg font-bold">
                  {editing !== null
                    ? isGroupEdit
                      ? 'Editar parcelas'
                      : isIncome
                        ? 'Editar receita'
                        : 'Editar despesa'
                    : 'Novo lançamento'}
                </h2>
              </div>

              {isError && (
                <div className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                  {msg}
                </div>
              )}

              {COL.desc && (
                <div>
                  <span className={label}>Descrição</span>
                  <input placeholder={isIncome ? 'Ex.: Salário' : 'Ex.: Mercado'} value={desc}
                    onChange={(e) => setDesc(e.target.value)} className={input} />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
                <div>
                  <span className={label}>{isGroupEdit ? 'Valor da parcela (R$)' : 'Valor (R$)'}</span>
                  <input placeholder="0,00" inputMode="decimal"
                    value={countChanged ? (groupTotalValue / newCount).toFixed(2).replace('.', ',') : amount}
                    readOnly={countChanged}
                    onChange={(e) => setAmount(e.target.value)}
                    className={input + (countChanged ? ' opacity-60' : '')} />
                </div>
                <div>
                  <span className={label}>Data</span>
                  <input type="date" value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className={input + ' min-h-[50px] [&::-webkit-date-and-time-value]:text-left'} />
                </div>
              </div>

              <div>
                <span className={label}>Categoria</span>
                <select
                  value={cat}
                  onChange={(e) => {
                    if (e.target.value === '__new__') return goAddCategory();
                    setCat(e.target.value);
                  }}
                  className={select}
                >
                  <option value="" className="text-black">Selecione...</option>
                  {[...formCats, { id: '__new__', name: '＋ Adicionar categoria' }].map((c) => (
                    <option key={c.id} value={String(c.id)} className="text-black">
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className={label}>Banco</span>
                <select
                  value={bank}
                  onChange={(e) => {
                    if (e.target.value === '__new__') return goAddBank();
                    setBank(e.target.value);
                    setCard('');
                  }}
                  className={select}
                >
                  <option value="" className="text-black">Selecione...</option>
                  {banks.map((b) => (
                    <option key={b.id} value={String(b.id)} className="text-black">
                      {b[BANK.nameCol]}
                    </option>
                  ))}
                  <option value="__new__" className="text-black">＋ Adicionar banco</option>
                </select>
                {banks.length === 0 && (
                  <button type="button" onClick={goAddBank} className="mt-1 block text-xs text-emerald-300 hover:underline">
                    Nenhum banco cadastrado — cadastrar agora
                  </button>
                )}
              </div>

              <div>
                <span className={label}>Pagamento</span>
                <div className={`grid ${isIncome || isGroupEdit ? 'grid-cols-3' : 'grid-cols-4'} gap-2 rounded-xl bg-white/5 p-1`}>
                  {Object.entries(payOptions).map(([k, v]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setPay(k);
                        if (k !== 'credito') setCard('');
                        if (!SPLIT_PAY.includes(k) && !isGroupEdit) setInstallments('1');
                      }}
                      className={`rounded-lg py-2 text-xs font-medium transition sm:text-sm ${pay === k ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
                        }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              {!isIncome && pay === 'credito' && (
                <div>
                  <span className={label}>Cartão</span>
                  <select
                    value={card}
                    onChange={(e) => setCard(e.target.value)}
                    disabled={!bank}
                    className={select}
                  >
                    <option value="" className="text-black">
                      {bank ? 'Selecione...' : 'Escolha o banco primeiro'}
                    </option>
                    {bankCards.map((c) => (
                      <option key={c.id} value={String(c.id)} className="text-black">
                        {isVirtual(c) ? '↳ ' : ''}{c[CARD.nameCol]} •••• {c[CARD.last4Col]}{isVirtual(c) ? ' (virtual)' : ''}
                      </option>
                    ))}
                  </select>
                  {bank && bankCards.length === 0 && (
                    <p className="mt-1 text-xs text-amber-300">Este banco não tem cartões cadastrados.</p>
                  )}
                  {isVirtual(selectedCard) && (
                    <p className="mt-1 text-xs text-sky-300">
                      Cartão virtual: o gasto usa o limite de {parentOf(selectedCard!)?.[CARD.nameCol] ?? 'o cartão principal'}.
                    </p>
                  )}
                </div>
              )}

              {canSplit && (
                <div>
                  <span className={label}>Parcelas</span>
                  <select value={installments} onChange={(e) => setInstallments(e.target.value)} className={select}>
                    {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={String(n)} className="text-black">
                        {n === 1
                          ? 'À vista (1x)'
                          : totalValue > 0
                            ? `${n}x de ${brl(totalValue / n)}`
                            : `${n}x`}
                      </option>
                    ))}
                  </select>
                  {Number(installments) > 1 && (
                    <p className="mt-1 text-xs text-slate-400">
                      Serão criados {installments} lançamentos, um por mês, a partir da data escolhida.
                    </p>
                  )}
                </div>
              )}

              {isGroupEdit && editGroup && (
                <div>
                  <span className={label}>Quantidade de parcelas</span>
                  <select value={installments} onChange={(e) => setInstallments(e.target.value)} className={select}>
                    {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={String(n)} className="text-black">
                        {n === 1 ? 'À vista (1x)' : `${n}x de ${brl(groupTotalValue / n)}`}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-slate-400">
                    Esta é a parcela {editGroup.number} de {editGroup.total}. Total: {brl(groupTotalValue)}.
                  </p>
                  {countChanged && (
                    <p className={`mt-1 text-xs ${newCount < editGroup.total ? 'text-amber-300' : 'text-sky-300'}`}>
                      {newCount < editGroup.total
                        ? `As últimas ${editGroup.total - newCount} parcela${editGroup.total - newCount === 1 ? '' : 's'} serão excluídas. `
                        : `Serão criadas ${newCount - editGroup.total} parcela${newCount - editGroup.total === 1 ? '' : 's'} nos meses seguintes. `}
                      O total será dividido em {newCount}x de {brl(groupTotalValue / newCount)}.
                    </p>
                  )}
                </div>
              )}

              {/* Pago / Recebido */}
              <div className="flex items-center justify-between gap-3 rounded-xl bg-white/5 p-3">
                <div>
                  <span className="text-sm font-medium">{isIncome ? 'Recebido' : 'Pago'}</span>
                  <p className="text-xs text-slate-400">
                    {paid
                      ? isIncome ? 'Entra nas somas de Receitas.' : 'Entra nas somas de Gastos.'
                      : `Pendente: não entra nas somas e fica para o mês seguinte até ser ${isIncome ? 'recebido' : 'pago'}.`}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={paid}
                  aria-label={isIncome ? 'Marcar como recebido' : 'Marcar como pago'}
                  onClick={() => setPaid((v) => !v)}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition ${paid ? 'bg-emerald-500' : 'bg-white/15'}`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${paid ? 'left-[22px]' : 'left-0.5'}`}
                  />
                </button>
              </div>

              {editing !== null && !isGroupEdit && (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-white/5 p-3">
                  <div>
                    <span className="text-sm font-medium">{isIncome ? 'Receita recorrente' : 'Despesa recorrente'}</span>
                    <p className="text-xs text-slate-400">
                      Será lançada todo dia {Number(date.slice(8, 10)) || '—'} de cada mês. Gerencie em Recorrentes.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={recurring}
                    aria-label="Tornar recorrente"
                    onClick={() => setRecurring((v) => !v)}
                    className={`relative h-6 w-11 shrink-0 rounded-full transition ${recurring ? 'bg-emerald-500' : 'bg-white/15'}`}
                  >
                    <span
                      className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${recurring ? 'left-[22px]' : 'left-0.5'}`}
                    />
                  </button>
                </div>
              )}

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

        {/* Pop-up de pendentes */}
        {pendOpen && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] backdrop-blur-sm"
            onClick={() => setPendOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-full w-full max-w-md flex-col space-y-3 rounded-2xl border border-white/10 bg-slate-950 p-4 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">Pendentes</h2>
                  <p className="text-xs text-amber-300">
                    {pendCount} pendente{pendCount === 1 ? '' : 's'}
                    {pendExpenses > 0 && ` · ${brl(pendExpenses / 100)} a pagar`}
                    {pendIncomes > 0 && ` · ${brl(pendIncomes / 100)} a receber`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPendOpen(false)}
                  aria-label="Fechar"
                  className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300 hover:bg-white/10"
                >
                  Fechar
                </button>
              </div>
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain">
                {txs
                  .filter(isPending)
                  .sort((a, b) => String(a[COL.date]).localeCompare(String(b[COL.date])))
                  .map((t) => renderCard(t, true))}
              </div>
            </div>
          </div>
        )}


        {/* Pop-up de exclusão */}
        {toDelete && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={() => !deleting && setToDelete(null)}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-500/15 text-lg">
                  <Icon name="acao-excluir" size={26} />
                </div>
                <div>
                  <h2 className="font-semibold">Excluir lançamento?</h2>
                  <p className="text-xs text-slate-400">Essa ação não pode ser desfeita.</p>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm">
                <div className="truncate font-medium">
                  {(COL.desc && toDelete[COL.desc]) ||
                    (Array.isArray(toDelete.categories) ? toDelete.categories[0] : toDelete.categories)?.name ||
                    (toDelete.type === 'income' ? 'Receita' : 'Sem descrição')}
                </div>
                <div className="mt-1 flex items-center justify-between text-xs text-slate-400">
                  <span>{new Date(toDelete[COL.date] + 'T00:00:00').toLocaleDateString('pt-BR')}</span>
                  <span className={`font-bold ${toDelete.type === 'income' ? 'text-emerald-300' : 'text-red-300'}`}>
                    {brl((Number(toDelete[COL.amount]) || 0) / 100)}
                  </span>
                </div>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => confirmRemove()}
                  disabled={deleting}
                  className="flex-1 rounded-xl bg-red-500 py-3 text-sm font-semibold text-white transition hover:bg-red-400 disabled:opacity-60"
                >
                  {deleting ? 'Excluindo...' : 'Excluir'}
                </button>

                {toDelete.installment_group && (
                  <button
                    type="button"
                    onClick={() => confirmRemove(true)}
                    disabled={deleting}
                    className="flex-1 rounded-xl border border-red-400/40 py-3 text-sm font-semibold text-red-300 transition hover:bg-red-500/10 disabled:opacity-60"
                  >
                    Todas ({toDelete.installment_total}x)
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setToDelete(null)}
                  disabled={deleting}
                  className="rounded-xl border border-white/10 px-5 text-sm text-slate-300 transition hover:bg-white/5 disabled:opacity-60"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Seletor de mês */}
        <div className="flex items-center justify-between rounded-full border border-white/10 bg-slate-900 p-1">
          <button onClick={() => shift(-1)} aria-label="Mês anterior"
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"><Icon name="arrow-left" size={20} /></button>
          <span className="font-semibold capitalize">{monthLabel}</span>
          <button onClick={() => shift(1)} aria-label="Próximo mês"
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"><Icon name="arrow-right" size={20} /></button>
        </div>

        <SearchBar value={q} onChange={setQ} placeholder="Buscar lançamento, categoria, banco, valor..." />

        {/* Filtros */}
        {filtering && (
          <p className="text-center text-xs text-slate-400">
            {filteredAll.length} de {txs.length} lançamento{txs.length === 1 ? '' : 's'} com os filtros aplicados
          </p>
        )}

        {filterOpen && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] backdrop-blur-sm"
            onClick={() => setFilterOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="max-h-full w-full max-w-md space-y-4 overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Filtros</h2>
                <button type="button" onClick={clearFilters} className="text-xs text-emerald-300 hover:underline">
                  Limpar
                </button>
              </div>

              <div>
                <span className={label}>Tipo de gasto</span>
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-white/5 p-1">
                  {([['all', 'Todos'], ['essential', 'Essencial'], ['free', 'Livre']] as const).map(([k, v]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setBucketFilter(k);
                        setCatFilter('all');
                      }}
                      className={`rounded-lg py-2 text-sm font-medium transition ${bucketFilter === k ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
                        }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className={label}>Categoria</span>
                <select
                  value={catFilter}
                  onChange={(e) => setCatFilter(e.target.value)}
                  aria-label="Filtrar por categoria"
                  className={select}
                >
                  <option value="all" className="text-black">Todas as categorias</option>
                  {catOptions.map((c) => (
                    <option key={c.id} value={String(c.id)} className="text-black">{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <span className={label}>Forma de pagamento</span>
                <select
                  value={payFilter}
                  onChange={(e) => setPayFilter(e.target.value)}
                  aria-label="Filtrar por forma de pagamento"
                  className={select}
                >
                  <option value="all" className="text-black">Todas as formas</option>
                  {Object.entries({ ...PAY_LABEL, ...PAY_EXTRA }).map(([k, v]) => (
                    <option key={k} value={k} className="text-black">{v}</option>
                  ))}
                </select>
              </div>

              <div>
                <span className={label}>Banco</span>
                <select value={bankFilter} onChange={(e) => setBankFilter(e.target.value)}
                  aria-label="Filtrar por banco" className={select}>
                  <option value="all" className="text-black">Todos os bancos</option>
                  {banks.map((b) => (
                    <option key={b.id} value={String(b.id)} className="text-black">{b[BANK.nameCol]}</option>
                  ))}
                </select>
              </div>

              <div>
                <span className={label}>Movimentação</span>
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-white/5 p-1">
                  {([['all', 'Todas'], ['expense', 'Despesa'], ['income', 'Receita']] as const).map(([k, v]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setTypeFilter(k)}
                      className={`rounded-lg py-2 text-sm font-medium transition ${typeFilter === k ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
                        }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className={label}>Classificar por</span>
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-white/5 p-1">
                  {([['date', 'Data'], ['amount', 'Valor']] as const).map(([k, v]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setSortBy(k)}
                      className={`rounded-lg py-2 text-sm font-medium transition ${sortBy === k ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
                        }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl bg-white/5 p-1">
                  {([['desc', sortBy === 'date' ? 'Mais recentes' : 'Maior valor'], ['asc', sortBy === 'date' ? 'Mais antigos' : 'Menor valor']] as const).map(([k, v]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setSortDir(k)}
                      className={`rounded-lg py-2 text-sm font-medium transition ${sortDir === k ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
                        }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
              >
                Ver {filteredAll.length} lançamento{filteredAll.length === 1 ? '' : 's'}
              </button>
            </div>
          </div>
        )}

        {/* Resumo */}
        <section className="rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900 to-slate-900/40 p-5">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <div className="text-xs opacity-60">Gastos</div>
              <div className="font-bold text-red-300">{brl(expenses / 100)}</div>
            </div>
            <div>
              <div className="text-xs opacity-60">Receitas</div>
              <div className="font-bold text-emerald-300">{brl(incomes / 100)}</div>
            </div>
            <div>
              <div className="text-xs opacity-60">Saldo</div>
              <div className={`font-bold ${balance < 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                {brl(balance / 100)}
              </div>
            </div>
          </div>
          <p className="mt-3 text-center text-xs text-slate-400">
            {txs.length} lançamento{txs.length === 1 ? '' : 's'} no mês
          </p>
          {pendCount > 0 && (
            <button
              type="button"
              onClick={() => setPendOpen(true)}
              className="mx-auto mt-1 block text-center text-xs text-amber-300 underline-offset-2 hover:underline"
            >
              {pendCount} pendente{pendCount === 1 ? '' : 's'}
              {pendExpenses > 0 && ` · ${brl(pendExpenses / 100)} a pagar`}
              {pendIncomes > 0 && ` · ${brl(pendIncomes / 100)} a receber`}
              {' ›'}
            </button>
          )}

        </section>

        {/* Lista */}
        <section className="space-y-3">
          {loading ? (
            [0, 1, 2].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-900" />
            ))
          ) : (
            <>
              {filtered.map((t) => renderCard(t))}

              {visible < filteredAll.length && (
                <div ref={sentinelRef} className="py-4 text-center text-xs text-slate-500">
                  Carregando mais...
                </div>
              )}

              {filtered.length === 0 && (
                <div className="rounded-2xl border border-dashed border-white/15 p-10 text-center">
                  <div className="flex justify-center"><Icon name="nav-lancamentos" size={48} /></div>
                  <p className="mt-2 font-medium">
                    {filtering ? 'Nenhum lançamento com esses filtros' : 'Nenhum lançamento neste mês'}
                  </p>
                  <p className="text-sm text-slate-400">Use o botão Lançar para registrar um gasto.</p>
                </div>
              )}
            </>
          )}
        </section>

      </div>
    </main>
  );
}
