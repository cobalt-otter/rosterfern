// All intervals are half-open. These are wall-clock minutes on one fixed-offset timeline.
export const MAX_BYTES = 6_000_000;
export const MAX_SEATS = 600;
export const formatLocal = (minute) => new Date(minute * 60000).toISOString().slice(0, 16);
export function minute(value) {
  if (typeof value !== 'string' || !/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(value)) return NaN;
  const n = Date.parse(value + ':00Z') / 60000;
  return Number.isFinite(n) && formatLocal(n) === value ? n : NaN;
}

export function check(ok, field, why = 'invalid') {
  if (!ok) throw Object.assign(new Error(field + ' · ' + why), { field, why });
}
function shape(obj, path, keys) {
  check(obj && typeof obj === 'object' && !Array.isArray(obj), path);
  const expected = keys.split(' ');
  for (const key of expected) check(Object.hasOwn(obj, key), path + '.' + key, 'missing');
  for (const key of Object.keys(obj)) check(expected.includes(key), path + '.' + key, 'unknown');
}
function str(s, path, max = 80) {
  check(
    typeof s === 'string' &&
      s.trim() === s &&
      s.length &&
      s.length <= max &&
      !/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069\ufeff]/u.test(s),
    path,
    'text',
  );
}
function int(v, path, min, max) {
  check(Number.isSafeInteger(v) && v >= min && v <= max, path, 'range');
}
function array(a, path, min, max) {
  check(Array.isArray(a) && a.length >= min && a.length <= max, path, 'count');
}
function identifier(id, path, ids) {
  check(typeof id === 'string' && /^[A-Za-z][\w-]{0,31}$/.test(id), path, 'id');
  check(!ids.has(id), path, 'duplicate');
  ids.add(id);
}
function role(s, path) {
  str(s, path, 40);
  check(!s.includes('|'), path, 'role');
}
function span(o, path) {
  const start = minute(o.start),
    end = minute(o.end);
  check(Number.isFinite(start) && Number.isFinite(end) && end > start, path, 'interval');
}

export function validate(event) {
  shape(event, '$', 'version title offsetMinutes travelMinutes people shifts');
  check(event.version === 1, 'version', 'version');
  str(event.title, 'title');
  int(event.offsetMinutes, 'offsetMinutes', -720, 840);
  int(event.travelMinutes, 'travelMinutes', 0, 240);
  array(event.people, 'people', 0, 200);
  array(event.shifts, 'shifts', 0, MAX_SEATS);
  const people = new Set(),
    shifts = new Set();
  for (const [i, p] of event.people.entries()) {
    const path = 'people[' + i + ']';
    shape(p, path, 'id name limitMinutes skills preferred available absent');
    identifier(p.id, path + '.id', people);
    str(p.name, path + '.name');
    int(p.limitMinutes, path + '.limitMinutes', 0, 43200);
    for (const key of ['skills', 'preferred']) {
      const roles = p[key];
      array(roles, path + '.' + key, 0, 32);
      for (const name of roles) role(name, path + '.' + key);
      check(new Set(roles).size === roles.length, path + '.' + key, 'duplicate');
    }
    check(
      p.preferred.every((r) => p.skills.includes(r)),
      path + '.preferred',
      'subset',
    );
    for (const key of ['available', 'absent']) {
      array(p[key], path + '.' + key, 0, 32);
      for (const [j, o] of p[key].entries()) {
        const field = path + '.' + key + '[' + j + ']';
        shape(o, field, 'start end');
        span(o, field);
      }
    }
  }
  let seats = 0;
  for (const [i, s] of event.shifts.entries()) {
    const path = 'shifts[' + i + ']';
    shape(s, path, 'id venue role start end seats');
    identifier(s.id, path + '.id', shifts);
    str(s.venue, path + '.venue');
    role(s.role, path + '.role');
    span(s, path);
    check(minute(s.end) - minute(s.start) <= 1440, path, 'day');
    array(s.seats, path + '.seats', 1, 20);
    seats += s.seats.length;
    for (const [j, a] of s.seats.entries()) {
      const field = path + '.seats[' + j + ']';
      shape(a, field, 'person pinned');
      check(a.person === null || people.has(a.person), field + '.person', 'reference');
      check(typeof a.pinned === 'boolean', field + '.pinned');
    }
  }
  check(seats <= MAX_SEATS, 'seats', 'count');
  return event;
}

export function freshId(list, prefix) {
  const ids = new Set(list.map((item) => item.id));
  let i = 1;
  while (ids.has(prefix + i)) i++;
  return prefix + i;
}
export function flatten(event) {
  return event.shifts.flatMap((s) =>
    s.seats.map((seat, index) => ({
      shift: s,
      index,
      ...seat,
      start: minute(s.start),
      end: minute(s.end),
      duration: minute(s.end) - minute(s.start),
    })),
  );
}
export function assign(event, ids) {
  const next = structuredClone(event);
  const seats = next.shifts.flatMap((s) => s.seats);
  check(Array.isArray(ids) && seats.length === ids.length, 'plan', 'stale');
  seats.forEach((seat, i) => {
    check(!seat.pinned || seat.person === ids[i], 'plan', 'pinned');
    seat.person = ids[i];
  });
  return validate(next);
}
