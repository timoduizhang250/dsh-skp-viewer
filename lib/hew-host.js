/**
 * Host-side Hew integration for dsh-su-studio.
 *
 * Hew itself stays the official, unmodified desktop app, bundled inside this
 * plugin under vendor/hew/win-x64. This service only:
 *   - launches that bundled Hew with WebView2 remote debugging on loopback;
 *   - injects the floating zh-CN overlay (lib/hew-overlay.js) through CDP;
 *   - checks Hew's official update manifest, verifies the minisign signature,
 *     and swaps the bundled hew.exe / hew-cli.exe for the newer release.
 *
 * It never discovers, launches, or closes a Hew installed elsewhere on the
 * machine. The official app's own user data directory is shared because the
 * bundled executable is the unmodified official build.
 *
 * Everything here uses Node built-ins available in the DSH host (Node 24).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash, createPublicKey, verify as verifySignature } from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(here, '..');
const overlayPath = path.join(here, 'hew-overlay.js');
const overlayMetaPath = path.join(here, 'hew-overlay-meta.json');
const BUNDLED_HEW_DIR = path.join(pluginRoot, 'vendor', 'hew', 'win-x64');
const BUNDLED_7ZIP_DIR = path.join(pluginRoot, 'vendor', '7zip');
const BUNDLED_7ZIP_EXE = path.join(BUNDLED_7ZIP_DIR, '7z.exe');
const UPDATE_MANIFEST = 'https://github.com/hew3d/hew/releases/latest/download/latest.json';
const PORT_RANGE = [9333, 9343];
// Official Tauri updater public key from hew-upstream shells/tauri/src-tauri/tauri.conf.json.
const HEW_UPDATER_PUBKEY = 'dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IEI3NTcwRjI1NjhCMDFBN0QKUldSOUdyQm9KUTlYdDl4NDhvOUN5V212bkM1cUVKK0ZOTkZENnRpN25Fek1pR3lxWFpGV3pOcloK';
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

function run(file, args, options = {}) {
  return new Promise((resolve) => {
    execFile(file, args, { windowsHide: true, timeout: 8000, maxBuffer: 2 * 1024 * 1024, ...options }, (error, stdout, stderr) => {
      resolve({ ok: !error, code: error?.code ?? 0, stdout: String(stdout ?? ''), stderr: String(stderr ?? ''), error: error?.message });
    });
  });
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

function semverParts(v) {
  return String(v || '').replace(/^v/i, '').split(/[.+-]/).map((x) => Number.parseInt(x, 10)).filter((x) => Number.isFinite(x));
}
function semverGt(a, b) {
  const x = semverParts(a); const y = semverParts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d !== 0) return d > 0;
  }
  return false;
}
function baseVersion(v) {
  const m = /(\d+\.\d+\.\d+)/.exec(String(v || ''));
  return m ? m[1] : null;
}
function sameFile(a, b) {
  if (!a || !b) return false;
  const na = path.resolve(a); const nb = path.resolve(b);
  return process.platform === 'win32' ? na.toLowerCase() === nb.toLowerCase() : na === nb;
}

/**
 * Verify a Tauri/minisign signature against the pinned Hew updater key.
 * The release signature is base64 text containing two base64 lines; the first
 * line is a prehashed (Blake2b-512) Ed25519 signature over the installer.
 */
export function verifyMinisignFile(filePath, signatureBase64, publicKeyBase64 = HEW_UPDATER_PUBKEY) {
  try {
    if (typeof signatureBase64 !== 'string' || !signatureBase64.trim()) {
      return { ok: false, error: '更新清单没有提供签名。' };
    }
    const sigLines = Buffer.from(signatureBase64, 'base64').toString('utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (sigLines.length < 2) return { ok: false, error: '更新签名的格式不完整。' };
    const sigBlob = Buffer.from(sigLines[1], 'base64');
    if (sigBlob.length !== 74 || sigBlob.subarray(0, 2).toString('latin1') !== 'ED') {
      return { ok: false, error: '不支持的更新签名算法。' };
    }
    const pkLines = Buffer.from(publicKeyBase64, 'base64').toString('utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (pkLines.length < 2) return { ok: false, error: '内置更新公钥无效。' };
    const pkBlob = Buffer.from(pkLines[1], 'base64');
    if (pkBlob.length !== 42 || pkBlob.subarray(0, 2).toString('latin1') !== 'Ed') {
      return { ok: false, error: '内置更新公钥格式无效。' };
    }
    const keyId = pkBlob.subarray(2, 10);
    if (!keyId.equals(sigBlob.subarray(2, 10))) {
      return { ok: false, error: '更新签名不是由 Hew 官方更新密钥签发的。' };
    }
    const publicKey = createPublicKey({
      key: Buffer.concat([ED25519_SPKI_PREFIX, pkBlob.subarray(10, 42)]),
      format: 'der', type: 'spki',
    });
    const digest = createHash('blake2b512').update(fs.readFileSync(filePath)).digest();
    const valid = verifySignature(null, digest, publicKey, sigBlob.subarray(10, 74));
    return valid
      ? { ok: true, keyId: keyId.toString('hex') }
      : { ok: false, error: '更新包签名与 Hew 官方发布不匹配。' };
  } catch (err) {
    return { ok: false, error: '校验更新签名失败：' + (err?.message || err) };
  }
}

class CdpConnection {
  constructor(url) {
    this.url = url;
    this.nextId = 0;
    this.pending = new Map();
    this.ws = null;
  }
  connect(timeoutMs = 4000) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(this.url);
      this.ws = ws;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try { ws.close(); } catch { /* ignore */ }
        reject(new Error('CDP connect timed out'));
      }, timeoutMs);
      ws.addEventListener('open', () => {
        if (settled) return;
        settled = true; clearTimeout(timer); resolve();
      }, { once: true });
      ws.addEventListener('error', () => {
        if (settled) return;
        settled = true; clearTimeout(timer); reject(new Error('CDP WebSocket error'));
      }, { once: true });
      ws.addEventListener('close', () => {
        for (const p of this.pending.values()) p.reject(new Error('CDP connection closed'));
        this.pending.clear();
      });
      ws.addEventListener('message', (event) => {
        let msg;
        try { msg = JSON.parse(event.data); } catch { return; }
        if (msg.id && this.pending.has(msg.id)) {
          const p = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
          else p.resolve(msg.result);
        }
      });
    });
  }
  send(method, params = {}, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== 1) { reject(new Error('CDP not connected')); return; }
      const id = ++this.nextId;
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`CDP ${method} timed out`)); }, timeoutMs);
      this.pending.set(id, {
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() {
    try { this.ws?.close(); } catch { /* ignore */ }
  }
}

async function getHewTarget(port, timeoutMs = 600) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return null;
    const list = await res.json();
    if (!Array.isArray(list)) return null;
    return list.find((t) => t.type === 'page' && typeof t.webSocketDebuggerUrl === 'string'
      && (String(t.url || '').includes('tauri.localhost') || /Hew/i.test(String(t.title || '')))) || null;
  } catch {
    return null;
  }
}

async function isPortOpen(port, timeoutMs = 350) {
  try {
    await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(timeoutMs) });
    return true;
  } catch (err) {
    // A timeout means something is listening but did not answer as HTTP/CDP.
    return err?.name === 'TimeoutError' || err?.name === 'AbortError';
  }
}

function platformAssetKey() {
  if (process.platform === 'win32') return process.arch === 'arm64' ? 'windows-aarch64' : 'windows-x86_64';
  if (process.platform === 'darwin') return process.arch === 'arm64' ? 'darwin-aarch64' : 'darwin-x86_64';
  if (process.platform === 'linux') return process.arch === 'arm64' ? 'linux-aarch64' : 'linux-x86_64';
  return `${process.platform}-${process.arch}`;
}

export function createHewService(options = {}) {
  // DSH_SU_STUDIO_HOME is the new name; the old env var and folder are still
  // read so existing users keep their saved overlay preference and update cache.
  const home = options.home || process.env.DSH_SU_STUDIO_HOME || process.env.DSH_SKP_VIEWER_HOME || path.join(
    process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'),
    'dsh-skp-viewer',
  );
  const statePath = path.join(home, 'hew-state.json');
  const updatesDir = path.join(home, 'updates');
  const logger = options.logger || console;
  const manifestUrl = options.manifestUrl || UPDATE_MANIFEST;
  const vendorDir = options.vendorDir || BUNDLED_HEW_DIR;
  const vendorExe = path.join(vendorDir, 'hew.exe');
  const vendorCli = path.join(vendorDir, 'hew-cli.exe');
  const extractorPath = options.extractorPath || BUNDLED_7ZIP_EXE;
  const updaterPublicKey = options.publicKey || HEW_UPDATER_PUBKEY;

  const state = {
    overlayEnabled: true,
    preferredPort: 9333,
    ...readJson(statePath, {}),
  };
  let statusCache = null;
  let updateInfo = null;
  let progress = null;
  let installedVersionCache = null;
  let overlayMetaCache = null;

  function readJson(file, fallback) {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
  }
  function saveState() {
    try {
      fs.mkdirSync(home, { recursive: true });
      const tmp = statePath + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
      fs.renameSync(tmp, statePath);
    } catch (err) { logger.warn?.('[su-studio] could not save Hew state:', err?.message || err); }
  }
  function overlayMeta() {
    if (!overlayMetaCache) overlayMetaCache = readJson(overlayMetaPath, null);
    return overlayMetaCache;
  }
  function readOverlayScript() {
    try { return fs.readFileSync(overlayPath, 'utf8'); } catch (err) {
      throw Object.assign(new Error('找不到中文叠加层脚本 lib/hew-overlay.js，请重新构建插件。'), { code: 'overlay-missing' });
    }
  }

  function resolveHewExe() {
    try { return fs.statSync(vendorExe).isFile() ? vendorExe : null; } catch { return null; }
  }
  function resolveHewCli() {
    try { return fs.statSync(vendorCli).isFile() ? vendorCli : null; } catch { return null; }
  }
  async function probeHewVersion(exe) {
    let version = null;
    const cli = path.join(path.dirname(exe), 'hew-cli.exe');
    if (cli) {
      try {
        const r = await run(cli, ['--version'], { timeout: 5000 });
        const m = /(\d+\.\d+\.\d+)/.exec(r.stdout + ' ' + r.stderr);
        if (r.ok && m) version = m[1];
      } catch { /* fall through to version resource */ }
    }
    if (!version && process.platform === 'win32' && exe) {
      const ps = `[Console]::OutputEncoding=[Text.Encoding]::UTF8; (Get-Item -LiteralPath ${psQuote(exe)}).VersionInfo.ProductVersion`;
      const r = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { timeout: 5000 });
      const m = /(\d+\.\d+\.\d+)/.exec(r.stdout);
      if (r.ok && m) version = m[1];
    }
    return version;
  }
  async function installedVersion(exe) {
    let stamp = '';
    try { const st = fs.statSync(exe); stamp = `${st.mtimeMs}:${st.size}`; } catch { /* missing */ }
    if (installedVersionCache && installedVersionCache.exe === exe && installedVersionCache.stamp === stamp && Date.now() - installedVersionCache.at < 15000) {
      return installedVersionCache.version;
    }
    const version = await probeHewVersion(exe);
    installedVersionCache = { exe, stamp, version, at: Date.now() };
    return version;
  }

  async function listHewProcesses() {
    if (process.platform !== 'win32') {
      const r = await run('pgrep', ['-a', '-i', '^hew$'], { timeout: 3000 });
      return r.ok ? r.stdout.trim().split(/\r?\n/).filter(Boolean).map((line) => {
        const m = /^(\d+)\s*(.*)$/.exec(line);
        return { pid: Number(m?.[1] || 0), exe: null, commandLine: m?.[2] || line };
      }).filter((p) => p.pid) : [];
    }
    const ps = [
      '[Console]::OutputEncoding=[Text.Encoding]::UTF8;',
      "$p=Get-CimInstance Win32_Process -Filter \"Name='hew.exe'\" | Select-Object ProcessId,ExecutablePath,CommandLine,CreationDate;",
      "if($null -eq $p){'[]'}else{ConvertTo-Json -InputObject @($p) -Compress}",
    ].join(' ');
    const r = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { timeout: 7000 });
    if (!r.ok) return [];
    try {
      const arr = JSON.parse(r.stdout.trim() || '[]');
      return (Array.isArray(arr) ? arr : [arr]).map((p) => ({
        pid: Number(p.ProcessId), exe: p.ExecutablePath || null, commandLine: p.CommandLine || '', createdAt: p.CreationDate || null,
      }));
    } catch { return []; }
  }

  function partitionHewProcesses(procs) {
    const exe = resolveHewExe();
    const bundled = []; const other = [];
    for (const p of procs) {
      if (exe && p.exe && sameFile(p.exe, exe)) bundled.push(p);
      else other.push(p);
    }
    return { bundled, other };
  }

  async function findHewCdp(bundledProcesses) {
    if (!Array.isArray(bundledProcesses) || bundledProcesses.length === 0) return null;
    const ports = [];
    if (Number.isInteger(state.activePort)) ports.push(state.activePort);
    if (Number.isInteger(state.preferredPort)) ports.push(state.preferredPort);
    for (let p = PORT_RANGE[0]; p <= PORT_RANGE[1]; p += 1) ports.push(p);
    const seen = new Set();
    for (const port of ports) {
      if (seen.has(port)) continue; seen.add(port);
      const target = await getHewTarget(port, 350);
      if (target) return { port, target };
    }
    return null;
  }
  async function chooseFreePort() {
    const start = Number.isInteger(state.preferredPort) ? state.preferredPort : PORT_RANGE[0];
    const ports = [start];
    for (let p = PORT_RANGE[0]; p <= PORT_RANGE[1]; p += 1) if (p !== start) ports.push(p);
    for (const port of ports) if (!(await isPortOpen(port))) return port;
    return null;
  }

  async function cdpEvaluate(port, expression, timeoutMs = 8000) {
    const target = await getHewTarget(port, 800);
    if (!target) throw Object.assign(new Error('找不到 Hew 的调试页面。'), { code: 'cdp-unreachable' });
    const cdp = new CdpConnection(target.webSocketDebuggerUrl);
    await cdp.connect();
    try {
      const result = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, timeoutMs);
      if (result.exceptionDetails) {
        const desc = result.exceptionDetails.exception?.description || result.exceptionDetails.text || '页面脚本异常';
        throw new Error(desc);
      }
      return result.result?.value;
    } finally { cdp.close(); }
  }

  async function overlayStats(port) {
    try {
      return await cdpEvaluate(port, 'window.__dshHewOverlay ? window.__dshHewOverlay.stats() : null', 3000);
    } catch { return null; }
  }

  async function waitForAppReady(port, timeoutMs = 20000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      try {
        const ready = await cdpEvaluate(port,
          'document.readyState === "complete" && !!document.body && document.body.innerText.trim().length > 20', 1500);
        if (ready) return true;
      } catch { /* target may still be navigating */ }
      await sleep(250);
    }
    return false;
  }

  /**
   * WebView2 creates its CDP target before the Tauri app finishes loading.
   * Injecting at that instant can be wiped by the initial navigation, so wait
   * for the app shell, inject, then verify (retrying if a late reload ate it).
   */
  async function ensureOverlay(port, enabled = true) {
    await waitForAppReady(port, 20000);
    let stats = null;
    let lastError = null;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      try {
        stats = await overlayStats(port);
        if (!stats) stats = await injectOverlay(port, enabled);
        else if (stats.enabled !== enabled) stats = await setOverlayEnabled(port, enabled);
      } catch (err) { lastError = err; }
      await sleep(450);
      const verified = await overlayStats(port);
      if (verified) {
        if (verified.enabled !== enabled) return await setOverlayEnabled(port, enabled);
        return verified;
      }
      stats = null;
    }
    if (lastError) throw lastError;
    return stats;
  }

  async function injectOverlay(port, enabled = true) {
    const script = readOverlayScript();
    const target = await getHewTarget(port, 1000);
    if (!target) throw Object.assign(new Error('找不到 Hew 的调试页面。'), { code: 'cdp-unreachable' });
    const cdp = new CdpConnection(target.webSocketDebuggerUrl);
    await cdp.connect();
    try {
      await cdp.send('Page.enable');
      await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: script });
      const result = await cdp.send('Runtime.evaluate', { expression: script, awaitPromise: true, returnByValue: true }, 10000);
      if (result.exceptionDetails) {
        throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text || '注入中文叠加层失败');
      }
      if (enabled === false) {
        await cdp.send('Runtime.evaluate', {
          expression: 'window.__dshHewOverlay && window.__dshHewOverlay.setEnabled(false)',
          returnByValue: true,
        });
      }
      return result.result?.value || null;
    } finally { cdp.close(); }
  }

  async function setOverlayEnabled(port, enabled) {
    if (!port) return null;
    const stats = await overlayStats(port);
    if (!stats) {
      if (!enabled) return null;
      return await injectOverlay(port, true);
    }
    return await cdpEvaluate(port, `window.__dshHewOverlay.setEnabled(${enabled ? 'true' : 'false'}); window.__dshHewOverlay.stats()`, 4000);
  }

  async function launchOrAttach() {
    invalidate();
    const exe = resolveHewExe();
    if (!exe) return { ok: false, code: 'hew-not-installed', message: '插件包内的 Hew 运行文件缺失（vendor/hew/win-x64/hew.exe）。请重新安装或解压完整的插件包。' };
    if (process.platform !== 'win32' || process.arch !== 'x64') {
      return { ok: false, code: 'platform-unsupported', message: '当前插件包内置的是 Windows x64 版 Hew，本机系统暂不支持启动。' };
    }
    const all = await listHewProcesses();
    const { bundled: procs, other } = partitionHewProcesses(all);
    const existing = await findHewCdp(procs);
    if (existing) {
      state.activePort = existing.port;
      saveState();
      let stats = await overlayStats(existing.port);
      if (!stats && state.overlayEnabled) stats = await ensureOverlay(existing.port, true);
      else if (stats && stats.enabled !== state.overlayEnabled) stats = await setOverlayEnabled(existing.port, state.overlayEnabled);
      return { ok: true, attached: true, port: existing.port, overlay: stats, message: stats ? '已连接到插件内置的 Hew 并应用中文叠加层。' : '已连接到插件内置的 Hew，但叠加层尚未注入。' };
    }
    if (procs.length > 0) {
      return {
        ok: false, code: 'running-without-debug',
        message: '插件内置的 Hew 正在运行，但不是以叠加层模式启动的，无法注入。请先在 Hew 中保存并退出，然后点“启动 Hew（中文）”。',
        processes: procs.map((p) => p.pid),
      };
    }
    if (other.length > 0) {
      return {
        ok: false, code: 'other-hew-running',
        message: '检测到另一个 Hew（例如系统安装的 Hew）正在运行。本插件只启动自带的 Hew，不会关闭或接管其他 Hew；请先保存并退出那个 Hew，再点“启动 Hew（中文）”。',
        processes: other.map((p) => p.pid),
      };
    }
    const port = await chooseFreePort();
    if (!port) return { ok: false, code: 'no-port', message: '本机 9333–9343 端口都被占用，无法为 Hew 打开本地叠加层通道。' };
    const env = {
      ...process.env,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port} --remote-allow-origins=*`,
    };
    const child = spawn(exe, [], { cwd: path.dirname(exe), env, detached: true, stdio: 'ignore', windowsHide: false });
    child.unref();
    let target = null;
    const deadline = Date.now() + 25000;
    while (Date.now() < deadline) {
      await sleep(300);
      target = await getHewTarget(port, 500);
      if (target) break;
    }
    if (!target) return { ok: false, code: 'launch-timeout', message: '已启动 Hew，但在 25 秒内没有等到可注入的页面。可稍后点击“重新检测”。', port };
    state.activePort = port;
    state.preferredPort = port;
    saveState();
    let stats = null;
    try { stats = await ensureOverlay(port, state.overlayEnabled); } catch (err) {
      return { ok: false, code: 'inject-failed', message: 'Hew 已启动，但中文叠加层注入失败：' + (err?.message || err), port };
    }
    if (!stats) return { ok: false, code: 'inject-failed', message: 'Hew 已启动，但中文叠加层没有生效。可稍后点击“重新检测 / 注入中文”。', port };
    return { ok: true, launched: true, port, overlay: stats, message: state.overlayEnabled ? 'Hew 已启动，中文叠加层已生效。' : 'Hew 已启动（中文叠加层当前关闭）。' };
  }

  async function closeHew() {
    invalidate();
    const all = await listHewProcesses();
    const { bundled: procs, other } = partitionHewProcesses(all);
    if (procs.length === 0) {
      return { ok: true, closed: true, message: other.length > 0 ? '插件内置的 Hew 没有在运行；检测到的其他 Hew 未被操作。' : '插件内置的 Hew 没有在运行。' };
    }
    const results = [];
    for (const p of procs) {
      // No /F: ask the window to close so Hew can prompt about unsaved work.
      const r = await run('taskkill.exe', ['/PID', String(p.pid)], { timeout: 5000 });
      results.push({ pid: p.pid, ok: r.ok, out: (r.stdout + r.stderr).trim() });
    }
    return { ok: true, requested: true, results, message: '已请求插件内置的 Hew 正常关闭。如果有未保存的修改，请在 Hew 窗口中处理提示。' };
  }

  async function checkUpdate() {
    invalidate();
    const exe = resolveHewExe();
    const current = exe ? await installedVersion(exe) : null;
    if (process.platform !== 'win32' || process.arch !== 'x64') {
      updateInfo = {
        checkedAt: new Date().toISOString(), current, latest: null, bundled: true,
        error: '此插件包目前内置的是 Windows x64 版 Hew，无法在当前系统检查或安装内置 Hew 更新。',
      };
      return { ok: false, update: updateInfo };
    }
    try {
      const res = await fetch(manifestUrl, { headers: { 'user-agent': 'dsh-su-studio' }, signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const manifest = await res.json();
      const key = platformAssetKey();
      const asset = manifest?.platforms?.[key] || null;
      updateInfo = {
        checkedAt: new Date().toISOString(),
        current,
        latest: manifest?.version || null,
        publishedAt: manifest?.pub_date || null,
        notes: typeof manifest?.notes === 'string' ? manifest.notes.slice(0, 1200) : '',
        platform: key,
        bundled: true,
        asset: asset ? { url: asset.url, signature: asset.signature || null } : null,
        updateAvailable: !!(current && manifest?.version && semverGt(manifest.version, current)),
        manifestUrl,
        error: null,
      };
      if (asset?.url) {
        const filename = path.basename(new URL(asset.url).pathname) || `Hew_${manifest.version}_${key}-setup.exe`;
        const downloadedPath = path.join(updatesDir, filename);
        updateInfo.downloaded = fs.existsSync(downloadedPath) ? { path: downloadedPath, filename, size: fs.statSync(downloadedPath).size } : null;
      }
    } catch (err) {
      updateInfo = { ...(updateInfo || {}), checkedAt: new Date().toISOString(), current, error: err?.message || String(err) };
    }
    return { ok: !updateInfo.error, update: updateInfo };
  }

  async function downloadUpdate() {
    if (!updateInfo || updateInfo.error || !updateInfo.asset?.url) {
      const checked = await checkUpdate();
      if (!checked.ok) return { ok: false, code: 'manifest-failed', message: '检查更新失败：' + (checked.update?.error || '未知错误') };
    }
    if (!updateInfo.updateAvailable) return { ok: false, code: 'up-to-date', message: '当前已经是最新版本。' };
    const url = updateInfo.asset.url;
    let parsedUrl;
    try { parsedUrl = new URL(url); } catch { return { ok: false, code: 'bad-update-url', message: '更新清单提供的下载地址无效。' }; }
    if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== 'github.com' || !parsedUrl.pathname.startsWith('/hew3d/hew/')) {
      return { ok: false, code: 'bad-update-url', message: '更新清单提供的下载地址不是 Hew 官方 GitHub 发布地址，已拒绝下载。' };
    }
    const expectedSignature = updateInfo.asset.signature;
    if (!expectedSignature) return { ok: false, code: 'signature-missing', message: '更新清单没有提供发布签名，已拒绝下载。' };
    let filename = `Hew_${updateInfo.latest}_setup.exe`;
    try { filename = path.basename(new URL(url).pathname) || filename; } catch { /* keep */ }
    fs.mkdirSync(updatesDir, { recursive: true });
    const dest = path.join(updatesDir, filename);
    const tmp = dest + '.part';
    progress = { phase: 'downloading', received: 0, total: 0, filename, startedAt: Date.now() };
    invalidate();
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'dsh-su-studio' }, redirect: 'follow', signal: AbortSignal.timeout(10 * 60 * 1000) });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const total = Number(res.headers.get('content-length')) || 0;
      progress.total = total;
      const fh = await fs.promises.open(tmp, 'w');
      let received = 0;
      try {
        for await (const chunk of res.body) {
          await fh.write(chunk);
          received += chunk.byteLength;
          progress.received = received;
        }
      } finally { await fh.close(); }
      if (received < 1024 * 1024) throw new Error('下载的更新包异常小');
      progress = { phase: 'verifying', received, total: total || received, filename };
      invalidate();
      const verdict = verifyMinisignFile(tmp, expectedSignature, updaterPublicKey);
      if (!verdict.ok) {
        try { fs.rmSync(tmp, { force: true }); } catch { /* ignore */ }
        progress = { phase: 'error', error: verdict.error, filename };
        invalidate();
        return { ok: false, code: 'signature-invalid', message: '更新包签名校验失败，已删除下载文件：' + verdict.error };
      }
      fs.renameSync(tmp, dest);
      updateInfo.downloaded = { path: dest, filename, size: received, verified: true, keyId: verdict.keyId };
      progress = { phase: 'ready', received, total: total || received, filename, path: dest };
      invalidate();
      return { ok: true, downloaded: updateInfo.downloaded, message: '官方更新包已下载并通过 Hew 发布签名校验。点击“更新内置 Hew”即可替换插件自带的运行文件。' };
    } catch (err) {
      try { fs.rmSync(tmp, { force: true }); } catch { /* ignore */ }
      progress = { phase: 'error', error: err?.message || String(err), filename };
      invalidate();
      return { ok: false, code: 'download-failed', message: '下载更新失败：' + (err?.message || err) };
    }
  }

  async function installUpdate() {
    invalidate();
    const downloaded = updateInfo?.downloaded;
    if (!downloaded?.path) return { ok: false, code: 'not-downloaded', message: '还没有下载更新包，请先点击“下载更新”。' };
    if (!downloaded.path.startsWith(updatesDir + path.sep) || !fs.existsSync(downloaded.path)) {
      return { ok: false, code: 'missing-installer', message: '下载的安装包不存在，请重新下载。' };
    }
    if (process.platform !== 'win32' || process.arch !== 'x64') {
      return { ok: false, code: 'platform-unsupported', message: '当前插件包只支持在 Windows x64 上安装内置 Hew 更新。' };
    }
    const all = await listHewProcesses();
    const { bundled: procs } = partitionHewProcesses(all);
    if (procs.length > 0) return { ok: false, code: 'hew-running', message: '请先保存并关闭插件内置的 Hew，再安装更新。' };
    const expectedVersion = baseVersion(updateInfo?.latest);
    const expectedSignature = updateInfo?.asset?.signature;
    if (!expectedVersion || !expectedSignature) return { ok: false, code: 'missing-update-info', message: '更新信息不完整，请重新点击“检查更新”。' };

    progress = { phase: 'verifying', filename: downloaded.filename, received: downloaded.size || 0, total: downloaded.size || 0 };
    invalidate();
    const verdict = verifyMinisignFile(downloaded.path, expectedSignature, updaterPublicKey);
    if (!verdict.ok) {
      progress = { phase: 'error', error: verdict.error, filename: downloaded.filename };
      invalidate();
      return { ok: false, code: 'signature-invalid', message: '更新包签名校验失败，未改动内置 Hew：' + verdict.error };
    }

    const workDir = path.join(updatesDir, `extract-${Date.now()}`);
    fs.mkdirSync(workDir, { recursive: true });
    progress = { phase: 'extracting', filename: downloaded.filename };
    invalidate();
    try {
      if (!fs.existsSync(extractorPath)) throw new Error('缺少内置解包器 vendor/7zip/7z.exe，请重新安装完整的插件包。');
      const r = await run(extractorPath, ['x', downloaded.path, `-o${workDir}`, 'hew.exe', 'hew-cli.exe', '-y'], { timeout: 180000 });
      if (!r.ok) throw new Error('无法从官方安装包提取运行文件：' + String(r.stderr || r.stdout || r.error || '').trim().slice(0, 300));
      const newExe = path.join(workDir, 'hew.exe');
      const newCli = path.join(workDir, 'hew-cli.exe');
      for (const f of [newExe, newCli]) {
        if (!fs.existsSync(f) || fs.statSync(f).size < 10 * 1024 * 1024) throw new Error(`官方安装包中缺少有效的 ${path.basename(f)}。`);
      }
      const stagedVersion = await probeHewVersion(newExe);
      if (!stagedVersion || baseVersion(stagedVersion) !== expectedVersion) {
        throw new Error(`解包后的 Hew 版本（${stagedVersion || '未知'}）与更新清单（${expectedVersion}）不一致。`);
      }

      fs.mkdirSync(vendorDir, { recursive: true });
      const stamp = Date.now();
      const stagedExe = path.join(vendorDir, `hew.exe.new-${stamp}`);
      const stagedCli = path.join(vendorDir, `hew-cli.exe.new-${stamp}`);
      fs.copyFileSync(newExe, stagedExe);
      fs.copyFileSync(newCli, stagedCli);
      progress = { phase: 'installing', filename: downloaded.filename, version: stagedVersion };
      invalidate();

      const backupExe = path.join(vendorDir, `hew.exe.old-${stamp}`);
      const backupCli = path.join(vendorDir, `hew-cli.exe.old-${stamp}`);
      let movedExe = false; let movedCli = false; let placedExe = false; let placedCli = false;
      try {
        if (fs.existsSync(vendorExe)) { fs.renameSync(vendorExe, backupExe); movedExe = true; }
        if (fs.existsSync(vendorCli)) { fs.renameSync(vendorCli, backupCli); movedCli = true; }
        fs.renameSync(stagedExe, vendorExe); placedExe = true;
        fs.renameSync(stagedCli, vendorCli); placedCli = true;
      } catch (err) {
        try { if (placedCli) fs.rmSync(vendorCli, { force: true }); } catch { /* ignore */ }
        try { if (placedExe) fs.rmSync(vendorExe, { force: true }); } catch { /* ignore */ }
        try { if (movedCli) fs.renameSync(backupCli, vendorCli); } catch { /* ignore */ }
        try { if (movedExe) fs.renameSync(backupExe, vendorExe); } catch { /* ignore */ }
        try { fs.rmSync(stagedExe, { force: true }); } catch { /* ignore */ }
        try { fs.rmSync(stagedCli, { force: true }); } catch { /* ignore */ }
        throw new Error('替换插件内置 Hew 失败（插件目录可能没有写入权限）：' + (err?.message || err));
      }
      try { fs.rmSync(backupExe, { force: true }); } catch { /* ignore */ }
      try { fs.rmSync(backupCli, { force: true }); } catch { /* ignore */ }
      try { fs.rmSync(workDir, { recursive: true, force: true }); } catch { /* ignore */ }
      try { fs.rmSync(downloaded.path, { force: true }); } catch { /* ignore */ }
      installedVersionCache = null;
      const newVersion = await installedVersion(vendorExe);
      updateInfo = {
        ...updateInfo,
        current: newVersion,
        updateAvailable: semverGt(updateInfo.latest, newVersion),
        downloaded: null,
        appliedAt: new Date().toISOString(),
      };
      progress = { phase: 'done', filename: downloaded.filename, version: newVersion };
      invalidate();
      const overlayVersion = baseVersion(overlayMeta()?.version);
      const matches = !!(overlayVersion && newVersion && overlayVersion === baseVersion(newVersion));
      const message = matches
        ? `插件内置的 Hew 已更新到 ${newVersion}。下次启动将使用新版本；中文叠加层词库与之匹配。`
        : `插件内置的 Hew 已更新到 ${newVersion}。中文叠加层词库目前针对 ${overlayVersion || '旧版'}，新版本新增的文案可能暂时保持英文，等待插件更新词库。`;
      return { ok: true, installed: true, version: newVersion, overlayMatches: matches, message };
    } catch (err) {
      try { fs.rmSync(workDir, { recursive: true, force: true }); } catch { /* ignore */ }
      progress = { phase: 'error', error: err?.message || String(err), filename: downloaded.filename };
      invalidate();
      return { ok: false, code: 'update-install-failed', message: '安装更新失败：' + (err?.message || err) };
    }
  }

  function invalidate() { statusCache = null; }

  async function status(force = false) {
    if (!force && statusCache && Date.now() - statusCache.at < 1200) return statusCache.value;
    const exe = resolveHewExe();
    const all = await listHewProcesses();
    const { bundled: procs, other } = partitionHewProcesses(all);
    const cdp = await findHewCdp(procs);
    let overlay = null;
    if (cdp) overlay = await overlayStats(cdp.port);
    const version = exe ? await installedVersion(exe) : null;
    const meta = overlayMeta();
    const overlayVersion = baseVersion(meta?.version);
    const matchesHew = !!(overlayVersion && version && overlayVersion === baseVersion(version));
    const value = {
      ok: true,
      platform: process.platform,
      platformSupported: process.platform === 'win32' && process.arch === 'x64',
      hew: {
        installed: !!exe,
        bundled: true,
        exe,
        cli: resolveHewCli(),
        version,
        running: procs.length > 0,
        processes: procs.map((p) => ({ pid: p.pid, exe: p.exe })),
        otherRunning: other.length > 0,
        otherProcesses: other.map((p) => ({ pid: p.pid, exe: p.exe })),
      },
      cdp: cdp ? { available: true, port: cdp.port, pageTitle: cdp.target.title || '', url: cdp.target.url || '' } : { available: false, port: state.activePort || state.preferredPort || null },
      overlay: {
        desired: state.overlayEnabled !== false,
        active: !!(overlay && overlay.enabled),
        stats: overlay,
        meta,
        matchesHew,
      },
      update: updateInfo,
      progress,
      checkedAt: new Date().toISOString(),
    };
    statusCache = { at: Date.now(), value };
    return value;
  }

  async function handleAction(action, payload = {}) {
    invalidate();
    switch (action) {
      case 'status': return await status(true);
      case 'launch': return await launchOrAttach();
      case 'set-overlay': {
        state.overlayEnabled = payload.enabled !== false;
        saveState();
        const procs = await listHewProcesses();
        const cdp = await findHewCdp(procs);
        if (!cdp) {
          return { ok: true, stored: true, enabled: state.overlayEnabled, message: state.overlayEnabled ? '已开启中文叠加层偏好；启动 Hew 时生效。' : '已关闭中文叠加层偏好。' };
        }
        try {
          const stats = await setOverlayEnabled(cdp.port, state.overlayEnabled);
          return { ok: true, enabled: state.overlayEnabled, overlay: stats, message: state.overlayEnabled ? '中文叠加层已开启。' : '中文叠加层已关闭，Hew 已恢复英文界面。' };
        } catch (err) {
          return { ok: false, code: 'overlay-failed', message: '切换叠加层失败：' + (err?.message || err) };
        }
      }
      case 'close': return await closeHew();
      case 'check-update': return await checkUpdate();
      case 'download-update': return await downloadUpdate();
      case 'install-update':
      case 'run-installer': return await installUpdate();
      default: return { ok: false, code: 'unknown-action', message: '未知操作：' + action };
    }
  }

  return { status, handleAction, launchOrAttach, closeHew, checkUpdate, downloadUpdate, installUpdate, stateDir: home, overlayPath, vendorDir };
}

function psQuote(s) { return "'" + String(s).replace(/'/g, "''") + "'"; }
