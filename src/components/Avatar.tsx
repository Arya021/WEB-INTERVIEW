'use client';

// ============================================================
// AVATAR 2D (Canvas) dengan lip-sync
// ------------------------------------------------------------
// • Digambar prosedural di <canvas> → ringan, tanpa aset eksternal,
//   dan bisa langsung dimasukkan ke rekaman video (drawImage).
// • Lip-sync: setiap event `boundary` dari TTS memanggil pulse(),
//   ditambah osilasi suku kata sintetis sebagai fallback karena tidak
//   semua voice mengirim event boundary.
// • Ekspresi: berkedip, gerak kepala idle, mata "berpikir" saat LLM
//   sedang generate, alis tegang untuk gaya Pressure Test.
// ============================================================

import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import type { InterviewStyle } from '@/lib/types';

export interface AvatarHandle {
  canvas: HTMLCanvasElement | null;
  pulse: (intensity?: number) => void;
}

interface Props {
  style: InterviewStyle;
  speaking: boolean;
  thinking: boolean;
  listening: boolean;
  ref?: Ref<AvatarHandle>;
}

interface Look {
  bgTop: string;
  bgBottom: string;
  skin: string;
  skinShade: string;
  hair: string;
  outfit: string;
  outfitShade: string;
  shirt: string;
  lip: string;
  hairStyle: 'bun' | 'messy' | 'short-gray';
  glasses: boolean;
  browTilt: number; // + = marah/tegang
  smile: number; // 0..1
}

const LOOKS: Record<InterviewStyle, Look> = {
  formal: {
    bgTop: '#283C65', bgBottom: '#0B1E4A', skin: '#e9b48f', skinShade: '#d39a75', hair: '#2b1d16',
    outfit: '#1e3a5f', outfitShade: '#162c48', shirt: '#f1f5f9', lip: '#b5525a', hairStyle: 'bun', glasses: false, browTilt: 0, smile: 0.35,
  },
  informal: {
    bgTop: '#2D3A8C', bgBottom: '#121A52', skin: '#c98d68', skinShade: '#b07752', hair: '#1a1410',
    outfit: '#4A5CE1', outfitShade: '#3643B8', shirt: '#e2e8f0', lip: '#8f4a3f', hairStyle: 'messy', glasses: false, browTilt: -0.05, smile: 0.7,
  },
  pressure: {
    bgTop: '#1A2E59', bgBottom: '#030F32', skin: '#dfa982', skinShade: '#c48f6a', hair: '#8b8f96',
    outfit: '#1f2125', outfitShade: '#141518', shirt: '#cbd5e1', lip: '#93504a', hairStyle: 'short-gray', glasses: true, browTilt: 0.32, smile: 0,
  },
};

export default function Avatar({ style, speaking, thinking, listening, ref }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const state = useRef({ speaking, thinking, listening, mouth: 0, target: 0, blink: 0, nextBlink: 2, syll: 0 });

  state.current.speaking = speaking;
  state.current.thinking = thinking;
  state.current.listening = listening;

  useImperativeHandle(ref, () => ({
    get canvas() {
      return canvasRef.current;
    },
    pulse: (intensity = 1) => {
      state.current.target = Math.max(state.current.target, 0.55 + 0.45 * intensity);
    },
  }));

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const look = LOOKS[style];
    let raf = 0;
    let last = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      const s = state.current;

      // --- Lip-sync ---
      if (s.speaking) {
        s.syll += dt * (6.5 + Math.sin(t * 1.7) * 1.5); // ~6–8 suku kata/detik
        const syllable = Math.max(0, Math.sin(s.syll * Math.PI)) * (0.45 + 0.35 * Math.abs(Math.sin(t * 3.1)));
        s.target = Math.max(s.target * Math.pow(0.02, dt), syllable);
      } else {
        s.target *= Math.pow(0.001, dt);
      }
      s.mouth += (s.target - s.mouth) * Math.min(1, dt * 22);

      // --- Kedip ---
      s.nextBlink -= dt;
      if (s.nextBlink <= 0) {
        s.blink = 1;
        s.nextBlink = 2 + Math.random() * 3.5;
      }
      s.blink = Math.max(0, s.blink - dt * 7);

      draw(ctx, canvas.width, canvas.height, look, t, s);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [style]);

  return <canvas ref={canvasRef} width={720} height={720} className="avatar-canvas" aria-label="Avatar AI interviewer" />;
}

// ------------------------------------------------------------
function draw(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  L: Look,
  t: number,
  s: { speaking: boolean; thinking: boolean; listening: boolean; mouth: number; blink: number },
) {
  // Latar "ruang kantor" blur
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, L.bgTop);
  bg.addColorStop(1, L.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 6; i++) ctx.fillRect(40 + i * 46, 90 + (i % 3) * 14, 30, 150 - (i % 3) * 14); // rak buku
  ctx.fillRect(470, 70, 180, 120); // jendela
  ctx.globalAlpha = 0.05;
  ctx.beginPath();
  ctx.arc(600, 520, 90, 0, Math.PI * 2); // tanaman
  ctx.fill();
  ctx.globalAlpha = 1;

  // Gerak kepala
  const bob = Math.sin(t * 1.3) * 4 + (s.speaking ? Math.sin(t * 4.2) * 2.5 : 0);
  const tilt = Math.sin(t * 0.7) * 0.025 + (s.listening ? 0.04 : 0) + (s.thinking ? -0.03 : 0);
  const cx = W / 2;
  const cy = H * 0.42 + bob;

  // Badan
  ctx.fillStyle = L.outfit;
  ctx.beginPath();
  ctx.moveTo(cx - 250, H);
  ctx.bezierCurveTo(cx - 250, H * 0.78, cx - 170, H * 0.7 + bob * 0.4, cx - 70, H * 0.69 + bob * 0.4);
  ctx.lineTo(cx + 70, H * 0.69 + bob * 0.4);
  ctx.bezierCurveTo(cx + 170, H * 0.7 + bob * 0.4, cx + 250, H * 0.78, cx + 250, H);
  ctx.closePath();
  ctx.fill();
  // Kerah / kemeja
  ctx.fillStyle = L.shirt;
  ctx.beginPath();
  ctx.moveTo(cx - 55, H * 0.69 + bob * 0.4);
  ctx.lineTo(cx, H * 0.83 + bob * 0.4);
  ctx.lineTo(cx + 55, H * 0.69 + bob * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = L.outfitShade;
  ctx.beginPath();
  ctx.moveTo(cx - 55, H * 0.69 + bob * 0.4);
  ctx.lineTo(cx - 20, H * 0.86 + bob * 0.4);
  ctx.lineTo(cx - 95, H * 0.74 + bob * 0.4);
  ctx.closePath();
  ctx.moveTo(cx + 55, H * 0.69 + bob * 0.4);
  ctx.lineTo(cx + 20, H * 0.86 + bob * 0.4);
  ctx.lineTo(cx + 95, H * 0.74 + bob * 0.4);
  ctx.closePath();
  ctx.fill();

  // Leher
  ctx.fillStyle = L.skinShade;
  ctx.fillRect(cx - 38, cy + 90, 76, H * 0.69 - cy - 80 + bob * 0.4);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);

  // Rambut belakang
  ctx.fillStyle = L.hair;
  if (L.hairStyle === 'bun') {
    ctx.beginPath();
    ctx.ellipse(0, -20, 128, 150, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -165, 48, 0, Math.PI * 2);
    ctx.fill();
  }

  // Telinga
  ctx.fillStyle = L.skinShade;
  ctx.beginPath();
  ctx.ellipse(-108, 5, 18, 30, 0, 0, Math.PI * 2);
  ctx.ellipse(108, 5, 18, 30, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wajah
  ctx.fillStyle = L.skin;
  ctx.beginPath();
  ctx.ellipse(0, 0, 108, 135, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rambut depan
  ctx.fillStyle = L.hair;
  ctx.beginPath();
  if (L.hairStyle === 'bun') {
    ctx.moveTo(-112, -10);
    ctx.bezierCurveTo(-120, -120, -40, -150, 10, -140);
    ctx.bezierCurveTo(80, -138, 120, -90, 112, -10);
    ctx.bezierCurveTo(90, -80, 30, -105, -20, -95);
    ctx.bezierCurveTo(-70, -85, -95, -60, -112, -10);
  } else if (L.hairStyle === 'messy') {
    ctx.moveTo(-112, -20);
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI + (i / 10) * Math.PI;
      const r = 128 + (i % 2 ? 22 : 0);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 1.08 - 18);
    }
    ctx.lineTo(112, -20);
    ctx.bezierCurveTo(80, -70, -60, -90, -112, -20);
  } else {
    ctx.moveTo(-110, -25);
    ctx.bezierCurveTo(-112, -130, 112, -130, 110, -25);
    ctx.bezierCurveTo(95, -85, -95, -85, -110, -25);
  }
  ctx.fill();

  // Alis
  const browLift = s.listening ? -5 : s.thinking ? -8 : 0;
  ctx.strokeStyle = L.hairStyle === 'short-gray' ? '#5b5f66' : L.hair;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 70, -48 + browLift - L.browTilt * 14);
    ctx.quadraticCurveTo(side * 48, -60 + browLift, side * 22, -50 + browLift + L.browTilt * 16);
    ctx.stroke();
  }

  // Mata
  const gazeX = s.thinking ? -6 : Math.sin(t * 0.5) * 2;
  const gazeY = s.thinking ? -6 : 0;
  const open = 1 - s.blink;
  for (const side of [-1, 1]) {
    const ex = side * 45;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, -18, 19, 12 * open + 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (open > 0.25) {
      ctx.fillStyle = '#3b2a20';
      ctx.beginPath();
      ctx.arc(ex + gazeX, -18 + gazeY, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex + gazeX + 3, -21 + gazeY, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(40,20,10,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(ex, -18, 20, 12 * open + 0.5, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
  }

  // Kacamata
  if (L.glasses) {
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 4;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.roundRect(side * 45 - 30, -40, 60, 42, 10);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-15, -22);
    ctx.quadraticCurveTo(0, -30, 15, -22);
    ctx.stroke();
  }

  // Hidung
  ctx.strokeStyle = L.skinShade;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(2, -5);
  ctx.quadraticCurveTo(10, 28, -6, 32);
  ctx.stroke();

  // Pipi
  if (L.smile > 0.3) {
    ctx.fillStyle = 'rgba(230,120,110,0.18)';
    ctx.beginPath();
    ctx.ellipse(-62, 30, 20, 11, 0, 0, Math.PI * 2);
    ctx.ellipse(62, 30, 20, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mulut (lip-sync)
  const m = Math.min(1, s.mouth);
  const mw = 34 - m * 6;
  const my = 66;
  if (m < 0.06) {
    ctx.strokeStyle = L.lip;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-mw, my);
    ctx.quadraticCurveTo(0, my + 14 * L.smile + 2, mw, my);
    ctx.stroke();
  } else {
    const h = 6 + m * 30;
    ctx.fillStyle = '#4a1d1f';
    ctx.beginPath();
    ctx.moveTo(-mw, my);
    ctx.quadraticCurveTo(0, my - 6 - L.smile * 2, mw, my);
    ctx.quadraticCurveTo(0, my + h + 8, -mw, my);
    ctx.fill();
    // Gigi
    if (m > 0.25) {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(0, my + 1, mw * 0.62, 4 + m * 2, 0, 0, Math.PI);
      ctx.fill();
    }
    // Lidah
    ctx.fillStyle = '#c2545b';
    ctx.beginPath();
    ctx.ellipse(0, my + h * 0.72, mw * 0.5, h * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = L.lip;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-mw, my);
    ctx.quadraticCurveTo(0, my - 6 - L.smile * 2, mw, my);
    ctx.quadraticCurveTo(0, my + h + 8, -mw, my);
    ctx.stroke();
  }

  ctx.restore();

  // Cahaya lembut saat berbicara
  if (s.speaking) {
    ctx.strokeStyle = `rgba(37,185,250,${0.25 + 0.2 * Math.sin(t * 6)})`;
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, W - 10, H - 10);
  }
}
