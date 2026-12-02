/*
 * Fixture local: instala respuestas simuladas antes de cargar el HTML y los
 * módulos reales. No forma parte del flujo de producción ni contiene secretos.
 */
const source = await fetch('/index.html').then((response) => response.text());
const appScript = '<script type="module" src="./assets/js/app.js"></script>';
if (!source.includes(appScript)) throw new Error('index.html no contiene el módulo real de aplicación');
const withAbsoluteAssets = source
  .replaceAll('href="./assets/', 'href="/assets/')
  .replaceAll('src="./assets/', 'src="/assets/');
const absoluteAppScript = appScript.replace('src="./assets/', 'src="/assets/');
const withMock = withAbsoluteAssets.replace(
  absoluteAppScript,
  '<script src="/tests/browser-mock.js"></script>' + absoluteAppScript,
);
document.open();
document.write(withMock);
document.close();
