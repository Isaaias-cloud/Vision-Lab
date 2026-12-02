import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);

test('la interfaz permanece cerrada hasta una sesión válida', async () => {
  const html = await readFile(new URL('index.html', root), 'utf8');
  assert.match(html, /id="auth-screen"/);
  assert.match(html, /id="app-shell" hidden/);
  assert.match(html, /id="input-email"[^>]+type="email"/);
  assert.match(html, /id="input-password"[^>]+type="password"/);
  assert.match(html, /id="btn-toggle-password"/);
  assert.match(html, /id="btn-login"/);
  assert.match(html, /id="sel-vehiculo"[^>]+disabled/);
  assert.match(html, /Vehículo: <strong>sin selección<\/strong>/);
});

test('los recursos protegidos se cargan por autorización y no por catálogo global', async () => {
  const app = await readFile(new URL('assets/js/app.js', root), 'utf8');
  const api = await readFile(new URL('assets/js/api-client.js', root), 'utf8');
  assert.match(api, /request\('\/me\/vehiculos'\)/);
  assert.match(app, /getAuthorizedVehicles\(\)/);
  assert.match(app, /getCommands\(nextId\)/);
  assert.doesNotMatch(app, /getCommands\(PROJECT_CONFIG\.vehicleId\)/);
  assert.match(app, /if \(!auth\.isAuthenticated\(\)\)/);
  assert.match(app, /getElementById\('dialog-confirmacion-c'\)/);
});
