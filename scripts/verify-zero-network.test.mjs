import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, it } from 'node:test';

const SCRIPT = resolve('scripts/verify-zero-network.mjs');
const tempDirs = [];

function createFixture(extraFiles = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'raquo-privacy-'));
  tempDirs.push(dir);
  const files = {
    'index.html': '<!doctype html><html><head><link rel="stylesheet" href="/assets/app.css"></head><body></body></html>',
    'manifest.webmanifest': '{"name":"Raquo","start_url":"/"}',
    'sw.js': 'self.addEventListener("install", () => {});',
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
  ];

  for (const [label, overrides, expected] of failingCases) {
    it(`fails when dist contains ${label}`, () => {
      const res = runVerifier(createFixture(overrides));
      assert.equal(res.ok, false);
      assert.match(res.output, expected);
    });
  }
});
