import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import BottomNav from '@/components/BottomNav';
import TopNav from '@/components/TopNav';
import NotificationPrompt from '@/components/NotificationPrompt';
import OnboardingTour from '@/components/OnboardingTour';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Finanças',
  description: 'Controle financeiro pessoal',
  icons: { icon: '/icons/app-icon-512.jpeg', apple: '/icons/app-icon-512.jpeg' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
};

// Aplica o tema antes da pintura: usa a escolha salva ou, sem ela, o tema do sistema
const themeScript = `(function(){var d=document.documentElement,m=window.matchMedia('(prefers-color-scheme: light)');function a(l){d.classList.toggle('light',l);d.style.colorScheme=l?'light':'dark'}try{var t=localStorage.getItem('theme');a(t?t==='light':m.matches);m.addEventListener('change',function(e){if(!localStorage.getItem('theme'))a(e.matches)})}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} bg-slate-950! pb-20 text-slate-100 antialiased`}>
        <TopNav />
        {children}
        <BottomNav />
        <NotificationPrompt />
        <OnboardingTour />
      </body>
    </html>
  );
}
