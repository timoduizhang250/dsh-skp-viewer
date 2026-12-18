// Dev-only CDP probe for the Hew overlay prototype.
// Usage: node scripts/cdp-probe.mjs <port> eval "<expression>"
//        node scripts/cdp-probe.mjs <port> shot <out.png>
import fs from 'node:fs';

const [port = '9333', cmd = 'eval', arg = 'document.title'] = process.argv.slice(2);
const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const target = targets.find((t) => t.type === 'page');
if (!target) throw new Error('No page target on port ' + port);
const ws = new WebSocket(target.webSocketDebuggerUrl);
let nextId = 0;
const pending = new Map();
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
});
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true });
  ws.addEventListener('error', reject, { once: true });
});
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
if (cmd === 'eval' || cmd === 'evalfile') {
  const expression = cmd === 'evalfile' ? fs.readFileSync(arg, 'utf8') : arg;
  const result = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (result.exceptionDetails) {
    console.error(JSON.stringify(result.exceptionDetails, null, 2));
    process.exitCode = 1;
  } else {
    const v = result.result?.value;
    console.log(typeof v === 'string' ? v : JSON.stringify(v, null, 2));
  }
} else if (cmd === 'shot') {
  const result = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(arg, Buffer.from(result.data, 'base64'));
  console.log('wrote ' + arg);
} else {
  throw new Error('unknown command ' + cmd);
}
ws.close();
