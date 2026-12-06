import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/plus-jakarta-sans';
import { NavBar } from '@/components/ui';
import '../styles/tokens.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'YAKIN — Latihan Berani, Interview Lebih Yakin',
  description:
    'Latihan interview kerja dengan AI untuk fresh graduate dan pencari kerja di Indonesia. Berjalan sepenuhnya di browser Anda: tanpa API, tanpa server, privasi terjaga.',
  applicationName: 'YAKIN',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FEFEFE' },
    { media: '(prefers-color-scheme: dark)', color: '#030F32' },
  ],
};

// Terapkan tema tersimpan SEBELUM halaman tampil agar tidak berkedip terang→gelap.
const THEME_SCRIPT = `try{var t=localStorage.getItem('yakin-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <NavBar />
        {children}
      </body>
    </html>
  );
}
