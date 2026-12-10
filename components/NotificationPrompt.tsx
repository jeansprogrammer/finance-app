'use client';
import { useEffect, useState } from 'react';
import { disableNotifications, enableNotifications, remindIfDue, shouldAsk } from '@/lib/notifications';

export default function NotificationPrompt() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
    const t = setTimeout(() => setOpen(shouldAsk()), 800);
    remindIfDue();
    const id = setInterval(remindIfDue, 60_000);
    return () => {
      clearTimeout(t);
      clearInterval(id);
    };
  }, []);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-sm space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-5 shadow-2xl"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-lg">
            🔔
          </div>
          <div>
            <h2 className="font-semibold">Ativar notificações?</h2>
            <p className="text-xs text-slate-400">
              Receba lembretes dos seus lançamentos. Você pode mudar isso depois no Perfil.
            </p>
          </div>
        </div>
        <div className="flex gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await enableNotifications();
              setBusy(false);
              setOpen(false);
            }}
            className="flex-1 rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
          >
            {busy ? 'Aguarde...' : 'Ativar'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              disableNotifications();
              setOpen(false);
            }}
            className="rounded-xl border border-white/10 px-5 text-sm text-slate-300 transition hover:bg-white/5 disabled:opacity-60"
          >
            Agora não
          </button>
        </div>
      </div>
    </div>
  );
}
