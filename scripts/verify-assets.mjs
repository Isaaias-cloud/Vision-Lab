/** Verifica versiones/hashes de assets fijados (modelo y WASM). */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const EXPECTED = Object.freeze({
  'assets/models/hand_landmarker.task': 'fbc2a30080c3c557',
  'assets/wasm/vision_wasm_internal.js': '4a97e2520ba506c6',
  'assets/wasm/vision_wasm_internal.wasm': 'f00ec4731faa23b3',
  'assets/wasm/vision_wasm_nosimd_internal.js': '927def7b465c51b8',
  'assets/wasm/vision_wasm_nosimd_internal.wasm': '3821ea9b1f7fb8c5',
});

let ok = true;
for (const [file, prefix] of Object.entries(EXPECTED)) {
  const buffer = await readFile(ROOT + file);
  const hash = createHash('sha256').update(buffer).digest('hex').slice(0, 16);
  const matches = hash === prefix;
  console.log(`${matches ? 'OK ' : 'BAD'} ${file} sha256:${hash}`);
  if (!matches) ok = false;
}
process.exitCode = ok ? 0 : 1;
