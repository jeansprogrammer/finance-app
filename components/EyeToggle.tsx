'use client';
import Icon from '@/components/Icon';
import { usePrivacy } from '@/lib/privacy';

export default function EyeToggle() {
  const { hidden, toggle } = usePrivacy();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={hidden}
      aria-label={hidden ? 'Mostrar valores' : 'Ocultar valores'}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/10 bg-slate-900 text-slate-200 transition hover:bg-white/10"
    >
      <Icon name={hidden ? 'olho-fechado' : 'olho-aberto'} size={24} className="rounded-full" />
    </button>
  );
}
