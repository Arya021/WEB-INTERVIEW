// ============================================================
// Ekstraksi teks CV — 100% di browser (file tidak pernah diunggah)
//  • PDF  → pdfjs-dist (worker disalin ke /public oleh scripts/copy-assets.mjs)
//  • DOCX → mammoth (build browser)
//  • TXT/MD → File.text()
// ============================================================

export interface CvExtraction {
  text: string;
  pages?: number;
  warning?: string;
}

export const ACCEPTED_CV = '.pdf,.docx,.txt,.md';
const MAX_BYTES = 10 * 1024 * 1024;

export async function extractCvText(file: File): Promise<CvExtraction> {
  if (file.size > MAX_BYTES) throw new Error('Ukuran file maksimal 10 MB.');
  const name = file.name.toLowerCase();

  if (name.endsWith('.pdf') || file.type === 'application/pdf') return extractPdf(file);
  if (name.endsWith('.docx')) return extractDocx(file);
  if (name.endsWith('.txt') || name.endsWith('.md') || file.type.startsWith('text/')) {
    return { text: normalize(await file.text()) };
  }
  throw new Error('Format tidak didukung. Gunakan PDF, DOCX, atau TXT.');
}

async function extractPdf(file: File): Promise<CvExtraction> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = `${location.origin}${basePath()}/pdf.worker.min.mjs`;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    let line = '';
    let lastY: number | null = null;
    const lines: string[] = [];
    for (const item of content.items) {
      if (!('str' in item)) continue;
      const y = item.transform[5];
      if (lastY !== null && Math.abs(y - lastY) > 2) {
        lines.push(line);
        line = '';
      }
      line += item.str + ' ';
      lastY = y;
    }
    lines.push(line);
    pages.push(lines.join('\n'));
  }
  const text = normalize(pages.join('\n\n'));
  return {
    text,
    pages: doc.numPages,
    warning: text.length < 80 ? 'Teks hampir kosong — kemungkinan PDF hasil scan (gambar). Silakan tempel isi CV secara manual.' : undefined,
  };
}

async function extractDocx(file: File): Promise<CvExtraction> {
  const mammoth = (await import('mammoth')).default;
  const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return { text: normalize(value) };
}

function normalize(s: string): string {
  return s
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function basePath(): string {
  return process.env.NEXT_PUBLIC_BASE_PATH ?? '';
}
