'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import Icon from '@/components/Icon';
import { fmtBytes, fmtDate, fmtTime, ScorePill, scoreColor } from '@/components/ui';
import { STYLE_PRESETS } from '@/config/presets';
import { downloadBlob, extForMime } from '@/lib/recording/recorder';
import { clearAll, deleteSession, getRecording, listSessions, storageEstimate } from '@/lib/storage/db';
import type { SessionRecord } from '@/lib/types';

export default function DashboardPage() {
  const [sessions, setSessions] = useState<SessionRecord[] | null>(null);
  const [usage, setUsage] = useState<{ usage: number; quota: number } | null>(null);

  const refresh = async () => {
    setSessions(await listSessions());
    setUsage(await storageEstimate());
  };
  useEffect(() => {
    refresh();
  }, []);

  const scored = useMemo(() => (sessions ?? []).filter((s) => s.report).slice().reverse(), [sessions]);
  const avg = scored.length ? Math.round(scored.reduce((a, s) => a + s.report!.overallScore, 0) / scored.length) : 0;
  const best = scored.length ? Math.max(...scored.map((s) => s.report!.overallScore)) : 0;
  const trend = scored.length >= 2 ? scored[scored.length - 1].report!.overallScore - scored[0].report!.overallScore : 0;
  const totalFillers = scored.reduce((a, s) => a + s.report!.fillers.total, 0);

  async function download(s: SessionRecord) {
    const blob = await getRecording(s.id);
    if (blob) downloadBlob(blob, `interview-${s.config.roleTitle.replace(/\W+/g, '-')}-${s.id.slice(0, 6)}.${extForMime(blob.type)}`);
  }

  async function remove(s: SessionRecord) {
    if (!confirm(`Hapus sesi "${s.config.roleTitle}" (${fmtDate(s.createdAt)}) beserta rekamannya?`)) return;
    await deleteSession(s.id);
    refresh();
  }

  if (sessions === null) return <main className="page center muted">Memuat…</main>;

  return (
    <main className="page dashboard">
      <header className="report-head">
        <div>
          <p className="eyebrow">Tersimpan hanya di browser ini</p>
          <h1>Progres latihan Anda</h1>
        </div>
        <div className="head-actions">
          {sessions.length > 0 && (
            <button
              className="btn ghost"
              onClick={async () => {
                if (confirm('Hapus SEMUA sesi dan rekaman? Tindakan ini tidak bisa dibatalkan.')) {
                  await clearAll();
                  refresh();
                }
              }}
            >
              Hapus semua
            </button>
          )}
          <Link className={`btn ${sessions.length ? 'cta' : 'primary'}`} href="/">
            + Latihan baru
          </Link>
        </div>
      </header>

      {sessions.length === 0 ? (
        <section className="card empty">
          <EmptyIllustration />
          <h2>Mulai latihan pertama Anda</h2>
          <p className="muted">Skor, transkrip, rekaman, dan badge pencapaian akan muncul di sini setelah sesi pertama.</p>
          <Link className="btn cta lg" href="/">
            Mulai latihan →
          </Link>
        </section>
      ) : (
        <>
          <section className="stats">
            <div className="card stat">
              <span>Total sesi</span>
              <b>{sessions.length}</b>
              <small>{usage ? `${fmtBytes(usage.usage)} dipakai dari ${fmtBytes(usage.quota)}` : ''}</small>
            </div>
            <div className="card stat">
              <span>Rata-rata skor</span>
              <b style={{ color: scoreColor(avg) }}>{avg}</b>
              <small>dari {scored.length} laporan</small>
            </div>
            <div className="card stat">
              <span>Skor terbaik</span>
              <b style={{ color: scoreColor(best) }}>{best}</b>
              <small>
                {scored.length >= 2
                  ? `${trend > 0 ? 'Naik' : trend < 0 ? 'Turun' : 'Stabil'} ${trend ? `${Math.abs(trend)} poin ` : ''}sejak sesi pertama`
                  : 'Latihan lagi untuk melihat progres Anda'}
              </small>
            </div>
            <div className="card stat">
              <span>Total filler words</span>
              <b>{totalFillers}</b>
              <small>di semua sesi</small>
            </div>
          </section>

          <section className="card">
            <h3>Pencapaian</h3>
            <Achievements sessions={sessions} />
          </section>

          {scored.length >= 2 && (
            <section className="card">
              <h3>Perkembangan skor</h3>
              <TrendChart points={scored.map((s) => ({ x: s.createdAt, y: s.report!.overallScore, label: s.config.roleTitle }))} />
            </section>
          )}

          <section className="card table-card">
            <table className="table">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Posisi</th>
                  <th>Gaya</th>
                  <th>Durasi</th>
                  <th>Skor</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td className="mono small">{fmtDate(s.createdAt)}</td>
                    <td>
                      <Link href={`/report?id=${s.id}`} className="link">
                        {s.config.roleTitle}
                      </Link>
                    </td>
                    <td>
                      <span className={`tag style-${s.config.style}`}>{STYLE_PRESETS[s.config.style].label}</span>
                    </td>
                    <td className="mono small">{fmtTime(s.durationSec)}</td>
                    <td>
                      {s.report ? (
                        <ScorePill score={s.report.overallScore} />
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="row-actions">
                      {s.hasRecording && (
                        <button className="icon-btn" title={`Unduh video (${fmtBytes(s.recordingSize ?? 0)})`} onClick={() => download(s)}>
                          <Icon name="download" size={16} />
                        </button>
                      )}
                      <button className="icon-btn danger" title="Hapus" onClick={() => remove(s)}>
                        <Icon name="trash" size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </main>
  );
}

function TrendChart({ points }: { points: { x: number; y: number; label: string }[] }) {
  const W = 800;
  const H = 220;
  const pad = { l: 36, r: 16, t: 16, b: 28 };
  const xs = (i: number) => pad.l + (points.length === 1 ? 0 : (i / (points.length - 1)) * (W - pad.l - pad.r));
  const ys = (v: number) => pad.t + (1 - v / 100) * (H - pad.t - pad.b);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${xs(i)},${ys(p.y)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="trend" role="img" aria-label="Grafik perkembangan skor">
      {[0, 25, 50, 75, 100].map((g) => (
        <g key={g}>
          <line x1={pad.l} x2={W - pad.r} y1={ys(g)} y2={ys(g)} stroke="var(--color-border-subtle)" />
          <text x={pad.l - 8} y={ys(g) + 4} textAnchor="end" fontSize="11" fill="var(--color-text-tertiary)">
            {g}
          </text>
        </g>
      ))}
      <defs>
        <linearGradient id="trend-line" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" style={{ stopColor: 'var(--ring-1)' }} />
          <stop offset="50%" style={{ stopColor: 'var(--ring-2)' }} />
          <stop offset="100%" style={{ stopColor: 'var(--ring-3)' }} />
        </linearGradient>
      </defs>
      <path d={`${d} L${xs(points.length - 1)},${ys(0)} L${xs(0)},${ys(0)} Z`} fill="var(--color-primary)" opacity={0.07} />
      <path d={d} fill="none" stroke="url(#trend-line)" strokeWidth={3} strokeLinejoin="round" />
      {points.map((p, i) => (
        <g key={i}>
          <circle cx={xs(i)} cy={ys(p.y)} r={5} fill="var(--color-surface)" stroke={scoreColor(p.y)} strokeWidth={2.5}>
            <title>{`${p.label} · ${fmtDate(p.x)} · ${p.y}`}</title>
          </circle>
          <text x={xs(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--color-text-tertiary)">
            #{i + 1}
          </text>
        </g>
      ))}
    </svg>
  );
}

// ------------------------------------------------------------
// Pencapaian — dihitung dari riwayat lokal, memberi momen "aku berkembang".
// ------------------------------------------------------------
const ACHV_ICON: Record<string, string> = {
  first: 'M5 21V4M5 4h11l-2 4 2 4H5',
  streak: 'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-7 1 1 2 2 3 2 0-2-1-3 0-5Z',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z',
  up: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  wave: 'M2 12c2-4 4-4 6 0s4 4 6 0 4-4 6 0M4 18h16',
  story: 'M4 5h16v11H8l-4 4V5ZM8 9h8M8 12h5',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3Z',
};

function Achievements({ sessions }: { sessions: SessionRecord[] }) {
  const done = sessions.filter((s) => s.report);
  const chrono = [...done].sort((a, b) => a.createdAt - b.createdAt);
  const scores = chrono.map((s) => s.report!.overallScore);
  const list = [
    { key: 'first', title: 'Langkah pertama', desc: 'Menyelesaikan sesi latihan pertama', ok: done.length >= 1 },
    { key: 'streak', title: 'Rutin berlatih', desc: 'Menyelesaikan 3 sesi latihan', ok: done.length >= 3 },
    { key: 'star', title: 'Skor 80+', desc: 'Meraih skor keseluruhan minimal 80', ok: scores.some((x) => x >= 80) },
    { key: 'up', title: 'Naik level', desc: 'Skor naik 10 poin dari sesi pertama', ok: scores.length >= 2 && Math.max(...scores.slice(1)) - scores[0] >= 10 },
    { key: 'wave', title: 'Bicara lancar', desc: 'Filler words di bawah 2% saat menjawab lisan', ok: done.some((s) => s.report!.avgWpm > 0 && s.report!.fillers.ratio < 0.02) },
    { key: 'story', title: 'Pencerita STAR-L', desc: 'Satu jawaban behavioral dengan STAR-L lengkap', ok: done.some((s) => s.report!.perAnswer.some((p) => p.framework?.id === 'STARL' && p.framework.coverage === 1)) },
    { key: 'shield', title: 'Tenang di bawah tekanan', desc: 'Skor 60+ pada gaya Pressure Test', ok: done.some((s) => s.config.style === 'pressure' && s.report!.overallScore >= 60) },
  ];
  return (
    <div className="achievements">
      {list.map((a) => (
        <div key={a.key} className={`achv ${a.ok ? 'unlocked' : 'locked'}`} aria-label={`${a.title}: ${a.ok ? 'terbuka' : 'belum terbuka'}`}>
          <span className="achv-icon">
            <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d={ACHV_ICON[a.key]} />
            </svg>
          </span>
          <strong>{a.title}</strong>
          <small>{a.ok ? a.desc : `Terkunci · ${a.desc.charAt(0).toLowerCase()}${a.desc.slice(1)}`}</small>
        </div>
      ))}
    </div>
  );
}

function EmptyIllustration() {
  return (
    <svg className="empty-illus" viewBox="0 0 120 120" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="18" y="28" width="62" height="46" rx="10" />
      <path d="M30 74l-8 14 18-14" />
      <path d="M32 44h34M32 56h22" />
      <circle cx="88" cy="66" r="16" />
      <path d="M84 66h8M88 62v8" />
      <path className="spark" stroke="none" d="M92 18l3 8 8 3-8 3-3 8-3-8-8-3 8-3 3-8Z" />
    </svg>
  );
}
