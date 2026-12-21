// Local-only browser harness for the SKP viewer client. Not part of the plugin bundle.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const port = Number(process.env.SKP_HARNESS_PORT || 48231);
const fixtures = path.join(here, 'fixtures');
const samples = {
  'Tidewatch_Cottage.hew-export.skp': path.join(fixtures, 'benchmark', 'hew', 'Tidewatch_Cottage.skp'),
  'Tidewatch_Cottage.su-native.skp': path.join(fixtures, 'benchmark', 'sketchup', 'Tidewatch_Cottage.skp'),
  'uv-probe.skp': path.join(fixtures, 'phase1', 'uv-probe-skp2020.skp'),
  'uv-probe-2020.skp': path.join(fixtures, 'phase1', 'uv-probe-default.skp'),
  'Tidewatch_Cottage.hew': path.join(fixtures, 'benchmark', 'hew', 'Tidewatch_Cottage.hew'),
};
// Optional large real-world sample for exercising the bounded-window reader. Kept outside the
// repository; serve-harness is local-only and never part of the published bundle.
if (process.env.SKP_BENCHMARK_FILE) samples['benchmark-large.skp'] = process.env.SKP_BENCHMARK_FILE;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.skp': 'application/octet-stream', '.hew': 'application/octet-stream', '.png': 'image/png' };
const viewerDir = path.join(root, 'vendor', 'hew', 'viewer');
const viewerAssets = new Map([['hew-viewer.js', types['.js']], ['hew-viewer.wasm', 'application/wasm']]);

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/favicon.ico') { res.writeHead(204); res.end(); return; }
    if (url.pathname === '/' || url.pathname === '/index.html') {
      res.writeHead(200, { 'content-type': types['.html'] });
      res.end(await readFile(path.join(here, 'harness.html')));
      return;
    }
    if (url.pathname === '/harness.js') {
      res.writeHead(200, { 'content-type': types['.js'], 'cache-control': 'no-store' });
      res.end(await readFile(path.join(here, '.build', 'harness.js')));
      return;
    }
    if (url.pathname === '/client.js') {
      res.writeHead(200, { 'content-type': types['.js'], 'cache-control': 'no-store' });
      res.end(await readFile(path.join(root, 'lib', 'client.js')));
      return;
    }
    if (url.pathname.startsWith('/dsh-su-studio/hew/viewer/')) {
      const name = url.pathname.slice('/dsh-su-studio/hew/viewer/'.length);
      const type = viewerAssets.get(name);
      if (!type) { res.writeHead(404); res.end('viewer asset not found'); return; }
      const body = await readFile(path.join(viewerDir, name));
      res.writeHead(200, { 'content-type': type, 'content-length': body.length, 'cache-control': 'no-store' });
      res.end(req.method === 'HEAD' ? undefined : body);
      return;
    }
    if (url.pathname.startsWith('/samples/')) {
      const name = decodeURIComponent(url.pathname.slice('/samples/'.length));
      const file = samples[name];
      if (!file || !existsSync(file)) { res.writeHead(404); res.end('sample not found'); return; }
      res.writeHead(200, { 'content-type': types[path.extname(file).toLowerCase()] || types['.skp'], 'content-length': (await import('node:fs')).statSync(file).size });
      res.end(await readFile(file));
      return;
    }
    res.writeHead(404);
    res.end('not found');
  } catch (err) {
    res.writeHead(500);
    res.end(String(err && err.stack ? err.stack : err));
  }
});
server.listen(port, '127.0.0.1', () => console.log(`skp harness http://127.0.0.1:${port}/`));
