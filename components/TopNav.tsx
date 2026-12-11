'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Icon from '@/components/Icon';

const ROUTES = ['/lancamentos', '/recorrentes', '/investimentos', '/perfil'];

export default function TopNav() {
  const pathname = usePathname();
  if (!ROUTES.some((r) => pathname.startsWith(r))) return null;
  const onProfile = pathname.startsWith('/perfil');

  return (
    <header className="bg-slate-950 pt-[env(safe-area-inset-top)]">
      <nav className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3 sm:px-6">
        <Link href="/dashboard" className="flex items-center gap-2">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-lg font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20">
            $
          </span>
          <span className="text-lg font-bold tracking-tight text-slate-100">Finanças</span>
        </Link>
        <Link
          href="/perfil"
          aria-label="Perfil"
          aria-current={onProfile ? 'page' : undefined}
          className={`flex h-11 w-11 items-center justify-center rounded-full bg-slate-800 text-xl shadow-lg shadow-black/40 ring-2 transition hover:bg-slate-700 ${
            onProfile ? 'ring-emerald-400' : 'ring-white/20'
          }`}
        >
          <Icon name="nav-perfil" size={44} className="rounded-full" />
        </Link>
      </nav>
    </header>
  );
}
