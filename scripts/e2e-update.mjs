// End-to-end test of the in-plugin updater against real Hew releases.
// It never touches the plugin's vendor directory: an old official 1.5.1 runtime
// is extracted into a temp directory, then the service must discover 1.5.2,
// download it from GitHub, verify the Minisign signature, extract it with the
// bundled 7-Zip, swap the temp runtime, and report the new version.
//
// Usage: node scripts/e2e-update.mjs [path-to-Hew_1.5.1_x64-setup.exe]
//    or: set HEW_OLD_INSTALLER to the installer path.
// The report defaults to test/.output/hew-update-e2e.json; override with
// HEW_E2E_OUTPUT. The installer is not bundled with this repository.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHewService } from '../lib/hew-host.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const oldInstaller = path.resolve(process.argv[2] || process.env.HEW_OLD_INSTALLER || path.join(root, 'test', '.cache', 'Hew_1.5.1_x64-setup.exe'));
const evidenceFile = path.resolve(process.env.HEW_E2E_OUTPUT || path.join(root, 'test', '.output', 'hew-update-e2e.json'));
const extractor = path.join(root, 'vendor', '7zip', '7z.exe');
const referenceDir = path.join(root, 'vendor', 'hew', 'win-x64');
const sha256 = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');

if (!fs.existsSync(oldInstaller)) throw new Error('Old official installer not found: ' + oldInstaller);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'hew-update-e2e-'));
const vendorDir = path.join(temp, 'vendor');
fs.mkdirSync(vendorDir, { recursive: true });
const report = { startedAt: new Date().toISOString(), oldInstaller, temp, steps: [] };
const step = (name, value) => {
  report.steps.push({ name, at: new Date().toISOString(), value });
  console.log(name, JSON.stringify(value));
};

try {
  execFileSync(extractor, ['x', oldInstaller, `-o${vendorDir}`, 'hew.exe', 'hew-cli.exe', '-y'], { stdio: 'ignore', timeout: 120000 });
  step('extracted-old', { exeBytes: fs.statSync(path.join(vendorDir, 'hew.exe')).size });

  const service = createHewService({ home: path.join(temp, 'home'), vendorDir, logger: { warn() {} } });
  const before = await service.status(true);
  step('status-before', { version: before.hew.version, installed: before.hew.installed, matchesHew: before.overlay.matchesHew });
  if (before.hew.version !== '1.5.1') throw new Error('Expected temp runtime to be 1.5.1, got ' + before.hew.version);

  const checked = await service.checkUpdate();
  step('check-update', { ok: checked.ok, current: checked.update?.current, latest: checked.update?.latest, updateAvailable: checked.update?.updateAvailable });
  if (!checked.ok || !checked.update?.updateAvailable) throw new Error('Expected an available update: ' + JSON.stringify(checked));

  const downloaded = await service.downloadUpdate();
  step('download-update', { ok: downloaded.ok, verified: downloaded.downloaded?.verified, keyId: downloaded.downloaded?.keyId, size: downloaded.downloaded?.size, message: downloaded.message });
  if (!downloaded.ok || !downloaded.downloaded?.verified) throw new Error('Download/signature verification failed: ' + JSON.stringify(downloaded));

  const installed = await service.installUpdate();
  step('install-update', installed);
  if (!installed.ok || installed.version !== '1.5.2') throw new Error('Install failed: ' + JSON.stringify(installed));

  const after = await service.status(true);
  step('status-after', { version: after.hew.version, installed: after.hew.installed, matchesHew: after.overlay.matchesHew, updateAvailable: after.update?.updateAvailable, downloaded: after.update?.downloaded, progress: after.progress });
  if (after.hew.version !== '1.5.2' || after.update?.updateAvailable !== false || after.update?.downloaded !== null) throw new Error('Unexpected post-update status');

  const hashes = {};
  for (const name of ['hew.exe', 'hew-cli.exe']) {
    const updated = sha256(path.join(vendorDir, name));
    const reference = sha256(path.join(referenceDir, name));
    hashes[name] = { updated, reference, identical: updated === reference };
    if (updated !== reference) throw new Error(`${name} differs from the official 1.5.2 reference`);
  }
  step('hashes', hashes);
  report.ok = true;
} catch (err) {
  report.ok = false;
  report.error = String(err?.stack || err);
  console.error(report.error);
  process.exitCode = 1;
} finally {
  report.finishedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(evidenceFile), { recursive: true });
  fs.writeFileSync(evidenceFile, JSON.stringify(report, null, 2));
  if (report.ok) {
    try { fs.rmSync(temp, { recursive: true, force: true }); } catch { /* ignore */ }
  } else {
    console.error('Temp runtime kept for inspection: ' + temp);
  }
}
