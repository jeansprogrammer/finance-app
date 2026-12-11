'use client';
import {
  siNetflix, siSpotify, siYoutube, siApple, siIcloud, siGoogle, siUber,
  siNubank, siPaypal, siMercadopago, siWhatsapp, siInstagram, siDiscord,
  siSteam, siPlaystation, siGithub, siVercel, siSupabase,
  siHbomax, siShopee, siIfood,
} from 'simple-icons';

type Brand = { path: string; hex: string; title: string };

const norm = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// palavras-chave (sem acento, minúsculas) -> logo
const BRANDS: [string[], Brand][] = [
  [['netflix'], siNetflix],
  [['spotify'], siSpotify],
  [['youtube', 'youtube premium'], siYoutube],
  [['icloud'], siIcloud],
  [['apple', 'app store'], siApple],
  [['google', 'google one'], siGoogle],
  [['uber'], siUber],
  [['nubank', 'nu bank'], siNubank],
  [['paypal'], siPaypal],
  [['mercado pago', 'mercadopago', 'mercado livre'], siMercadopago],
  [['whatsapp'], siWhatsapp],
  [['instagram'], siInstagram],
  [['discord'], siDiscord],
  [['steam'], siSteam],
  [['playstation', 'psn'], siPlaystation],
  [['github'], siGithub],
  [['vercel'], siVercel],
  [['supabase'], siSupabase],
  [['hbo', 'hbo max'], siHbomax],
  [['shopee'], siShopee],
  [['ifood'], siIfood],
];

export function findBrand(text: string): Brand | null {
  const t = ' ' + norm(text).replace(/[^a-z0-9+ ]/g, ' ') + ' ';
  for (const [keys, brand] of BRANDS) {
    if (keys.some((k) => t.includes(' ' + norm(k) + ' '))) return brand;
  }
  return null;
}

const isDark = (hex: string) => {
  const n = parseInt(hex, 16);
  const l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return l < 0.2;
};

export default function BrandAvatar({
  text,
  className = 'h-10 w-10',
}: {
  text: string;
  className?: string;
}) {
  const brand = findBrand(text);
  const initial = (text.trim()[0] ?? '?').toUpperCase();

  if (!brand) {
    return (
      <span className={`flex shrink-0 items-center justify-center rounded-full bg-white/10 font-bold text-slate-300 ${className}`}>
        {initial}
      </span>
    );
  }
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full ${className}`}
      style={{ backgroundColor: isDark(brand.hex) ? '#334155' : `#${brand.hex}` }}
      title={brand.title}
    >
      <svg viewBox="0 0 24 24" className="h-1/2 w-1/2" fill="#fff" aria-label={brand.title}>
        <path d={brand.path} />
      </svg>
    </span>
  );
}
