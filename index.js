/**
 * dsh-su-studio host half.
 *
 * The SKP parser/renderer runs entirely in the Web client bundle. The host
 * half adds the Hew integration: a tiny same-origin JSON API that starts the
 * official Hew bundled under vendor/hew/win-x64 with WebView2 remote debugging,
 * injects the floating zh-CN overlay, and checks for, verifies, and installs
 * official Hew updates into that bundled copy.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHewService } from './lib/hew-host.js';

export const name = 'dsh-su-studio';
export const inject = ['webServer'];

const PREFIX = '/dsh-su-studio/hew';
const VIEWER_DIR = fileURLToPath(new URL('./vendor/hew/viewer/', import.meta.url));
const VIEWER_ASSETS = new Map([
  ['hew-viewer.js', 'text/javascript; charset=utf-8'],
  ['hew-viewer.wasm', 'application/wasm'],
]);

function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
}

async function readJsonBody(req, limit = 64 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw Object.assign(new Error('请求体过大'), { code: 'body-too-large' });
    chunks.push(chunk);
  }
  if (size === 0) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch {
    throw Object.assign(new Error('请求体不是合法 JSON'), { code: 'bad-json' });
  }
}

/** Serve the unmodified official web viewer beside its wasm file. */
async function serveViewerAsset(req, res) {
  const pathname = String(req.url || '').split(/[?#]/, 1)[0];
  const name = pathname.slice(`${PREFIX}/viewer/`.length);
  const type = VIEWER_ASSETS.get(name);
  if (!type) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { allow: 'GET, HEAD', 'content-type': 'text/plain; charset=utf-8' });
    res.end('Method not allowed');
    return;
  }
  try {
    const body = await readFile(path.join(VIEWER_DIR, name));
    res.writeHead(200, {
      'content-type': type,
      'content-length': body.length,
      'cache-control': 'public, max-age=3600',
      'x-content-type-options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch (err) {
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
    res.end(`Hew viewer asset unavailable: ${err?.message || String(err)}`);
  }
}

export function apply(ctx) {
  const webServer = ctx.webServer ?? ctx.get?.('webServer') ?? ctx.get?.('webserver');
  if (!webServer || typeof webServer.register !== 'function') return;
  const service = createHewService({ logger: ctx.logger?.('dsh-su-studio') ?? console });

  const allowed = (req, res) => {
    if (req.headers['x-dsh-su-studio'] !== '1') {
      sendJson(res, 403, { ok: false, code: 'forbidden', message: '缺少 dsh-su-studio 请求头。' });
      return false;
    }
    return true;
  };

  const statusHandler = async (req, res) => {
    if (!allowed(req, res)) return;
    if (req.method !== 'GET') { sendJson(res, 405, { ok: false, code: 'method-not-allowed', message: '只支持 GET。' }); return; }
    try { sendJson(res, 200, await service.status(false)); }
    catch (err) { sendJson(res, 500, { ok: false, code: 'status-failed', message: err?.message || String(err) }); }
  };

  const actionHandler = async (req, res) => {
    if (!allowed(req, res)) return;
    if (req.method !== 'POST') { sendJson(res, 405, { ok: false, code: 'method-not-allowed', message: '只支持 POST。' }); return; }
    const type = String(req.headers['content-type'] || '');
    if (!type.toLowerCase().startsWith('application/json')) {
      sendJson(res, 415, { ok: false, code: 'unsupported-media-type', message: '请使用 application/json。' });
      return;
    }
    try {
      const body = await readJsonBody(req);
      const action = typeof body?.action === 'string' ? body.action : '';
      if (!action) { sendJson(res, 400, { ok: false, code: 'missing-action', message: '缺少 action。' }); return; }
      const result = await service.handleAction(action, body);
      sendJson(res, 200, result);
    } catch (err) {
      sendJson(res, 500, { ok: false, code: err?.code || 'action-failed', message: err?.message || String(err) });
    }
  };

  const disposeStatus = webServer.register({ kind: 'exact', path: `${PREFIX}/status`, auth: 'anonymous', handler: statusHandler });
  const disposeAction = webServer.register({ kind: 'exact', path: `${PREFIX}/action`, auth: 'anonymous', handler: actionHandler });
  const disposeViewer = webServer.register({ kind: 'prefix', path: `${PREFIX}/viewer/`, auth: 'anonymous', handler: serveViewerAsset });
  ctx.effect(() => () => { disposeViewer(); disposeAction(); disposeStatus(); }, 'dsh-su-studio: Hew host routes');
}
