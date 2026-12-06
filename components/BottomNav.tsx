'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ITEMS = [
  { href: '/dashboard', label: 'Início', icon: '📊' },
  { href: '/lancamentos', label: 'Lançamentos', icon: '🧾' },
  { href: '/recorrentes', label: 'Recorrentes', icon: '🔁' },
  { href: '/investimentos', label: 'Investir', icon: '💰' },
  { href: '/perfil', label: 'Perfil', icon: '👤' },
];

export default function BottomNav() {
  const pathname = usePathname();
  if (!ITEMS.some((i) => pathname.startsWith(i.href))) return null;

  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-white/10 bg-slate-900/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <div className="mx-auto grid max-w-2xl grid-cols-5">
        {ITEMS.map((i) => {
          const active = pathname.startsWith(i.href);
          return (
            <Link
              key={i.href}
              href={i.href}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium transition ${
                active ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className={`text-xl leading-none ${active ? '' : 'opacity-70'}`}>{i.icon}</span>
              {i.label}
              <span className={`mt-0.5 h-0.5 w-6 rounded-full ${active ? 'bg-emerald-400' : 'bg-transparent'}`} />
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
