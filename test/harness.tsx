import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

// Load the *shipped* lib/client.js through a DSH-shaped module loader. This is
// deliberately not an import of src/client.tsx: the browser test must exercise
// the exact artifact DSH loads, including its bundling and exports.
const loadedModule = (window as any).__SKP_MODULE__;
if (!loadedModule || loadedModule.id !== 'dsh-skp-viewer') throw new Error('lib/client.js did not register with __ModuleLoader__');
const clientExports = loadedModule.factory((id: string) => {
  if (id === 'react') return React;
  throw new Error('unexpected runtime require: ' + id);
});
const SkpDocumentBody = clientExports.SkpDocumentBody;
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
      if (target.includes('/dsh-skp-viewer/hew/status')) return { ok: true, status: 200, json: async () => base } as any;
      if (target.includes('/dsh-skp-viewer/hew/action')) return { ok: true, status: 200, json: async () => ({ ok: true, message: '操作已提交（harness mock）' }) } as any;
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
            title="Tidewatch_Cottage.skp"
            customData={{ ok: true, bytes, byteLength: bytes.byteLength }}
            onReload={() => {}}
          />
        </div>
      </div>
    );
  }
  return <SkpDocumentBody resourceAddress={address} content={{ kind: 'bytes', data: bytes }} t={undefined} />;
}

window.addEventListener('error', (ev) => {
  ((window as any).__HARNESS_ERRORS__ ||= []).push(String(ev.message || ev.error || 'error'));
});
window.addEventListener('unhandledrejection', (ev) => {
  ((window as any).__HARNESS_ERRORS__ ||= []).push(String((ev as any).reason || 'rejection'));
});

createRoot(document.getElementById('app')!).render(mode === 'hew-panel' ? <HewHarness /> : <Harness />);
