// Host-side Hew integration: signature verification and bundled-runtime status.
// The optional official-installer check uses HEW_152_INSTALLER or the cached
// release under test/.cache if present; the generated-key test always runs and
// needs no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash, generateKeyPairSync, sign as signMessage } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { verifyMinisignFile, createHewService } from '../lib/hew-host.js';

const OFFICIAL_152_SIGNATURE = 'dW50cnVzdGVkIGNvbW1lbnQ6IHNpZ25hdHVyZSBmcm9tIHRhdXJpIHNlY3JldCBrZXkKUlVSOUdyQm9KUTlYdHlheUVHL0J1cFVMK1pHT2lmN3JFWlNtTGZZRkJMeC9aZjlwRHplQTBaZXBvMURIWTRxMU1jYndFb1l3T3VVVE9oYUpmUld3WStBbld2TkFrZDNjWEFFPQp0cnVzdGVkIGNvbW1lbnQ6IHRpbWVzdGFtcDoxNzk2NTIzMDA1CWZpbGU6SGV3XzEuNS4yX3g2NC1zZXR1cC5leGUJdmVyc2lvbjoxLjUuMgpVaUM1MExQUEV1cVV5eTUwemdzSjNvOU9NNjRCR1B4RkRHVVZHRWRrajhUMThpZDZnWW5ZQUx5TFl1RTZuaHprelQzRDBVSDJiV0prV0ZraVQyZFNEdz09Cg==';
const OFFICIAL_152_INSTALLER = process.env.HEW_152_INSTALLER || path.resolve(fileURLToPath(new URL('./.cache/Hew_1.5.2_x64-setup.exe', import.meta.url)));
const BUNDLED_DIR = fileURLToPath(new URL('../vendor/hew/win-x64', import.meta.url));
const BUNDLED_EXE = path.join(BUNDLED_DIR, 'hew.exe');

function makeTestSignature(bytes) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const spki = publicKey.export({ format: 'der', type: 'spki' });
  const rawPublic = spki.subarray(spki.length - 32);
  const keyId = Buffer.from('0102030405060708', 'hex');
  const publicBlob = Buffer.concat([Buffer.from('Ed', 'latin1'), keyId, rawPublic]);
  const publicKeyBase64 = Buffer.from(`untrusted comment: minisign public key: TEST\n${publicBlob.toString('base64')}\n`).toString('base64');
  const digest = createHash('blake2b512').update(bytes).digest();
  const signature = signMessage(null, digest, privateKey);
  const signatureBlob = Buffer.concat([Buffer.from('ED', 'latin1'), keyId, signature]);
  const globalSignature = Buffer.alloc(64, 7).toString('base64');
  const signatureBase64 = Buffer.from(`untrusted comment: signature from test key\n${signatureBlob.toString('base64')}\ntrusted comment: timestamp:0\tfile:test\n${globalSignature}\n`).toString('base64');
  return { signatureBase64, publicKeyBase64 };
}

test('minisign verification accepts a matching Ed25519 signature and rejects tampering', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hew-minisign-'));
  try {
    const file = path.join(dir, 'payload.bin');
    const bytes = Buffer.from('official update payload fixture');
    fs.writeFileSync(file, bytes);
    const { signatureBase64, publicKeyBase64 } = makeTestSignature(bytes);
    const good = verifyMinisignFile(file, signatureBase64, publicKeyBase64);
    assert.equal(good.ok, true, good.error);
    assert.equal(good.keyId, '0102030405060708');

    fs.writeFileSync(file, Buffer.concat([bytes, Buffer.from('!')]));
    const tampered = verifyMinisignFile(file, signatureBase64, publicKeyBase64);
    assert.equal(tampered.ok, false);
    assert.match(tampered.error, /签名/);

    assert.equal(verifyMinisignFile(file, '', publicKeyBase64).ok, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('official Hew 1.5.2 installer matches the pinned updater key', { skip: !fs.existsSync(OFFICIAL_152_INSTALLER) }, () => {
  const result = verifyMinisignFile(OFFICIAL_152_INSTALLER, OFFICIAL_152_SIGNATURE);
  assert.equal(result.ok, true, result.error);
  assert.equal(result.keyId, '7d1ab068250f57b7');
});

test('service status reports the bundled Hew runtime and its matching overlay dictionary', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hew-service-'));
  try {
    const service = createHewService({ home, logger: { warn() {} } });
    const status = await service.status(true);
    assert.equal(status.ok, true);
    assert.equal(status.hew.bundled, true);
    assert.equal(status.hew.installed, fs.existsSync(BUNDLED_EXE));
    if (status.hew.installed) {
      assert.equal(status.hew.version, '1.5.2');
      assert.equal(status.overlay.meta.version, '1.5.2-zh-CN.1');
      assert.equal(status.overlay.matchesHew, true);
      assert.equal(path.dirname(status.hew.exe), BUNDLED_DIR);
    }
    assert.equal(typeof service.installUpdate, 'function');
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('service reports missing bundled runtime without falling back to a system Hew', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hew-missing-'));
  try {
    const service = createHewService({ home: path.join(root, 'home'), vendorDir: path.join(root, 'vendor'), logger: { warn() {} } });
    const status = await service.status(true);
    assert.equal(status.hew.installed, false);
    assert.equal(status.hew.exe, null);
    assert.equal(status.hew.version, null);
    const launched = await service.handleAction('launch');
    assert.equal(launched.ok, false);
    assert.equal(launched.code, 'hew-not-installed');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
