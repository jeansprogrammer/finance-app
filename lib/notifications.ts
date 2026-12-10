'use client';
import { useCallback, useEffect, useState } from 'react';

const PREF = 'notif_pref'; // 'on' | 'off'
const ASKED = 'notif_asked';
const LAST = 'notif_last_reminder';

export type Perm = NotificationPermission | 'unsupported';

export const supported = () =>
  typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator;

export async function notify(title: string, body: string, url = '/dashboard') {
  if (!supported() || Notification.permission !== 'granted') return false;
  if (localStorage.getItem(PREF) === 'off') return false;
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification(title, { body, data: { url }, tag: 'financas' });
  return true;
}

export async function enableNotifications(): Promise<Perm> {
  if (!supported()) return 'unsupported';
  await navigator.serviceWorker.register('/sw.js');
  const p =
    Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  localStorage.setItem(ASKED, '1');
  localStorage.setItem(PREF, p === 'granted' ? 'on' : 'off');
  if (p === 'granted') await notify('Notificações ativadas', 'Você receberá lembretes do app.');
  return p;
}

export function disableNotifications() {
  localStorage.setItem(ASKED, '1');
  localStorage.setItem(PREF, 'off');
}

export function shouldAsk() {
  return supported() && Notification.permission === 'default' && !localStorage.getItem(ASKED);
}

// Lembrete diário depois das 20h, uma vez por dia
export async function remindIfDue() {
  if (new Date().getHours() < 20) return;
  const today = new Date().toLocaleDateString('sv-SE');
  if (localStorage.getItem(LAST) === today) return;
  const ok = await notify('Finanças', 'Já registrou seus lançamentos de hoje?', '/lancamentos');
  if (ok) localStorage.setItem(LAST, today);
}

export function useNotifications() {
  const [perm, setPerm] = useState<Perm>('default');
  const [on, setOn] = useState(false);

  const refresh = useCallback(() => {
    if (!supported()) {
      setPerm('unsupported');
      setOn(false);
      return;
    }
    setPerm(Notification.permission);
    setOn(Notification.permission === 'granted' && localStorage.getItem(PREF) !== 'off');
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const toggle = useCallback(async () => {
    if (on) disableNotifications();
    else await enableNotifications();
    refresh();
  }, [on, refresh]);

  return { perm, on, toggle };
}
