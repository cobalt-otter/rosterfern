import { flatten, minute, validate } from './model.js';

const earlier = (a, b) => a.start - b.start || a.end - b.end;
const overlap = (a, b) => a.start < b.end && b.start < a.end;
function windows(ranges) {
  const merged = [];
  for (const range of ranges.map((r) => ({ start: minute(r.start), end: minute(r.end) })).sort(earlier)) {
    const prev = merged.at(-1);
    if (prev && prev.end >= range.start) prev.end = Math.max(prev.end, range.end);
    else merged.push(range);
  }
  return merged;
}
function profile(person) {
  return {
    ...person,
    available: windows(person.available),
    absent: windows(person.absent),
    skills: new Set(person.skills),
    preferred: new Set(person.preferred),
  };
}
function staticIssues(p, slot) {
  const reasons = [];
  if (!p.skills.has(slot.shift.role)) reasons.push({ code: 'skill' });
  if (!p.available.some((r) => r.start <= slot.start && slot.end <= r.end)) reasons.push({ code: 'outside' });
  for (const r of p.absent) if (overlap(r, slot)) reasons.push({ code: 'away', range: r });
  return reasons;
}
function clash(a, b, travel) {
  if (overlap(a, b)) return 'overlap';
  if (a.shift.venue !== b.shift.venue && Math.max(b.start - a.end, a.start - b.end) < travel) return 'travel';
  return null;
}

// Use the same predicates for the board, manual choices and the search.
export function inspect(event) {
  const slots = flatten(event);
  const people = new Map(event.people.map((p) => [p.id, { ...profile(p), tasks: [], minutes: 0 }]));
  slots.forEach((s, i) => {
    if (s.person) {
      const p = people.get(s.person);
      p.minutes += s.duration;
      p.tasks.push(i);
    }
  });
  function reasons(i, id) {
    const p = people.get(id),
      slot = slots[i],
      result = staticIssues(p, slot);
    const load = p.minutes + (slot.person === id ? 0 : slot.duration);
    if (load > p.limitMinutes) result.push({ code: 'cap', load, limit: p.limitMinutes });
    for (const j of p.tasks)
      if (i !== j) {
        const code = clash(slot, slots[j], event.travelMinutes);
        if (code)
          result.push({
            code,
            other: j,
            gap: Math.max(slot.start - slots[j].end, slots[j].start - slot.end),
            required: event.travelMinutes,
          });
      }
    return result;
  }
  const issues = slots.map((s, i) => (s.person ? reasons(i, s.person) : []));
  const gaps = slots.filter((s) => !s.person).length;
  const conflicts = issues.filter((list) => list.length).length;
  return { people, slots, reasons, issues, gaps, conflicts, covered: slots.length - gaps - conflicts };
}

function compare(a, b) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}
const penalty = (p, s) => (p.preferred.size && !p.preferred.has(s.shift.role) ? s.duration : 0);

// The cost is lexicographic. Building afresh removes the edit cost entirely.
export function cost(event, ids, mode = 'repair') {
  const slots = flatten(event);
  const people = new Map(event.people.map((p) => [p.id, { ...profile(p), minutes: 0 }]));
  let gaps = 0,
    edits = 0,
    prefs = 0;
  slots.forEach((s, i) => {
    const id = ids[i];
    if (!id) gaps++;
    else {
      const p = people.get(id);
      p.minutes += s.duration;
      prefs += penalty(p, s);
    }
    if (mode === 'repair' && s.person !== id) edits++;
  });
  return [gaps, edits, [...people.values()].reduce((n, p) => n + p.minutes ** 2, 0), prefs];
}

export function solve(event, mode = 'repair') {
  validate(event);
  if (!['repair', 'build'].includes(mode)) throw new Error('Unknown mode');
  const repair = mode === 'repair';
  const slots = flatten(event),
    people = event.people.map(profile);
  const index = new Map(people.map((p, i) => [p.id, i]));
  const base = slots.map((s) => index.get(s.person) ?? -1);
  const owner = slots.map(() => -1);
  const jobs = people.map(() => new Set()),
    loads = people.map(() => 0);
  const score = [slots.length, repair ? base.filter((i) => i >= 0).length : 0, 0, 0];
  function change(i, p) {
    const prev = owner[i],
      s = slots[i];
    function update(who, sign) {
      if (who < 0) return;
      score[0] -= sign;
      score[2] -= loads[who] ** 2;
      loads[who] += sign * s.duration;
      score[2] += loads[who] ** 2;
      score[3] += sign * penalty(people[who], s);
      if (sign > 0) jobs[who].add(i);
      else jobs[who].delete(i);
    }
    update(prev, -1);
    update(p, 1);
    if (repair) score[1] += Number(p !== base[i]) - Number(prev !== base[i]);
    owner[i] = p;
  }
  const free = [];
  slots.forEach((s, i) => {
    if (s.pinned) change(i, base[i]);
    else free.push(i);
  });
  function fits(i, p) {
    if (loads[p] + slots[i].duration > people[p].limitMinutes) return false;
    for (const j of jobs[p]) if (clash(slots[i], slots[j], event.travelMinutes)) return false;
    return true;
  }
  // Pins are fixed even if mutually inconsistent. Additional work may never
  // worsen such a conflict. Their load and travel constraints still count.
  const pool = slots.map(() => []);
  let product = 1;
  for (const i of free) {
    people.forEach((p, k) => {
      if (!staticIssues(p, slots[i]).length && fits(i, k)) pool[i].push(k);
    });
    product = Math.min(250001, product * (pool[i].length + 1));
  }
  free.sort((i, j) => pool[i].length - pool[j].length || earlier(slots[i], slots[j]) || i - j);
  function rank(i, a, b) {
    return (
      (repair && Number(b === base[i]) - Number(a === base[i])) ||
      loads[a] - loads[b] ||
      penalty(people[a], slots[i]) - penalty(people[b], slots[i]) ||
      a - b
    );
  }
  function greedy(order, keep) {
    if (keep)
      for (const i of order) {
        if (pool[i].includes(base[i]) && fits(i, base[i])) change(i, base[i]);
      }
    for (const i of order)
      if (owner[i] < 0) {
        let pick = -1;
        for (const p of pool[i]) if ((pick < 0 || rank(i, p, pick) < 0) && fits(i, p)) pick = p;
        if (pick >= 0) change(i, pick);
      }
  }
  let best = [...owner],
    bound = [...score],
    steps = 0;
  function save() {
    if (compare(score, bound) < 0) {
      best = [...owner];
      bound = [...score];
    }
  }
  function restore(snapshot) {
    for (const i of free) if (owner[i] !== snapshot[i]) change(i, snapshot[i]);
  }
  const empty = [...owner];
  greedy(free, repair);
  save();
  const variable = free.filter((i) => pool[i].length);
  const exact = product <= 250000;
  if (exact) {
    restore(empty);
    function visit(k) {
      steps++;
      if (score[0] - (variable.length - k) > bound[0]) return;
      if (k === variable.length) return save();
      const i = variable[k];
      for (const p of pool[i])
        if (fits(i, p)) {
          change(i, p);
          visit(k + 1);
          change(i, -1);
        }
      visit(k + 1);
    }
    visit(0);
  } else {
    restore(empty);
    greedy(
      [...free].sort((a, b) => earlier(slots[a], slots[b]) || a - b),
      false,
    );
    save();
    restore(best);
    // Try displacement chains. Every step places a person and frees at most
    // one of their existing seats. Roll back every speculative branch.
    const budget = 80000;
    const active = new Set();
    function augment(i, depth, stop) {
      active.add(i);
      const candidates = [...pool[i]].sort((a, b) => rank(i, a, b));
      for (const p of candidates) {
        if (++steps > stop) break;
        const blocked = [];
        for (const j of jobs[p]) if (clash(slots[i], slots[j], event.travelMinutes)) blocked.push(j);
        if (blocked.length > 1) continue;
        const over = loads[p] + slots[i].duration - people[p].limitMinutes;
        if (!blocked.length && over <= 0) {
          change(i, p);
          save();
          change(i, -1);
          continue;
        }
        if (depth >= 5) continue;
        const choices = blocked.length ? blocked : [...jobs[p]].sort((a, b) => a - b);
        for (const j of choices) {
          if (++steps > stop) break;
          if (active.has(j) || slots[j].pinned || slots[j].duration < over) continue;
          change(j, -1);
          change(i, p);
          augment(j, depth + 1, stop);
          change(i, -1);
          change(j, p);
        }
      }
      active.delete(i);
    }
    for (let pass = 0; pass < 2 && steps < budget; pass++) {
      const gaps = variable.filter((i) => owner[i] < 0);
      const share = Math.max(1, Math.floor((budget - steps) / Math.max(1, gaps.length)));
      for (const i of gaps) {
        if (steps >= budget) break;
        augment(i, 0, Math.min(budget, steps + share));
        restore(best);
      }
      // Single-seat descent, including preference tie-breaks.
      for (const i of variable)
        if (owner[i] >= 0) {
          change(i, -1);
          for (const p of pool[i])
            if (fits(i, p)) {
              change(i, p);
              save();
              change(i, -1);
            }
          change(i, best[i]);
        }
    }
  }
  const ids = best.map((p) => people[p]?.id ?? null);
  return { ids, score: bound, exact, steps, mode };
}
