/** Comprobación mínima de secretos antes de publicar. */
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const IGNORED_DIRS = new Set(['node_modules', '.git', 'docs/evidencias']);
const PATTERNS = [
  { name: 'JWT/password literal', re: /(password|jwt_secret|jwt|secret|api[_-]?key)\s*[:=]\s*['"][^'"]{12,}['"]/i },
  { name: 'Bearer hardcoded', re: /Bearer\s+eyJ[A-Za-z0-9._-]{10,}/ },
  { name: 'AWS key', re: /AKIA[0-9A-Z]{16}/ },
  { name: 'device_token en configuración', re: /device_token\s*[:=]\s*['"][^'"]{8,}['"]/i },
];

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    const rel = relative(ROOT, full).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(rel)) files.push(...await walk(full));
    } else if (['.js', '.mjs', '.json', '.html', '.css', '.md'].includes(extname(entry.name))) {
      files.push(full);
    }
  }
  return files;
}

let findings = 0;
for (const file of await walk(ROOT)) {
  const text = await readFile(file, 'utf8');
  for (const pattern of PATTERNS) {
    if (pattern.re.test(text)) {
      console.error(`[SECRETO POSIBLE] ${pattern.name}: ${relative(ROOT, file)}`);
      findings += 1;
    }
  }
}
console.log(findings === 0 ? 'OK: no se detectaron patrones de secretos.' : `Se detectaron ${findings} patrones; revisar antes de publicar.`);
process.exitCode = findings === 0 ? 0 : 1;
