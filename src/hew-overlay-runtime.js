/**
 * Runtime installed into Hew's WebView2 page through the Chrome DevTools
 * Protocol. It is deliberately dependency-free and self-contained: the build
 * script wraps this function together with the zh-CN catalog into
 * lib/hew-overlay.js, which the host evaluates in the Hew page.
 *
 * The overlay never edits Hew's files. It translates DOM text nodes and a
 * small set of user-visible attributes, watches for React re-renders, and can
 * restore every original value when switched off.
 */
function installHewOverlay(payload) {
  const KEY = '__dshHewOverlay';
  const previous = window[KEY];
  if (previous && typeof previous.destroy === 'function') previous.destroy();

  const STATIC = payload.static || {};
  const DYNAMIC = payload.dynamic || [];
  const ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'aria-description'];
  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'CODE', 'PRE']);
  const SKIP_ATTR_TAGS = new Set(['SCRIPT', 'STYLE']);
  const state = {
    enabled: true,
    destroyed: false,
    observer: null,
    originals: new Map(), // text node -> original English
    translated: new Map(), // text node -> last value written by us
    attrOriginals: new Map(), // element -> Map(attr -> original)
    attrTranslated: new Map(), // element -> Map(attr -> last written value)
    cache: new Map(),
    dynamicCache: new Map(),
    root: null,
    rootLang: null,
    nodesSeen: 0,
    nodesChanged: 0,
    dynamicHits: 0,
  };

  const dynamicByFirst = new Map();
  for (const v of DYNAMIC) {
    let re;
    try {
      re = new RegExp(v.src);
    } catch {
      continue;
    }
    const item = { re, names: v.names, parts: v.parts };
    const bucket = v.first || '*';
    if (!dynamicByFirst.has(bucket)) dynamicByFirst.set(bucket, []);
    dynamicByFirst.get(bucket).push(item);
  }

  function renderParts(parts, env) {
    let out = '';
    for (const part of parts) {
      if (typeof part === 'string') out += part;
      else if (part && typeof part.v === 'string') {
        const value = env[part.v];
        out += value === undefined ? '{' + part.v + '}' : value;
      }
    }
    return out;
  }

  function translateDynamic(text) {
    if (state.dynamicCache.has(text)) return state.dynamicCache.get(text);
    let result;
    const first = text.charAt(0);
    const buckets = [dynamicByFirst.get(first), dynamicByFirst.get('*')];
    outer: for (const list of buckets) {
      if (!list) continue;
      for (const item of list) {
        const match = item.re.exec(text);
        if (!match) continue;
        const env = {};
        for (let i = 0; i < item.names.length; i += 1) env[item.names[i]] = match[i + 1];
        result = renderParts(item.parts, env);
        state.dynamicHits += 1;
        break outer;
      }
    }
    if (state.dynamicCache.size < 4000) state.dynamicCache.set(text, result);
    return result;
  }

  function translate(raw) {
    if (typeof raw !== 'string' || raw.length === 0) return undefined;
    if (state.cache.has(raw)) return state.cache.get(raw);
    // Single Latin letters are keyboard shortcut chips (L, R, C, ...), not
    // prose. The catalog uses the same letters for axis abbreviations (H/W/L),
    // so never let a dictionary hit turn a shortcut into a Chinese character.
    if (/^[A-Za-z]$/.test(raw.trim())) return undefined;
    let out;
    if (Object.prototype.hasOwnProperty.call(STATIC, raw)) out = STATIC[raw];
    if (out === undefined) {
      const trimmed = raw.trim();
      if (trimmed.length === 0) return undefined;
      if (Object.prototype.hasOwnProperty.call(STATIC, trimmed)) {
        const start = raw.indexOf(trimmed);
        out = raw.slice(0, start) + STATIC[trimmed] + raw.slice(start + trimmed.length);
      } else {
        const normalized = trimmed.replace(/\s+/g, ' ');
        if (normalized !== trimmed && Object.prototype.hasOwnProperty.call(STATIC, normalized)) {
          const start = raw.indexOf(trimmed);
          out = raw.slice(0, start) + STATIC[normalized] + raw.slice(start + trimmed.length);
        } else {
          const dynamic = translateDynamic(trimmed);
          if (dynamic !== undefined) {
            const start = raw.indexOf(trimmed);
            out = raw.slice(0, start) + dynamic + raw.slice(start + trimmed.length);
          }
        }
      }
    }
    if (state.cache.size < 12000) state.cache.set(raw, out);
    return out;
  }

  function skipped(node) {
    let p = node.parentElement;
    while (p) {
      if (SKIP_TAGS.has(p.tagName)) return true;
      if (p.isContentEditable) return true;
      p = p.parentElement;
    }
    return false;
  }

  function processText(node) {
    if (!state.enabled || state.destroyed) return;
    if (skipped(node)) return;
    const raw = node.nodeValue;
    if (typeof raw !== 'string' || raw.trim().length === 0) return;
    state.nodesSeen += 1;
    if (state.translated.get(node) === raw) return;
    const out = translate(raw);
    if (out === undefined || out === raw) return;
    if (!state.originals.has(node) || state.originals.get(node) !== raw) state.originals.set(node, raw);
    state.translated.set(node, out);
    node.nodeValue = out;
    state.nodesChanged += 1;
  }

  function processAttribute(el, name) {
    if (!state.enabled || state.destroyed) return;
    if (SKIP_ATTR_TAGS.has(el.tagName)) return;
    const raw = el.getAttribute(name);
    if (raw === null || raw.length === 0) return;
    let last = state.attrTranslated.get(el);
    if (last && last.get(name) === raw) return;
    const out = translate(raw);
    if (out === undefined || out === raw) return;
    if (!state.attrOriginals.has(el)) state.attrOriginals.set(el, new Map());
    const orig = state.attrOriginals.get(el);
    if (!orig.has(name) || orig.get(name) !== raw) orig.set(name, raw);
    if (!last) {
      last = new Map();
      state.attrTranslated.set(el, last);
    }
    last.set(name, out);
    el.setAttribute(name, out);
  }

  function processElement(el) {
    if (!el || el.nodeType !== 1) return;
    for (const name of ATTRS) {
      if (el.hasAttribute(name)) processAttribute(el, name);
    }
  }

  function walk(root) {
    if (!root || state.destroyed) return;
    if (root.nodeType === 3) {
      processText(root);
      return;
    }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) processElement(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode(node) {
        if (node.nodeType === 1 && SKIP_TAGS.has(node.tagName)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    let n;
    while ((n = walker.nextNode())) {
      if (n.nodeType === 3) processText(n);
      else processElement(n);
    }
  }

  function applyRoot() {
    const html = document.documentElement;
    if (!html) return;
    if (state.rootLang === null) state.rootLang = html.getAttribute('lang');
    html.setAttribute('lang', 'zh-CN');
    html.setAttribute('data-dsh-hew-overlay', 'zh-CN');
  }

  function restoreRoot() {
    const html = document.documentElement;
    if (!html) return;
    if (state.rootLang !== null) {
      html.setAttribute('lang', state.rootLang);
      state.rootLang = null;
    }
    html.removeAttribute('data-dsh-hew-overlay');
  }

  function restoreAll() {
    for (const [node, original] of state.originals) {
      if (node.isConnected && node.nodeValue === state.translated.get(node)) node.nodeValue = original;
    }
    for (const [el, attrs] of state.attrOriginals) {
      if (!el.isConnected) continue;
      const last = state.attrTranslated.get(el);
      for (const [name, original] of attrs) {
        if (last && last.get(name) === el.getAttribute(name)) el.setAttribute(name, original);
      }
    }
    state.originals.clear();
    state.translated.clear();
    state.attrOriginals.clear();
    state.attrTranslated.clear();
    state.cache.clear();
    state.dynamicCache.clear();
    restoreRoot();
  }

  function onMutations(records) {
    if (!state.enabled || state.destroyed) return;
    for (const record of records) {
      if (record.type === 'characterData') {
        processText(record.target);
      } else if (record.type === 'childList') {
        for (const n of record.addedNodes) walk(n);
      } else if (record.type === 'attributes') {
        processAttribute(record.target, record.attributeName);
      }
    }
    // Our own writes are queued as mutations too; drop them instead of
    // translating Chinese back through the dictionary on the next tick.
    if (state.observer) state.observer.takeRecords();
  }

  function startObserver() {
    if (state.observer || !document.documentElement) return;
    state.observer = new MutationObserver(onMutations);
    state.observer.observe(document.documentElement, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS,
    });
  }

  function enable() {
    if (state.destroyed) return;
    state.enabled = true;
    // When injected as an early document-start script the root element may
    // not exist yet. Wait for the document, then attach normally.
    if (!document.documentElement) {
      document.addEventListener('DOMContentLoaded', () => {
        if (state.enabled && !state.destroyed) enable();
      }, { once: true });
      return;
    }
    applyRoot();
    walk(document.body || document.documentElement);
    startObserver();
    if (state.observer) state.observer.takeRecords();
  }

  function disable() {
    state.enabled = false;
    if (state.observer) state.observer.takeRecords();
    restoreAll();
  }

  function destroy() {
    state.enabled = false;
    if (state.observer) {
      state.observer.disconnect();
      state.observer = null;
    }
    restoreAll();
    state.destroyed = true;
    if (window[KEY] === api) delete window[KEY];
  }

  const api = {
    version: payload.version || '1',
    locale: 'zh-CN',
    get enabled() { return state.enabled; },
    setEnabled(value) { if (value) enable(); else disable(); return state.enabled; },
    stats() {
      return {
        enabled: state.enabled,
        version: api.version,
        locale: 'zh-CN',
        staticMessages: Object.keys(STATIC).length,
        dynamicPatterns: DYNAMIC.length,
        nodesSeen: state.nodesSeen,
        nodesChanged: state.nodesChanged,
        dynamicHits: state.dynamicHits,
        lang: document.documentElement ? document.documentElement.getAttribute('lang') : null,
      };
    },
    destroy,
  };
  window[KEY] = api;
  enable();
  return api.stats();
}
