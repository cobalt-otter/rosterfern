import { avatar } from './board.js';
import { t, esc, personName, button, tool, option, names, stamp, duration, zone, unique } from './ui.js';
import { icon, mark } from './art.js';

export function peopleView(e, a, filters) {
  const n = names();
  return `<section class="people"><div class="row between wrap">
    <div class="row wrap people-filters"><label class="search">${icon('search')}<input type="search" id="search" autocomplete="off" placeholder="${t('Search name, role or ID', '搜索姓名、岗位或编号')}" aria-label="${t('Search volunteers', '搜索志愿者')}" value="${esc(filters.query)}"></label>
    <select id="skill" aria-label="${t('Skill', '技能')}">${option('', t('All skills', '全部技能'))}${unique(
      e.people.flatMap((p) => p.skills),
    )
      .map((r) => option(r, r, r === filters.skill))
      .join('')}</select></div>
    ${button('newPerson', n.newPerson, 'plus', 'primary')}</div>
    <div id="results">${cards(e, a, filters)}</div></section>`;
}

export function cards(e, a, filters) {
  const n = names();
  const list = e.people.filter(
    (p) =>
      (!filters.skill || p.skills.includes(filters.skill)) &&
      [p.id, p.name, ...p.skills].join(' ').toLowerCase().includes(filters.query.trim().toLowerCase()),
  );
  return `<p class="muted" role="status">${list.length} / ${e.people.length} ${t('volunteers', '位志愿者')}</p>
    <div class="cards">${list
      .map((p) => {
        const { tasks, minutes } = a.people.get(p.id),
          conflicts = tasks.filter((i) => a.issues[i].length);
        return `<article class="card">
        <div class="row">${avatar(p.name)}<h2 class="grow">${esc(personName(e, p.id))}</h2>${tool('person', n.person + ' · ' + p.name, 'edit', p.id)}</div>
        <p>${p.skills.map((r) => (p.preferred.includes(r) ? '★ ' : '') + esc(r)).join(' · ') || t('No skills', '未设置技能')}</p>
        <div class="row between"><strong>${duration(minutes)} / ${duration(p.limitMinutes)}</strong><span class="muted">${p.absent.length ? t('Absences ', '缺席 ') + p.absent.length : ''}</span></div>
        <details><summary>${tasks.length} ${t('assigned', '个班次')}${conflicts.length ? ' · ' + conflicts.length + t(' conflicts', ' 个冲突') : ''}</summary>
          ${[...tasks]
            .sort((i, j) => a.slots[i].start - a.slots[j].start)
            .map((i) => {
              const s = a.slots[i].shift;
              return button(
                'seat',
                stamp(s) + ' · ' + s.role + ' · ' + s.venue,
                a.issues[i].length ? 'alert' : '',
                'link item',
                i,
              );
            })
            .join('')}
          <p class="muted">${t('Available', '可用时段')} · ${p.available.map(stamp).join(' / ') || '—'}</p>
          ${p.absent.map((r) => '<p class="problem">' + t('Away', '缺席') + ' · ' + stamp(r) + '</p>').join('')}
        </details>
        <div class="row wrap bottom">${button('handout', n.print, 'print', 'compact', p.id, tasks.length ? '' : 'disabled')}${button('ics', n.calendar, 'download', 'compact', p.id, tasks.length ? '' : 'disabled')}</div>
      </article>`;
      })
      .join('')}</div>`;
}

export function handout(e, a, id) {
  const p = a.people.get(id);
  return `<div class="handout"><div class="row brand">${mark}RosterFern</div>
    <p>${esc(e.title)} · ${zone(e.offsetMinutes)}</p><h1>${esc(personName(e, id))}</h1>
    <p>${duration(p.minutes)} · ${t('Allow between venues', '跨场地预留')} ${duration(e.travelMinutes)}</p>
    ${[...p.tasks]
      .sort((i, j) => a.slots[i].start - a.slots[j].start)
      .map((i) => {
        const s = a.slots[i].shift;
        return `<section><strong>${stamp(s)}</strong><div>${esc(s.role)} · ${esc(s.venue)}</div>
        ${a.issues[i].length ? '<b>' + t('Please confirm with the coordinator', '请向协调员确认') + '</b>' : ''}</section>`;
      })
      .join('')}</div>`;
}

const fmt = (value) => {
  if (Array.isArray(value))
    return value.map((x) => (typeof x === 'string' ? x : stamp(x))).join(' / ') || '—';
  return value ?? '—';
};
export function changes({ before, after, action }) {
  const rows = [];
  function diff(label, a, b) {
    if (a !== b) rows.push([label, a, b]);
  }
  const fields = {
    title: t('Event', '活动'),
    offsetMinutes: t('UTC offset (min)', 'UTC 偏移（分钟）'),
    travelMinutes: t('Travel (min)', '转场（分钟）'),
    name: t('Name', '姓名'),
    skills: t('Skills', '技能'),
    preferred: t('Preferred', '偏好'),
    limitMinutes: t('Limit (min)', '上限（分钟）'),
    available: t('Available', '可用时段'),
    absent: t('Away', '缺席'),
    venue: t('Venue', '场地'),
    role: t('Role', '岗位'),
    start: t('Start', '开始'),
    end: t('End', '结束'),
  };
  for (const key of ['title', 'offsetMinutes', 'travelMinutes']) diff(fields[key], before[key], after[key]);
  for (const kind of ['people', 'shifts']) {
    const old = new Map(before[kind].map((x) => [x.id, x])),
      next = new Map(after[kind].map((x) => [x.id, x]));
    for (const id of unique([...old.keys(), ...next.keys()])) {
      const a = old.get(id),
        b = next.get(id),
        x = b ?? a;
      const label =
        (kind === 'people' ? x.name : x.role + ' · ' + x.venue + ' · ' + stamp(x)) + ' (' + id + ')';
      for (const key of Object.keys(x))
        if (fields[key]) diff(label + ' · ' + fields[key], fmt(a?.[key]), fmt(b?.[key]));
      if (kind === 'shifts') {
        const name = (e, s) =>
          s
            ? personName(e, s.person) +
              (s.pinned ? t(' [pinned]', ' [锁定]') : '') +
              (s.person ? ' (' + s.person + ')' : '')
            : '—';
        for (let i = 0; i < Math.max(a?.seats.length || 0, b?.seats.length || 0); i++)
          diff(label + ' #' + (i + 1), name(before, a?.seats[i]), name(after, b?.seats[i]));
      }
    }
  }
  return rows.length ? rows : [[names()[action], t('Previous order', '原顺序'), t('New order', '新顺序')]];
}
export function historyView(session) {
  return `<section class="history"><h2>${names().history}</h2>
    <p class="muted">${t('Up to 40 edits in this tab. Export saves the current event only.', '本标签页保留最近 40 次操作。导出仅保存当前活动。')}</p>
    ${!session.past.length ? '<div class="empty">' + t('No edits yet.', '还没有变更。') + '</div>' : ''}
    ${[...session.past]
      .reverse()
      .map(
        (entry, i) => `<details data-history="${i}" ${i ? '' : 'open'}>
      <summary>${names()[entry.action]} · ${esc(entry.after.title)}</summary>
      <div>${i ? '' : historyRows(entry)}</div></details>`,
      )
      .join('')}</section>`;
}
export function historyRows(entry) {
  return changes(entry)
    .map(
      ([k, a, b]) =>
        `<div class="logrow"><strong>${esc(k)}</strong><span>${esc(a)}</span>${icon('arrow')}<b>${esc(b)}</b></div>`,
    )
    .join('');
}
