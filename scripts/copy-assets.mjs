// Menyalin worker PDF.js ke /public agar ekstraksi CV berjalan 100% lokal (tanpa CDN).
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const src = resolve('node_modules/pdfjs-dist/build/pdf.worker.min.mjs');
const dest = resolve('public/pdf.worker.min.mjs');
if (existsSync(src)) {
  mkdirSync(resolve('public'), { recursive: true });
  copyFileSync(src, dest);
  console.log('[copy-assets] pdf.worker.min.mjs → public/');
} else {
  console.warn('[copy-assets] pdfjs-dist belum terpasang, lewati.');
}
