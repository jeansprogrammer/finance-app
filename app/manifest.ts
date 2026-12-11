import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Finanças',
    short_name: 'Finanças',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#020617',
    theme_color: '#020617',
    icons: [
      { src: '/icons/app-icon-512.jpeg', sizes: '512x512', type: 'image/jpeg' },
      { src: '/icons/app-icon-maskable.jpeg', sizes: '512x512', type: 'image/jpeg', purpose: 'maskable' },
    ],
  };
}
