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
  assert.match(html, /id="badge-vehiculo"/);
});

test('los recursos protegidos se cargan por autorización y no por catálogo global', async () => {
  const app = await readFile(new URL('assets/js/app.js', root), 'utf8');
  const api = await readFile(new URL('assets/js/api-client.js', root), 'utf8');
  assert.match(api, /request\('\/me\/vehiculos'\)/);
  assert.match(app, /getAuthorizedVehicles\(\)/);
  assert.match(app, /getCommands\(nextId\)/);
  assert.doesNotMatch(app, /getCommands\(PROJECT_CONFIG\.vehicleId\)/);
  assert.match(app, /if \(!auth\.isAuthenticated\(\)\)/);
  assert.match(app, /mode = MODES\.REMOTE_COMMANDS/);
  assert.match(app, /ws\.connect\(auth\.getAccessToken\(\)\)/);
  assert.doesNotMatch(app, /dialog-confirmacion-c|btn-habilitar-c|chk-c-esp/);
});

test('la interfaz compacta mantiene la parada y mueve herramientas fuera del flujo principal', async () => {
  const html = await readFile(new URL('index.html', root), 'utf8');
  const ui = await readFile(new URL('assets/js/ui.js', root), 'utf8');
  assert.match(html, /class="lab-workspace"/);
  assert.match(html, /data-tool-dialog="dialog-gestos"/);
  assert.match(html, /data-tool-dialog="dialog-ajustes"/);
  assert.match(html, /data-tool-dialog="dialog-diagnostico"/);
  assert.match(html, /id="btn-stop"[^>]*>■ DETENER<\/button>/);
  assert.match(html, /id="valor-ack"/);
  assert.match(html, /class="control-actions-bar"/);
  assert.match(html, /id="estado-armado"/);
  assert.match(html, /id="valor-entrega-detalle"/);
  assert.match(html, /Procesamiento local; video, imágenes y landmarks no se graban ni transmiten/);
  assert.match(await readFile(new URL('assets/css/styles.css', root), 'utf8'), /\.video-stage video, \.video-stage canvas \{ object-fit: contain; \}/);
  assert.match(await readFile(new URL('assets/js/app.js', root), 'utf8'), /loadedmetadata/);
  assert.ok(html.indexOf('class="control-actions-bar"') > html.indexOf('</div>\n    </div>'));
  assert.doesNotMatch(html, /<dt>Candidato<\/dt><dd id="valor-candidato"/);
  assert.match(ui, /Pulgar interior hacia la izquierda/);
  assert.match(ui, /Pulgar exterior hacia la derecha/);
});

test('CV-06.3.9 conserva una sola parada y ofrece pantalla completa segura', async () => {
  const html = await readFile(new URL('index.html', root), 'utf8');
  const app = await readFile(new URL('assets/js/app.js', root), 'utf8');
  const css = await readFile(new URL('assets/css/styles.css', root), 'utf8');
  assert.equal((html.match(/id="btn-stop"/g) ?? []).length, 1);
  assert.match(html, /id="btn-camara-fullscreen"/);
  assert.match(html, /id="btn-camara-fullscreen-exit"/);
  assert.match(html, /id="camera-fullscreen-bar"/);
  assert.match(app, /requestFullscreen/);
  assert.match(app, /fullscreenchange/);
  assert.match(app, /exitFullscreen/);
  assert.match(app, /syncVideoCanvasRect/);
  assert.match(css, /\.video-stage \{ flex: 0 0 auto; width: 100%; height: auto; aspect-ratio: auto;/);
  assert.match(css, /#panel-camara:fullscreen/);
});

test('CV-06.3.10 elimina confirmaciones redundantes y conserva simulación explícita', async () => {
  const html = await readFile(new URL('index.html', root), 'utf8');
  const app = await readFile(new URL('assets/js/app.js', root), 'utf8');
  const controller = await readFile(new URL('assets/js/command-controller.js', root), 'utf8');
  assert.doesNotMatch(html, /chk-c-esp|chk-c-efectos|chk-c-aislado|btn-habilitar-c|dialog-confirmacion-c/);
  assert.match(html, /option value="LOCAL_SIMULATION"/);
  assert.match(html, /option value="REMOTE_COMMANDS"/);
  assert.match(app, /Cargando catálogo real/);
  assert.match(app, /modo local no se activa automáticamente/);
  assert.match(app, /ui\.setIndicators\(state\);\s*updateRemoteReadiness\(\)/);
  assert.match(controller, /'catalogValid', 'calibrated'/);
  assert.doesNotMatch(controller, /userConsent|noOtherControllers|deviceConfirmed/);
});

test('CV-06.3.12 diferencia habilitación automática, deshabilitación y DETENER manual', async () => {
  const html = await readFile(new URL('index.html', root), 'utf8');
  const app = await readFile(new URL('assets/js/app.js', root), 'utf8');
  const controller = await readFile(new URL('assets/js/command-controller.js', root), 'utf8');
  assert.match(html, />Habilitar control<\/button>/);
  assert.match(html, />Deshabilitar control<\/button>/);
  assert.match(app, /controller\.autoArm\('calibración completada'\)/);
  assert.match(app, /controller\.disable\('control deshabilitado por el usuario'\)/);
  assert.match(app, /controller\.manualStop\(\)/);
  assert.match(controller, /awaitNeutral/);
  assert.match(controller, /autoArmConsumed/);
  assert.match(controller, /DETENER manual de seguridad/);
});
