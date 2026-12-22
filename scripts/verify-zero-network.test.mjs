import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, it } from 'node:test';

const SCRIPT = resolve('scripts/verify-zero-network.mjs');
const REPO_HEADERS = readFileSync(resolve('public/_headers'), 'utf8');
const tempDirs = [];

function createFixture(extraFiles = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'raquo-privacy-'));
  tempDirs.push(dir);
  const files = {
    'index.html': '<!doctype html><html><head><link rel="stylesheet" href="/assets/app.css"></head><body></body></html>',
    'manifest.webmanifest': '{"name":"Raquo","start_url":"/"}',
    'sw.js': 'self.addEventListener("install", () => {});',
    '_headers': REPO_HEADERS,
    'assets/app.css': 'body { color: #f8fafc; }',
    'assets/app.js': 'const SVG_NS = "http://www.w3.org/2000/svg"; export default SVG_NS;',
    ...extraFiles,
  };
  for (const [rel, content] of Object.entries(files)) {
    if (content === null) continue;
    const full = join(dir, rel);
    mkdirSync(resolve(full, '..'), { recursive: true });
    writeFileSync(full, content, 'utf8');
  }
  return dir;
}

function runVerifier(dir) {
  try {
    const stdout = execFileSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { ok: true, output: stdout };
  } catch (err) {
    return { ok: false, output: String(err?.stderr ?? '') };
  }
}

describe('verify-zero-network production bundle script (SEC-02 T-02.2)', () => {
  afterEach(() => {
    while (tempDirs.length > 0) rmSync(tempDirs.pop(), { recursive: true, force: true });
  });

  it('passes on a clean offline PWA fixture containing benign W3C XML namespaces', () => {
    const res = runVerifier(createFixture());
    assert.equal(res.ok, true);
    assert.match(res.output, /zero external assets/);
  });

  const failingCases = [
    ['remote font in CSS', { 'assets/app.css': '@import url("https://fonts.googleapis.com/css2?family=Inter");' }, /assets\/app\.css/],
    ['banned analytics in JS', { 'assets/app.js': 'const s = "https://www.googletagmanager.com/gtag/js";' }, /googletagmanager\.com/],
    ['production source map', { 'assets/app.js.map': '{"version":3}' }, /source map/],
    ['external script in HTML', { 'index.html': '<script src="https://cdn.example.com/a.js"></script>' }, /index\.html/],
    ['missing service worker', { 'sw.js': null }, /sw\.js/],
    ['missing _headers file', { '_headers': null }, /_headers/],
    ['CSP allowing unsafe-inline', { '_headers': REPO_HEADERS.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'") }, /unsafe-inline/],
    ['CSP missing connect-src none', { '_headers': REPO_HEADERS.replace("connect-src 'none'", "connect-src 'self'") }, /connect-src 'none'/],
    ['missing X-Content-Type-Options nosniff', { '_headers': REPO_HEADERS.replace('X-Content-Type-Options: nosniff', '') }, /X-Content-Type-Options/],
    ['inline script in index.html', { 'index.html': '<!doctype html><html><body><script>alert(1)</script></body></html>' }, /Inline script/],
    ['inline event handler in index.html', { 'index.html': '<!doctype html><html><body onload="init()"></body></html>' }, /Inline event handler/],
  ];

  for (const [label, overrides, expected] of failingCases) {
    it(`fails when dist contains ${label}`, () => {
      const res = runVerifier(createFixture(overrides));
      assert.equal(res.ok, false);
      assert.match(res.output, expected);
    });
  }

  it('keeps public/_headers, vercel.json, and vite.config.ts aligned on strict SEC-01 headers', () => {
    const vercel = JSON.parse(readFileSync(resolve('vercel.json'), 'utf8'));
    const viteCfg = readFileSync(resolve('vite.config.ts'), 'utf8');
    const flatHeaders = vercel.headers.flatMap((rule) => rule.headers.map((h) => `${rule.source}|${h.key}:${h.value}`));
    const docCsp = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; worker-src 'self'; manifest-src 'self'; object-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'self'";
    const swCsp = "default-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'";
    const perms = 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=(), interest-cohort=()';
    for (const expected of [docCsp, swCsp, perms]) {
      assert.equal(REPO_HEADERS.includes(expected), true);
      assert.equal(viteCfg.includes(expected), true);
    }
    assert.equal(flatHeaders.includes(`/((?!sw\\.js$).*)|Content-Security-Policy:${docCsp}`), true);
    assert.equal(flatHeaders.includes(`/sw.js|Content-Security-Policy:${swCsp}`), true);
    assert.equal(flatHeaders.includes('/(.*)|X-Content-Type-Options:nosniff'), true);
    assert.equal(flatHeaders.includes('/(.*)|Referrer-Policy:no-referrer'), true);
    assert.equal(flatHeaders.includes(`/(.*)|Permissions-Policy:${perms}`), true);
  });
});
