"use client";

import { useEffect, useState, FormEvent } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import type { Session } from "@supabase/supabase-js";

type Option = { id: string; name: string };

const PAY_LABEL: Record<string, string> = {
  credito: "Crédito",
  debito: "Débito",
  pix: "Pix",
  dinheiro: "Dinheiro",
};

const input =
  "w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm placeholder:text-slate-500 outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20";
const select = input + " appearance-none";
const label = "mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400";

export default function Home() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-800 text-slate-400">
        <p className="animate-pulse text-sm">Carregando...</p>
      </main>
    );
  }
  return session ? <QuickEntry /> : <Login />;
}

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(mode: "in" | "up") {
    setMsg("");
    setOk(false);
    if (!email.trim() || !password) {
      setMsg("Informe e-mail e senha.");
      return;
    }
    setBusy(true);
    const fn = mode === "in" ? supabase.auth.signInWithPassword : supabase.auth.signUp;
    const { error } = await fn.call(supabase.auth, { email, password });
    setBusy(false);
    if (error) setMsg(error.message);
    else if (mode === "up") {
      setOk(true);
      setMsg("Conta criada. Se pedir, confirme o e-mail e entre.");
    }
  }

  return (
    <main className="flex min-h-screen items-center bg-slate-800 px-4 text-slate-100">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit("in");
        }}
        className="mx-auto w-full max-w-sm space-y-4 rounded-2xl border border-white/10 bg-slate-800 p-6"
      >
        <div className="text-center">
          <div className="text-4xl">💰</div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">Entrar</h1>
          <p className="text-sm text-slate-400">Acesse suas finanças</p>
        </div>

        {msg && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm ${
              ok
                ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
                : "border-red-400/30 bg-red-500/10 text-red-300"
            }`}
          >
            {msg}
          </div>
        )}

        <div>
          <span className={label}>E-mail</span>
          <input
            className={input}
            type="email"
            placeholder="voce@email.com"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div>
          <span className={label}>Senha</span>
          <input
            className={input}
            type="password"
            placeholder="Mínimo 6 caracteres"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          {busy ? "Aguarde..." : "Entrar"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => submit("up")}
          className="w-full rounded-xl border border-white/10 py-3 text-sm text-slate-300 transition hover:bg-white/5 disabled:opacity-50"
        >
          Criar conta
        </button>
      </form>
    </main>
  );
}

function QuickEntry() {
  const [type, setType] = useState<"expense" | "income">("expense");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [payment, setPayment] = useState("credito");
  const [date, setDate] = useState(new Date().toLocaleDateString("sv-SE")); // AAAA-MM-DD
  const [categories, setCategories] = useState<Option[]>([]);
  const [accounts, setAccounts] = useState<Option[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const [c, a] = await Promise.all([
        supabase.from("categories").select("id,name").order("name"),
        supabase.from("accounts").select("id,name").order("name"),
      ]);
      setCategories(c.data ?? []);
      setAccounts(a.data ?? []);
      if (a.data?.[0]) setAccountId(a.data[0].id);
    })();
  }, []);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(""), 4000);
    return () => clearTimeout(t);
  }, [msg]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    const value = parseFloat(amount.replace(/\./g, "").replace(",", "."));
    if (!Number.isFinite(value) || value <= 0) return setMsg("Erro: valor inválido.");
    if (!description.trim()) return setMsg("Erro: informe a descrição.");

    setBusy(true);
    const { error } = await supabase.from("transactions").insert({
      type,
      amount_cents: Math.round(value * 100),
      description: description.trim(),
      date,
      category_id: categoryId || null,
      account_id: accountId || null,
      payment_method: type === "expense" ? payment : null,
    });
    setBusy(false);

    if (error) return setMsg("Erro: " + error.message);
    setMsg("Salvo com sucesso ✅");
    setAmount("");
    setDescription("");
  }

  const isError = msg.startsWith("Erro");
  const isExpense = type === "expense";

  return (
    <main className="min-h-screen bg-slate-800 text-slate-100">
      <div className="mx-auto max-w-2xl space-y-5 px-4 py-6 sm:px-6">
        {/* Cabeçalho */}
        <header className="flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-400">Registro rápido</p>
            <h1 className="text-2xl font-bold tracking-tight">Novo lançamento</h1>
          </div>
          <button
            onClick={() => supabase.auth.signOut()}
            className="rounded-xl border border-white/10 px-4 py-2.5 text-sm text-slate-300 transition hover:bg-white/5"
          >
            Sair
          </button>
        </header>

        {/* Aviso */}
        {msg && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm ${
              isError
                ? "border-red-400/30 bg-red-500/10 text-red-300"
                : "border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
            }`}
          >
            {msg}
          </div>
        )}

        {/* Formulário */}
        <form
          onSubmit={save}
          className="space-y-4 rounded-2xl border border-white/10 bg-slate-800 p-5"
        >
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-white/5 p-1">
            {(["expense", "income"] as const).map((t) => (
              <button
                type="button"
                key={t}
                onClick={() => setType(t)}
                className={`rounded-lg py-2.5 text-sm font-semibold transition ${
                  type === t
                    ? t === "expense"
                      ? "bg-red-500 text-white"
                      : "bg-emerald-500 text-slate-950"
                    : "text-slate-300 hover:bg-white/5"
                }`}
              >
                {t === "expense" ? "Despesa" : "Receita"}
              </button>
            ))}
          </div>

          <div>
            <span className={label}>Valor (R$)</span>
            <input
              className={input + " py-4 text-3xl font-bold"}
              inputMode="decimal"
              placeholder="0,00"
              aria-label="Valor"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>

          <div>
            <span className={label}>Descrição</span>
            <input
              className={input}
              placeholder="Ex.: Gasolina"
              aria-label="Descrição"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className={label}>Categoria</span>
              <select
                className={select}
                aria-label="Categoria"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="" className="text-black">Selecione...</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id} className="text-black">{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <span className={label}>Conta</span>
              <select
                className={select}
                aria-label="Conta"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id} className="text-black">{a.name}</option>
                ))}
              </select>
            </div>
          </div>

          {isExpense && (
            <div>
              <span className={label}>Pagamento</span>
              <div className="grid grid-cols-4 gap-2 rounded-xl bg-white/5 p-1">
                {Object.entries(PAY_LABEL).map(([k, v]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setPayment(k)}
                    className={`rounded-lg py-2 text-xs font-medium transition sm:text-sm ${
                      payment === k
                        ? "bg-emerald-500 text-slate-950"
                        : "text-slate-300 hover:bg-white/5"
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <span className={label}>Data</span>
            <input
              className={input}
              type="date"
              aria-label="Data"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-emerald-500 py-3.5 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {busy ? "Salvando..." : `Salvar ${isExpense ? "despesa" : "receita"}`}
          </button>
        </form>

        {/* Links rápidos */}
        <nav className="grid grid-cols-3 gap-2 text-center text-sm sm:grid-cols-5">
          {[
            { href: "/dashboard", label: "Dashboard", icon: "📊" },
            { href: "/lancamentos", label: "Lançamentos", icon: "🧾" },
            { href: "/recorrentes", label: "Recorrentes", icon: "🔁" },
            { href: "/investimentos", label: "Investimentos", icon: "💰" },
            { href: "/metas", label: "Metas", icon: "🎯" },
          ].map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="rounded-xl border border-white/10 bg-slate-800 p-3 transition hover:border-white/20"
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


