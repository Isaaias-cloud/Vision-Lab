import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);

test('el HTML real contiene una única instancia de cada referencia DOM estática', async () => {
  const html = await readFile(new URL('index.html', root), 'utf8');
  const scripts = await Promise.all([
    readFile(new URL('assets/js/ui.js', root), 'utf8'),
    readFile(new URL('assets/js/app.js', root), 'utf8'),
  ]);
  const ids = [...html.matchAll(/id="([^"]+)"/g)].map((match) => match[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  assert.deepEqual(duplicates, []);
  const refs = [...scripts.join('\n').matchAll(/(?:getElementById|el)\('([^']+)'\)/g)]
    .map((match) => match[1])
    .filter((id, index, values) => values.indexOf(id) === index);
  assert.deepEqual(refs.filter((id) => !ids.includes(id)), []);
  assert.match(html, /id="valor-calibracion"/);
});

test('el fixture de navegador carga index.html, app.js y mocks solo locales', async () => {
  const fixture = await readFile(new URL('tests/browser-fixture.js', root), 'utf8');
  const mock = await readFile(new URL('tests/browser-mock.js', root), 'utf8');
  assert.match(fixture, /fetch\('\/index\.html'\)/);
  assert.match(fixture, /assets\/js\/app\.js/);
  assert.match(fixture, /browser-mock\.js/);
  assert.match(mock, /simulated@example\.invalid/);
  assert.match(mock, /securitypolicyviolation/);
  assert.match(mock, /cv639/);
  assert.match(mock, /videoWidth/);
  assert.match(mock, /requestFullscreen/);
  assert.doesNotMatch(mock, /api[_-]?key|secret|password\s*:/i);
});

test('los cambios de modo y vehículo cancelan antes de reemplazar el adaptador', async () => {
  const app = await readFile(new URL('assets/js/app.js', root), 'utf8');
  assert.match(app, /controller\.setMode\(mode\);\s*setAdapterForMode\(mode\);/);
  assert.match(app, /controller\.setVehicle\(nextId\);/);
  assert.match(app, /getAckFrontier: \(\) => ws\.getAckFrontier\(\)/);
});
