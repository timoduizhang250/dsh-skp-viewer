// Verifies the shipped lib/client.js (not the TS source) loads in the DSH client
// module-loader format, registers the .skp preview + right-sidebar slot, and
// claims .skp in better-sidebar through its public registerFileViewer API.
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
  assert.equal(loaded.id, 'dsh-skp-viewer');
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

test('built client bundle registers native .skp preview and optional better-sidebar viewer', async () => {
  const exports = loadClient();
  assert.equal(exports.name, 'dsh-skp-viewer');
  assert.deepEqual(Array.from(exports.inject), ['slots', 'locale', 'documentPreviews', 'remote', 'remote.workspaceFiles', 'sidebarRightTabs', 'sidebarRight']);
  assert.equal(typeof exports.apply, 'function');
  assert.equal(typeof exports.SkpDocumentBody, 'function');
  assert.equal(typeof exports.SkpFileViewerBody, 'function');

  const { ctx, calls } = makeContext(completeRead);
  exports.apply(ctx);

  assert.equal(calls.locale.length, 1);
  assert.equal(calls.locale[0].ns, 'dshSkpViewer');
  assert.ok(calls.locale[0].dicts.zh['viewer.title']);
  assert.ok(calls.locale[0].dicts.zh['hew.title']);
  assert.ok(calls.locale[0].dicts.en['hew.title']);
  assert.equal(calls.preview.length, 1);
  const preview = calls.preview[0];
  assert.equal(preview.id, 'dsh-skp-viewer');
  assert.deepEqual(Array.from(preview.extensions), ['skp']);
  assert.deepEqual(Array.from(preview.binaryExtensions), ['skp']);
  assert.equal(preview.loading, 'bytes-complete');
  assert.equal(preview.wrap, false);
  assert.equal(preview.priority, 'extension');
  assert.equal(typeof preview.title, 'function');
  assert.deepEqual(calls.slotInject, ['sidebar.right.tab.document', 'sidebar.right.pane.tab']);
  assert.equal(calls.slotRegister.length, 2);
  assert.equal(calls.slotRegister[0].opts.name, 'sidebar.right.tab.document');
  assert.equal(calls.slotRegister[0].opts.key, 'dsh-skp-viewer');
  assert.equal(calls.slotRegister[0].component, exports.SkpDocumentBody);
  assert.equal(calls.slotRegister[1].opts.name, 'sidebar.right.pane.tab');
  assert.equal(calls.slotRegister[1].opts.key, 'dsh-skp-viewer:hew');
  assert.equal(calls.slotRegister[1].opts.locale, 'dshSkpViewer');
  assert.equal(typeof calls.slotRegister[1].component, 'function');

  // Hew integration: a right-sidebar tab type backed by a pane body slot.
  assert.equal(calls.hewTabs.length, 1);
  const hewTab = calls.hewTabs[0];
  assert.equal(hewTab.id, 'dsh-skp-viewer:hew');
  assert.equal(hewTab.kind, 'skp-hew');
  assert.equal(hewTab.title(), 'hew.title');
  assert.equal(hewTab.guide.length, 1);
  assert.equal(hewTab.guide[0].id, 'dsh-skp-viewer:hew');
  assert.equal(hewTab.guide[0].title(), 'hew.title');
  assert.equal(hewTab.guide[0].description(), 'hew.guide');

  // better-sidebar claims .skp with a custom loader that reads through the
  // public DSH workspaceFiles Remote, not better-sidebar's private transport.
  assert.equal(JSON.stringify(calls.inject), JSON.stringify([['betterSidebar']]));
  assert.equal(calls.viewers.length, 1);
  const viewer = calls.viewers[0];
  assert.equal(viewer.id, 'dsh-skp-viewer:file');
  assert.deepEqual(Array.from(viewer.exts), ['skp']);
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
  assert.equal(JSON.stringify(calls.readBytes[0][2]), '{}');
});

test('better-sidebar loader resolves paths, pages truncated reads, and surfaces failures', async () => {
  const exports = loadClient();
  let impl = async (_sessionId, _path, options) => {
    if (options && options.range) {
      return { ok: true, value: { data: new Uint8Array([4, 5]), bytes: 5, eof: true, absolutePath: 'C:\\w\\a.skp' } };
    }
    return { ok: true, value: { data: new Uint8Array([1, 2, 3]), bytes: 5, eof: false, absolutePath: 'C:\\w\\a.skp' } };
  };
  const { ctx, calls } = makeContext((...args) => impl(...args));
  exports.apply(ctx);
  const viewer = calls.viewers[0];

  const paged = await viewer.load('sub/../a.skp', { sessionId: 's1', cwd: 'C:\\w' });
  assert.equal(paged.ok, true);
  assert.deepEqual(Array.from(paged.bytes), [1, 2, 3, 4, 5]);
  assert.equal(paged.byteLength, 5);
  assert.equal(calls.readBytes[0][1], 'C:\\w\\a.skp');
  assert.equal(JSON.stringify(calls.readBytes[1][2]), JSON.stringify({ range: { offset: 3 } }));

  await viewer.load('D:\\other\\x.skp', { sessionId: 's1', cwd: 'C:\\w' });
  assert.equal(calls.readBytes[2][1], 'D:\\other\\x.skp');

  impl = async () => ({ ok: false, error: { message: '文件太大' } });
  const failed = await viewer.load('a.skp', { sessionId: 's1', cwd: 'C:\\w' });
  assert.equal(JSON.stringify(failed), JSON.stringify({ ok: false, error: '文件太大' }));

  impl = async () => { throw new Error('网络断开'); };
  const thrown = await viewer.load('a.skp', { sessionId: 's1', cwd: 'C:\\w' });
  assert.equal(JSON.stringify(thrown), JSON.stringify({ ok: false, error: '网络断开' }));

  impl = async () => ({ ok: true, value: { data: new Uint8Array(0), bytes: 10, eof: false } });
  const truncated = await viewer.load('a.skp', { sessionId: 's1', cwd: 'C:\\w' });
  assert.equal(truncated.ok, false);
  assert.match(truncated.error, /已读取 0 字节/);
});
