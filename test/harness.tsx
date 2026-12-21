import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';

// Load the *shipped* lib/client.js through a DSH-shaped module loader. This is
// deliberately not an import of src/client.tsx: the browser test must exercise
// the exact artifact DSH loads, including its bundling and exports.
const loadedModule = (window as any).__SKP_MODULE__;
if (!loadedModule || loadedModule.id !== 'dsh-su-studio') throw new Error('lib/client.js did not register with __ModuleLoader__');
const clientExports = loadedModule.factory((id: string) => {
  if (id === 'react') return React;
  throw new Error('unexpected runtime require: ' + id);
});
const SkpDocumentBody = clientExports.SkpDocumentBody;
const HewDocumentBody = clientExports.HewDocumentBody;
const SkpFileViewerBody = clientExports.SkpFileViewerBody;
const HewPanel = clientExports.HewPanel;

const params = new URLSearchParams(location.search);
const sample = params.get('sample') || 'hew';
const mode = params.get('mode') || 'native';
const fileMap: Record<string, string> = {
  hew: '/samples/Tidewatch_Cottage.hew-export.skp',
  native: '/samples/Tidewatch_Cottage.su-native.skp',
  uv: '/samples/uv-probe.skp',
  uv2020: '/samples/uv-probe-2020.skp',
  hewmodel: '/samples/Tidewatch_Cottage.hew',
  large: '/samples/benchmark-large.skp',
};
const address = fileMap[sample] || fileMap.hew;
const theme = params.get('theme') || 'dark';
document.documentElement.dataset.theme = theme;
document.documentElement.style.colorScheme = theme;

function HewHarness() {
  const scenario = params.get('scenario') || 'running';
  const t = (key: string, values?: Record<string, unknown>) => {
    const template = clientExports.zh[key] ?? key;
    return clientExports.interpolate(template, values);
  };
  useEffect(() => {
    const originalFetch = window.fetch;
    const missing = scenario === 'missing';
    const other = scenario === 'other';
    const stopped = scenario === 'stopped' || missing || other;
    const version = scenario === 'mismatch' ? '1.5.3' : '1.5.2';
    const base = {
      ok: true,
      platform: 'win32',
      platformSupported: true,
      hew: {
        installed: !missing,
        bundled: true,
        version: missing ? null : version,
        running: !stopped,
        processes: !stopped ? [{ pid: 4242 }] : [],
        otherRunning: other,
        otherProcesses: other ? [{ pid: 42800, exe: 'C:\\Program Files\\Hew\\hew.exe' }] : [],
      },
      cdp: !stopped ? { available: true, port: 9333 } : { available: false, port: 9333 },
      overlay: {
        desired: true,
        active: !stopped,
        meta: { version: '1.5.2-zh-CN.1', staticMessages: 2419, dynamicMessages: 615 },
        matchesHew: scenario !== 'mismatch',
      },
      update: null as any,
      progress: null as any,
    };
    if (scenario === 'update') {
      base.update = {
        current: '1.5.2', latest: '1.5.3', updateAvailable: true, error: null,
        notes: 'Hew 1.5.3\n- Improved snapping on curved faces\n- Faster tessellation of large solids\n- Fixed a crash when exporting a document with an empty component',
        downloaded: null,
      };
    }
    if (scenario === 'downloading') {
      base.update = { current: '1.5.2', latest: '1.5.3', updateAvailable: true, error: null, downloaded: null };
      base.progress = { phase: 'downloading', received: 1_300_000, total: 4_200_000, filename: 'Hew_1.5.3_x64-setup.exe' };
    }
    if (scenario === 'update-ready') {
      base.update = {
        current: '1.5.2', latest: '1.5.3', updateAvailable: true, error: null,
        downloaded: { filename: 'Hew_1.5.3_x64-setup.exe', size: 17_604_387, verified: true, keyId: '7d1ab068250f57b7' },
      };
      base.progress = { phase: 'ready', received: 17_604_387, total: 17_604_387, filename: 'Hew_1.5.3_x64-setup.exe' };
    }
    window.fetch = (async (url: any) => {
      const target = String(url);
      if (target.includes('/dsh-su-studio/hew/status')) return { ok: true, status: 200, json: async () => base } as any;
      if (target.includes('/dsh-su-studio/hew/action')) return { ok: true, status: 200, json: async () => ({ ok: true, message: '操作已提交（harness mock）' }) } as any;
      return originalFetch(url);
    }) as typeof fetch;
    (window as any).__HARNESS__ = { mode: 'hew-panel', scenario };
    return () => { window.fetch = originalFetch; };
  }, [scenario]);
  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <HewPanel t={t} />
    </div>
  );
}

function Harness() {
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    fetch(address)
      .then(async (res) => {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return new Uint8Array(await res.arrayBuffer());
      })
      .then((data) => {
        if (!live) return;
        (window as any).__HARNESS__ = { sample, mode, address, bytes: data.byteLength, started: Date.now() };
        setBytes(data);
      })
      .catch((err) => { if (live) setError(String(err && err.message ? err.message : err)); });
    return () => { live = false; };
  }, []);
  if (error) return <pre id="harness-error">{error}</pre>;
  if (!bytes) return <div id="harness-loading">fetching {address} …</div>;
  const isHew = /\.hew(?:$|[?#])/i.test(address);
  if (mode === 'remote') {
    return (
      <RemoteHarness
        bytes={bytes}
        kind={isHew ? 'hew' : 'skp'}
        fault={params.get('fault') || ''}
        fileName={isHew ? 'Tidewatch_Cottage.hew' : 'model.skp'}
      />
    );
  }
  if (mode === 'better') {
    // Mimic better-sidebar's editorMain: a non-positioned flex column. The
    // embedded root must fill this box through its own relative/flex rules.
    const fakeCtx = { locale: { bind: () => (key: string) => key } };
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div style={{ flex: '0 0 30px', display: 'flex', alignItems: 'center', padding: '0 10px', fontSize: 12, borderBottom: '1px solid #333' }}>
          better-sidebar editor tab (mock chrome)
        </div>
        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          <SkpFileViewerBody
            ctx={fakeCtx}
            path={address}
            title={isHew ? 'Tidewatch_Cottage.hew' : 'Tidewatch_Cottage.skp'}
            customData={{ ok: true, kind: isHew ? 'hew' : 'skp', bytes, byteLength: bytes.byteLength }}
            onReload={() => {}}
          />
        </div>
      </div>
    );
  }
  return <SkpDocumentBody resourceAddress={address} content={{ kind: 'bytes', data: bytes }} t={undefined} />;
}

function installMockHost(readBytes: any) {
  const noop = () => {};
  clientExports.apply({
    effect(fn: any) { const result = fn(); return typeof result === 'function' ? result : noop; },
    locale: { register() { return noop; }, bind() { return (key: string) => key; } },
    documentPreviews: { register() { return noop; } },
    slots: { inject(_name: string, cb: any) { return cb(); }, register() { return noop; } },
    sidebarRightTabs: { register() { return noop; } },
    sidebarRight: { openTab() { return {}; } },
    remote: { workspaceFiles: { readBytes } },
    inject(_names: string[], cb: any) {
      return cb({ remote: { workspaceFiles: { readBytes } }, get() { return undefined; } });
    },
  });
}

/**
 * Exercise the real DSH "renderer" document path in the harness: the same
 * bytes are served through a mock of the public workspaceFiles Remote with
 * bounded 2 MiB windows, and DSH's loaded/failed/reload callbacks are tracked.
 */
function RemoteHarness({ bytes, kind, fault, fileName }: { bytes: Uint8Array; kind: 'skp' | 'hew'; fault: string; fileName: string }) {
  const [revision, setRevision] = useState(1);
  const [loadedVersion, setLoadedVersion] = useState('');
  const [failed, setFailed] = useState(false);
  const tabController = useRef<AbortController | null>(null);
  const signal = useMemo(() => {
    const controller = new AbortController();
    tabController.current = controller;
    return controller.signal;
  }, []);
  useEffect(() => () => { tabController.current?.abort(); }, []);
  const readBytes = useMemo(() => {
    let calls = 0;
    return async (_sessionId: string, path: string, options: any, abortSignal?: AbortSignal) => {
      calls += 1;
      (window as any).__REMOTE_READ_CALLS__ = calls;
      await new Promise<void>((resolve, reject) => {
        if (abortSignal?.aborted) { reject(Object.assign(new Error('aborted'), { name: 'AbortError' })); return; }
        const timer = setTimeout(resolve, 4);
        abortSignal?.addEventListener('abort', () => { clearTimeout(timer); reject(Object.assign(new Error('aborted'), { name: 'AbortError' })); }, { once: true });
      });
      if (!options || !options.range) {
        return { ok: false, error: { code: 'workspace-file/too-large', message: `"${path}" exceeds the 33554432 byte full-file cap` } };
      }
      if (fault === 'first' && calls === 1) return { ok: false, error: { message: '模拟读取失败（第一次）' } };
      if (fault === 'huge') {
        return { ok: true, value: { data: new Uint8Array(0), bytes: 100 * 1024 * 1024 + 1, eof: false, version: 'huge-v1', absolutePath: path } };
      }
      if (options.range.length > 2 * 1024 * 1024) {
        return { ok: false, error: { code: 'workspace-file/too-large', message: `${options.range.length} bytes exceed the ${2 * 1024 * 1024} byte cap` } };
      }
      const { offset, length } = options.range;
      const data = bytes.slice(offset, offset + length);
      return {
        ok: true,
        value: {
          data, bytes: bytes.byteLength, eof: offset + data.byteLength >= bytes.byteLength,
          version: 'harness-v1', absolutePath: path, offset,
        },
      };
    };
  }, [bytes, fault]);
  useMemo(() => { installMockHost(readBytes); }, [readBytes]);
  const resourceAddress = `dsh-resource://file/session/harness/${encodeURIComponent('C:')}/${encodeURIComponent('harness')}/${encodeURIComponent(fileName)}`;
  const request = useMemo(() => ({
    kind: 'renderer' as const,
    revision,
    loaded(version: string) { setLoadedVersion(String(version || 'loaded')); },
    failed() { setFailed(true); },
    reload() { setFailed(false); setLoadedVersion(''); setRevision((value) => value + 1); },
  }), [revision]);
  useEffect(() => {
    (window as any).__REMOTE_HARNESS__ = { state: loadedVersion ? 'loaded' : failed ? 'failed' : 'loading', loadedVersion, failed, revision, calls: (window as any).__REMOTE_READ_CALLS__ || 0 };
  }, [loadedVersion, failed, revision]);
  const props = {
    resourceAddress,
    content: request,
    useTabInfo: () => ({ tab: { id: 'harness-tab', signal } }),
    t: undefined,
  };
  return (
    <div style={{ height: '100vh', position: 'relative' }}>
      {kind === 'hew' ? <HewDocumentBody {...props} /> : <SkpDocumentBody {...props} />}
      <div id="remote-status" style={{ display: 'none' }}>{JSON.stringify({ loadedVersion, failed, revision })}</div>
    </div>
  );
}

window.addEventListener('error', (ev) => {
  ((window as any).__HARNESS_ERRORS__ ||= []).push(String(ev.message || ev.error || 'error'));
});
window.addEventListener('unhandledrejection', (ev) => {
  ((window as any).__HARNESS_ERRORS__ ||= []).push(String((ev as any).reason || 'rejection'));
});

createRoot(document.getElementById('app')!).render(mode === 'hew-panel' ? <HewHarness /> : <Harness />);
