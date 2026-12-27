import test from 'node:test';
import assert from 'node:assert/strict';
import { sample } from '../src/examples.js';
import { assign, flatten, minute, formatLocal } from '../src/model.js';
import { inspect, solve, cost } from '../src/scheduler.js';
import { Session } from '../src/session.js';

test('two call-outs trigger a three-seat chain and an independent relief', () => {
  const event = sample(),
    before = structuredClone(event);
  const result = solve(event);
  assert.deepEqual(result.ids.slice(0, 4), ['v2', 'v3', 'v4', 'v6']);
  assert.deepEqual(result.score.slice(0, 2), [0, 4]);
  assert.equal(inspect(assign(event, result.ids)).covered, 80);
  assert.deepEqual(event, before);
  assert.deepEqual(solve(event), result);
  assert.equal(solve(sample('gap')).score[0], 2);
  assert.equal(solve(sample('busy'), 'build').score[0], 0);
});

test('pins include held vacancies and remain visible even when impossible', () => {
  const e = sample();
  for (const s of e.shifts) for (const seat of s.seats) seat.pinned = true;
  e.shifts[3].seats[0].person = null;
  const result = solve(e, 'build');
  assert.deepEqual(assign(e, result.ids), e);
  assert.equal(inspect(e).issues[0][0].code, 'away');
  assert.equal(result.score[0], 1);
  result.ids[0] = null;
  assert.throws(() => assign(e, result.ids), /pinned/);
});

test('half-open boundaries, merged availability, cap and exact venue buffer', () => {
  const e = sample();
  const a = e.shifts[0],
    b = e.shifts[1],
    p = e.people[0];
  e.shifts = [a, b];
  p.skills.push(b.role);
  p.absent = [{ start: '2027-09-18T08:00', end: a.start }];
  p.available = [
    { start: a.start, end: '2027-09-18T10:00' },
    { start: '2027-09-18T10:00', end: '2027-09-18T16:00' },
  ];
  assert.equal(inspect(e).issues[0].length, 0);
  const codes = () =>
    inspect(e)
      .reasons(1, p.id)
      .map((x) => x.code);
  assert.deepEqual(codes(), ['overlap']);
  b.start = '2027-09-18T11:14';
  b.end = '2027-09-18T13:15';
  assert.deepEqual(codes(), ['travel']);
  b.start = '2027-09-18T11:15';
  assert.deepEqual(codes(), []);
  p.limitMinutes = 239;
  assert.deepEqual(codes(), ['cap']);
  p.limitMinutes = 240;
  b.start = a.end;
  b.end = '2027-09-18T13:00';
  b.venue = a.venue;
  assert.deepEqual(codes(), []);
});

test('cancel, edited revision, undo, redo and competing requests invalidate proposals', () => {
  const s = new Session(sample()),
    result = solve(s.event);
  const a = s.begin('repair'),
    b = s.begin('repair');
  assert.equal(s.receive(a, result), false);
  s.cancel();
  assert.equal(s.receive(b, result), false);
  const c = s.begin('repair');
  s.commit(sample('gap'), 'load');
  s.undo();
  assert.equal(s.receive(c, result), false);
  assert.ok(s.receive(s.begin('repair'), result));
  const plan = s.plan;
  s.redo();
  assert.throws(() => s.apply(plan), /stale/);
  s.undo();
  s.receive(s.begin('repair'), result);
  s.apply(s.plan);
  assert.equal(inspect(s.event).conflicts, 0);
  s.undo();
  assert.equal(inspect(s.event).conflicts, 2);
  s.redo();
  assert.equal(inspect(s.event).conflicts, 0);
});

let seed = 156687;
const rnd = (n) => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % n;
function randomEvent(count, volunteers) {
  const e = sample('blank'),
    t = minute('2027-09-18T09:00');
  const range = (start, d) => ({ start: formatLocal(t + start), end: formatLocal(t + start + d) });
  for (let i = 0; i < volunteers; i++) {
    const skills = rnd(3) ? ['a', 'b'] : ['a'];
    e.people.push({
      id: 'p' + i,
      name: 'V' + i,
      limitMinutes: 60 * (1 + rnd(6)),
      skills,
      preferred: [skills[rnd(skills.length)]],
      available: [range(0, 480)],
      absent: rnd(3) ? [] : [range(rnd(8) * 60, 60)],
    });
  }
  for (let i = 0; i < count; i++)
    e.shifts.push({
      id: 's' + i,
      role: rnd(3) ? 'a' : 'b',
      venue: rnd(3) ? 'A' : 'B',
      ...range(30 * rnd(14), 30 * (1 + rnd(3))),
      seats: [{ person: rnd(3) ? 'p' + rnd(volunteers) : null, pinned: rnd(7) === 0 }],
    });
  return e;
}

// Independent enumeration, including its own feasibility and scoring logic.
// The generated instances have exactly one availability interval per person.
function oracle(e, mode) {
  const choices = e.shifts.map((s) =>
    s.seats[0].pinned ? [s.seats[0].person] : [null, ...e.people.map((p) => p.id)],
  );
  const ids = [];
  let best;
  function visit(i) {
    if (i < choices.length) {
      for (const id of choices[i]) {
        ids[i] = id;
        visit(i + 1);
      }
      return;
    }
    let fairness = 0,
      prefs = 0;
    for (const p of e.people) {
      const jobs = e.shifts.filter((s, k) => ids[k] === p.id);
      let minutes = 0;
      for (const s of jobs) {
        const duration = minute(s.end) - minute(s.start);
        minutes += duration;
        if (!p.preferred.includes(s.role)) prefs += duration;
        if (s.seats[0].pinned) continue;
        if (!p.skills.includes(s.role) || s.end > p.available[0].end || s.start < p.available[0].start)
          return;
        if (p.absent.some((r) => s.start < r.end && s.end > r.start)) return;
        for (const j of jobs)
          if (j !== s) {
            const gap = s.start < j.start ? minute(j.start) - minute(s.end) : minute(s.start) - minute(j.end);
            if (gap < (s.venue === j.venue ? 0 : e.travelMinutes)) return;
          }
      }
      if (minutes > p.limitMinutes && jobs.some((s) => !s.seats[0].pinned)) return;
      fairness += minutes ** 2;
    }
    const score = [
      ids.filter((x) => !x).length,
      mode === 'repair' ? ids.filter((x, k) => e.shifts[k].seats[0].person !== x).length : 0,
      fairness,
      prefs,
    ];
    const diff = best && score.findIndex((v, k) => v !== best[k]);
    if (!best || (diff >= 0 && score[diff] < best[diff])) best = score;
  }
  visit(0);
  return best;
}

test('small exact plans match independent brute force for both objectives', () => {
  for (let trial = 0; trial < 70; trial++) {
    const e = randomEvent(5, 3);
    for (const mode of ['build', 'repair']) {
      const result = solve(e, mode);
      assert.ok(result.exact);
      assert.deepEqual(result.score, oracle(e, mode));
    }
  }
});

test('randomized larger plans obey pins, qualifications, windows, limits and travel', () => {
  for (let trial = 0; trial < 26; trial++) {
    const e = randomEvent(28, 9);
    const mode = trial % 2 ? 'build' : 'repair';
    const result = solve(e, mode);
    const a = inspect(assign(e, result.ids));
    assert.deepEqual(result.score, cost(e, result.ids, mode));
    assert.ok(a.issues.every((list, i) => a.slots[i].pinned || list.length === 0));
    assert.deepEqual(result, solve(e, mode));
  }
});

test('bounded search at 600 seats and 200 volunteers, including unreachable roles', () => {
  const e = randomEvent(600, 200);
  for (const s of e.shifts.slice(-10)) {
    s.role = 'rare';
    s.seats[0].pinned = false;
  }
  const a = solve(e);
  assert.equal(a.ids.length, 600);
  assert.ok(a.ids.slice(-10).every((x) => x === null));
  assert.ok(!a.exact && a.steps < 81000);
  const b = inspect(assign(e, a.ids));
  assert.ok(b.issues.every((list, i) => b.slots[i].pinned || !list.length));
  assert.equal(flatten(e).length, 600);
});

test('the bounded branch can evict two incumbents when both greedy starts miss the chain', () => {
  const e = sample();
  // Force the scarce screen-print seat to the end of chronological insertion.
  const first = e.shifts.shift();
  e.shifts.splice(2, 0, first);
  // Both incumbents are taken by the time this vacancy is considered.
  const plan = solve(e);
  assert.equal(plan.exact, false);
  assert.ok(plan.steps > 0);
  assert.deepEqual(plan.score.slice(0, 2), [0, 4]);
  assert.deepEqual(plan.ids.slice(0, 4), ['v3', 'v4', 'v2', 'v6']);
});

test('coverage, disruption, squared workload and preference are distinct priorities', () => {
  const e = sample();
  e.people = e.people.slice(0, 2);
  e.shifts = [e.shifts[0], e.shifts[12]];
  for (const p of e.people) {
    p.absent = [];
    p.skills = ['Screen print', 'Welcome'];
    p.preferred = ['Welcome'];
  }
  e.people[1].preferred = ['Screen print'];
  assert.deepEqual(solve(e).ids, ['v1', 'v1']);
  const fresh = solve(e, 'build');
  assert.deepEqual(fresh.ids.toSorted(), ['v1', 'v2']);
  e.shifts.pop();
  assert.deepEqual(solve(e, 'build').ids, ['v2']);
  e.shifts[0].seats[0] = { person: null, pinned: true };
  assert.deepEqual(solve(e, 'build').ids, [null]);
});

test('an empty event or an entirely unreachable board remains well defined', () => {
  assert.deepEqual(solve(sample('blank')).score, [0, 0, 0, 0]);
  const e = sample();
  for (const p of e.people) p.available = [];
  for (const s of e.shifts) for (const seat of s.seats) seat.pinned = false;
  const x = solve(e);
  assert.equal(x.score[0], 80);
  assert.equal(x.exact, true);
  assert.ok(x.ids.every((id) => id === null));
});
