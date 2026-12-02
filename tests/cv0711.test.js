import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);

test('CV-07.1.1 sirve WASM solo para .wasm y JavaScript como application/javascript', async () => {
  const config = JSON.parse(await readFile(new URL('vercel.json', root), 'utf8'));
  const wasmRule = config.headers.find((rule) => rule.source === '/assets/wasm/(.*\\.wasm)');
  const jsRule = config.headers.find((rule) => rule.source === '/assets/wasm/(.*\\.js)');
  assert.ok(wasmRule);
  assert.ok(jsRule);
  assert.equal(wasmRule.headers.find((header) => header.key === 'Content-Type')?.value, 'application/wasm');
  assert.equal(jsRule.headers.find((header) => header.key === 'Content-Type')?.value, 'application/javascript');
  assert.equal(config.headers.some((rule) => rule.source === '/assets/wasm/(.*)'), false);
});

test('CV-07.1.1 no invoca toLowerCase sobre una tecla indefinida', async () => {
  const app = await readFile(new URL('assets/js/app.js', root), 'utf8');
  assert.match(app, /const key = typeof event\.key === 'string' \? event\.key\.toLowerCase\(\) : '';/);
  assert.match(app, /if \(key !== 'c' \|\| \['INPUT', 'TEXTAREA', 'SELECT'\]\.includes\(tag\)\) return;/);
});
