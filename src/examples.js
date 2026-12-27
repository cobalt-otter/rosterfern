// Fictional names, venues and work. The Saturday morning bottleneck is deliberate.
export function sample(kind = 'weekend', zh = false) {
  const pick = (en, cn) => (zh ? cn : en);
  const event = {
    version: 1,
    title: pick('Fernbank Makers’ Weekend', '蕨岸周末手作集市'),
    offsetMinutes: 480,
    travelMinutes: 15,
    people: [],
    shifts: [],
  };
  if (kind === 'blank') return { ...event, title: pick('New event', '新活动') };
  const names =
    'Aster Briar Clover Dove Echo Flint Grove Hazel Iris Juniper Kit Lark Moss Nova Olive Piper Quill Rain Sable Thyme Uma Vale Wren Yarrow'.split(
      ' ',
    );
  const roles = pick(
    [
      'Screen print',
      'Welcome',
      'Map desk',
      'Sound',
      'Stall support',
      'Bookbinding',
      'Wayfinding',
      'Gallery guide',
      'Kids’ crafts',
      'Stage host',
      'Tea stand',
      'Runner',
    ],
    [
      '丝网印刷',
      '迎宾',
      '导览台',
      '音响',
      '摊位协助',
      '书籍装帧',
      '引路',
      '展览讲解',
      '亲子手作',
      '舞台主持',
      '茶摊',
      '机动',
    ],
  );
  const venues = pick(
    ['Ink Hall', 'Orchard Gate', 'River Stage', 'Birch Yard'],
    ['墨香厅', '果园门', '河畔舞台', '白桦庭院'],
  );
  const time = (day, hour) => '2027-09-' + day + 'T' + String(hour).padStart(2, '0') + ':00';
  const interval = (day, hour) => ({ start: time(day, hour), end: time(day, hour + 2) });
  const special = [[0], [0, 1], [1, 2], [2], [3], [3]];
  for (let n = 0; n < names.length; n++) {
    const skills = (special[n] ?? [4 + ((n - 6) % 8), 4 + ((n - 5) % 8)]).map((i) => roles[i]);
    event.people.push({
      id: 'v' + (n + 1),
      name: names[n],
      limitMinutes: n < 6 ? 480 : 600,
      skills,
      preferred: [skills[0]],
      available: [18, 19].map((day) => ({ start: time(day, 9), end: time(day, 18) })),
      absent: [0, 4].includes(n) ? [interval(18, 9)] : [],
    });
  }
  function add(day, hour, venue, role, volunteers, pin = false) {
    event.shifts.push({
      id: 's' + (event.shifts.length + 1),
      venue: venues[venue],
      role: roles[role],
      ...interval(day, hour),
      seats: volunteers.map((n) => ({ person: event.people[n].id, pinned: pin })),
    });
  }
  for (const day of [18, 19])
    for (const hour of [9, 13]) {
      add(day, hour, 0, 0, [0]);
      add(day, hour, 1, 1, [1]);
      add(day, hour, 1, 2, [2]);
      add(day, hour, 2, 3, [4]);
      add(day, hour, 0, 5, [7, 15]);
      add(day, hour, 1, 6, [8, 16]);
      add(day, hour, 2, 9, [11], true);
      add(day, hour, 2, 11, [13, 21]);
      add(day, hour, 3, 4, [6, 14, 22]);
      add(day, hour, 3, 7, [9, 17]);
      add(day, hour, 3, 8, [10, 18]);
      add(day, hour, 3, 10, [12, 20]);
    }
  if (kind === 'gap') {
    event.people[5].absent.push(interval(18, 9));
    event.shifts[2].seats[0].pinned = true;
  }
  if (kind === 'busy') {
    for (const p of event.people) p.absent = [];
    for (const s of event.shifts) for (const a of s.seats) if (!a.pinned) a.person = null;
    for (const day of [18, 19]) {
      add(day, 16, 0, 5, [7, 15]);
      add(day, 16, 3, 4, [6, 14]);
      add(day, 16, 2, 11, [13, 21]);
      for (const s of event.shifts.slice(-3)) for (const a of s.seats) a.person = null;
    }
  }
  return event;
}
