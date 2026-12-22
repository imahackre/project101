import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const repoRoot = process.cwd();

describe('Capacitor iOS wrapper and unsigned .ipa workflow (EN-04 / TM-09)', () => {
  it('configures capacitor.config.ts strictly for bundled dist/ with no remote server.url', () => {
    const configPath = path.join(repoRoot, 'capacitor.config.ts');
    const content = fs.readFileSync(configPath, 'utf8');
    assert.match(content, /appId:\s*'app\.raquo\.ios'/);
    assert.match(content, /appName:\s*'Raquo'/);
    assert.match(content, /webDir:\s*'dist'/);
    assert.doesNotMatch(content, /\bserver\s*:/, 'TM-09 forbids remote server config in Capacitor');
    assert.doesNotMatch(content, /https?:\/\//i, 'TM-09 forbids external URLs in capacitor.config.ts');
  });

  it('guards Service Worker registration inside Capacitor native runtime in src/main.tsx', () => {
    const mainTsx = fs.readFileSync(path.join(repoRoot, 'src/main.tsx'), 'utf8');
    assert.match(mainTsx, /detectRuntimeEnvironment\(\)\.isCapacitorNative/);
    assert.match(mainTsx, /registerSW\(\s*\{\s*immediate:\s*true\s*\}\s*\)/);
  });

  it('keeps Info.plist display name as Raquo with zero hardware or tracking permission keys', () => {
    const plist = fs.readFileSync(path.join(repoRoot, 'ios/App/App/Info.plist'), 'utf8');
    assert.match(plist, /<key>CFBundleDisplayName<\/key>\s*<string>Raquo<\/string>/);
    assert.match(plist, /<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/);
    for (const forbidden of [
      'NSCameraUsageDescription',
      'NSMicrophoneUsageDescription',
      'NSLocationWhenInUseUsageDescription',
      'NSLocationAlwaysUsageDescription',
      'NSUserTrackingUsageDescription',
    ]) {
      assert.equal(plist.includes(forbidden), false, `Unexpected permission key in Info.plist: ${forbidden}`);
    }
  });

  it('runs build-ios-ipa.yml on macos-latest with unsigned flags, least privilege, and zero secrets', () => {
    const workflow = fs.readFileSync(path.join(repoRoot, '.github/workflows/build-ios-ipa.yml'), 'utf8');
    assert.match(workflow, /runs-on:\s*macos-latest/);
    assert.match(workflow, /permissions:\s*\n\s*contents:\s*read/);
    assert.match(workflow, /npx cap sync ios/);
    assert.match(workflow, /CODE_SIGNING_ALLOWED=NO/);
    assert.match(workflow, /CODE_SIGNING_REQUIRED=NO/);
    assert.match(workflow, /CODE_SIGNING_ROOT=""/);
    assert.match(workflow, /Payload\/App\.app/);
    assert.match(workflow, /Raquo-unsigned\.ipa/);
    assert.doesNotMatch(workflow, /\bsecrets\./i, 'EN-04 forbids committing or referencing Apple signing secrets');
    assert.doesNotMatch(workflow, /APPLE_ID|PROVISIONING_PROFILE|P12/i);
  });

  it('keeps ci.yml isolated from macos-latest so Xcode issues cannot break PWA CI (EN-04 AC4)', () => {
    const ci = fs.readFileSync(path.join(repoRoot, '.github/workflows/ci.yml'), 'utf8');
    assert.doesNotMatch(ci, /macos-latest/);
    assert.doesNotMatch(ci, /xcodebuild/);
  });
});
