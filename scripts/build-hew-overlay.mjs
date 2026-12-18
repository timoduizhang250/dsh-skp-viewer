// Build the floating zh-CN overlay for Hew from the Hew source catalogs.
//
//   node scripts/build-hew-overlay.mjs [--source <hew-upstream>]
//
// By default reads the self-contained catalogs in i18n/hew/{en,zh-CN}/messages.po.
// For maintainers working from a Hew source checkout that contains the zh-CN
// catalog, --source <hew-upstream> reads app/src/locales/{en,zh-CN}/messages.po
// from that checkout instead. Emits lib/hew-overlay.js (the script injected into
// Hew's WebView2 page) and lib/hew-overlay-meta.json. No Hew source file is
// modified.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const argSource = process.argv.indexOf('--source');
if (argSource > 0 && !process.argv[argSource + 1]) throw new Error('--source requires a Hew source checkout path');
const upstream = argSource > 0 ? path.resolve(process.argv[argSource + 1]) : null;
const bundledLocales = path.join(root, 'i18n', 'hew');
const enPath = upstream ? path.join(upstream, 'app', 'src', 'locales', 'en', 'messages.po') : path.join(bundledLocales, 'en', 'messages.po');
const zhPath = upstream ? path.join(upstream, 'app', 'src', 'locales', 'zh-CN', 'messages.po') : path.join(bundledLocales, 'zh-CN', 'messages.po');
const sourceLabel = upstream ? 'hew-source --source' : 'bundled i18n/hew';
const runtimePath = path.join(root, 'src', 'hew-overlay-runtime.js');
const outPath = path.join(root, 'lib', 'hew-overlay.js');
const metaPath = path.join(root, 'lib', 'hew-overlay-meta.json');

// Same minimal reader as hew-upstream/app/scripts/po.mjs.
function parsePo(text) {
  const entries = [];
  let cur = null;
  let field = null;
  const unescape = (s) => s.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  const flush = () => {
    if (cur && cur.msgid !== '') entries.push(cur);
    cur = null;
    field = null;
  };
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (line === '') { flush(); continue; }
    if (line.startsWith('#')) continue;
    const m = /^(msgctxt|msgid|msgid_plural|msgstr(?:\[\d+\])?)\s+"(.*)"$/.exec(line);
    if (m) {
      cur ??= { msgctxt: '', msgid: '', msgstr: '', forms: [] };
      if (m[1].startsWith('msgstr')) { cur.forms.push(''); field = 'msgstr'; }
      else field = m[1] === 'msgid' ? 'msgid' : m[1] === 'msgctxt' ? 'msgctxt' : null;
      if (field === 'msgstr') cur.forms[cur.forms.length - 1] += unescape(m[2]);
      else if (field) cur[field] += unescape(m[2]);
      continue;
    }
    const s = /^"(.*)"$/.exec(line);
    if (s && cur && field === 'msgstr') cur.forms[cur.forms.length - 1] += unescape(s[1]);
    else if (s && cur && field) cur[field] += unescape(s[1]);
  }
  flush();
  for (const e of entries) e.msgstr = e.forms.join('');
  return entries;
}

// ---------------------------------------------------------------------------
// Tiny ICU MessageFormat parser (the subset the Hew catalog uses: {name},
// plural/selectordinal/select with nested braces, and # inside plural).
// ---------------------------------------------------------------------------
function parseMessage(src) {
  const state = { s: src, i: 0 };
  const nodes = parseNodes(state, false, null);
  if (state.i < state.s.length) throw new Error(`unexpected "${state.s[state.i]}" at ${state.i}`);
  return nodes;
}

function parseNodes(state, stopAtBrace, pluralName) {
  const s = state.s;
  const nodes = [];
  let text = '';
  const flush = () => { if (text) { nodes.push({ type: 'text', value: text }); text = ''; } };
  while (state.i < s.length) {
    const c = s[state.i];
    if (c === '}') {
      if (stopAtBrace) break;
      text += c; state.i += 1; continue;
    }
    if (c === '{') {
      flush(); state.i += 1;
      nodes.push(parseArg(state, pluralName));
      continue;
    }
    if (c === '#' && pluralName) {
      flush(); nodes.push({ type: 'pound' }); state.i += 1; continue;
    }
    text += c; state.i += 1;
  }
  flush();
  return nodes;
}

function parseArg(state, outerPlural) {
  const s = state.s;
  const skipWs = () => { while (state.i < s.length && /\s/.test(s[state.i])) state.i += 1; };
  skipWs();
  let name = '';
  while (state.i < s.length && !/[,}\s]/.test(s[state.i])) name += s[state.i++];
  skipWs();
  if (s[state.i] === '}') { state.i += 1; return { type: 'arg', name }; }
  if (s[state.i] !== ',') throw new Error(`expected "," after {${name} at ${state.i}`);
  state.i += 1; skipWs();
  let kind = '';
  while (state.i < s.length && /[a-zA-Z]/.test(s[state.i])) kind += s[state.i++];
  skipWs();
  if (kind === 'plural' || kind === 'selectordinal' || kind === 'select') {
    if (s[state.i] !== ',') throw new Error(`expected options for ${name}`);
    state.i += 1; skipWs();
    if (kind !== 'select' && s.startsWith('offset:', state.i)) {
      state.i += 7;
      while (state.i < s.length && /[\d\s]/.test(s[state.i])) state.i += 1;
      skipWs();
    }
    const options = {};
    while (state.i < s.length) {
      skipWs();
      if (s[state.i] === '}') { state.i += 1; break; }
      let key = '';
      while (state.i < s.length && !/[\s{]/.test(s[state.i])) key += s[state.i++];
      skipWs();
      if (s[state.i] !== '{') throw new Error(`expected "{" for option ${key} of ${name}`);
      state.i += 1;
      const nodes = parseNodes(state, true, kind === 'select' ? outerPlural : name);
      if (s[state.i] !== '}') throw new Error(`unterminated option ${key} of ${name}`);
      state.i += 1;
      options[key] = nodes;
    }
    return { type: kind === 'select' ? 'select' : 'plural', name, options };
  }
  // Any other formatting argument (number/date/time) is still one placeholder
  // for our purposes; consume its balanced closing brace.
  let depth = 1;
  while (state.i < s.length && depth > 0) {
    if (s[state.i] === '{') depth += 1;
    else if (s[state.i] === '}') depth -= 1;
    state.i += 1;
  }
  return { type: 'arg', name };
}

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const stripTags = (s) => s.replace(/<\/?\d+>/g, '');

function compileEnglish(nodes, pluralName, choices) {
  let alts = [{ frag: '', names: [], choices }];
  for (const node of nodes) {
    if (node.type === 'text') {
      for (const alt of alts) alt.frag += escapeRegex(node.value);
    } else if (node.type === 'arg') {
      for (const alt of alts) { alt.frag += '([\\s\\S]+?)'; alt.names.push(node.name); }
    } else if (node.type === 'pound') {
      for (const alt of alts) { alt.frag += '([-+]?[\\d.,]+)'; alt.names.push(pluralName || '#'); }
    } else {
      const next = [];
      for (const alt of alts) {
        for (const [key, optionNodes] of Object.entries(node.options)) {
          const sub = compileEnglish(optionNodes, node.type === 'plural' ? node.name : pluralName, {
            ...alt.choices,
            [node.name]: key,
          });
          for (const s of sub) next.push({ frag: alt.frag + s.frag, names: [...alt.names, ...s.names], choices: s.choices });
        }
      }
      alts = next;
    }
  }
  return alts;
}

function compileChinese(nodes, pluralName, choices, parts) {
  for (const node of nodes) {
    if (node.type === 'text') {
      const last = parts[parts.length - 1];
      if (typeof last === 'string') parts[parts.length - 1] = last + node.value;
      else parts.push(node.value);
    } else if (node.type === 'arg') {
      parts.push({ v: node.name });
    } else if (node.type === 'pound') {
      parts.push({ v: pluralName || '#' });
    } else {
      const chosen = choices[node.name];
      const optionNodes = node.options[chosen] ?? node.options.other ?? Object.values(node.options)[0];
      if (optionNodes) compileChinese(optionNodes, node.type === 'plural' ? node.name : pluralName, choices, parts);
    }
  }
  return parts;
}

const enEntries = parsePo(fs.readFileSync(enPath, 'utf8'));
const zhEntries = parsePo(fs.readFileSync(zhPath, 'utf8'));
const zhByKey = new Map();
for (const e of zhEntries) zhByKey.set(`${e.msgctxt}\u0004${e.msgid}`, e.msgstr);

const staticMap = {};
const dynamic = [];
const skipped = [];
let dynamicMessages = 0;
let staticMessages = 0;

for (const e of enEntries) {
  const zh = zhByKey.get(`${e.msgctxt}\u0004${e.msgid}`);
  if (typeof zh !== 'string' || zh.length === 0) { skipped.push({ reason: 'no-zh', id: e.msgid }); continue; }
  const en = e.msgid;
  const hasIcu = /[{}]/.test(en) || /<\/?\d+>/.test(en);
  if (!hasIcu) {
    const key = en.trim();
    if (key.length === 0) continue;
    if (!(key in staticMap)) { staticMap[key] = zh.trim(); staticMessages += 1; }
    continue;
  }
  try {
    const enPlain = stripTags(en);
    const zhPlain = stripTags(zh);
    const enNodes = parseMessage(enPlain);
    const zhNodes = parseMessage(zhPlain);
    const variants = compileEnglish(enNodes, null, {});
    let added = 0;
    for (const variant of variants) {
      const parts = compileChinese(zhNodes, null, variant.choices, []);
      const first = enPlain.length > 0 && enPlain[0] !== '{' ? enPlain[0] : '*';
      dynamic.push({ src: `^${variant.frag}$`, first, names: variant.names, parts });
      added += 1;
    }
    if (added > 0) dynamicMessages += 1;
  } catch (err) {
    skipped.push({ reason: 'parse: ' + err.message, id: en });
  }
}

// Stable output; deduplicate identical regex variants.
const seen = new Set();
const deduped = [];
for (const v of dynamic) {
  if (seen.has(v.src)) continue;
  seen.add(v.src);
  deduped.push(v);
}

const payload = {
  version: '1.5.2-zh-CN.1',
  locale: 'zh-CN',
  static: staticMap,
  dynamic: deduped,
};
const runtime = fs.readFileSync(runtimePath, 'utf8');
const script = [
  '/* Generated by scripts/build-hew-overlay.mjs. Do not edit by hand. */',
  '(function () {',
  runtime,
  `return installHewOverlay(${JSON.stringify(payload)});`,
  '})();',
  '',
].join('\n');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, script);
const meta = {
  version: payload.version,
  locale: 'zh-CN',
  source: sourceLabel,
  enMessages: enEntries.length,
  zhMessages: zhEntries.length,
  staticMessages,
  dynamicMessages,
  dynamicVariants: deduped.length,
  skipped: skipped.length,
  skippedSamples: skipped.slice(0, 10),
  scriptBytes: Buffer.byteLength(script),
  builtAt: new Date().toISOString(),
};
fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n');
console.log(JSON.stringify(meta, null, 2));
