/** Scoped styles for the read-only SKP document viewer. */
export const CSS = `
.skp-root {
  --skp-bg: var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-layer-3, #15171c));
  --skp-panel: var(--dsw-alias-bg-layer-3, #1b1e24);
  --skp-border: var(--dsw-alias-border-l3, rgba(130, 140, 160, 0.24));
  --skp-border-soft: var(--dsw-alias-border-l2, rgba(130, 140, 160, 0.15));
  --skp-text: var(--dsw-alias-label-primary, #e8eaf0);
  --skp-text2: var(--dsw-alias-label-secondary, #a7adba);
  --skp-text3: var(--dsw-alias-label-tertiary, #7f8694);
  --skp-accent: var(--dsw-alias-brand-primary, #6ea8fe);
  --skp-hover: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.06));
  --skp-good: #22c55e;
  --skp-warn: #f59e0b;
  --skp-bad: #ef4444;
  --skp-info: #60a5fa;
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--skp-bg);
  color: var(--skp-text);
  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif);
  font-size: 12px;
  line-height: 1.45;
  white-space: normal;
  text-align: left;
  isolation: isolate;
}
/* When hosted inside a third-party file viewer pane (for example the
   better-sidebar editor), the host already owns the positioned box; fill its
   flex column instead of absolutely covering the nearest positioned ancestor. */
.skp-root.is-embedded {
  position: relative;
  inset: auto;
  flex: 1 1 auto;
  width: 100%;
  height: 100%;
  min-height: 0;
}
.skp-root *, .skp-root *::before, .skp-root *::after { box-sizing: border-box; }
.skp-root button { font-family: inherit; }
.skp-root ::selection { background: color-mix(in srgb, var(--skp-accent) 35%, transparent); }

.skp-head {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 9px 11px 9px;
  border-bottom: 1px solid var(--skp-border-soft);
  background: linear-gradient(180deg, color-mix(in srgb, var(--skp-text) 3%, transparent), transparent);
}
.skp-title-row { display: flex; align-items: center; gap: 8px; min-width: 0; }
.skp-logo {
  flex: 0 0 25px; width: 25px; height: 25px; border-radius: 7px;
  display: grid; place-items: center;
  color: var(--skp-accent);
  background: linear-gradient(135deg, rgba(96, 165, 250, 0.2), rgba(34, 197, 94, 0.13));
  border: 1px solid var(--skp-border);
}
.skp-filename {
  flex: 1 1 auto; min-width: 0;
  font-size: 13.5px; font-weight: 650; letter-spacing: 0.1px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.skp-badge-ro {
  flex: 0 0 auto; padding: 1px 6px; border-radius: 999px;
  border: 1px solid var(--skp-border);
  background: color-mix(in srgb, var(--skp-text) 4%, transparent);
  color: var(--skp-text2); font-size: 10px; font-weight: 600; white-space: nowrap;
}
.skp-subrow { display: flex; align-items: center; gap: 5px 8px; flex-wrap: wrap; min-width: 0; }
.skp-verdict {
  appearance: none; border: 1px solid transparent; border-radius: 999px;
  display: inline-flex; align-items: center; gap: 5px;
  padding: 2px 8px 2px 7px; font-size: 10.5px; font-weight: 650; line-height: 16px;
  cursor: pointer; white-space: nowrap; background: transparent;
}
.skp-verdict.pass { color: #22c55e; color: color-mix(in srgb, var(--skp-good) 76%, var(--skp-text)); background: rgba(34, 197, 94, 0.1); border-color: rgba(34, 197, 94, 0.25); }
.skp-verdict.warn { color: #f59e0b; color: color-mix(in srgb, var(--skp-warn) 78%, var(--skp-text)); background: rgba(245, 158, 11, 0.1); border-color: rgba(245, 158, 11, 0.26); }
.skp-verdict.quick { color: #60a5fa; color: color-mix(in srgb, var(--skp-info) 72%, var(--skp-text)); background: rgba(96, 165, 250, 0.1); border-color: rgba(96, 165, 250, 0.24); }
.skp-verdict:hover { filter: brightness(1.08); }
.skp-verdict:focus-visible, .skp-tab:focus-visible, .skp-tool:focus-visible, .skp-mini-btn:focus-visible, .skp-btn:focus-visible, .skp-twisty:focus-visible { outline: 2px solid var(--skp-accent); outline-offset: 1px; }
.skp-verdict-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; box-shadow: 0 0 0 2px color-mix(in srgb, currentColor 22%, transparent); }
.skp-meta { display: flex; align-items: center; gap: 4px 6px; flex-wrap: wrap; color: var(--skp-text3); font-size: 10.5px; font-variant-numeric: tabular-nums; min-width: 0; }
.skp-meta-sep { opacity: 0.45; }

.skp-stats { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 5px; }
.skp-stats.is-quick { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.skp-stat {
  min-width: 0; padding: 4px 6px 5px; border-radius: 8px;
  border: 1px solid var(--skp-border-soft);
  background: color-mix(in srgb, var(--skp-text) 3.2%, transparent);
}
.skp-stat-label { color: var(--skp-text3); font-size: 9.5px; line-height: 1.35; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.skp-stat-value { font-size: 15px; font-weight: 650; line-height: 1.25; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.skp-stat-sub { color: var(--skp-text3); font-size: 9.5px; line-height: 1.35; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }

.skp-stage { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
.skp-viewer {
  position: relative; flex: 0 0 auto; min-height: 120px; overflow: hidden;
  background:
    radial-gradient(120% 95% at 50% 32%, rgba(105, 145, 215, 0.14), transparent 62%),
    var(--skp-panel);
}
.skp-viewer.is-expanded { flex: 1 1 auto !important; }
.skp-viewer3d { position: absolute; inset: 0; overflow: hidden; }
.skp-canvas { position: absolute; inset: 0; display: block; width: 100%; height: 100%; outline: none; touch-action: none; cursor: grab; }
.skp-canvas:active { cursor: grabbing; }
.skp-viewer-overlay {
  position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 8px; padding: 16px; text-align: center; color: var(--skp-text2); font-size: 11.5px; line-height: 1.55;
  pointer-events: none; background: color-mix(in srgb, var(--skp-panel) 55%, transparent);
}
.skp-viewer-overlay.error { color: var(--skp-text2); }
.skp-viewer-overlay.error strong { color: color-mix(in srgb, var(--skp-bad) 78%, var(--skp-text)); font-size: 12px; font-weight: 650; }
.skp-viewer-overlay.error span { max-width: 320px; overflow-wrap: anywhere; }
.skp-spinner {
  width: 22px; height: 22px; border-radius: 50%;
  border: 2.5px solid var(--skp-border); border-top-color: var(--skp-accent);
  animation: skp-spin 0.8s linear infinite;
}
@keyframes skp-spin { to { transform: rotate(360deg); } }
.skp-view-tools { position: absolute; top: 7px; right: 7px; z-index: 3; display: flex; gap: 4px; }
.skp-tool {
  appearance: none; border: 1px solid var(--skp-border); border-radius: 7px;
  display: inline-flex; align-items: center; gap: 4px;
  padding: 4px 7px; font-size: 10.5px; font-weight: 550; line-height: 15px;
  color: var(--skp-text2);
  background: color-mix(in srgb, var(--skp-panel) 84%, transparent);
  backdrop-filter: blur(8px); cursor: pointer; white-space: nowrap;
  transition: background 0.15s, color 0.15s, border-color 0.15s;
}
.skp-tool:hover:not(:disabled) { color: var(--skp-text); background: var(--skp-hover); border-color: var(--skp-border); }
.skp-tool:disabled { opacity: 0.4; cursor: default; }
.skp-tool svg { flex: 0 0 auto; }
.skp-hint {
  position: absolute; left: 50%; bottom: 7px; transform: translateX(-50%); z-index: 2;
  padding: 2px 9px; border-radius: 999px; white-space: nowrap; pointer-events: none;
  color: var(--skp-text2); font-size: 10px; line-height: 16px;
  background: color-mix(in srgb, var(--skp-panel) 76%, transparent);
  border: 1px solid var(--skp-border-soft); backdrop-filter: blur(8px);
}

.skp-splitter {
  flex: 0 0 7px; position: relative; z-index: 4; display: flex; align-items: center; justify-content: center;
  cursor: row-resize; touch-action: none;
  background: var(--skp-bg);
  border-top: 1px solid var(--skp-border-soft); border-bottom: 1px solid var(--skp-border-soft);
}
.skp-splitter::after { content: ""; width: 30px; height: 3px; border-radius: 2px; background: var(--skp-border); transition: background 0.15s, width 0.15s; }
.skp-splitter:hover::after, .skp-splitter.dragging::after { background: var(--skp-accent); width: 44px; }

.skp-inspector { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; overflow: hidden; background: var(--skp-bg); }
.skp-tabs {
  flex: 0 0 auto; display: flex; align-items: stretch; gap: 1px; padding: 0 7px;
  border-bottom: 1px solid var(--skp-border-soft);
  background: color-mix(in srgb, var(--skp-text) 2%, transparent);
}
.skp-tab {
  appearance: none; background: transparent; border: none; border-bottom: 2px solid transparent;
  display: inline-flex; align-items: center; gap: 5px;
  padding: 7px 8px 6px; margin-bottom: -1px; cursor: pointer;
  color: var(--skp-text2); font-size: 12px; font-weight: 600; line-height: 18px;
  transition: color 0.15s, border-color 0.15s;
}
.skp-tab:hover { color: var(--skp-text); }
.skp-tab[aria-selected="true"] { color: var(--skp-text); border-bottom-color: var(--skp-accent); }
.skp-tab-count {
  min-width: 16px; padding: 0 5px; border-radius: 999px; text-align: center;
  font-size: 10px; font-weight: 600; line-height: 16px; font-variant-numeric: tabular-nums;
  color: var(--skp-text2); background: color-mix(in srgb, var(--skp-text) 8%, transparent);
}
.skp-tab-count.warn { color: #f59e0b; color: color-mix(in srgb, var(--skp-warn) 78%, var(--skp-text)); background: rgba(245, 158, 11, 0.15); }
.skp-tab-count.good { color: #22c55e; color: color-mix(in srgb, var(--skp-good) 76%, var(--skp-text)); background: rgba(34, 197, 94, 0.12); }
.skp-panel {
  flex: 1 1 auto; min-height: 0; overflow: auto; padding: 8px 10px 14px;
  scrollbar-width: thin; scrollbar-color: var(--skp-border) transparent;
}
.skp-panel::-webkit-scrollbar { width: 8px; height: 8px; }
.skp-panel::-webkit-scrollbar-thumb { background: var(--skp-border); border-radius: 4px; border: 2px solid transparent; background-clip: padding-box; }
.skp-panel::-webkit-scrollbar-track { background: transparent; }

.skp-tree-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 5px; color: var(--skp-text3); font-size: 10.5px; min-height: 22px; }
.skp-tree-hint { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.skp-tree-actions { flex: 0 0 auto; display: flex; gap: 4px; }
.skp-mini-btn {
  appearance: none; border: 1px solid var(--skp-border-soft); border-radius: 6px;
  background: transparent; color: var(--skp-text2); font-size: 10.5px; line-height: 16px; padding: 2px 6px; cursor: pointer; white-space: nowrap;
}
.skp-mini-btn:hover { color: var(--skp-text); background: var(--skp-hover); }
.skp-tree { display: flex; flex-direction: column; gap: 1px; }
.skp-tree-row { display: flex; align-items: center; gap: 5px; height: 25px; padding-right: 6px; border-radius: 6px; min-width: 0; }
.skp-tree-row:hover { background: var(--skp-hover); }
.skp-twisty {
  appearance: none; border: none; background: transparent; padding: 0;
  flex: 0 0 16px; width: 16px; height: 18px; border-radius: 4px;
  display: inline-grid; place-items: center; color: var(--skp-text3); cursor: pointer;
}
.skp-twisty:hover { color: var(--skp-text); background: color-mix(in srgb, var(--skp-text) 8%, transparent); }
.skp-twisty svg { transition: transform 0.12s ease; }
.skp-twisty.open svg { transform: rotate(90deg); }
.skp-twisty.leaf { pointer-events: none; opacity: 0.4; }
.skp-type {
  flex: 0 0 auto; padding: 0 4px; border-radius: 4px; border: 1px solid transparent;
  font-size: 9.5px; font-weight: 700; line-height: 15px; letter-spacing: 0.2px; white-space: nowrap;
}
.skp-type.group { color: #f59e0b; color: color-mix(in srgb, var(--skp-warn) 72%, var(--skp-text)); background: rgba(245, 158, 11, 0.12); border-color: rgba(245, 158, 11, 0.22); }
.skp-type.component { color: #60a5fa; color: color-mix(in srgb, var(--skp-info) 72%, var(--skp-text)); background: rgba(96, 165, 250, 0.12); border-color: rgba(96, 165, 250, 0.24); }
.skp-type.missing { color: #ef4444; color: color-mix(in srgb, var(--skp-bad) 76%, var(--skp-text)); background: rgba(239, 68, 68, 0.12); border-color: rgba(239, 68, 68, 0.24); }
.skp-node-name { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; color: var(--skp-text); }
.skp-node-name.missing { color: var(--skp-text3); font-style: italic; }
.skp-node-count {
  flex: 0 0 auto; padding: 0 5px; border-radius: 999px; line-height: 15px;
  color: var(--skp-text2); background: color-mix(in srgb, var(--skp-text) 7%, transparent);
  font-size: 10px; font-weight: 600; font-variant-numeric: tabular-nums;
}
.skp-tree-truncated { margin-top: 6px; color: var(--skp-text3); font-size: 10.5px; }
.skp-empty { padding: 18px 8px; text-align: center; color: var(--skp-text3); font-size: 11.5px; }

.skp-check-summary { display: flex; align-items: center; gap: 5px 10px; flex-wrap: wrap; margin-bottom: 7px; font-size: 11px; color: var(--skp-text2); }
.skp-pill { display: inline-flex; align-items: center; gap: 4px; font-weight: 600; font-variant-numeric: tabular-nums; }
.skp-pill.pass { color: #22c55e; color: color-mix(in srgb, var(--skp-good) 76%, var(--skp-text)); }
.skp-pill.warn { color: #f59e0b; color: color-mix(in srgb, var(--skp-warn) 78%, var(--skp-text)); }
.skp-pill.info { color: #60a5fa; color: color-mix(in srgb, var(--skp-info) 72%, var(--skp-text)); }
.skp-check-list { display: flex; flex-direction: column; gap: 5px; }
.skp-check {
  display: flex; gap: 8px; padding: 7px 8px; border-radius: 9px;
  border: 1px solid var(--skp-border-soft);
  background: color-mix(in srgb, var(--skp-text) 2.4%, transparent);
}
.skp-check.warn { border-color: rgba(245, 158, 11, 0.28); background: rgba(245, 158, 11, 0.055); }
.skp-check-icon {
  flex: 0 0 18px; width: 18px; height: 18px; margin-top: 1px; border-radius: 50%;
  display: grid; place-items: center; font-size: 11px; font-weight: 800; line-height: 1;
}
.skp-check.pass .skp-check-icon { color: #22c55e; color: color-mix(in srgb, var(--skp-good) 80%, var(--skp-text)); background: rgba(34, 197, 94, 0.15); }
.skp-check.warn .skp-check-icon { color: #f59e0b; color: color-mix(in srgb, var(--skp-warn) 82%, var(--skp-text)); background: rgba(245, 158, 11, 0.18); }
.skp-check.info .skp-check-icon { color: #60a5fa; color: color-mix(in srgb, var(--skp-info) 78%, var(--skp-text)); background: rgba(96, 165, 250, 0.15); }
.skp-check-body { flex: 1 1 auto; min-width: 0; }
.skp-check-title { font-size: 12px; font-weight: 600; line-height: 1.4; color: var(--skp-text); margin-bottom: 1px; }
.skp-check-detail { font-size: 11px; line-height: 1.5; color: var(--skp-text2); overflow-wrap: anywhere; }
.skp-check-hint { margin-top: 3px; font-size: 10.5px; line-height: 1.5; color: var(--skp-text3); }
.skp-disclaimer {
  margin-top: 8px; padding: 7px 9px; border-radius: 8px; border: 1px dashed var(--skp-border);
  background: color-mix(in srgb, var(--skp-text) 3%, transparent);
  color: var(--skp-text3); font-size: 10.5px; line-height: 1.55;
}
.skp-note {
  margin-top: 8px; padding: 7px 9px; border-radius: 8px; border: 1px solid var(--skp-border-soft);
  background: color-mix(in srgb, var(--skp-text) 3%, transparent);
  color: var(--skp-text3); font-size: 10.5px; line-height: 1.55;
}
.skp-btn:disabled { opacity: 0.55; cursor: default; }

.skp-mat-summary { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 6px; color: var(--skp-text2); font-size: 11px; }
.skp-mat-list { display: flex; flex-direction: column; gap: 4px; }
.skp-mat-row {
  display: flex; align-items: center; gap: 9px; padding: 5px 8px; border-radius: 8px;
  border: 1px solid var(--skp-border-soft);
  background: color-mix(in srgb, var(--skp-text) 2%, transparent);
}
.skp-swatch {
  flex: 0 0 26px; width: 26px; height: 26px; border-radius: 7px; position: relative; overflow: hidden;
  border: 1px solid rgba(128, 128, 128, 0.38); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08);
}
.skp-swatch.has-tex::after {
  content: ""; position: absolute; right: 1px; bottom: 1px; width: 7px; height: 7px; border-radius: 50%;
  background: var(--skp-good); border: 1px solid var(--skp-panel);
}
.skp-mat-main { flex: 1 1 auto; min-width: 0; }
.skp-mat-name { color: var(--skp-text); font-size: 12px; font-weight: 550; line-height: 1.4; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.skp-mat-sub { color: var(--skp-text3); font-size: 10px; line-height: 1.45; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-variant-numeric: tabular-nums; }
.skp-mat-tags { flex: 0 0 auto; display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
.skp-tag { padding: 0 5px; border-radius: 4px; font-size: 9.5px; font-weight: 600; line-height: 15px; white-space: nowrap; }
.skp-tag.tex { color: #22c55e; color: color-mix(in srgb, var(--skp-good) 76%, var(--skp-text)); background: rgba(34, 197, 94, 0.12); }
.skp-tag.flat { color: var(--skp-text3); background: color-mix(in srgb, var(--skp-text) 6%, transparent); }
.skp-tag.alpha { color: #60a5fa; color: color-mix(in srgb, var(--skp-info) 72%, var(--skp-text)); background: rgba(96, 165, 250, 0.12); }

.skp-state {
  position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 10px; padding: 28px 24px; text-align: center; background: var(--skp-bg); color: var(--skp-text);
}
.skp-state-title { font-size: 14px; font-weight: 650; color: var(--skp-text); }
.skp-state-sub { max-width: 330px; color: var(--skp-text2); font-size: 11.5px; line-height: 1.65; }
.skp-state-icon {
  width: 42px; height: 42px; border-radius: 12px; display: grid; place-items: center;
  color: #ef4444; color: color-mix(in srgb, var(--skp-bad) 78%, var(--skp-text));
  background: rgba(239, 68, 68, 0.11); border: 1px solid rgba(239, 68, 68, 0.24);
}
.skp-btn {
  appearance: none; border: 1px solid var(--skp-border); border-radius: 8px;
  padding: 5px 13px; font-size: 12px; font-weight: 600; line-height: 18px; cursor: pointer;
  color: var(--skp-text); background: color-mix(in srgb, var(--skp-text) 6%, transparent);
}
.skp-btn:hover { background: var(--skp-hover); }
.skp-err-detail {
  max-width: min(100%, 420px); max-height: 120px; overflow: auto; margin: 0; padding: 8px 10px;
  border-radius: 8px; border: 1px solid var(--skp-border-soft);
  background: color-mix(in srgb, var(--skp-text) 4%, transparent);
  color: var(--skp-text3); font-family: var(--dsw-font-mono, ui-monospace, "Cascadia Mono", Consolas, monospace);
  font-size: 10.5px; line-height: 1.55; text-align: left; white-space: pre-wrap; overflow-wrap: anywhere;
}
.skp-state-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: center; }

.skp-hew-open {
  appearance: none; flex: 0 0 auto; display: inline-flex; align-items: center; gap: 5px;
  border: 1px solid rgba(96, 165, 250, 0.32); border-radius: 999px;
  padding: 2px 8px 2px 7px; font-size: 10px; font-weight: 600; line-height: 16px; white-space: nowrap;
  color: var(--skp-text); background: color-mix(in srgb, var(--skp-accent) 11%, transparent); cursor: pointer;
}
.skp-hew-open:hover { background: color-mix(in srgb, var(--skp-accent) 20%, transparent); }
.skp-hew-open-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--skp-accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--skp-accent) 22%, transparent); }

/* Hew integration panel (right sidebar tab) */
.hew-panel { display: block; overflow: hidden; }
.hew-head { padding: 12px 12px 10px; border-bottom: 1px solid var(--skp-border-soft); background: linear-gradient(180deg, color-mix(in srgb, var(--skp-accent) 6%, transparent), transparent); }
.hew-head-row { display: flex; align-items: flex-start; gap: 9px; flex-wrap: wrap; }
.hew-head-text { flex: 1 1 200px; min-width: 0; }
.hew-title { font-size: 14px; font-weight: 650; line-height: 1.35; color: var(--skp-text); }
.hew-subtitle { margin-top: 2px; font-size: 10.5px; line-height: 1.55; color: var(--skp-text2); }
.hew-badge { flex: 0 0 auto; margin-left: auto; padding: 2px 7px; border-radius: 999px; border: 1px solid rgba(34, 197, 94, 0.28); background: rgba(34, 197, 94, 0.1); color: #22c55e; color: color-mix(in srgb, var(--skp-good) 78%, var(--skp-text)); font-size: 9.5px; font-weight: 600; line-height: 15px; white-space: nowrap; }
.hew-body { display: flex; flex-direction: column; gap: 10px; width: 100%; max-width: 720px; margin: 0 auto; padding: 12px; box-sizing: border-box; overflow-y: auto; max-height: calc(100% - 0px); }
.hew-panel { overflow-y: auto; }
.hew-card { display: flex; flex-direction: column; gap: 9px; padding: 11px 12px; border: 1px solid var(--skp-border-soft); border-radius: 12px; background: color-mix(in srgb, var(--skp-text) 2.5%, transparent); }
.hew-card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.hew-card-head h3 { margin: 0; font-size: 12.5px; font-weight: 650; line-height: 1.4; color: var(--skp-text); }
.hew-pill { display: inline-flex; align-items: center; gap: 5px; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--skp-border-soft); color: var(--skp-text2); font-size: 10.5px; font-weight: 550; line-height: 16px; white-space: nowrap; }
.hew-pill.on { color: #22c55e; color: color-mix(in srgb, var(--skp-good) 78%, var(--skp-text)); background: rgba(34, 197, 94, 0.1); border-color: rgba(34, 197, 94, 0.25); }
.hew-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.hew-rows { display: flex; flex-direction: column; gap: 5px; }
.hew-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 11.5px; line-height: 1.55; color: var(--skp-text2); }
.hew-row b { color: var(--skp-text); font-weight: 600; text-align: right; overflow-wrap: anywhere; }
.hew-row b.good { color: #22c55e; color: color-mix(in srgb, var(--skp-good) 78%, var(--skp-text)); }
.hew-signal { flex: 0 0 auto; width: 7px; height: 7px; border-radius: 50%; background: var(--skp-text3); opacity: 0.5; }
.hew-signal.good { background: var(--skp-good); opacity: 1; box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.13); }
.hew-meta { font-size: 10px; line-height: 1.5; color: var(--skp-text3); }
.hew-toggle-row { display: flex; align-items: flex-start; gap: 12px; padding-top: 8px; border-top: 1px solid var(--skp-border-soft); }
.hew-toggle-title { font-size: 11.5px; font-weight: 600; line-height: 1.45; color: var(--skp-text); }
.hew-toggle-desc { margin-top: 2px; font-size: 10px; line-height: 1.55; color: var(--skp-text3); }
.hew-switch { appearance: none; flex: 0 0 auto; width: 34px; height: 19px; padding: 2px; border: 1px solid var(--skp-border); border-radius: 999px; background: color-mix(in srgb, var(--skp-text) 8%, transparent); cursor: pointer; display: flex; align-items: center; }
.hew-switch-thumb { width: 13px; height: 13px; border-radius: 50%; background: var(--skp-text2); transition: transform 0.15s ease, background 0.15s ease; }
.hew-switch.on { background: color-mix(in srgb, var(--skp-accent) 68%, transparent); border-color: transparent; }
.hew-switch.on .hew-switch-thumb { transform: translateX(15px); background: #fff; }
.hew-switch:disabled { opacity: 0.5; cursor: default; }
.hew-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.hew-btn { appearance: none; border: 1px solid var(--skp-border); border-radius: 8px; padding: 6px 12px; font-size: 11.5px; font-weight: 600; line-height: 16px; color: var(--skp-text); background: color-mix(in srgb, var(--skp-text) 5%, transparent); cursor: pointer; }
.hew-btn:hover:not(:disabled) { background: var(--skp-hover); }
.hew-btn.primary { background: var(--skp-accent); border-color: transparent; color: #fff; font-weight: 650; }
.hew-btn.primary:hover:not(:disabled) { background: var(--skp-accent); filter: brightness(1.07); }
.hew-btn.small { padding: 4px 9px; font-size: 10.5px; line-height: 15px; }
.hew-btn:disabled { opacity: 0.45; cursor: default; }
.hew-note { font-size: 10.5px; line-height: 1.6; color: var(--skp-text2); }
.hew-note.warn { padding: 7px 9px; border-radius: 8px; border: 1px solid rgba(245, 158, 11, 0.2); background: rgba(245, 158, 11, 0.08); color: #f59e0b; color: color-mix(in srgb, var(--skp-warn) 80%, var(--skp-text)); }
.hew-note.good { color: #22c55e; color: color-mix(in srgb, var(--skp-good) 78%, var(--skp-text)); }
.hew-note.accent { color: var(--skp-text); }
.hew-note.err { padding: 7px 9px; border-radius: 8px; border: 1px solid rgba(239, 68, 68, 0.28); background: rgba(239, 68, 68, 0.08); color: #ef4444; color: color-mix(in srgb, var(--skp-bad) 78%, var(--skp-text)); }
.hew-banner { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px; border: 1px solid var(--skp-border-soft); border-radius: 9px; background: color-mix(in srgb, var(--skp-text) 4%, transparent); color: var(--skp-text2); font-size: 11px; line-height: 1.55; }
.hew-banner.err { border-color: rgba(239, 68, 68, 0.3); background: rgba(239, 68, 68, 0.08); color: var(--skp-text); }
.hew-banner.warn { border-color: rgba(245, 158, 11, 0.3); background: rgba(245, 158, 11, 0.08); color: var(--skp-text); }
.hew-banner.ok { border-color: rgba(34, 197, 94, 0.28); background: rgba(34, 197, 94, 0.08); color: var(--skp-text); }
.hew-update { display: flex; flex-direction: column; gap: 8px; }
.hew-update-line { font-size: 11.5px; font-weight: 550; line-height: 1.5; color: var(--skp-text); }
.hew-progress { display: flex; flex-direction: column; gap: 4px; }
.hew-progress-bar { height: 6px; border-radius: 999px; background: color-mix(in srgb, var(--skp-text) 8%, transparent); overflow: hidden; }
.hew-progress-bar span { display: block; height: 100%; border-radius: inherit; background: var(--skp-accent); transition: width 0.25s ease; }
.hew-progress-text { font-size: 10px; line-height: 1.5; color: var(--skp-text3); }
.hew-notes { font-size: 10.5px; color: var(--skp-text2); }
.hew-notes summary { cursor: pointer; font-weight: 600; color: var(--skp-text2); }
.hew-notes pre { margin: 6px 0 0; padding: 8px; max-height: 160px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; border-radius: 8px; background: color-mix(in srgb, var(--skp-text) 4%, transparent); font-family: inherit; font-size: 10px; line-height: 1.55; }
.hew-source { font-size: 9.5px; line-height: 1.55; color: var(--skp-text3); }
.hew-state { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 24px; text-align: center; }
.hew-state-title { font-size: 12.5px; font-weight: 600; line-height: 1.5; color: var(--skp-text); }
.hew-state-detail { max-width: 360px; font-size: 10.5px; line-height: 1.55; color: var(--skp-text3); overflow-wrap: anywhere; }
.hew-spinner { width: 22px; height: 22px; border: 2px solid var(--skp-border); border-top-color: var(--skp-accent); border-radius: 50%; animation: skp-spin 0.8s linear infinite; }

/* Official Hew web viewer (vendor/hew/viewer): fill the available pane. */
.hew-embed { position: relative; flex: 1 1 auto; width: 100%; height: 100%; min-height: 0; display: flex; }
.hew-embed hew-viewer {
  display: block;
  position: relative;
  flex: 1 1 auto;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  aspect-ratio: auto;
  background: var(--skp-bg);
}
.hew-embed hew-viewer:not(:defined) { visibility: hidden; }

@media (prefers-reduced-motion: reduce) {
  .skp-spinner, .hew-spinner { animation-duration: 1.6s; }
  .skp-twisty svg, .skp-splitter::after { transition: none; }
  .hew-switch-thumb, .hew-progress-bar span { transition: none; }
}
`;
