'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

const input =
  'w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm placeholder:text-slate-500 outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20';
const label = 'mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400';

export default function Home() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) router.replace('/dashboard');
      else setChecking(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      if (s) router.replace('/dashboard');
    });
    return () => sub.subscription.unsubscribe();
  }, [router]);

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-400">
        <p className="animate-pulse text-sm">Carregando...</p>
      </main>
    );
  }
  return <Login />;
}

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(mode: 'in' | 'up') {
    setMsg('');
    setOk(false);
    if (!email.trim() || !password) {
      setMsg('Informe e-mail e senha.');
      return;
    }
    setBusy(true);
    const fn = mode === 'in' ? supabase.auth.signInWithPassword : supabase.auth.signUp;
    const { error } = await fn.call(supabase.auth, { email, password });
    setBusy(false);
    if (error) setMsg(error.message);
    else if (mode === 'up') {
      setOk(true);
      setMsg('Conta criada. Se pedir, confirme o e-mail e entre.');
    }
  }

  return (
    <main className="flex min-h-screen items-center bg-slate-950 px-4 text-slate-100">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit('in');
        }}
        className="mx-auto w-full max-w-sm space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-6 shadow-xl shadow-black/20"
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
                ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
                : 'border-red-400/30 bg-red-500/10 text-red-300'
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
          {busy ? 'Aguarde...' : 'Entrar'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => submit('up')}
          className="w-full rounded-xl border border-white/10 py-3 text-sm text-slate-300 transition hover:bg-white/5 disabled:opacity-50"
        >
          Criar conta
        </button>
      </form>
    </main>
  );
}
