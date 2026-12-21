// Verifies the shipped lib/client.js (not the TS source) loads in the DSH client
// module-loader format, registers the .skp and .hew previews + slots, and claims
// both in better-sidebar through its public registerFileViewer API.
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import React from 'react';

function loadClient() {
  const code = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8');
  let loaded = null;
  const sandbox = {
    window: { __ModuleLoader__: { load(def) { loaded = def; } } },
    console, setTimeout, clearTimeout, performance,
    TextEncoder, TextDecoder, URL, URLSearchParams, atob, btoa, structuredClone, queueMicrotask,
    AbortController, AbortSignal, EventTarget, Event, CustomEvent,
    Uint8Array, Uint16Array, Uint32Array, Int8Array, Int16Array, Int32Array, Float32Array, Float64Array, ArrayBuffer, DataView,
  };
  vm.runInNewContext(code, sandbox, { filename: 'lib/client.js' });
  assert.ok(loaded, 'ModuleLoader.load was called');
  assert.equal(loaded.id, 'dsh-su-studio');
  assert.equal(typeof loaded.factory, 'function');
  const exports = loaded.factory((id) => {
    if (id === 'react') return React;
    throw new Error('unexpected runtime require: ' + id);
  });
  return exports;
}

function makeContext(readBytes) {
  const calls = { locale: [], preview: [], slotInject: [], slotRegister: [], inject: [], readBytes: [], viewers: [], hewTabs: [], openTabs: [] };
  const ctx = {
    effect(fn) { const disposer = fn(); return typeof disposer === 'function' ? disposer : () => {}; },
    locale: {
      register(ns, dicts) { calls.locale.push({ ns, dicts }); return () => {}; },
      bind(ns) { return (key) => key; },
    },
    documentPreviews: { register(def) { calls.preview.push(def); return () => {}; } },
    slots: {
      inject(name, cb) { calls.slotInject.push(name); return cb(); },
      register(opts, component) { calls.slotRegister.push({ opts, component }); return () => {}; },
    },
    sidebarRightTabs: {
      register(def) { calls.hewTabs.push(def); return () => {}; },
    },
    sidebarRight: {
      openTab(kind, options) { calls.openTabs.push({ kind, options }); return {}; },
    },
    remote: {
      workspaceFiles: {
        readBytes(...args) { calls.readBytes.push(args); return readBytes(...args); },
      },
    },
    inject(names, cb) {
      calls.inject.push(names);
      const injected = {
        remote: ctx.remote,
        get(name) {
          if (name !== 'betterSidebar') return undefined;
          return {
            registerFileViewer(descriptor) {
              calls.viewers.push(descriptor);
              return () => {};
            },
          };
        },
      };
      return cb(injected);
    },
  };
  return { ctx, calls };
}

const completeRead = async () => ({
  ok: true,
  value: { data: new Uint8Array([80, 75, 3, 4]), bytes: 4, eof: true, absolutePath: 'C:\\work\\model.skp' },
});

test('built client bundle registers native .skp/.hew previews and optional better-sidebar viewer', async () => {
  const exports = loadClient();
  assert.equal(exports.name, 'dsh-su-studio');
  assert.deepEqual(Array.from(exports.inject), ['slots', 'locale', 'documentPreviews', 'remote', 'remote.workspaceFiles', 'sidebarRightTabs', 'sidebarRight']);
  assert.equal(typeof exports.apply, 'function');
  assert.equal(typeof exports.SkpDocumentBody, 'function');
  assert.equal(typeof exports.HewDocumentBody, 'function');
  assert.equal(typeof exports.SkpFileViewerBody, 'function');

  const { ctx, calls } = makeContext(completeRead);
  exports.apply(ctx);

  assert.equal(calls.locale.length, 1);
  assert.equal(calls.locale[0].ns, 'dshSuStudio');
  assert.ok(calls.locale[0].dicts.zh['viewer.title']);
  assert.ok(calls.locale[0].dicts.zh['hew.title']);
  assert.ok(calls.locale[0].dicts.en['hew.title']);
  assert.equal(calls.preview.length, 2);
  const [preview, hewPreview] = calls.preview;
  assert.equal(preview.id, 'dsh-su-studio');
  assert.deepEqual(Array.from(preview.extensions), ['skp']);
  assert.deepEqual(Array.from(preview.binaryExtensions), ['skp']);
  // DSH's bytes-complete path is capped at 32 MiB; the renderer preview reads
  // bounded windows itself, including files larger than that cap.
  assert.equal(preview.loading, 'renderer');
  assert.equal(preview.wrap, false);
  assert.equal(preview.priority, 'extension');
  assert.equal(typeof preview.title, 'function');
  assert.equal(preview.title(), 'viewer.title');
  assert.equal(hewPreview.id, 'dsh-su-studio:hew:document');
  assert.deepEqual(Array.from(hewPreview.extensions), ['hew']);
  assert.deepEqual(Array.from(hewPreview.binaryExtensions), ['hew']);
  assert.equal(hewPreview.loading, 'renderer');
  assert.equal(hewPreview.wrap, false);
  assert.equal(hewPreview.priority, 'extension');
  assert.equal(typeof hewPreview.title, 'function');
  assert.equal(hewPreview.title(), 'hew.viewer.title');
  assert.deepEqual(calls.slotInject, ['sidebar.right.tab.document', 'sidebar.right.tab.document', 'sidebar.right.pane.tab']);
  assert.equal(calls.slotRegister.length, 3);
  assert.equal(calls.slotRegister[0].opts.name, 'sidebar.right.tab.document');
  assert.equal(calls.slotRegister[0].opts.key, 'dsh-su-studio');
  assert.equal(calls.slotRegister[0].component, exports.SkpDocumentBody);
  assert.equal(calls.slotRegister[1].opts.name, 'sidebar.right.tab.document');
  assert.equal(calls.slotRegister[1].opts.key, 'dsh-su-studio:hew:document');
  assert.equal(calls.slotRegister[1].opts.locale, 'dshSuStudio');
  assert.equal(calls.slotRegister[1].component, exports.HewDocumentBody);
  assert.equal(calls.slotRegister[2].opts.name, 'sidebar.right.pane.tab');
  assert.equal(calls.slotRegister[2].opts.key, 'dsh-su-studio:hew');
  assert.equal(calls.slotRegister[2].opts.locale, 'dshSuStudio');
  assert.equal(typeof calls.slotRegister[2].component, 'function');

  // Hew integration: a right-sidebar tab type backed by a pane body slot.
  assert.equal(calls.hewTabs.length, 1);
  const hewTab = calls.hewTabs[0];
  assert.equal(hewTab.id, 'dsh-su-studio:hew');
  assert.equal(hewTab.kind, 'skp-hew');
  assert.equal(hewTab.title(), 'hew.title');
  assert.equal(hewTab.guide.length, 1);
  assert.equal(hewTab.guide[0].id, 'dsh-su-studio:hew');
  assert.equal(hewTab.guide[0].title(), 'hew.title');
  assert.equal(hewTab.guide[0].description(), 'hew.guide');

  // better-sidebar claims .skp/.hew with a custom loader that reads through the
  // public DSH workspaceFiles Remote, not better-sidebar's private transport.
  assert.equal(JSON.stringify(calls.inject), JSON.stringify([['betterSidebar']]));
  assert.equal(calls.viewers.length, 1);
  const viewer = calls.viewers[0];
  assert.equal(viewer.id, 'dsh-su-studio:file');
  assert.deepEqual(Array.from(viewer.exts), ['skp', 'hew']);
  assert.equal(viewer.priority, 100);
  assert.equal(viewer.fetchStrategy, 'custom');
  assert.equal(viewer.component, exports.SkpFileViewerBody);
  assert.equal(viewer.title(), 'viewer.title');

  const data = await viewer.load('model.skp', { sessionId: 'session-1', cwd: 'C:\\work' }, undefined);
  assert.equal(data.ok, true);
  assert.equal(data.byteLength, 4);
  assert.equal(data.absolutePath, 'C:\\work\\model.skp');
  assert.deepEqual(Array.from(data.bytes), [80, 75, 3, 4]);
  assert.equal(calls.readBytes.length, 1);
  assert.equal(calls.readBytes[0][0], 'session-1');
  assert.equal(calls.readBytes[0][1], 'C:\\work\\model.skp');
  assert.equal(JSON.stringify(calls.readBytes[0][2]), JSON.stringify({ range: { offset: 0, length: 2 * 1024 * 1024 } }));
  assert.equal(data.kind, 'skp');
});

test('better-sidebar loader resolves paths, reads bounded windows, shrinks on the host cap, and surfaces failures', async () => {
  const exports = loadClient();
  const all = new Uint8Array(300000);
  for (let i = 0; i < all.length; i++) all[i] = i % 251;
  const WINDOW_CAP = 128 * 1024;
  let impl = async (_sessionId, _path, options) => {
    assert.ok(options && options.range && typeof options.range.length === 'number', 'never asks for an unbounded read');
    if (options.range.length > WINDOW_CAP) {
      // Same shape as the host's RemoteError, including a message-only error.
      return { ok: false, error: { code: 'workspace-file/too-large', message: `${options.range.length} bytes of "a.skp" exceed the ${WINDOW_CAP} byte cap` } };
    }
    const { offset, length } = options.range;
    const data = all.slice(offset, offset + length);
    return { ok: true, value: { data, bytes: all.length, eof: offset + data.byteLength >= all.length, absolutePath: 'C:\\w\\a.skp', version: 'v1' } };
  };
  const { ctx, calls } = makeContext((...args) => impl(...args));
  exports.apply(ctx);
  const viewer = calls.viewers[0];

  const paged = await viewer.load('sub/../a.skp', { sessionId: 's1', cwd: 'C:\\w' });
  assert.equal(paged.ok, true);
  assert.equal(paged.byteLength, all.length);
  assert.equal(paged.bytes.byteLength, all.length);
  assert.equal(Buffer.compare(Buffer.from(paged.bytes), Buffer.from(all)), 0);
  assert.equal(paged.version, 'v1');
  assert.equal(paged.kind, 'skp');
  assert.ok(calls.readBytes.every((call) => call[1] === 'C:\\w\\a.skp'));
  // 2 MiB -> 1 MiB -> 512 KiB -> 256 KiB are rejected by this mock host; the
  // reader halves to 128 KiB and then pages the whole file in that window.
  const ranges = calls.readBytes.map((call) => call[2].range);
  assert.deepEqual(Array.from(ranges.slice(0, 5), (r) => r.length), [2 * 1024 * 1024, 1024 * 1024, 512 * 1024, 256 * 1024, 128 * 1024]);
  assert.deepEqual(Array.from(ranges.slice(4), (r) => r.offset), [0, 128 * 1024, 256 * 1024]);
  assert.ok(ranges.slice(4).every((r) => r.length <= WINDOW_CAP));

  // A second load starts again at the default 2 MiB window, and absolute
  // paths are not resolved against the cwd.
  impl = async (_sessionId, _path, options) => ({
    ok: true,
    value: { data: Uint8Array.of(7), bytes: 1, eof: true, absolutePath: 'D:\\other\\x.skp' },
  });
  const absolute = await viewer.load('D:\\other\\x.skp', { sessionId: 's1', cwd: 'C:\\w' });
  assert.equal(absolute.ok, true);
  assert.equal(calls.readBytes[calls.readBytes.length - 1][1], 'D:\\other\\x.skp');

  // .hew uses the same bounded reader, tagged for the Hew viewer, without the
  // SKP-only memory ceiling.
  impl = async (_sessionId, path, options) => ({
    ok: true,
    value: { data: Uint8Array.of(1, 2, 3), bytes: 3, eof: true, absolutePath: path, version: 'v2' },
  });
  const hew = await viewer.load('models/cottage.hew', { sessionId: 's1', cwd: 'C:\\w' });
  assert.equal(hew.ok, true);
  assert.equal(hew.kind, 'hew');
  assert.deepEqual(Array.from(hew.bytes), [1, 2, 3]);
  assert.equal(calls.readBytes[calls.readBytes.length - 1][1], 'C:\\w\\models\\cottage.hew');

  impl = async () => ({ ok: true, value: { data: new Uint8Array(4), bytes: 100 * 1024 * 1024 + 1, eof: false, version: 'v1' } });
  const tooBig = await viewer.load('huge.skp', { sessionId: 's1', cwd: 'C:\\w' });
  assert.equal(tooBig.ok, false);
  assert.match(tooBig.error, /安全上限/);
  assert.match(tooBig.error, /100 MB/);

  impl = async () => ({ ok: false, error: { message: '文件太大' } });
  const failed = await viewer.load('a.skp', { sessionId: 's1', cwd: 'C:\\w' });
  assert.equal(JSON.stringify(failed), JSON.stringify({ ok: false, error: '文件太大' }));

  impl = async () => { throw new Error('网络断开'); };
  const thrown = await viewer.load('a.skp', { sessionId: 's1', cwd: 'C:\\w' });
  assert.equal(JSON.stringify(thrown), JSON.stringify({ ok: false, error: '网络断开' }));

  impl = async () => ({ ok: true, value: { data: new Uint8Array(0), bytes: 10, eof: false } });
  const truncated = await viewer.load('a.skp', { sessionId: 's1', cwd: 'C:\\w' });
  assert.equal(truncated.ok, false);
  assert.match(truncated.error, /文件读取不完整.*0 字节/);

  let page = 0;
  impl = async (_sessionId, _path, options) => {
    page += 1;
    if (page === 1) return { ok: true, value: { data: Uint8Array.of(1, 2), bytes: 4, eof: false, version: 'v1', absolutePath: 'C:\\w\\a.skp' } };
    return { ok: true, value: { data: Uint8Array.of(3, 4), bytes: 4, eof: true, version: 'v2', absolutePath: 'C:\\w\\a.skp', offset: options.range.offset } };
  };
  const changed = await viewer.load('a.skp', { sessionId: 's1', cwd: 'C:\\w' });
  assert.equal(changed.ok, false);
  assert.match(changed.error, /读取期间发生了变化/);
});

test('better-sidebar loader fetches remaining model windows concurrently and keeps byte order', async () => {
  const exports = loadClient();
  const PAGE = 2 * 1024 * 1024;
  const all = new Uint8Array(PAGE * 5 + 123);
  for (let i = 0; i < all.length; i += 4099) all[i] = (i / 4099) % 251;
  let active = 0;
  let peak = 0;
  let calls = 0;
  const impl = async (_sessionId, _path, options) => {
    calls += 1;
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, 20));
    active -= 1;
    const { offset, length } = options.range;
    const data = all.slice(offset, offset + length);
    return { ok: true, value: { offset, data, bytes: all.length, eof: offset + data.byteLength >= all.length, absolutePath: 'C:\\w\\big.skp', version: 'v1' } };
  };
  const { ctx, calls: recorded } = makeContext((...args) => impl(...args));
  exports.apply(ctx);
  const result = await recorded.viewers[0].load('big.skp', { sessionId: 's1', cwd: 'C:\\w' });
  assert.equal(result.ok, true);
  assert.equal(calls, 6);
  assert.ok(peak >= 2, `expected concurrent page reads, saw peak ${peak}`);
  assert.equal(Buffer.compare(Buffer.from(result.bytes), Buffer.from(all)), 0);
  const offsets = recorded.readBytes.map((call) => call[2].range.offset).sort((a, b) => a - b);
  assert.deepEqual(offsets, [0, PAGE, PAGE * 2, PAGE * 3, PAGE * 4, PAGE * 5]);
});
