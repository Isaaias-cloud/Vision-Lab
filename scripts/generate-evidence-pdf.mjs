/** Genera un PDF minimalista y reproducible a partir de docs/evidencias/informe.txt. */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const source = await readFile(`${ROOT}docs/evidencias/informe.txt`, 'utf8');
const lines = source.split(/\r?\n/);

function ascii(text) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, '?');
}

function escape(text) {
  return ascii(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapLine(line, maxChars = 92) {
  if (line.length === 0) return [''];
  const wrapped = [];
  let remaining = line;
  while (remaining.length > maxChars) {
    let splitAt = remaining.lastIndexOf(' ', maxChars);
    if (splitAt < 1) splitAt = maxChars;
    wrapped.push(remaining.slice(0, splitAt));
    remaining = remaining.slice(splitAt).trimStart();
  }
  wrapped.push(remaining);
  return wrapped;
}

const wrappedLines = lines.flatMap((line) => wrapLine(line));
const perPage = 68;
const pages = [];
for (let i = 0; i < wrappedLines.length; i += perPage) pages.push(wrappedLines.slice(i, i + perPage));

const contentFor = (pageLines) => {
  const body = pageLines.map((line) => `(${escape(line)}) Tj T*`).join('\n');
  return `BT\n/F1 10 Tf\n11 TL\n40 805 Td\n${body}\nET\n`;
};

const objects = [];
objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
const kids = pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ');
objects[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`;
objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
pages.forEach((page, i) => {
  const pageObj = 4 + i * 2;
  const contentObj = pageObj + 1;
  const stream = contentFor(page);
  objects[pageObj] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObj} 0 R >>`;
  objects[contentObj] = `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}endstream`;
});

let pdf = '%PDF-1.4\n';
const offsets = [0];
for (let i = 1; i < objects.length; i += 1) {
  offsets[i] = Buffer.byteLength(pdf, 'latin1');
  pdf += `${i} 0 obj\n${objects[i]}\nendobj\n`;
}
const xrefAt = Buffer.byteLength(pdf, 'latin1');
pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
for (let i = 1; i < objects.length; i += 1) {
  pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
}
pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;

const out = `${ROOT}docs/evidencias/IoT_Vision_Lab_Evidencias.pdf`;
await writeFile(out, Buffer.from(pdf, 'latin1'));
console.log(`PDF generado: ${out} (${pages.length} paginas, ${Buffer.byteLength(pdf, 'latin1')} bytes)`);
