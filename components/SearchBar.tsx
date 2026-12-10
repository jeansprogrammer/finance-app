'use client';

export const norm = (s: unknown) =>
  String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export const matches = (nq: string, parts: unknown[]) => {
  if (!nq) return true;
  const hay = norm(parts.join(' '));
  return nq.split(/\s+/).every((w) => hay.includes(w));
};

export default function SearchBar({
  value,
  onChange,
  placeholder = 'Buscar...',
  info,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  info?: string;
}) {
  return (
    <div>
      <div className="relative">
        <svg
          viewBox="0 0 24 24"
          className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21l-4.3-4.3" />
        </svg>
        <input
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="min-h-[46px] w-full rounded-full border border-white/10 bg-slate-900 py-3 pl-11 pr-11 text-base outline-none transition placeholder:text-slate-500 focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-400/20 sm:text-sm"
        />
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="Limpar busca"
            className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition hover:bg-white/10 hover:text-slate-200"
          >
            ✕
          </button>
        )}
      </div>
      {info && <p className="mt-2 text-center text-xs text-slate-400">{info}</p>}
    </div>
  );
}
