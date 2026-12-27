import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { sample } from '../src/examples.js';
import { toCSV } from '../src/exchange.js';

async function bundle(entry, define = {}) {
  const { outputFiles } = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'iife',
    target: 'es2022',
    charset: 'utf8',
    minify: true,
    legalComments: 'none',
    define,
  });
  return outputFiles[0].text;
}
const worker = await bundle('src/worker.js');
const app = await bundle('src/app.js', { WORKER_CODE: JSON.stringify(worker) });
const css = await readFile('src/style.css', 'utf8');
const license = await readFile('LICENSE', 'utf8');
const template = await readFile('src/index.html', 'utf8');
const policy = "'sha256-" + createHash('sha256').update(app).digest('base64') + "'";
const html = template
  .replace('SCRIPT_POLICY', () => policy)
  .replace('APP_STYLE', () => css)
  .replace('APP_SCRIPT', () => app)
  .replace('<html lang="en">', () => '<html lang="en">\n<!--\n' + license + '-->');

for (const dir of ['site', 'portable', 'examples']) await mkdir(dir, { recursive: true });
await writeFile('site/index.html', html);
await writeFile('site/.nojekyll', '');
await writeFile('portable/rosterfern.html', html);
for (const kind of ['weekend', 'gap', 'busy'])
  await writeFile('examples/' + kind + '.json', JSON.stringify(sample(kind), null, 2) + '\n');
await writeFile('examples/weekend.csv', toCSV(sample()));
console.log('Portable and Pages HTML · ' + Buffer.byteLength(html) + ' bytes each');
