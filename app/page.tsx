'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import NextImage from 'next/image';

const input =
  'w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm placeholder:text-slate-500 outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20';
const label = 'mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400';
// Evita redirecionar para o dashboard enquanto a senha está sendo redefinida
const flow = { recovering: false };

// Foto escolhida no cadastro: guardada até existir sessão (e-mail confirmado)
const PENDING_KEY = 'pending_profile_avatar';

function toAvatar(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const size = 256;
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const s = Math.min(img.width, img.height);
      c.getContext('2d')!.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Imagem inválida'));
    };
    img.src = url;
  });
}

async function flushAvatar() {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (!raw) return;
    const pending = JSON.parse(raw) as { email: string; data: string };
    const { data: u } = await supabase.auth.getUser();
    if (!u.user || u.user.email?.toLowerCase() !== pending.email.toLowerCase()) return;
    localStorage.removeItem(PENDING_KEY);
    const blob = await (await fetch(pending.data)).blob();
    const path = `${u.user.id}/avatar.jpg`;
    const { error } = await supabase.storage
      .from('avatars')
      .upload(path, blob, { upsert: true, contentType: 'image/jpeg' });
    if (error) return;
    const url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl + `?t=${Date.now()}`;
    await supabase.auth.updateUser({ data: { avatar_url: url } });
  } catch {}
}

export default function Home() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) {
        await flushAvatar();
        router.replace('/dashboard');
      } else setChecking(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      if (s && !flow.recovering) {
        setTimeout(() => flushAvatar().finally(() => router.replace('/dashboard')), 0);
      }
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
  const router = useRouter();
  const [step, setStep] = useState<'login' | 'signup' | 'email' | 'code'>('login');
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [newPwd2, setNewPwd2] = useState('');

  async function pickAvatar(ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return setMsg('Escolha uma imagem.');
    try {
      setAvatar(await toAvatar(file));
      setMsg('');
    } catch {
      setMsg('Não foi possível ler essa imagem.');
    }
  }

  function back() {
    flow.recovering = false;
    setStep('login');
    setCode('');
    setNewPwd('');
    setNewPwd2('');
    setMsg('');
    setOk(false);
  }

  async function sendCode() {
    setMsg('');
    setOk(false);
    if (!email.trim()) return setMsg('Informe seu e-mail.');
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    setBusy(false);
    if (error) {
      return setMsg(
        /signups not allowed|not found/i.test(error.message)
          ? 'Não encontramos uma conta com esse e-mail.'
          : error.message
      );
    }
    setStep('code');
    setOk(true);
    setMsg('Enviamos um código para o seu e-mail.');
  }

  async function resetPassword() {
    setMsg('');
    setOk(false);
    if (!code.trim()) return setMsg('Informe o código recebido.');
    if (newPwd.length < 6) return setMsg('A senha precisa ter ao menos 6 caracteres.');
    if (newPwd !== newPwd2) return setMsg('As senhas não conferem.');
    setBusy(true);
    flow.recovering = true;
    const { error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: code.trim(),
      type: 'recovery',
    });
    if (error) {
      flow.recovering = false;
      setBusy(false);
      return setMsg('Código inválido ou expirado.');
    }
    const { error: e2 } = await supabase.auth.updateUser({ password: newPwd });
    setBusy(false);
    if (e2) {
      flow.recovering = false;
      await supabase.auth.signOut();
      return setMsg(e2.message);
    }
    flow.recovering = false;
    router.replace('/dashboard');
  }

  async function submit(mode: 'in' | 'up') {
    setMsg('');
    setOk(false);
    if (mode === 'up' && !name.trim()) {
      setMsg('Informe seu nome.');
      return;
    }
    if (!email.trim() || !password) {
      setMsg('Informe e-mail e senha.');
      return;
    }
    if (mode === 'up' && password.length < 6) {
      setMsg('A senha precisa ter ao menos 6 caracteres.');
      return;
    }
    setBusy(true);
    if (mode === 'in') {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      setBusy(false);
      if (error) {
        setMsg(
          /email not confirmed/i.test(error.message)
            ? 'E-mail não confirmado. Confirme seu e-mail para entrar.'
            : /invalid login credentials/i.test(error.message)
            ? 'E-mail ou senha incorretos.'
            : error.message
        );
      }
      return;
    }
    if (avatar) {
      localStorage.setItem(PENDING_KEY, JSON.stringify({ email: email.trim(), data: avatar }));
    }
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: name.trim() } },
    });
    setBusy(false);
    if (error) {
      localStorage.removeItem(PENDING_KEY);
      return setMsg(error.message);
    }
    setPassword('');
    setName('');
    setAvatar('');
    setStep('login');
    setOk(true);
    setMsg('Conta criada! Confirme seu e-mail e entre.');
  }

  return (
    <main className="flex min-h-screen items-center bg-slate-950 px-4 text-slate-100">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (step === 'email') sendCode();
          else if (step === 'code') resetPassword();
          else if (step === 'signup') submit('up');
          else submit('in');
        }}
        className="mx-auto w-full max-w-sm space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-6 shadow-xl shadow-black/20"
      >
        <div className="text-center">
          <NextImage
            src="/logo.png"
            alt="Finanças"
            width={96}
            height={96}
            priority
            className="mx-auto h-24 w-24 object-contain"
          />
          <h1 className="mt-2 text-2xl font-bold tracking-tight">
            {step === 'login' ? 'Entrar' : step === 'signup' ? 'Criar conta' : 'Redefinir senha'}
          </h1>
          <p className="text-sm text-slate-400">
            {step === 'login'
              ? 'Acesse suas finanças'
              : step === 'signup'
              ? 'Adicione sua foto e seus dados'
              : step === 'email'
              ? 'Receba um código por e-mail'
              : 'Digite o código e a nova senha'}
          </p>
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

        {step === 'signup' && (
          <>
            <div className="flex flex-col items-center gap-2">
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={pickAvatar} />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                aria-label="Adicionar foto de perfil"
                className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border border-dashed border-white/20 bg-white/5 text-3xl transition hover:bg-white/10"
              >
                {avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatar} alt="Foto de perfil" className="h-full w-full object-cover" />
                ) : (
                  <span>📷</span>
                )}
              </button>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="text-emerald-300 hover:underline"
                >
                  {avatar ? 'Trocar foto' : 'Adicionar foto (opcional)'}
                </button>
                {avatar && (
                  <button
                    type="button"
                    onClick={() => setAvatar('')}
                    className="text-slate-400 hover:text-slate-200"
                  >
                    Remover
                  </button>
                )}
              </div>
            </div>
            <div>
              <span className={label}>Nome no app</span>
              <input
                className={input}
                placeholder="Como quer ser chamado"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          </>
        )}
        <div>
          <span className={label}>E-mail</span>
          <input
            className={input}
            type="email"
            placeholder="voce@email.com"
            autoComplete="email"
            disabled={step === 'code'}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        {(step === 'login' || step === 'signup') && (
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
          {step === 'login' && (
          <button
            type="button"
            onClick={() => {
              setStep('email');
              setPassword('');
              setMsg('');
              setOk(false);
            }}
            className="mt-2 text-xs text-emerald-300 hover:underline"
          >
            Esqueci minha senha
          </button>
          )}
        </div>
        )}

        {step === 'email' && (
          <p className="text-sm text-slate-400">
            Informe seu e-mail e enviaremos um código de confirmação.
          </p>
        )}

        {step === 'code' && (
          <>
            <div>
              <span className={label}>Código</span>
              <input
                className={input}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="Código recebido por e-mail"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
              <button
                type="button"
                disabled={busy}
                onClick={sendCode}
                className="mt-2 text-xs text-emerald-300 hover:underline"
              >
                Reenviar código
              </button>
            </div>
            <div>
              <span className={label}>Nova senha</span>
              <input
                className={input}
                type="password"
                autoComplete="new-password"
                placeholder="Mínimo 6 caracteres"
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
              />
            </div>
            <div>
              <span className={label}>Confirmar nova senha</span>
              <input
                className={input}
                type="password"
                autoComplete="new-password"
                value={newPwd2}
                onChange={(e) => setNewPwd2(e.target.value)}
              />
            </div>
          </>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          {busy
            ? 'Aguarde...'
            : step === 'login'
            ? 'Entrar'
            : step === 'signup'
            ? 'Criar conta'
            : step === 'email'
            ? 'Enviar código'
            : 'Alterar senha e entrar'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (step === 'login') {
              setStep('signup');
              setMsg('');
              setOk(false);
            } else back();
          }}
          className="w-full rounded-xl border border-white/10 py-3 text-sm text-slate-300 transition hover:bg-white/5 disabled:opacity-50"
        >
          {step === 'login' ? 'Criar conta' : 'Voltar ao login'}
        </button>
      </form>
    </main>
  );
}
