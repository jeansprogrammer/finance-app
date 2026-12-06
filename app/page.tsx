"use client";

import { useEffect, useState, FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import type { Session } from "@supabase/supabase-js";

type Option = { id: string; name: string };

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

  if (loading) return <p className="p-6">Carregando...</p>;
  return session ? <QuickEntry /> : <Login />;
}

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");

  async function submit(mode: "in" | "up") {
    setMsg("");
    const fn = mode === "in" ? supabase.auth.signInWithPassword : supabase.auth.signUp;
    const { error } = await fn.call(supabase.auth, { email, password });
    if (error) setMsg(error.message);
    else if (mode === "up") setMsg("Conta criada. Se pedir, confirme o e-mail e entre.");
  }

  return (
    <main className="mx-auto max-w-sm p-6 space-y-3">
      <h1 className="text-2xl font-bold">Entrar</h1>
      <input className="w-full border rounded p-3" type="email" placeholder="E-mail"
        value={email} onChange={(e) => setEmail(e.target.value)} />
      <input className="w-full border rounded p-3" type="password" placeholder="Senha (mín. 6)"
        value={password} onChange={(e) => setPassword(e.target.value)} />
      <button className="w-full rounded bg-blue-700 text-white p-3" onClick={() => submit("in")}>Entrar</button>
      <button className="w-full rounded border p-3" onClick={() => submit("up")}>Criar conta</button>
      {msg && <p className="text-sm text-red-600">{msg}</p>}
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

  async function save(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    const value = parseFloat(amount.replace(/\./g, "").replace(",", "."));
    if (!Number.isFinite(value) || value <= 0) return setMsg("Valor inválido.");
    if (!description.trim()) return setMsg("Informe a descrição.");

    const { error } = await supabase.from("transactions").insert({
      type,
      amount_cents: Math.round(value * 100),
      description: description.trim(),
      date,
      category_id: categoryId || null,
      account_id: accountId || null,
      payment_method: type === "expense" ? payment : null,
    });

    if (error) return setMsg("Erro: " + error.message);
    setMsg("Salvo ✅");
    setAmount("");
    setDescription("");
  }

  return (
    <main className="mx-auto max-w-sm p-6">
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-bold">Novo lançamento</h1>
        <button className="text-sm underline" onClick={() => supabase.auth.signOut()}>Sair</button>
      </div>

      <form onSubmit={save} className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          {(["expense", "income"] as const).map((t) => (
            <button type="button" key={t} onClick={() => setType(t)}
              className={`rounded p-3 border ${type === t ? "bg-blue-700 text-white" : ""}`}>
              {t === "expense" ? "Despesa" : "Receita"}
            </button>
          ))}
        </div>

        <input className="w-full border rounded p-3 text-2xl" inputMode="decimal"
          placeholder="0,00" aria-label="Valor" value={amount}
          onChange={(e) => setAmount(e.target.value)} />

        <input className="w-full border rounded p-3" placeholder="Descrição (ex.: Gasolina)"
          aria-label="Descrição" value={description} onChange={(e) => setDescription(e.target.value)} />

        <select className="w-full border rounded p-3" aria-label="Categoria"
          value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">Categoria</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>

        <select className="w-full border rounded p-3" aria-label="Conta"
          value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>

        {type === "expense" && (
          <select className="w-full border rounded p-3" aria-label="Pagamento"
            value={payment} onChange={(e) => setPayment(e.target.value)}>
            <option value="credito">Crédito</option>
            <option value="debito">Débito</option>
            <option value="pix">Pix</option>
            <option value="dinheiro">Dinheiro</option>
          </select>
        )}

        <input className="w-full border rounded p-3" type="date" aria-label="Data"
          value={date} onChange={(e) => setDate(e.target.value)} />

        <button className="w-full rounded bg-green-700 text-white p-3 text-lg">Salvar</button>
        {msg && <p className="text-sm">{msg}</p>}
      </form>
    </main>
  );
}


