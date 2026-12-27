import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { sample } from '../src/examples.js';
import { fromJSON, fromCSV } from '../src/exchange.js';

const read = (file) => readFile(file, 'utf8');

test('portable and site have the same inline script, CSP digest and license', async () => {
  const html = await read('portable/rosterfern.html');
  assert.equal(html, await read('site/index.html'));
  assert.ok(html.includes(await read('LICENSE')));
  assert.ok(html.includes("connect-src 'none'"));
  assert.doesNotMatch(html, /<(?:script|img|iframe)\b[^>]*\bsrc\s*=/i);
  const scripts = [...html.matchAll(/<script>([\s\S]+?)<\/script>/g)];
  assert.equal(scripts.length, 1);
  const hash = createHash('sha256').update(scripts[0][1]).digest('base64');
  assert.ok(html.includes("script-src 'sha256-" + hash + "'"));
});

test('both format guides and all downloadable examples contain loadable events', async () => {
  for (const guide of ['docs/format.md', 'docs/format.zh-CN.md']) {
    const text = await read(guide);
    assert.equal(fromJSON(text.split('```json')[1].split('```')[0]).people.length, 1);
  }
  for (const kind of ['weekend', 'gap', 'busy']) {
    assert.deepEqual(fromJSON(await read('examples/' + kind + '.json')), sample(kind));
  }
  assert.deepEqual(fromCSV(await read('examples/weekend.csv')), sample());
});
