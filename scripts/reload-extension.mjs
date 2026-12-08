// Loads or reloads the built extension in the running Chrome over the DevTools protocol.
// Needs remote debugging allowed in chrome://inspect/#remote-debugging.
// Usage: npm run build && node scripts/reload-extension.mjs
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const EXTENSION = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));
const TIMEOUT_MS = 45_000;

const PROFILE_DIRS = {
  darwin: join(homedir(), 'Library', 'Application Support', 'Google', 'Chrome'),
  linux: join(homedir(), '.config', 'google-chrome'),
  win32: join(process.env.LOCALAPPDATA ?? '', 'Google', 'Chrome', 'User Data'),
};

function fail(message) {
  console.error(message);
  process.exit(1);
}

function browserEndpoint() {
  const dir = PROFILE_DIRS[process.platform] ?? fail(`Unsupported platform: ${process.platform}`);
  const portFile = join(dir, 'DevToolsActivePort');
  try {
    const [port, path] = readFileSync(portFile, 'utf8').trim().split('\n');
    return `ws://127.0.0.1:${port}${path}`;
  } catch {
    return fail(`No ${portFile}. Allow remote debugging in chrome://inspect/#remote-debugging.`);
  }
}

// Chrome derives an unpacked extension's ID from its path, so it is known before loading.
const unpackedId = (path) =>
  [...createHash('sha256').update(path).digest('hex').slice(0, 32)]
    .map((digit) => String.fromCharCode(97 + parseInt(digit, 16)))
    .join('');

function connect(url) {
  const ws = new WebSocket(url);
  const calls = new Map();
  let lastId = 0;
  ws.addEventListener('message', ({ data }) => {
    const { id, result, error } = JSON.parse(data);
    const call = calls.get(id);
    if (!call) return;
    calls.delete(id);
    if (error) call.reject(new Error(error.message));
    else call.resolve(result);
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++lastId;
      calls.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
  return new Promise((resolve, reject) => {
    ws.addEventListener('open', () => resolve({ send, close: () => ws.close() }));
    ws.addEventListener('error', () =>
      reject(new Error('Cannot connect to Chrome. Is it running with remote debugging allowed?')),
    );
  });
}

const LOADED = "location.protocol !== 'about:' && document.readyState === 'complete'";

async function evaluateIn(send, url, expression) {
  const { targetId } = await send('Target.createTarget', { url, background: true });
  try {
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    // A new target starts on about:blank.
    while (!(await send('Runtime.evaluate', { expression: LOADED, returnByValue: true }, sessionId)).result.value) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    const { result, exceptionDetails } = await send(
      'Runtime.evaluate',
      { expression, awaitPromise: true, returnByValue: true },
      sessionId,
    );
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  } finally {
    await send('Target.closeTarget', { targetId });
  }
}

const timer = setTimeout(
  () => fail('No answer from Chrome; it may be waiting for you to allow the connection.'),
  TIMEOUT_MS,
);
try {
  const { send, close } = await connect(browserEndpoint());
  const id = unpackedId(EXTENSION);
  const extensionPage = `chrome-extension://${id}/popup.html`;
  // Restarting clears session storage, which holds the open "Did you apply?" questions.
  const session = await evaluateIn(send, extensionPage, 'globalThis.chrome?.storage?.session.get(null) ?? null');
  await send('Extensions.loadUnpacked', { path: EXTENSION });
  // Loading over a running extension keeps its old service worker; turning it off and on starts the new one. This
  // also turns back on an extension Chrome turned off because developer mode is off.
  await evaluateIn(
    send,
    'chrome://extensions/',
    `chrome.management.setEnabled('${id}', false).then(() => chrome.management.setEnabled('${id}', true))`,
  );
  if (session && Object.keys(session).length > 0) {
    await evaluateIn(send, extensionPage, `chrome.storage.session.set(${JSON.stringify(session)})`);
  }
  close();
  console.log(`Reloaded ${id}. Reload open job board tabs to run the new content script.`);
} catch (error) {
  fail(error.message);
} finally {
  clearTimeout(timer);
}
