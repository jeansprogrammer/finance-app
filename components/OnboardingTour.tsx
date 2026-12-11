'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

type Step = { path: string; target?: string; icon: string; title: string; text: string };

const STEPS: Step[] = [
  {
    path: '/dashboard',
    icon: '👋',
    title: 'Bem-vindo ao Finanças!',
    text: 'Vamos fazer um tour rápido de cerca de 1 minuto pelas principais funções. Você pode voltar, avançar ou fechar quando quiser.',
  },
  {
    path: '/dashboard',
    target: 'main section',
    icon: '📊',
    title: 'Resumo do mês',
    text: 'Veja renda, gastos e saldo do mês, o gráfico por categoria e os cards Essencial, Investimento e Livre, comparando o planejado com o real. Só entram nas somas os lançamentos pagos ou recebidos. Toque no olho para ocultar os valores.',
  },
  {
    path: '/dashboard',
    target: 'nav button[aria-expanded]',
    icon: '➕',
    title: 'Botão Lançar',
    text: 'Toque aqui, em qualquer tela, para registrar uma despesa ou receita. Escolha banco, cartão e forma de pagamento, parcele se precisar, deixe recorrente e marque se já foi paga ou recebida.',
  },
  {
    path: '/lancamentos',
    target: 'nav a[href="/lancamentos"]',
    icon: '🧾',
    title: 'Lançamentos',
    text: 'Navegue pelos meses, busque por descrição, categoria, banco ou valor e use os filtros. Toque em um item para editar, excluir ou marcar como pago ou pendente. Pendentes seguem para os meses seguintes até serem quitados.',
  },
  {
    path: '/recorrentes',
    target: 'nav a[href="/recorrentes"]',
    icon: '🔁',
    title: 'Recorrentes',
    text: 'Cadastre contas e ganhos que se repetem todo mês, como aluguel, internet e salário (inclusive com valor variável). Depois é só gerar os lançamentos do mês.',
  },
  {
    path: '/investimentos',
    target: 'nav a[href="/investimentos"]',
    icon: '💰',
    title: 'Investimentos',
    text: 'Acompanhe quanto você aplicou, o banco, a data da aplicação e as condições de resgate: liquidez imediata ou no vencimento. Use a busca para achar um investimento rápido.',
  },
  {
    path: '/perfil',
    target: 'a[href="/perfil"]',
    icon: '👤',
    title: 'Perfil',
    text: 'Aqui você edita seus dados, define a renda e as metas, cadastra bancos, cartões (físicos e virtuais) e categorias, liga ou desliga as notificações e troca o tema.',
  },
  {
    path: '/perfil',
    icon: '🎉',
    title: 'Tudo pronto!',
    text: 'Se tiver dúvidas, abra Perfil → Ajuda: lá tem perguntas frequentes e dá para rever este tutorial quando quiser.',
  },
];

const KEY = 'tour_done_';
type Rect = { top: number; left: number; width: number; height: number };

function findVisible(sel?: string): HTMLElement | null {
  if (!sel) return null;
  const els = Array.from(document.querySelectorAll<HTMLElement>(sel));
  return (
    els.find((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }) ?? null
  );
}

export default function OnboardingTour() {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const decided = useRef(false);

  const step = STEPS[i];
  const last = i === STEPS.length - 1;

  // Primeiro login: abre se o usuário ainda não concluiu/fechou o tutorial
  useEffect(() => {
    if (decided.current || pathname === '/') return;
    (async () => {
      const { data } = await supabase.auth.getSession();
      const u = data.session?.user;
      if (!u) return;
      decided.current = true;
      if (u.user_metadata?.tour_done || localStorage.getItem(KEY + u.id)) return;
      setI(0);
      setOpen(true);
    })();
  }, [pathname]);

  // Permite rever o tutorial: window.dispatchEvent(new Event('start-tour'))
  useEffect(() => {
    const start = () => {
      setI(0);
      setOpen(true);
    };
    window.addEventListener('start-tour', start);
    return () => window.removeEventListener('start-tour', start);
  }, []);

  // Navega para a página do passo e acompanha a posição do elemento destacado
  useEffect(() => {
    if (!open) return;
    setRect(null);
    if (pathname !== step.path) {
      router.push(step.path);
      return;
    }
    let el: HTMLElement | null = null;
    let scrolled = false;
    const tick = () => {
      if (!el || !el.isConnected) {
        el = findVisible(step.target);
        scrolled = false;
      }
      if (!el) return;
      if (!scrolled) {
        el.scrollIntoView({ block: 'center' });
        scrolled = true;
      }
      const r = el.getBoundingClientRect();
      setRect((p) =>
        p &&
        Math.abs(p.top - r.top) < 1 &&
        Math.abs(p.left - r.left) < 1 &&
        Math.abs(p.width - r.width) < 1 &&
        Math.abs(p.height - r.height) < 1
          ? p
          : { top: r.top, left: r.left, width: r.width, height: r.height }
      );
    };
    tick();
    const t = setInterval(tick, 200);
    return () => clearInterval(t);
  }, [open, i, pathname, step.path, step.target, router]);

  async function finish() {
    setOpen(false);
    if (pathname !== '/dashboard') router.push('/dashboard');
    const { data } = await supabase.auth.getSession();
    const u = data.session?.user;
    if (!u) return;
    localStorage.setItem(KEY + u.id, '1');
    supabase.auth.updateUser({ data: { tour_done: true } });
  }

  const next = () => (last ? finish() : setI((n) => n + 1));
  const prev = () => setI((n) => Math.max(0, n - 1));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      else if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') prev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Se o usuário sair da conta durante o tour
  useEffect(() => {
    if (open && pathname === '/') setOpen(false);
  }, [open, pathname]);

  if (!open) return null;

  const pad = 8;
  const inLowerHalf = rect ? rect.top + rect.height / 2 > window.innerHeight / 2 : false;
  const pos = !rect
    ? 'top-1/2 -translate-y-1/2'
    : inLowerHalf
    ? 'top-6'
    : 'bottom-28';

  return (
    <div className="fixed inset-0 z-[100]" role="dialog" aria-modal="true" aria-label="Tutorial do app">
      {/* bloqueia cliques no app durante o tour */}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} />

      {rect ? (
        <div
          className="pointer-events-none absolute rounded-2xl ring-2 ring-emerald-400 transition-all duration-300"
          style={{
            top: rect.top - pad,
            left: rect.left - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            boxShadow: '0 0 0 9999px rgba(2,6,23,0.82), 0 0 24px 4px rgba(52,211,153,0.45)',
          }}
        />
      ) : (
        <div className="pointer-events-none absolute inset-0 bg-slate-950/80" />
      )}

      <div
        className={`absolute inset-x-0 mx-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-white/10 bg-slate-900 p-5 text-slate-100 shadow-2xl transition-all duration-300 ${pos}`}
      >
        <button
          type="button"
          onClick={finish}
          aria-label="Fechar tutorial"
          className="absolute right-3 top-3 h-8 w-8 rounded-full text-slate-400 transition hover:bg-white/10"
        >
          ✕
        </button>

        <div className="flex items-center gap-3 pr-8">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-2xl">
            {step.icon}
          </span>
          <div>
            <p className="text-xs text-slate-400">
              Passo {i + 1} de {STEPS.length}
            </p>
            <h2 className="text-lg font-bold leading-tight">{step.title}</h2>
          </div>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-300">{step.text}</p>

        <div className="mt-4 flex justify-center gap-1.5">
          {STEPS.map((_, n) => (
            <span
              key={n}
              className={`h-1.5 rounded-full transition-all ${
                n === i ? 'w-5 bg-emerald-400' : 'w-1.5 bg-white/20'
              }`}
            />
          ))}
        </div>

        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={prev}
            disabled={i === 0}
            className="rounded-xl border border-white/10 px-4 py-2.5 text-sm text-slate-300 transition hover:bg-white/5 disabled:opacity-30"
          >
            Voltar
          </button>
          <button
            type="button"
            onClick={next}
            className="flex-1 rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
          >
            {last ? 'Concluir' : 'Próximo'}
          </button>
        </div>

        {!last && (
          <button
            type="button"
            onClick={finish}
            className="mt-3 w-full text-center text-xs text-slate-400 hover:underline"
          >
            Pular tutorial
          </button>
        )}
      </div>
    </div>
  );
}
