import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve(process.argv[2] ?? 'dist');
const REQUIRED_FILES = ['index.html', 'manifest.webmanifest', 'sw.js', '_headers'];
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

function parseHeadersFile(content) {
  const routes = new Map();
  let current = null;
  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    if (!/^\s/.test(rawLine)) {
      current = trimmed;
      if (!routes.has(current)) routes.set(current, new Map());
      continue;
    }
    if (!current || trimmed.startsWith('!')) continue;
    const colon = trimmed.indexOf(':');
    if (colon === -1) continue;
    routes.get(current).set(trimmed.slice(0, colon).trim().toLowerCase(), trimmed.slice(colon + 1).trim());
  }
  return routes;
}

function verifyHeadersFile(headersPath) {
  const routes = parseHeadersFile(fs.readFileSync(headersPath, 'utf8'));
  const root = routes.get('/*');
  if (!root) {
    violations.push('Missing /* route in _headers');
  } else {
    const csp = root.get('content-security-policy') ?? '';
    for (const token of ["default-src 'self'", "script-src 'self'", "connect-src 'none'", "frame-ancestors 'none'", "base-uri 'self'"]) {
      if (!csp.includes(token)) violations.push(`Content-Security-Policy in _headers missing ${token}`);
    }
    if (/unsafe-inline|unsafe-eval/i.test(csp)) violations.push('Content-Security-Policy in _headers allows unsafe-inline or unsafe-eval');
    if ((root.get('x-content-type-options') ?? '').toLowerCase() !== 'nosniff') violations.push('Missing X-Content-Type-Options: nosniff in _headers');
    if ((root.get('referrer-policy') ?? '').toLowerCase() !== 'no-referrer') violations.push('Missing Referrer-Policy: no-referrer in _headers');
    const perms = root.get('permissions-policy') ?? '';
    for (const api of ['camera=()', 'microphone=()', 'geolocation=()']) {
      if (!perms.includes(api)) violations.push(`Permissions-Policy in _headers missing ${api}`);
    }
    if (!(root.get('strict-transport-security') ?? '').includes('max-age=')) violations.push('Missing Strict-Transport-Security in _headers');
    if ((root.get('x-frame-options') ?? '').toUpperCase() !== 'DENY') violations.push('Missing X-Frame-Options: DENY in _headers');
  }
  const sw = routes.get('/sw.js');
  if (!sw) {
    violations.push('Missing /sw.js route in _headers');
  } else {
    const swCsp = sw.get('content-security-policy') ?? '';
    if (!swCsp.includes("script-src 'self'") || !swCsp.includes("connect-src 'self'")) {
      violations.push('Service worker Content-Security-Policy in _headers must restrict script-src and connect-src to self');
    }
    if (/unsafe-inline|unsafe-eval|https?:/i.test(swCsp)) {
      violations.push('Service worker Content-Security-Policy in _headers contains unsafe or external source');
    }
  }
}

const files = walkFiles(distDir);
const headersPath = path.join(distDir, '_headers');
if (fs.existsSync(headersPath) && fs.statSync(headersPath).size > 0) verifyHeadersFile(headersPath);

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
    if (ext === '.html') {
      for (const m of content.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
        if (!/\bsrc\s*=/i.test(m[1] ?? '') || (m[2] ?? '').trim().length > 0) {
          violations.push(`Inline script found in ${rel}`);
          break;
        }
      }
      if (/<style\b/i.test(content)) violations.push(`Inline style block found in ${rel}`);
      for (const tag of content.matchAll(/<[a-z][^>]*>/gi)) {
        if (/\son[a-z]+\s*=/i.test(tag[0])) { violations.push(`Inline event handler found in ${rel}`); break; }
      }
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
