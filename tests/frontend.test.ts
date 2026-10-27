import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer as httpServer } from 'node:http';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { createServer as viteServer } from 'vite';

test('Vite carrega o módulo api.ts e encaminha somente as rotas da API', async () => {
  const backend = httpServer((req, res) => {
    if (req.url === '/api/health') { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ sucesso: true })); }
    else { res.statusCode = 404; res.end('Rota não encontrada'); }
  }).listen(0, '127.0.0.1');
  await once(backend, 'listening');
  const backendAddress = backend.address(); assert.ok(backendAddress && typeof backendAddress === 'object');
  const target = `http://127.0.0.1:${backendAddress.port}`;
  const vite = await viteServer({ configFile: resolve('vite.config.ts'), logLevel: 'silent', server: { host: '127.0.0.1', port: 0, strictPort: false, proxy: { '^/api(?:/|$)': target } } });
  try {
    await vite.listen();
    const address = vite.httpServer!.address(); assert.ok(address && typeof address === 'object');
    const base = `http://127.0.0.1:${address.port}`;
    const module = await fetch(`${base}/api.ts`);
    assert.equal(module.status, 200, 'O módulo do React não pode ser encaminhado ao Express.');
    assert.match(module.headers.get('content-type') ?? '', /javascript/);
    assert.match(await module.text(), /export/);
    const api = await fetch(`${base}/api/health`);
    assert.equal(api.status, 200);
    assert.deepEqual(await api.json(), { sucesso: true });
  } finally {
    await vite.close();
    await new Promise<void>((done, reject) => backend.close(error => error ? reject(error) : done()));
  }
});
