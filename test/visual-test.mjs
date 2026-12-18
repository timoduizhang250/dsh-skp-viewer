// Renders the real viewer component in local Chrome (software WebGL in headless).
// This exercises OpenSKP + three.js + the full UI outside DSH; the same client.tsx
// is then bundled into lib/client.js for the DSH sidebar slot.
import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const chromeCandidates = [
  process.env.CHROME_PATH,
  process.env.CHROME_BIN,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);
const chrome = chromeCandidates.find((candidate) => existsSync(candidate));
if (!chrome) {
  console.error('Chrome/Chromium/Edge was not found. Set CHROME_PATH to a Chromium-based browser executable.');
  process.exit(2);
}
const baseUrl = process.env.SKP_HARNESS_URL || 'http://127.0.0.1:48231';
const outDir = process.env.SKP_VISUAL_OUT_DIR || path.join(here, '.output', 'visual');
await mkdir(outDir, { recursive: true });
const browser = await chromium.launch({
  executablePath: chrome,
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-sandbox'],
});
const results = [];

async function shot(name, sample, theme, width, height, actions, mode = 'native') {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: theme });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (msg) => { if (msg.type() === 'error' || msg.type() === 'warning') consoleErrors.push(msg.type() + ': ' + msg.text()); });
  page.on('pageerror', (err) => consoleErrors.push('pageerror: ' + err.message));
  const t0 = Date.now();
  await page.goto(`${baseUrl}/?sample=${sample}&theme=${theme}&mode=${mode}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  let ready = false;
  try {
    await page.waitForSelector('.skp-canvas', { timeout: 30000 });
    await page.waitForFunction(() => !document.querySelector('.skp-viewer-overlay') && document.querySelector('.skp-hint'), null, { timeout: 30000 });
    ready = true;
  } catch (err) {
    consoleErrors.push('wait failed: ' + err.message);
  }
  await page.waitForTimeout(500);
  if (actions) await actions(page);
  const file = path.join(outDir, `skp-viewer-${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  const info = await page.evaluate(() => {
    const text = document.querySelector('.skp-root')?.innerText || '';
    const canvas = document.querySelector('.skp-canvas');
    const gl = canvas ? (canvas.getContext('webgl2') || canvas.getContext('webgl')) : null;
    let glRenderer = null;
    if (gl) { const ext = gl.getExtension('WEBGL_debug_renderer_info'); glRenderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); }
    return {
      rootPresent: Boolean(document.querySelector('.skp-root')),
      canvasCss: canvas ? [canvas.clientWidth, canvas.clientHeight] : null,
      canvasPx: canvas ? [canvas.width, canvas.height] : null,
      glRenderer,
      text: text.slice(0, 1800),
      harnessErrors: window.__HARNESS_ERRORS__ || [],
      harness: window.__HARNESS__ || null,
    };
  }).catch((err) => ({ evalError: err.message }));
  results.push({ name, sample, theme, mode, viewport: [width, height], ms: Date.now() - t0, ready, file, consoleErrors, info });
  await context.close();
}

async function panelShot(name, scenario, theme, width, height, actions) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: theme });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (msg) => { if (msg.type() === 'error' || msg.type() === 'warning') consoleErrors.push(msg.type() + ': ' + msg.text()); });
  page.on('pageerror', (err) => consoleErrors.push('pageerror: ' + err.message));
  const t0 = Date.now();
  await page.goto(`${baseUrl}/?mode=hew-panel&scenario=${scenario}&theme=${theme}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  let ready = false;
  try {
    await page.waitForSelector('.hew-panel .hew-card', { timeout: 15000 });
    ready = true;
  } catch (err) {
    consoleErrors.push('wait failed: ' + err.message);
  }
  await page.waitForTimeout(350);
  if (actions) await actions(page);
  const file = path.join(outDir, `skp-viewer-${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  const info = await page.evaluate(() => ({
    rootPresent: Boolean(document.querySelector('.skp-root')),
    text: (document.querySelector('.hew-panel')?.innerText || '').slice(0, 2400),
    scrollHeight: document.querySelector('.hew-panel')?.scrollHeight,
    clientHeight: document.querySelector('.hew-panel')?.clientHeight,
    harnessErrors: window.__HARNESS_ERRORS__ || [],
    harness: window.__HARNESS__ || null,
  })).catch((err) => ({ evalError: err.message }));
  results.push({ name, sample: scenario, theme, mode: 'hew-panel', viewport: [width, height], ms: Date.now() - t0, ready, file, consoleErrors, info });
  await context.close();
}

await shot('hew-dark', 'hew', 'dark', 1280, 960);
await shot('hew-dark-light-theme', 'hew', 'light', 1280, 960);
await shot('hew-narrow-520', 'hew', 'dark', 520, 860);
await shot('native-dark', 'native', 'dark', 1280, 960);
await shot('hew-checks-tab', 'hew', 'dark', 1280, 960, async (page) => {
  await page.locator('.skp-tab').nth(1).click();
  await page.waitForTimeout(350);
});
await shot('hew-materials-tab', 'hew', 'dark', 1280, 960, async (page) => {
  await page.locator('.skp-tab').nth(2).click();
  await page.waitForTimeout(350);
});
await shot('hew-expand-first', 'hew', 'dark', 1280, 960, async (page) => {
  const treeButtons = page.locator('.skp-panel button');
  if (await treeButtons.count()) { await treeButtons.first().click(); await page.waitForTimeout(350); }
});
await shot('uv-probe', 'uv', 'dark', 1100, 860);
await shot('hew-light-theme-expanded', 'hew', 'light', 1280, 960, async (page) => {
  const treeButtons = page.locator('.skp-panel button');
  if (await treeButtons.count()) { await treeButtons.first().click(); await page.waitForTimeout(300); }
});
await shot('better-sidebar-embedded-520', 'hew', 'dark', 520, 860, undefined, 'better');
await shot('better-sidebar-embedded-light', 'uv', 'light', 520, 860, undefined, 'better');
await panelShot('hew-panel-running-dark', 'running', 'dark', 520, 900);
await panelShot('hew-panel-update-dark', 'update', 'dark', 520, 900);
await panelShot('hew-panel-update-light', 'update', 'light', 520, 900);
await panelShot('hew-panel-downloading-dark', 'downloading', 'dark', 520, 900);
await panelShot('hew-panel-stopped-dark', 'stopped', 'dark', 520, 900);
await panelShot('hew-panel-update-ready-dark', 'update-ready', 'dark', 520, 900);
await panelShot('hew-panel-update-ready-light', 'update-ready', 'light', 520, 900);
await panelShot('hew-panel-mismatch-dark', 'mismatch', 'dark', 520, 900);
await panelShot('hew-panel-other-hew-dark', 'other', 'dark', 520, 900);
await panelShot('hew-panel-missing-dark', 'missing', 'dark', 520, 900);

await browser.close();
await writeFile(path.join(outDir, 'skp-viewer-visual-test.json'), JSON.stringify(results, null, 2));
for (const r of results) {
  console.log(`${r.name}: ready=${r.ready} ${r.ms}ms canvas=${JSON.stringify(r.info.canvasCss)} gl=${r.info.glRenderer || 'n/a'} errors=${r.consoleErrors.length}`);
  if (r.consoleErrors.length) console.log('  ' + r.consoleErrors.slice(0, 4).join('\n  '));
  if (!r.ready) console.log('  text=' + String(r.info.text || r.info.evalError).slice(0, 500));
}
