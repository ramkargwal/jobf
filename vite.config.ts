import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {execSync} from 'child_process';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {EVENT_CONFIG, formatEventDocumentTitle} from './event/eventConfig';
import {
  findLastOpenedCommitTimestampSec,
  resolveAutoCloseAtMs,
} from './src/utils/autoClose';

// =====================================================================
// बिल्ड-टाइम ऑटो-क्लोज़ टाइमस्टैम्प निकालना:
// git log से वह आखिरी कमिट ढूँढता है जब REGISTRATION_OPEN = true किया गया था।
// इससे फ़ॉर्म खुलने के समय के हिसाब से सही AUTO_CLOSE_DATE_TIME (या अगला 6:00 PM IST)
// सीधे बिल्ड में बेक हो जाता है — ब्राउज़र को सर्वर कॉल नहीं करनी पड़ती।
// =====================================================================
function resolveBuildAutoCloseAtMs(): number | null {
  if (!EVENT_CONFIG.registrationOpen) return null;
  let openedAtMs = Date.now();
  try {
    const patch = execSync(
      'git log --format=__COMMIT_TS__:%ct -p -n 30 -- event/eventConfig.ts',
      {encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']},
    );
    const tsSec = findLastOpenedCommitTimestampSec(patch);
    if (tsSec !== null) {
      openedAtMs = tsSec * 1000;
    }
  } catch {
    // Fallback to build time when git metadata is unavailable.
  }
  return resolveAutoCloseAtMs({
    isOpen: true,
    autoCloseDateTime: EVENT_CONFIG.autoCloseDateTime,
    autoCloseTime: EVENT_CONFIG.autoCloseTime,
    openedAtMs,
  });
}

function escapeHtmlAttr(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export default defineConfig(() => {
  const docTitle = formatEventDocumentTitle(EVENT_CONFIG);
  const metaDesc = `${docTitle} (${EVENT_CONFIG.eventDate}) online registration form.`;
  const ogDesc = `${EVENT_CONFIG.eventDate} ${EVENT_CONFIG.eventName} online registration.`;
  const buildAutoCloseAtMs = resolveBuildAutoCloseAtMs();

  return {
    base: './',
    define: {
      __EVENT_AUTO_CLOSE_AT__: JSON.stringify(buildAutoCloseAtMs),
    },
    plugins: [
      react(),
      tailwindcss(),
      // बिल्ड के समय index.html के title और WhatsApp/Facebook लिंक-प्रीव्यू टैग्स को eventConfig.ts से अपडेट करता है
      {
        name: 'sync-event-html-meta',
        transformIndexHtml(html: string): string {
          return html
            .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlAttr(docTitle)}</title>`)
            .replace(
              /(<meta\s+name="description"\s+content=")[^"]*(")/i,
              `$1${escapeHtmlAttr(metaDesc)}$2`,
            )
            .replace(
              /(<meta\s+property="og:title"\s+content=")[^"]*(")/i,
              `$1${escapeHtmlAttr(docTitle)}$2`,
            )
            .replace(
              /(<meta\s+property="og:description"\s+content=")[^"]*(")/i,
              `$1${escapeHtmlAttr(ogDesc)}$2`,
            );
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
