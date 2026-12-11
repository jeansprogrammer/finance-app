import { useSyncExternalStore } from 'react';

const KEY = 'hide-values';
export const MASK = 'R$ ••••';

let hidden = false;
let hydrated = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

function hydrate() {
  if (hydrated) return;
  hydrated = true;
  try {
    if (localStorage.getItem(KEY) === '1') {
      hidden = true;
      emit();
    }
  } catch {}
}

function subscribe(cb: () => void) {
  subs.add(cb);
  hydrate();
  return () => {
    subs.delete(cb);
  };
}

export function toggle() {
  hidden = !hidden;
  try {
    localStorage.setItem(KEY, hidden ? '1' : '0');
  } catch {}
  emit();
}

// Chame no começo da página para ela atualizar ao clicar no olho
export function usePrivacy() {
  const h = useSyncExternalStore(subscribe, () => hidden, () => false);
  return { hidden: h, toggle };
}

export const brl = (n: number) =>
  hidden ? MASK : n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
