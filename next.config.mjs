/** @type {import('next').NextConfig} */
const nextConfig = {
  // Aplikasi 100% client-side → bisa di-export jadi file statis (folder `out/`)
  // dan di-host di mana saja (Vercel, Netlify, GitHub Pages, Nginx, atau offline).
  output: 'export',
  // GitHub Pages menyajikan situs di sub-path (mis. /WEB-INTERVIEW). Kosong untuk dev & hosting di root domain.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || '',
  // /dashboard/index.html, bukan dashboard.html → aman di semua static host saat halaman di-refresh.
  trailingSlash: true,
  reactStrictMode: false, // hindari double-mount yang memicu inisialisasi model/kamera dua kali saat dev
  images: { unoptimized: true },
  webpack: (config, { isServer }) => {
    // Transformers.js punya cabang kode untuk Node.js; matikan di bundle browser.
    config.resolve.alias = {
      ...config.resolve.alias,
      sharp$: false,
      'onnxruntime-node$': false,
    };
    if (!isServer) {
      config.resolve.fallback = { ...config.resolve.fallback, fs: false, path: false, url: false, crypto: false };
    }
    return config;
  },
};

export default nextConfig;
