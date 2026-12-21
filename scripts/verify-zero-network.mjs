import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve(process.argv[2] ?? 'dist');
const REQUIRED_FILES = ['index.html', 'manifest.webmanifest', 'sw.js'];
const STRICT_URL_EXTS = new Set(['.html', '.css', '.webmanifest']);
const JS_EXTS = new Set(['.js', '.mjs']);

const EXTERNAL_URL_RE = /https?:\/\//i;
const PROTOCOL_REL_RE = /(?:src|href|url)\s*[=(]\s*["']?\/\/[a-z0-9]/i;
const BANNED_DOMAINS_RE = new RegExp(
  [
    'fonts\\.googleapis\\.com',
    'fonts\\.gstatic\\.com',
    'google-analytics\\.com',
    'googletagmanager\\.com',
    'analytics\\.google\\.com',
    'doubleclick\\.net',
    'googlesyndication\\.com',
    'connect\\.facebook\\.net',
    'facebook\\.net',
    'posthog\\.com',
    'plausible\\.io',
    'mixpanel\\.com',
    'segment\\.com',
    'segment\\.io',
    'amplitude\\.com',
    'hotjar\\.com',
    'clarity\\.ms',
    'sentry\\.io',
    'datadoghq\\.com',
    'cdn\\.jsdelivr\\.net',
    'unpkg\\.com',
    'cdnjs\\.cloudflare\\.com',
    'use\\.typekit\\.net',
  ].join('|'),
  'i',
);

function walkFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full));
    else if (entry.isFile()) results.push(full);
  }
  return results.sort();
}

const violations = [];
if (!fs.existsSync(distDir) || !fs.statSync(distDir).isDirectory()) {
  process.stderr.write(`Dist directory not found: ${distDir}\n`);
  process.exit(1);
}

for (const rel of REQUIRED_FILES) {
  const full = path.join(distDir, rel);
  if (!fs.existsSync(full) || fs.statSync(full).size === 0) {
    violations.push(`Missing or empty required PWA file: ${rel}`);
  }
}

const files = walkFiles(distDir);
for (const file of files) {
  const rel = path.relative(distDir, file);
  const ext = path.extname(file).toLowerCase();
  if (ext === '.map') {
    violations.push(`Production source map found: ${rel}`);
    continue;
  }
  if (!STRICT_URL_EXTS.has(ext) && !JS_EXTS.has(ext)) continue;
  const content = fs.readFileSync(file, 'utf8');
  if (STRICT_URL_EXTS.has(ext)) {
    if (EXTERNAL_URL_RE.test(content) || PROTOCOL_REL_RE.test(content)) {
      violations.push(`External asset or URL reference found in ${rel}`);
    }
  } else if (JS_EXTS.has(ext)) {
    const match = BANNED_DOMAINS_RE.exec(content);
    if (match) {
      violations.push(`Banned tracker or CDN domain (${match[0]}) found in ${rel}`);
    }
  }
}

if (violations.length > 0) {
  for (const msg of violations) process.stderr.write(`SEC-02 violation: ${msg}\n`);
  process.exit(1);
}

process.stdout.write(
  `Verified ${files.length} files in ${distDir}: zero external assets, banned trackers, or source maps.\n`,
);
