import test from 'node:test';
import assert from 'node:assert/strict';
import { sample } from '../src/examples.js';
import { fromJSON, fromCSV, toCSV, calendar } from '../src/exchange.js';
import { minute, validate } from '../src/model.js';

test('strict schema rejects partial data, extra fields, ambiguous references and rolled dates', () => {
  for (const corrupt of [
    (e) => delete e.shifts,
    (e) => (e.version = 2),
    (e) => (e.offsetMinutes = 841),
    (e) => (e.travelMinutes = -1),
    (e) => (e.people[0].unknown = ''),
    (e) => e.people.push(e.people[0]),
    (e) => (e.shifts[0].id = '0'),
    (e) => (e.shifts[0].seats[0].person = 'ghost'),
    (e) => (e.shifts[0].seats[0].pinned = 1),
    (e) => (e.shifts[0].end = e.shifts[0].start),
    (e) => (e.people[0].preferred = ['none']),
    (e) => (e.people[0].name = '\u000d=SUM(1)'),
    (e) => (e.people[0].name = '\ud800'),
    (e) => (e.people[0].available[0].start = '2027-02-29T09:00'),
    (e) => (e.title = ' X'),
  ]) {
    const e = sample();
    corrupt(e);
    assert.throws(() => fromJSON(JSON.stringify(e)));
  }
  for (const text of ['{', 'null', '[]', '{"version":2,"versi\\u006fn":1}', '{"__proto__":{}}'])
    assert.throws(() => fromJSON(text));
  assert.ok(Number.isNaN(minute('2027-09-18T24:00')));
  assert.ok(Number.isNaN(minute('2027-09-18T09:00Z')));
  assert.ok(Number.isFinite(minute('2028-02-29T12:00')));
});

test('JSON checks the spelling of integer tokens before accepting rounded values', () => {
  const e = sample();
  e.title = 'Edition "1.0000000000000001" · 1e-999 · -0';
  e.offsetMinutes = -720;
  e.travelMinutes = 0;
  const text = JSON.stringify(e);
  assert.deepEqual(fromJSON(text), e);
  for (const [field, token] of [
    ['version', '1.0000000000000001'],
    ['version', '0.99999999999999999'],
    ['offsetMinutes', '-720.00000000000001'],
    ['travelMinutes', '1e-999'],
    ['travelMinutes', '-0'],
    ['limitMinutes', '480.0'],
    ['limitMinutes', '48E+1'],
  ]) {
    const raw = text.replace(new RegExp('"' + field + '":-?[0-9]+'), '"' + field + '":' + token);
    // All of these tokens currently convert to an in-range integer in JavaScript.
    assert.doesNotThrow(() => validate(JSON.parse(raw)));
    assert.throws(() => fromJSON(raw), field + ' = ' + token);
  }
});

test('JSON and CSV round trip multilingual data and neutralize spreadsheet triggers', () => {
  for (const kind of ['blank', 'weekend', 'gap', 'busy']) {
    const e = sample(kind, true);
    e.title = '=SUM("2,3")';
    e.offsetMinutes = -330;
    if (e.people.length) {
      for (const [i, name] of ["'name", "''test", '@a', '＋42', '-900', '\u200b=1', '"quoted"'].entries())
        e.people[i].name = name;
      e.shifts[0].role = '+cmd';
      e.people[0].skills = ['@SUM(1)'];
      e.people[0].preferred = [];
    }
    const csv = toCSV(e);
    assert.ok(csv.includes('"\'=SUM(""2,3"")"'));
    assert.ok(csv.includes('"\'-330"'));
    if (e.people.length) assert.ok(csv.includes('"\'＋42"') && csv.includes('"\'\u200b=1"'));
    assert.deepEqual(fromCSV(csv), e);
    assert.deepEqual(fromJSON(JSON.stringify(e)), e);
    assert.deepEqual(fromCSV(csv.replaceAll('\r\n', '\n')), e);
  }
});

test('CSV refuses malformed quotes, missing columns, unknown fields and inconsistent seat records', () => {
  const csv = toCSV(sample());
  for (const changed of [
    csv.slice(0, -4),
    csv.replace('"id",', ''),
    csv.replace('"event",""', '"event","lost"'),
    csv.replace('"person","v1"', '"person",v"1'),
    csv + '\r\n',
    csv.replace('"seat","s1"', '"seat","s5"'),
    csv.replace('"1","v1","0"', '"2","v1","0"'),
    csv.replace('"person","v1"', '"person","xx"'),
  ])
    assert.throws(() => fromCSV(changed));
});

test('ICS is UTC, private per volunteer, escaped, and folded by octet without splitting UTF-8', () => {
  const e = validate(sample('weekend', true));
  e.title = '花'.repeat(60);
  e.shifts[0].venue = '墨,香;廳\\A';
  e.offsetMinutes = 600;
  const s = calendar(e, 'v1', 0);
  assert.ok(s.includes('DTSTART:20270917T230000Z'));
  assert.ok(s.includes('LOCATION:墨\\,香\\;廳\\\\A'));
  assert.equal(s.split('BEGIN:VEVENT').length - 1, 4);
  assert.ok(s.split('\r\n').every((line) => Buffer.byteLength(line) <= 75));
  assert.ok(!s.includes('Briar') && !s.includes('absent'));
  assert.throws(() => calendar(e, 'ghost'));
});
