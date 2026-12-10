'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useNotifications } from '@/lib/notifications';

type View = 'home' | 'edit' | 'metas' | 'notif' | 'privacy' | 'help';

const STEPS = Array.from({ length: 21 }, (_, i) => i * 5);
const PRESETS = [
  { label: '50 / 20 / 30', e: 50, i: 20 },
  { label: '60 / 20 / 20', e: 60, i: 20 },
  { label: '50 / 30 / 20', e: 50, i: 30 },
  { label: '70 / 10 / 20', e: 70, i: 10 },
];
const TITLES: Record<View, string> = {
  home: 'Perfil',
  edit: 'Editar perfil',
  metas: 'Minhas metas',
  notif: 'Notificações',
  privacy: 'Privacidade',
  help: 'Ajuda',
};
const FAQ = [
  ['Como lanço um gasto?', 'Em Lançamentos, toque em “+ Novo”, preencha e salve.'],
  ['Como funcionam os recorrentes?', 'Cadastre a conta fixa e use “Gerar do mês” para criar os lançamentos.'],
  ['O que são Essencial, Investimento e Livre?', 'É a divisão da sua renda definida em Minhas metas.'],
  ['Como acompanho resgates?', 'Em Investimentos, os resgates dos próximos 30 dias aparecem em destaque.'],
];

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const card = 'space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-5';
const input =
  'w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm placeholder:text-slate-500 outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20';
const select = input + ' appearance-none';
const label = 'mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400';
const btn =
  'w-full rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50';

function Toggle({ on, onChange, name }: { on: boolean; onChange: (v: boolean) => void; name: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={name}
      onClick={() => onChange(!on)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? 'bg-emerald-500' : 'bg-white/15'}`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${on ? 'left-[22px]' : 'left-0.5'}`}
      />
    </button>
  );
}

function Row({
  icon, text, onClick, right, danger,
}: { icon: string; text: string; onClick?: () => void; right?: React.ReactNode; danger?: boolean }) {
  const cls = `flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm transition ${
    onClick ? 'hover:bg-white/5' : ''
  } ${danger ? 'text-red-300' : ''}`;
  const content = (
    <>
      <span className="text-lg">{icon}</span>
      <span className="flex-1 font-medium">{text}</span>
      {right ?? (onClick && !danger ? <span className="text-slate-500">›</span> : null)}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className={cls}>{content}</button>
  ) : (
    <div className={cls}>{content}</div>
  );
}

export default function Perfil() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<View>('home');
  const [loading, setLoading] = useState(true);
  const [uid, setUid] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState('');
  const [uploading, setUploading] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [pwd, setPwd] = useState('');
  const [pwd2, setPwd2] = useState('');
  const [oldPwd, setOldPwd] = useState('');
  const [forgot, setForgot] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [income, setIncome] = useState('');
  const [e, setE] = useState(50);
  const [i, setI] = useState(20);
  const [msg, setMsg] = useState('');
  const [light, setLight] = useState(false);
  const { perm, on: notifOn, toggle: toggleNotifications } = useNotifications();
  const [confirmOut, setConfirmOut] = useState(false);

  const f = 100 - e - i;
  const inc = Number(income.replace(',', '.')) || 0;
  const isError = msg.startsWith('Erro');

  useEffect(() => {
    setLight(document.documentElement.classList.contains('light'));

    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) {
        router.replace('/');
        return;
      }
      setUid(u.user.id);
      setEmail(u.user.email ?? '');
      setName(u.user.user_metadata?.full_name ?? '');
      setAvatar(u.user.user_metadata?.avatar_url ?? '');

      const { data } = await supabase
        .from('budget_settings').select('*').eq('user_id', u.user.id).maybeSingle();
      if (data) {
        setIncome(String(data.monthly_income ?? ''));
        setE(data.essential_pct);
        setI(data.investment_pct);
      }
      setLoading(false);
    })();
  }, [router]);

  useEffect(() => {
    if (!msg || msg === 'Salvando...') return;
    const t = setTimeout(() => setMsg(''), 4000);
    return () => clearTimeout(t);
  }, [msg]);

  function go(v: View) {
    resetPwdFlow();
    setMsg('');
    setView(v);
    window.scrollTo({ top: 0 });
  }

  function toggleTheme(v: boolean) {
    setLight(v);
    localStorage.setItem('theme', v ? 'light' : 'dark');
    document.documentElement.classList.toggle('light', v);
    document.documentElement.style.colorScheme = v ? 'light' : 'dark';
  }

  async function saveName() {
    const { error } = await supabase.auth.updateUser({ data: { full_name: name.trim() } });
    setMsg(error ? 'Erro: ' + error.message : 'Nome salvo ✅');
  }

  async function uploadAvatar(ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return setMsg('Erro: escolha uma imagem.');
    if (file.size > 2 * 1024 * 1024) return setMsg('Erro: a imagem deve ter até 2 MB.');

    setUploading(true);
    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    const path = `${uid}/avatar.${ext}`;
    const { error } = await supabase.storage.from('avatars').upload(path, file, { upsert: true });
    if (error) {
      setUploading(false);
      return setMsg('Erro: ' + error.message);
    }
    const url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl + `?t=${Date.now()}`;
    const { error: e2 } = await supabase.auth.updateUser({ data: { avatar_url: url } });
    setUploading(false);
    if (e2) return setMsg('Erro: ' + e2.message);
    setAvatar(url);
    setMsg('Foto atualizada ✅');
  }

  async function saveEmail() {
    const v = newEmail.trim();
    if (!v || v === email) return setMsg('Erro: informe um e-mail diferente.');
    const { error } = await supabase.auth.updateUser({ email: v });
    if (error) return setMsg('Erro: ' + error.message);
    setNewEmail('');
    setMsg('Enviamos um link de confirmação para o novo e-mail ✅');
  }

  function resetPwdFlow() {
    setOldPwd('');
    setPwd('');
    setPwd2('');
    setCode('');
    setForgot(false);
    setCodeSent(false);
  }

  async function sendCode() {
    setBusy(true);
    const { error } = await supabase.auth.reauthenticate();
    setBusy(false);
    if (error) return setMsg('Erro: ' + error.message);
    setCodeSent(true);
    setMsg('Enviamos um código para ' + email + ' ✅');
  }

  async function savePassword() {
    if (forgot) {
      if (!code.trim()) return setMsg('Erro: informe o código recebido por e-mail.');
    } else if (!oldPwd) {
      return setMsg('Erro: informe a senha atual.');
    }
    if (pwd.length < 6) return setMsg('Erro: a senha precisa ter ao menos 6 caracteres.');
    if (pwd !== pwd2) return setMsg('Erro: as senhas não conferem.');

    setBusy(true);
    if (!forgot) {
      const { error } = await supabase.auth.signInWithPassword({ email, password: oldPwd });
      if (error) {
        setBusy(false);
        return setMsg('Erro: senha atual incorreta.');
      }
    }
    const { error } = await supabase.auth.updateUser(
      forgot ? { password: pwd, nonce: code.trim() } : { password: pwd }
    );
    setBusy(false);
    if (error) return setMsg('Erro: ' + (forgot ? 'código inválido ou expirado.' : error.message));
    resetPwdFlow();
    setMsg('Senha alterada ✅');
  }

  function changeE(v: number) {
    setE(v);
    if (v + i > 100) setI(100 - v);
  }

  async function saveMetas() {
    setMsg('Salvando...');
    const { error } = await supabase.from('budget_settings').upsert(
      { user_id: uid, monthly_income: inc, essential_pct: e, investment_pct: i, free_pct: f },
      { onConflict: 'user_id' }
    );
    setMsg(error ? 'Erro: ' + error.message : 'Metas salvas ✅');
  }

  async function logout() {
    await supabase.auth.signOut();
    router.replace('/');
  }

  const parts = [
    { key: 'e', label: 'Essencial', icon: '🏠', pct: e, bar: 'bg-blue-500', text: 'text-blue-300', bg: 'bg-blue-500/10' },
    { key: 'i', label: 'Investimento', icon: '📈', pct: i, bar: 'bg-emerald-500', text: 'text-emerald-300', bg: 'bg-emerald-500/10' },
    { key: 'f', label: 'Livre', icon: '🎉', pct: f, bar: 'bg-amber-500', text: 'text-amber-300', bg: 'bg-amber-500/10' },
  ];

  const initial = (name || email).charAt(0).toUpperCase();

  return (
    <main className="min-h-screen bg-slate-950 pb-24 text-slate-100">
      <div className="mx-auto max-w-2xl space-y-5 px-4 py-6 sm:px-6">
        <header>
          {view === 'home' ? (
            <p className="text-xs text-slate-400">Conta e preferências</p>
          ) : (
            <button onClick={() => go('home')} className="text-xs text-slate-400 hover:text-slate-200">
              ← Perfil
            </button>
          )}
          <h1 className="text-2xl font-bold tracking-tight">{TITLES[view]}</h1>
        </header>

        {msg && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm ${
              isError
                ? 'border-red-400/30 bg-red-500/10 text-red-300'
                : 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
            }`}
          >
            {msg}
          </div>
        )}

        <input ref={fileRef} type="file" accept="image/*" hidden onChange={uploadAvatar} />

        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((k) => (
              <div key={k} className="h-28 animate-pulse rounded-2xl bg-slate-900" />
            ))}
          </div>
        ) : (
          <>
            {/* ===== HOME ===== */}
            {view === 'home' && (
              <>
                {/* Identidade */}
                <section className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900 to-slate-900/40 p-6 text-center">
                  <div className="relative h-24 w-24 rounded-full">
                    <span className="block h-full w-full overflow-hidden rounded-full border border-white/10 bg-emerald-500/15">
                      {avatar ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={avatar} alt="Foto de perfil" className="h-full w-full object-cover" />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-4xl font-bold text-emerald-300">
                          {initial}
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xl font-bold">{name || 'Sem nome'}</p>
                    <p className="truncate text-sm text-slate-400">{email}</p>
                  </div>
                </section>

                {/* Ações principais */}
                <section className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => go('edit')}
                    className="rounded-2xl border border-white/10 bg-slate-900 p-4 text-center transition hover:border-white/20"
                  >
                    <div className="text-2xl">✏️</div>
                    <div className="mt-1 text-sm font-semibold">Editar perfil</div>
                  </button>
                  <button
                    onClick={() => go('metas')}
                    className="rounded-2xl border border-white/10 bg-slate-900 p-4 text-center transition hover:border-white/20"
                  >
                    <div className="text-2xl">🎯</div>
                    <div className="mt-1 text-sm font-semibold">Minhas metas</div>
                  </button>
                </section>

                {/* Configurações e conta */}
                <section className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-slate-900">
                  <Row icon="🏦" text="Bancos e cartões (físico e virtual)" onClick={() => router.push('/perfil/bancos')} />
                  <Row icon="🔔" text="Notificações" onClick={() => go('notif')} />
                  <Row icon="🔒" text="Privacidade" onClick={() => go('privacy')} />
                  <Row
                    icon={light ? '☀️' : '🌙'}
                    text={light ? 'Tema claro' : 'Tema escuro'}
                    right={<Toggle on={light} onChange={toggleTheme} name="Alternar tema claro" />}
                  />
                  <Row icon="❓" text="Ajuda" onClick={() => go('help')} />
                  <Row icon="🚪" text="Sair da conta" onClick={() => setConfirmOut(true)} danger />
                </section>
              </>
            )}

            {/* ===== EDITAR PERFIL ===== */}
            {view === 'edit' && (
              <section className={card}>
                <div className="flex items-center gap-4">
                  <div className="h-20 w-20 shrink-0 overflow-hidden rounded-full border border-white/10 bg-emerald-500/15">
                    {avatar ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={avatar} alt="Foto de perfil" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-3xl font-bold text-emerald-300">
                        {initial}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    className="rounded-xl border border-white/10 px-4 py-2.5 text-sm font-medium transition hover:bg-white/5 disabled:opacity-50"
                  >
                    {uploading ? 'Enviando...' : 'Trocar foto'}
                  </button>
                </div>
                <div>
                  <span className={label}>Nome exibido</span>
                  <input className={input} placeholder="Seu nome" value={name}
                    onChange={(x) => setName(x.target.value)} />
                </div>
                <button onClick={saveName} className={btn}>Salvar</button>
              </section>
            )}

            {/* ===== METAS ===== */}
            {view === 'metas' && (
              <section className={card}>
                <div>
                  <span className={label}>Renda mensal (R$)</span>
                  <input className={input} type="number" min={0} step="0.01" inputMode="decimal"
                    placeholder="0,00" value={income} onChange={(x) => setIncome(x.target.value)} />
                </div>

                <div>
                  <span className={label}>Divisão (Essencial / Investimento / Livre)</span>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {PRESETS.map((p) => {
                      const active = p.e === e && p.i === i;
                      return (
                        <button key={p.label} type="button"
                          onClick={() => { setE(p.e); setI(p.i); }}
                          className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                            active
                              ? 'border-emerald-400/60 bg-emerald-500 text-slate-950'
                              : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                          }`}>
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className={label}>Essencial (%)</span>
                    <select className={select} value={e} onChange={(x) => changeE(Number(x.target.value))}>
                      {STEPS.map((s) => <option key={s} value={s} className="text-black">{s}%</option>)}
                    </select>
                  </div>
                  <div>
                    <span className={label}>Investimento (%)</span>
                    <select className={select} value={i} onChange={(x) => setI(Number(x.target.value))}>
                      {STEPS.filter((s) => s <= 100 - e).map((s) => (
                        <option key={s} value={s} className="text-black">{s}%</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex h-3 overflow-hidden rounded-full bg-white/10">
                  {parts.map((p) => (
                    <div key={p.key} className={`${p.bar} transition-all`} style={{ width: `${p.pct}%` }} />
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {parts.map((p) => (
                    <div key={p.key} className={`rounded-xl ${p.bg} p-3 text-center`}>
                      <div className="text-lg">{p.icon}</div>
                      <div className={`text-xs ${p.text}`}>{p.label}</div>
                      <div className="text-lg font-bold">{p.pct}%</div>
                      <div className="text-xs text-slate-300">{brl((inc * p.pct) / 100)}</div>
                    </div>
                  ))}
                </div>
                <button onClick={saveMetas} className={btn}>Salvar metas</button>
              </section>
            )}

            {/* ===== NOTIFICAÇÕES ===== */}
            {view === 'notif' && (
              <section className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-slate-900">
                <Row icon="🔔" text="Receber notificações"
                  right={<Toggle on={notifOn} onChange={() => toggleNotifications()} name="Receber notificações" />} />
                <p className="px-4 py-3 text-xs text-slate-400">
                  {perm === 'denied'
                    ? 'Bloqueadas no navegador. Libere nas configurações do site para ativar.'
                    : perm === 'unsupported'
                    ? 'Este navegador não suporta notificações. No iPhone, instale o app na Tela de Início (Compartilhar → Adicionar à Tela de Início).'
                    : notifOn
                    ? 'Ativadas. Você recebe um lembrete diário após as 20h.'
                    : 'Desativadas. Ligue o botão para receber lembretes.'}
                </p>
              </section>
            )}

            {/* ===== PRIVACIDADE ===== */}
            {view === 'privacy' && (
              <>
                <section className={card}>
                  <h2 className="font-semibold">E-mail</h2>
                  <p className="-mt-2 text-xs text-slate-400">Atual: {email}</p>
                  <div>
                    <span className={label}>Novo e-mail</span>
                    <input className={input} type="email" autoComplete="email"
                      value={newEmail} onChange={(x) => setNewEmail(x.target.value)} />
                  </div>
                  <button onClick={saveEmail} className={btn}>Alterar e-mail</button>
                  <p className="text-xs text-slate-400">Você receberá um link de confirmação.</p>
                </section>

                <section className={card}>
                  <h2 className="font-semibold">Senha</h2>

                  {!forgot ? (
                    <div>
                      <span className={label}>Senha atual</span>
                      <input className={input} type="password" autoComplete="current-password"
                        value={oldPwd} onChange={(x) => setOldPwd(x.target.value)} />
                      <button
                        type="button"
                        onClick={() => { setForgot(true); setMsg(''); }}
                        className="mt-1 text-xs text-emerald-300 hover:underline"
                      >
                        Não sei minha senha atual
                      </button>
                    </div>
                  ) : (
                    <>
                      {!codeSent ? (
                        <>
                          <p className="text-xs text-slate-400">
                            Enviaremos um código de confirmação para {email}.
                          </p>
                          <button onClick={sendCode} disabled={busy} className={btn}>
                            {busy ? 'Enviando...' : 'Enviar código'}
                          </button>
                        </>
                      ) : (
                        <div>
                          <span className={label}>Código recebido por e-mail</span>
                          <input className={input} inputMode="numeric" autoComplete="one-time-code"
                            placeholder="Código" value={code} onChange={(x) => setCode(x.target.value)} />
                          <button
                            type="button"
                            onClick={sendCode}
                            disabled={busy}
                            className="mt-1 text-xs text-emerald-300 hover:underline"
                          >
                            Reenviar código
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => { setForgot(false); setCodeSent(false); setCode(''); setMsg(''); }}
                        className="block text-xs text-slate-400 hover:text-slate-200"
                      >
                        ← Lembrei a senha atual
                      </button>
                    </>
                  )}

                  {(!forgot || codeSent) && (
                  <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className={label}>Nova senha</span>
                      <input className={input} type="password" autoComplete="new-password"
                        value={pwd} onChange={(x) => setPwd(x.target.value)} />
                    </div>
                    <div>
                      <span className={label}>Confirmar</span>
                      <input className={input} type="password" autoComplete="new-password"
                        value={pwd2} onChange={(x) => setPwd2(x.target.value)} />
                    </div>
                  </div>
                  <button onClick={savePassword} disabled={busy} className={btn}>
                    {busy ? 'Salvando...' : 'Alterar senha'}
                  </button>
                  </>
                  )}
                </section>
              </>
            )}

            {/* ===== AJUDA ===== */}
            {view === 'help' && (
              <section className="space-y-3">
                {FAQ.map(([q, a]) => (
                  <div key={q} className="rounded-2xl border border-white/10 bg-slate-900 p-4">
                    <p className="font-semibold">{q}</p>
                    <p className="mt-1 text-sm text-slate-400">{a}</p>
                  </div>
                ))}
              </section>
            )}
          </>
        )}
      </div>
      {confirmOut && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 px-4 backdrop-blur-sm"
          onClick={() => setConfirmOut(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-title"
            onClick={(ev) => ev.stopPropagation()}
            className="w-full max-w-sm space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-6 text-center shadow-xl shadow-black/30"
          >
            <div className="text-4xl">🚪</div>
            <div>
              <h2 id="logout-title" className="text-lg font-bold">Sair da conta?</h2>
              <p className="mt-1 text-sm text-slate-400">
                Você precisará entrar novamente para acessar suas finanças.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                autoFocus
                onClick={() => setConfirmOut(false)}
                className="rounded-xl border border-white/10 py-3 text-sm font-medium text-slate-300 transition hover:bg-white/5"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={logout}
                className="rounded-xl bg-red-500 py-3 text-sm font-semibold text-white transition hover:bg-red-400"
              >
                Sair
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
