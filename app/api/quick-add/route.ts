import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { timingSafeEqual } from 'crypto';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const text = (body: string, status = 200) =>
  new NextResponse(body, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });

function authorized(req: Request) {
  const expected = process.env.QUICK_ADD_TOKEN ?? '';
  const got = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!expected || got.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

function admin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );
}

const norm = (s: unknown) =>
  String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

function parseAmount(raw: unknown): number | null {
  let s = String(raw ?? '').replace(/[R$\s]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100);
}

const PAYMENTS = ['pix', 'credito'];

// GET /api/quick-add?kind=expense|income -> nomes das categorias, uma por linha
export async function GET(req: Request) {
  if (!authorized(req)) return text('Não autorizado', 401);

  const kind = new URL(req.url).searchParams.get('kind') === 'income' ? 'income' : 'expense';
  const { data, error } = await admin()
    .from('categories')
    .select('name')
    .eq('kind', kind)
    .order('name');

  if (error) return text(`Erro: ${error.message}`, 500);
  const names = (data ?? []).map((c) => c.name);
  return text(['Sem categoria', ...names].join('\n'));
}

// POST { type, amount, description, category, payment_method }
export async function POST(req: Request) {
  if (!authorized(req)) return text('Não autorizado', 401);

  const userId = process.env.QUICK_ADD_USER_ID;
  if (!userId) return text('Erro: QUICK_ADD_USER_ID não configurado', 500);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return text('Erro: JSON inválido', 400);
  }

  const t = norm(body.type);
  const type = t === 'income' || t === 'receita' ? 'income' : t === 'expense' || t === 'despesa' ? 'expense' : null;
  if (!type) return text('Erro: tipo inválido', 400);

  const cents = parseAmount(body.amount);
  if (!cents) return text('Erro: valor inválido', 400);

  const description = String(body.description ?? '').trim() || (type === 'income' ? 'Receita' : 'Despesa');

  const pm = norm(body.payment_method);
  const payment_method = PAYMENTS.includes(pm) ? pm : 'pix';

  const sb = admin();

  let category_id: string | null = null;
  const catName = String(body.category ?? '').trim();
  if (catName && norm(catName) !== 'sem categoria') {
    const { data: cats } = await sb.from('categories').select('id, name').eq('kind', type);
    const found = (cats ?? []).find((c) => norm(c.name) === norm(catName));
    if (!found) return text(`Erro: categoria "${catName}" não encontrada`, 400);
    category_id = found.id;
  }

  // Data de hoje no fuso de Salvador
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia' }).format(new Date());

  const { error } = await sb.from('transactions').insert({
    user_id: userId,
    type,
    date,
    description,
    amount_cents: cents,
    category_id,
    payment_method,
  });

  if (error) return text(`Erro: ${error.message}`, 500);

  const valor = (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  return text(`✅ ${type === 'income' ? 'Receita' : 'Despesa'} de ${valor} lançada${catName ? ` em ${catName}` : ''}`);
}
