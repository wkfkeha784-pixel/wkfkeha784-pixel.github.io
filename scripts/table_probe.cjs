// Node 22+ built-ins. Observe the existing fixture verdict in real time.
const {readFile} = require('node:fs/promises');
const {join} = require('node:path');
const {once} = require('node:events');
const {setTimeout: delay} = require('node:timers/promises');
const [profile, url] = process.argv.slice(2);

async function connect() {
  const deadline = performance.now() + 10000;
  while (performance.now() < deadline) {
    let port;
    try {
      const data = await readFile(join(profile, 'DevToolsActivePort'), 'utf8');
      port = Number(data.split('\n')[0]);
    } catch (error) {
      if (!['ENOENT', 'EBUSY'].includes(error.code)) throw error;
    }
    if (port) {
      const origin = '127.0.0.1:' + port;
      const response = await fetch('http://' + origin + '/json/list', {signal: AbortSignal.timeout(3000)});
      const page = (await response.json()).find(p => p.type === 'page' && p.url === 'about:blank');
      if (page) {
        const endpoint = new URL(page.webSocketDebuggerUrl);
        if (endpoint.protocol !== 'ws:' || endpoint.host !== origin) throw Error('Unexpected CDP endpoint');
        const socket = new WebSocket(endpoint);
        await once(socket, 'open', {signal: AbortSignal.timeout(3000)});
        return socket;
      }
    }
    await delay(50);
  }
  throw Error('Chrome startup deadline');
}

let sequence = 0;
function call(socket, method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => fail(Error(method + ' deadline')), 3000);
    function cleanup() {
      clearTimeout(timer);
      socket.removeEventListener('message', receive);
      socket.removeEventListener('close', closed);
      socket.removeEventListener('error', closed);
    }
    function fail(error) {
      cleanup();
      reject(error);
    }
    function closed() {
      fail(Error('CDP disconnected during ' + method));
    }
    function receive(event) {
      const message = JSON.parse(event.data);
      if (message.id !== id) return;
      cleanup();
      if (message.error) reject(Error(message.error.message));
      else resolve(message.result);
    }
    socket.addEventListener('message', receive);
    socket.addEventListener('close', closed);
    socket.addEventListener('error', closed);
    socket.send(JSON.stringify({id, method, params}));
  });
}

async function observe(socket) {
  let loadError;
  socket.addEventListener('message', event => {
    const {method, params} = JSON.parse(event.data);
    if (!['Document', 'Script'].includes(params?.type)) return;
    if (method === 'Network.loadingFailed') loadError = params.errorText;
    if (method === 'Network.responseReceived' && params.response.status >= 400) {
      loadError = 'HTTP ' + params.response.status + ' ' + params.response.url;
    }
  });
  await call(socket, 'Network.enable');
  const navigation = await call(socket, 'Page.navigate', {url});
  if (navigation.errorText) throw Error(navigation.errorText);
  const deadline = performance.now() + 10000;
  while (performance.now() < deadline) {
    const evaluation = await call(socket, 'Runtime.evaluate', {
      expression: '({url:location.href, status:document.body?.dataset.tableQa, error:document.body?.dataset.tableQaError})',
      returnByValue: true
    });
    if (evaluation.exceptionDetails) throw Error(evaluation.exceptionDetails.text);
    if (loadError) throw Error(loadError);
    const state = evaluation.result.value;
    if (state.url === url && state.status === 'PASS') return 'PASS';
    if (state.url === url && state.status === 'FAIL') return 'ASSERTION_FAIL ' + state.error;
    await delay(40);
  }
  if (loadError) throw Error(loadError);
  return 'COMPLETION_TIMEOUT missing table verdict';
}

async function main() {
  const target = new URL(url);
  if (target.protocol !== 'http:' || target.hostname !== '127.0.0.1') throw Error('Expected loopback fixture');
  const socket = await connect();
  let verdict;
  try {
    verdict = await observe(socket);
  } finally {
    if (socket.readyState === WebSocket.OPEN) {
      try { await call(socket, 'Browser.close'); } finally { socket.close(); }
    }
  }
  if (verdict === 'PASS') console.log(verdict);
  else {
    console.error(verdict);
    process.exitCode = 1;
  }
}

main().catch(error => {
  console.error('BROWSER_ERROR', error.message);
  process.exitCode = 1;
});
