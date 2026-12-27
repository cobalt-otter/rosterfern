import { check, minute, validate, MAX_BYTES } from './model.js';

const encoder = new TextEncoder();
function readable(text) {
  check(encoder.encode(text).length <= MAX_BYTES, 'file', 'size');
  return text.replace(/^\uFEFF/, '');
}
export function fromJSON(input) {
  const text = readable(input);
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    check(false, 'JSON', 'syntax');
  }
  // JSON.parse checks syntax but rounds numbers and keeps only the last
  // value of duplicate keys. Scan original tokens, skipping quoted text.
  const stack = [];
  for (const match of text.matchAll(/"(?:[^"\\]|\\.)*"\s*:?|[{}]|-?\d[\d.eE+-]*/g)) {
    const token = match[0];
    if (token === '{') stack.push(new Set());
    else if (token === '}') stack.pop();
    else if (token.endsWith(':')) {
      const key = JSON.parse(token.slice(0, -1));
      check(!stack.at(-1).has(key), 'JSON', 'duplicate');
      stack.at(-1).add(key);
    } else if (token[0] !== '"') {
      check(/^(?:0|-?[1-9]\d*)$/.test(token), 'JSON', 'integer');
    }
  }
  return validate(value);
}

const columns = [
  'type',
  'id',
  'name',
  'offsetMinutes',
  'travelMinutes',
  'limitMinutes',
  'skills',
  'preferred',
  'start',
  'end',
  'venue',
  'role',
  'seat',
  'person',
  'pinned',
];
// Escape Excel formula triggers, full-width variants, and the escape itself.
const unsafe = /^[\s\p{Cf}]*[=+\-@＝＋－＠']/u;
function quote(value) {
  const s = String(value ?? '');
  return '"' + (unsafe.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"';
}
export function toCSV(e) {
  validate(e);
  const rows = [columns];
  const add = (row) => rows.push(columns.map((k) => row[k]));
  add({ type: 'event', name: e.title, offsetMinutes: e.offsetMinutes, travelMinutes: e.travelMinutes });
  for (const p of e.people) {
    add({
      type: 'person',
      id: p.id,
      name: p.name,
      limitMinutes: p.limitMinutes,
      skills: p.skills.join('|'),
      preferred: p.preferred.join('|'),
    });
    for (const type of ['available', 'absent']) for (const span of p[type]) add({ type, id: p.id, ...span });
  }
  for (const shift of e.shifts)
    shift.seats.forEach((a, i) =>
      add({
        type: 'seat',
        ...shift,
        seat: i + 1,
        person: a.person,
        pinned: a.pinned ? 1 : 0,
      }),
    );
  return '\ufeff' + rows.map((row) => row.map(quote).join(',')).join('\r\n') + '\r\n';
}

function records(text) {
  const rows = [];
  let i = 0;
  while (i < text.length) {
    const row = [],
      path = 'CSV[' + (rows.length + 1) + ']';
    check(rows.length < 13602, path, 'count');
    while (true) {
      let s = '';
      if (text[i] === '"') {
        i++;
        while (true) {
          const q = text.indexOf('"', i);
          check(q !== -1, path, 'syntax');
          s += text.slice(i, q);
          i = q + 1;
          if (text[i] !== '"') break;
          s += '"';
          i++;
        }
      } else {
        const start = i;
        while (i < text.length && !',\r\n"'.includes(text[i])) i++;
        s = text.slice(start, i);
      }
      row.push(s.startsWith("'") && unsafe.test(s.slice(1)) ? s.slice(1) : s);
      if (text[i] !== ',') break;
      check(row.length < columns.length, path, 'columns');
      i++;
    }
    check(row.length === columns.length, path, 'columns');
    rows.push(row);
    if (i === text.length) break;
    if (text[i] === '\r') i++;
    check(text[i] === '\n', path, 'syntax');
    i++;
  }
  return rows;
}
export function fromCSV(input) {
  const [header, ...rows] = records(readable(input));
  check(header && columns.every((c, i) => c === header[i]), 'CSV', 'columns');
  check(rows[0]?.[0] === 'event', 'CSV[2]', 'missing');
  const e = { version: 1, people: [], shifts: [] };
  const people = new Map(),
    shifts = new Map();
  for (const [n, cells] of rows.entries()) {
    const path = 'CSV[' + (n + 2) + ']';
    const row = Object.fromEntries(columns.map((k, i) => [k, cells[i]]));
    const { type, id, name, start, end, venue, role } = row;
    function only(names) {
      const allowed = ['type', ...names.split(' ')];
      for (const k of columns) check(!row[k] || allowed.includes(k), path + '.' + k, 'unknown');
    }
    function number(k) {
      check(/^-?(0|[1-9]\d*)$/.test(row[k]), path + '.' + k, 'range');
      return Number(row[k]);
    }
    if (type === 'event' && n === 0) {
      only('name offsetMinutes travelMinutes');
      Object.assign(e, {
        title: name,
        offsetMinutes: number('offsetMinutes'),
        travelMinutes: number('travelMinutes'),
      });
    } else if (type === 'person') {
      only('id name limitMinutes skills preferred');
      const p = {
        id,
        name,
        limitMinutes: number('limitMinutes'),
        available: [],
        absent: [],
        skills: row.skills ? row.skills.split('|') : [],
        preferred: row.preferred ? row.preferred.split('|') : [],
      };
      e.people.push(p);
      people.set(id, p);
    } else if (type === 'available' || type === 'absent') {
      only('id start end');
      check(people.has(id), path + '.id', 'reference');
      people.get(id)[type].push({ start, end });
    } else if (type === 'seat') {
      only('id start end venue role seat person pinned');
      if (!shifts.has(id)) {
        const shift = { id, start, end, venue, role, seats: [] };
        e.shifts.push(shift);
        shifts.set(id, shift);
      }
      const shift = shifts.get(id);
      check(
        ['start', 'end', 'venue', 'role'].every((k) => shift[k] === row[k]),
        path,
        'mismatch',
      );
      check(number('seat') === shift.seats.length + 1, path + '.seat', 'order');
      check(['0', '1'].includes(row.pinned), path + '.pinned', 'range');
      shift.seats.push({ person: row.person || null, pinned: row.pinned === '1' });
    } else check(false, path + '.type', 'unknown');
  }
  return validate(e);
}

function escapeICal(s) {
  return s.replace(/[\\,;]/g, (c) => '\\' + c);
}
function utc(ms) {
  return new Date(ms)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}
function fold(line) {
  let result = '',
    length = 0;
  for (const c of line) {
    const bytes = encoder.encode(c).length;
    if (length + bytes > 75) {
      result += '\r\n ';
      length = 1;
    }
    result += c;
    length += bytes;
  }
  return result;
}
export function calendar(e, id, now = Date.now()) {
  validate(e);
  check(
    e.people.some((p) => p.id === id),
    'person',
    'reference',
  );
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//RosterFern//Volunteer shifts 1.0//EN',
    'CALSCALE:GREGORIAN',
  ];
  const stamp = (local) => utc((minute(local) - e.offsetMinutes) * 60000);
  for (const s of e.shifts)
    s.seats.forEach((a, i) => {
      if (a.person !== id) return;
      lines.push(
        'BEGIN:VEVENT',
        'UID:' + encodeURIComponent(e.title) + '/' + id + '/' + s.id + '/' + i + '@rosterfern.invalid',
        'DTSTAMP:' + utc(now),
        'DTSTART:' + stamp(s.start),
        'DTEND:' + stamp(s.end),
        'SUMMARY:' + escapeICal(e.title + ' · ' + s.role),
        'LOCATION:' + escapeICal(s.venue),
        'END:VEVENT',
      );
    });
  return lines.map(fold).join('\r\n') + '\r\n';
}
