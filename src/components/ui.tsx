'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';

/** Wordmark YAKIN: huruf A & I memakai gradien AI seperti logo, sisanya navy (otomatis terang di dark mode). */
export function Logo({ size = 22 }: { size?: number }) {
  return (
    <span className="logo" style={{ fontSize: size }} aria-label="YAKIN">
      <span aria-hidden>Y</span>
      <span aria-hidden className="logo-grad">
        A
      </span>
      <span aria-hidden>K</span>
      <span aria-hidden className="logo-grad logo-i">
        I
      </span>
      <span aria-hidden>N</span>
    </span>
  );
}

type ThemePref = 'system' | 'light' | 'dark';
const THEME_LABEL: Record<ThemePref, string> = { system: 'Tema: ikuti sistem', light: 'Tema: terang', dark: 'Tema: gelap' };

/** Siklus sistem → terang → gelap. Disimpan di localStorage (dibaca skrip anti-flash di layout). */
export function ThemeToggle() {
  const [pref, setPref] = useState<ThemePref>('system');
  useEffect(() => {
    const t = localStorage.getItem('yakin-theme');
    if (t === 'light' || t === 'dark') setPref(t);
  }, []);
  function cycle() {
    const next: ThemePref = pref === 'system' ? 'light' : pref === 'light' ? 'dark' : 'system';
    setPref(next);
    if (next === 'system') {
      localStorage.removeItem('yakin-theme');
      delete document.documentElement.dataset.theme;
    } else {
      localStorage.setItem('yakin-theme', next);
      document.documentElement.dataset.theme = next;
    }
  }
  return (
    <button type="button" className="theme-toggle" onClick={cycle} title={THEME_LABEL[pref]} aria-label={THEME_LABEL[pref]}>
      <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {pref === 'light' ? (
          <path d="M12 3v2M12 19v2M5 5l1.4 1.4M17.6 17.6 19 19M3 12h2M19 12h2M5 19l1.4-1.4M17.6 6.4 19 5M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" />
        ) : pref === 'dark' ? (
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
        ) : (
          <path d="M4 5h16v11H4zM8 20h8M12 16v4" />
        )}
      </svg>
    </button>
  );
}

export function NavBar() {
  const path = usePathname();
  const item = (href: string, label: string) => (
    <Link href={href} className={`nav-link ${path === href ? 'active' : ''}`} aria-current={path === href ? 'page' : undefined}>
      {label}
    </Link>
  );
  return (
    <nav className="nav">
      <Link href="/" className="brand" aria-label="YAKIN — beranda">
        <Logo />
        <span className="brand-tag">AI lokal</span>
      </Link>
      <div className="nav-links">
        {item('/', 'Latihan baru')}
        {item('/dashboard', 'Progres saya')}
        <ThemeToggle />
      </div>
    </nav>
  );
}

export function ProgressBar({ value, label, sub }: { value: number; label: string; sub?: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div className="progress">
      <div className="progress-head">
        <span>{label}</span>
        <span className="mono">{pct}%</span>
      </div>
      <div className="progress-track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>
      {sub && <div className="progress-sub">{sub}</div>}
    </div>
  );
}

// ------------------------------------------------------------
// Skor → band warna. Nilai rendah memakai rose lembut, bukan merah alarm,
// dan selalu ditemani label teks (warna bukan satu-satunya penanda).
// ------------------------------------------------------------
export type ScoreBand = 'good' | 'ok' | 'warn' | 'low';

export function scoreBand(score: number): ScoreBand {
  return score >= 80 ? 'good' : score >= 60 ? 'ok' : score >= 40 ? 'warn' : 'low';
}

export const SCORE_BAND_LABEL: Record<ScoreBand, string> = {
  good: 'Sangat baik',
  ok: 'Sudah baik',
  warn: 'Perlu diasah',
  low: 'Ayo latihan lagi',
};

/** Warna solid untuk grafis (bar, ring, angka besar) — semua ≥ 3:1 di kedua tema. */
export function scoreColor(score: number) {
  const band = scoreBand(score);
  return band === 'good' ? 'var(--color-success)' : band === 'ok' ? 'var(--color-primary)' : band === 'warn' ? 'var(--color-warning-icon)' : 'var(--color-error)';
}

/** Pill skor: latar lembut + teks gelap dari keluarga yang sama (≥ 4.5:1). */
export function ScorePill({ score, className = '' }: { score: number; className?: string }) {
  const band = scoreBand(score);
  return (
    <span className={`score-pill tone-${band} ${className}`} title={SCORE_BAND_LABEL[band]}>
      {score}
    </span>
  );
}

export function ScoreRing({ score, size = 160, label }: { score: number; size?: number; label?: string }) {
  const r = size / 2 - 12;
  const c = 2 * Math.PI * r;
  const gid = useId().replace(/:/g, '');
  return (
    <div className="score-ring" style={{ width: size, height: size }} role="img" aria-label={`Skor ${score} dari 100`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" style={{ stopColor: 'var(--ring-1)' }} />
            <stop offset="50%" style={{ stopColor: 'var(--ring-2)' }} />
            <stop offset="100%" style={{ stopColor: 'var(--ring-3)' }} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--color-progress-track)" strokeWidth={12} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={`url(#${gid})`}
          strokeWidth={12}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - score / 100)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="score-ring-text">
        <strong className="grad-text" style={{ fontSize: size * 0.3 }}>
          {score}
        </strong>
        <span>{label ?? 'dari 100'}</span>
      </div>
    </div>
  );
}


/** Level input mikrofon 0..1 (untuk indikator bicara). */
export function useMicLevel(stream: MediaStream | null, enabled = true) {
  const [level, setLevel] = useState(0);
  useEffect(() => {
    if (!stream || !enabled || !stream.getAudioTracks().length) {
      setLevel(0);
      return;
    }
    const ctx = new AudioContext();
    // AudioContext yang dibuat sebelum ada gesture pengguna berstatus "suspended"
    // → analyser selalu membaca 0 dan meter mic terlihat mati. Resume saat ada interaksi.
    const resume = () => {
      if (ctx.state === 'suspended') ctx.resume().catch(() => undefined);
    };
    resume();
    const events = ['pointerdown', 'keydown', 'touchstart'] as const;
    events.forEach((ev) => window.addEventListener(ev, resume, { passive: true }));
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    src.connect(an);
    const data = new Uint8Array(an.fftSize);
    let raf = 0;
    const tick = () => {
      an.getByteTimeDomainData(data);
      let sum = 0;
      for (const v of data) sum += ((v - 128) / 128) ** 2;
      setLevel(Math.min(1, Math.sqrt(sum / data.length) * 4));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      events.forEach((ev) => window.removeEventListener(ev, resume));
      ctx.close().catch(() => undefined);
    };
  }, [stream, enabled]);
  return level;
}

export function useElapsed(running: boolean) {
  const [sec, setSec] = useState(0);
  const start = useRef<number | null>(null);
  useEffect(() => {
    if (!running) return;
    if (start.current === null) start.current = Date.now();
    const id = setInterval(() => setSec(Math.floor((Date.now() - start.current!) / 1000)), 500);
    return () => clearInterval(id);
  }, [running]);
  return sec;
}

export const fmtTime = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export const fmtBytes = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1e3)} KB`);

export const fmtDate = (ms: number) =>
  new Date(ms).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
