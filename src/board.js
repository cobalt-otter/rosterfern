import { icon, landscape } from './art.js';
import { inspect } from './scheduler.js';
import {
  button,
  tool,
  option,
  names,
  personName,
  t,
  esc,
  unique,
  reason,
  when,
  stamp,
  day,
  dateLabel,
  duration,
} from './ui.js';

const classFor = (a, i) => (a.issues[i].length ? 'conflict' : !a.slots[i].person ? 'vacancy' : '');
const labelFor = (a, i) => (a.issues[i].length ? t('Conflict', '冲突') : t('Open seat', '空缺'));
export function avatar(name) {
  const color = name.codePointAt(0) % 5;
  return `<span aria-hidden="true" class="avatar tone${color}" data-letter="${esc([...name][0].toUpperCase())}"></span>`;
}
function seat(e, a, i, preview) {
  const s = a.slots[i],
    name = personName(e, s.person);
  const status = classFor(a, i);
  const changed = preview && s.person !== preview.slots[i].person;
  const change = changed ? personName(e, preview.slots[i].person) : '';
  const note = [
    changed ? name + ' → ' + change : name,
    s.shift.role,
    s.shift.venue,
    stamp(s.shift),
    t('Seat ', '岗位 ') + (s.index + 1),
  ];
  if (status) note.push(labelFor(a, i));
  if (s.pinned) note.push(t('Pinned', '已锁定'));
  return `<button type="button" class="seat ${status} ${changed ? 'proposal' : ''} ${changed && !preview.slots[i].person ? 'left-open' : ''}" data-action="seat" data-value="${i}" title="${esc(note.join(' · '))}" aria-label="${esc(note.join(' · '))}">
    ${status ? icon(s.person ? 'alert' : 'plus') : avatar(name)}<span>${esc(name)}</span>${s.pinned ? icon('lock') : ''}
    ${changed ? icon('arrow') + '<b>' + esc(personName(e, preview.slots[i].person)) + '</b>' : ''}</button>`;
}

function proposalReason(e, a, b, i) {
  const s = a.slots[i],
    next = b.slots[i].person;
  const reasons = a.issues[i].slice(0, 2).map((r) => reason(r, a));
  if (a.issues[i].length > 2) reasons.push('+' + (a.issues[i].length - 2) + t(' more issues', ' 项其他冲突'));
  if (!s.person) reasons.push(t('Open seat', '空缺岗位'));
  if (s.person && !reasons.length) {
    const dest = b.people.get(s.person).tasks.find((j) => a.slots[j].person !== s.person);
    if (dest !== undefined) {
      const shift = a.slots[dest].shift;
      reasons.push(personName(e, s.person) + t(' moves to ', ' 调至 ') + shift.role + ' · ' + stamp(shift));
    } else reasons.push(t('Rebalanced for coverage or workload', '为提高覆盖率或平衡工作量而调整'));
  }
  if (next) {
    const p = b.people.get(next);
    reasons.push(
      personName(e, next) +
        t(' qualifies', ' 符合要求') +
        ' · ' +
        duration(p.minutes) +
        ' / ' +
        duration(p.limitMinutes),
    );
  } else reasons.push(t('Unfilled in this plan. Review candidates.', '方案未填补此岗位，可逐人查看原因。'));
  return reasons.join(' · ');
}

// Explain vacancies against the proposed roster, where displaced jobs and
// workload totals can differ from the current board shown in the editor.
function remaining(e, b) {
  if (!(b.conflicts || b.gaps)) return '';
  const rows = [];
  b.slots.forEach((slot, i) => {
    if (!classFor(b, i)) return;
    const s = slot.shift;
    const notes = [];
    if (slot.pinned) {
      notes.push(
        slot.person
          ? t('Pinned', '已锁定') + ' · ' + personName(e, slot.person) + ' · ' + reason(b.issues[i][0], b)
          : t('Pinned open for manual handling', '已锁定为空缺，留待手动处理'),
      );
    } else {
      const skilled = e.people.filter((p) => p.skills.includes(s.role));
      if (!skilled.length) notes.push(t('No one has this skill.', '没有人具备这项技能。'));
      for (const p of skilled.slice(0, 4)) {
        const issues = b.reasons(i, p.id);
        notes.push(
          personName(e, p.id) +
            ' · ' +
            (issues.length
              ? issues
                  .slice(0, 3)
                  .map((r) => reason(r, b))
                  .join(' · ')
              : t('Eligible in this plan', '在此方案中可以接班')),
        );
      }
      if (skilled.length > 4)
        notes.push('+' + (skilled.length - 4) + t(' other skilled volunteers', ' 位具备该技能的志愿者'));
    }
    rows.push(`<article><strong>${esc(s.role)} · #${slot.index + 1}</strong>
      <small>${esc(s.venue)} · ${stamp(s)}</small>
      ${notes.map((note) => '<small class="problem">' + esc(note) + '</small>').join('')}</article>`);
  });
  return `<details class="remaining" open><summary>${t('Remaining issues', '仍待处理')} (${rows.length})</summary>${rows.join('')}</details>`;
}

function planPanel(e, a, b, result) {
  const n = names(),
    changed = a.slots.map((s, i) => (s.person !== b.slots[i].person ? i : -1)).filter((i) => i >= 0);
  return `<aside class="desk preview" aria-label="${t('Plan preview', '方案预览')}">
    <div class="deskbody">
      <div class="row between"><span class="kicker">${t('PREVIEW', '预览')} · ${n[result.mode]}</span>${tool('cancel', n.cancel, 'close')}</div>
      <h2 tabindex="-1" id="preview-title">${changed.length} ${t(changed.length === 1 ? 'change' : 'changes', '项变更')}</h2>
      <div class="metrics">${t('Covered', '已覆盖')} <strong>${a.covered} → ${b.covered}</strong> · ${b.gaps} ${t('open', '空缺')} · ${b.conflicts} ${t('conflicts', '冲突')}</div>
      <p class="muted">${result.exact ? t('Exhaustive search.', '已穷举可行组合。') : t('Bounded search. A better plan may exist.', '已限制搜索范围，可能存在更好方案。')}
        ${t('Your board stays as it is until you apply.', '应用前排班表保持不变。')}</p>
      <div class="row">${button('apply', n.apply, 'check', 'primary grow', '', changed.length ? '' : 'disabled')}${button('cancel', n.cancel)}</div>
      ${changed.length ? '<p class="small muted">' + t('Pinning keeps the current seat, changes the board immediately and tries again. Undo reverses the pin.', '锁定会立即保留当前分配并重新计算。可撤销锁定。') + '</p>' : ''}
      <div class="changes" tabindex="0" role="region" aria-label="${t('Proposed changes', '拟议变更')}">
        ${remaining(e, b)}
        ${changed.length ? `<div class="pair headings"><span>${t('Current', '当前')}</span><span></span><span>${t('Proposed', '方案')}</span></div>` : ''}
        ${changed
          .map((i) => {
            const s = a.slots[i],
              next = b.slots[i].person;
            return `<article><strong>${esc(s.shift.role)} · #${s.index + 1}</strong>
            <div class="small muted">${esc(s.shift.venue)} · ${stamp(s.shift)}</div>
            <div class="pair"><span>${esc(personName(e, s.person))}</span>${icon('arrow')}<b>${esc(personName(e, next))}</b></div>
            <div class="small">${esc(proposalReason(e, a, b, i))}</div>
            ${button('keep', t('Pin current & retry', '锁定当前岗位并重算'), 'lock', 'link', i)}</article>`;
          })
          .join('')}
      </div>
    </div></aside>`;
}

function desk(session, a) {
  const n = names(),
    e = session.event;
  const issues = a.slots.map((s, i) => i).filter((i) => classFor(a, i));
  const held = a.slots.filter((s) => s.pinned).length;
  return `<aside class="desk" aria-label="${t('Repair desk', '排班修复')}">${landscape}<div class="deskbody">
    <div class="kicker row">${icon('sprout')}${t('Repair desk', '排班修复')}</div>
    <h2>${issues.length ? t(issues.length + ' ' + (issues.length === 1 ? 'seat needs' : 'seats need') + ' attention', issues.length + ' 个岗位待处理') : t(a.slots.length ? 'All seats covered' : 'Ready to plan', a.slots.length ? '全部岗位已覆盖' : '开始排班')}</h2>
    <div class="stats">${a.gaps} ${t('open', '空缺')} <i>·</i> ${a.conflicts} ${t('conflicting', '冲突')} <i>·</i> ${held} ${t('pinned', '锁定')}</div>
    ${
      issues.length
        ? `<div class="issues">${issues
            .slice(0, 3)
            .map((i) => {
              const s = a.slots[i];
              return `<button type="button" data-action="seat" data-value="${i}" class="issue">
        ${icon(s.pinned ? 'lock' : s.person ? 'alert' : 'plus')}<span><strong>${esc(personName(e, s.person))}</strong> · ${esc(s.shift.role)}
        <small>${day(s.shift.start).slice(5)} · ${when(s.shift)} · ${esc(s.shift.venue)}</small>
        ${s.person ? '<small class="problem">' + esc(reason(a.issues[i][0], a)) + '</small>' : ''}</span>${icon('chevron')}</button>`;
            })
            .join(
              '',
            )}${issues.length > 3 ? button('showIssues', t('Review all ', '查看全部 ') + issues.length, '', 'link') : ''}</div>`
        : ''
    }
    ${
      session.request
        ? `<p role="status">${t('Finding a plan…', '正在计算方案…')}</p>${button('cancel', n.cancel, '', 'wide')}`
        : `
      ${button('solve', n.preview, 'arrow', 'primary wide reverse', 'repair', a.slots.length ? '' : 'disabled')}
      ${button('solve', n.build, '', 'wide ghost', 'build', a.slots.length ? '' : 'disabled')}`
    }
    <details><summary>${t('How plans work', '方案如何生成')}</summary><p>${t('Repair fills seats first, then protects current assignments, balances minutes and considers preferred roles. Building ignores unlocked assignments. Both keep pins, including empty seats and conflicts.', '修复优先填补空缺，再尽量保留原排班、平衡时长、考虑偏好。重新排班忽略未锁定的分配。两种方式都会保留已锁定的岗位，包括空缺和冲突。')}</p></details>
  </div></aside>`;
}

export function board(session, a, filters) {
  const e = session.event,
    n = names();
  const days = unique(e.shifts.map((s) => day(s.start))).sort();
  const venues = unique(e.shifts.map((s) => s.venue));
  if (!days.includes(filters.day)) filters.day = days[0];
  if (!venues.includes(filters.venue)) filters.venue = '';
  const b = session.plan && inspect(session.plan.next);
  const active = b || a;
  const groups = new Map(),
    indices = new Map();
  a.slots.forEach((s, i) => {
    if (!indices.has(s.shift)) indices.set(s.shift, []);
    indices.get(s.shift).push(i);
  });
  const visible = e.shifts.filter(
    (s) =>
      (filters.issues || day(s.start) === filters.day) &&
      (!filters.venue || s.venue === filters.venue) &&
      (!filters.issues || indices.get(s).some((i) => classFor(active, i))),
  );
  visible.sort(
    (x, y) =>
      x.start.localeCompare(y.start) ||
      x.end.localeCompare(y.end) ||
      venues.indexOf(x.venue) - venues.indexOf(y.venue),
  );
  for (const s of visible) {
    const key = stamp(s);
    if (!groups.has(key)) groups.set(key, new Map());
    const g = groups.get(key);
    if (!g.has(s.venue)) g.set(s.venue, []);
    g.get(s.venue).push(s);
  }
  const count = active.slots.length;
  return `<div class="layout">
    <section id="board" aria-label="${n.board}">
      <div class="filters">
        <div class="days" role="group" aria-label="${t('Event days', '活动日期')}">
          ${days.map((d) => button('day', dateLabel(d), '', 'day', d, 'aria-pressed="' + (!filters.issues && d === filters.day) + '"')).join('')}
        </div>
        <div class="row">
          <select id="venue" aria-label="${t('Venue', '场地')}">${option('', t('All venues', '所有场地'))}${venues.map((v) => option(v, v, v === filters.venue)).join('')}</select>
          ${button('onlyIssues', t('Issues', '待处理'), 'alert', 'filter', '', 'aria-pressed="' + filters.issues + '"')}
        </div>
      </div>
      <div class="coverage">
        <span><b>${active.covered} / ${count}</b> ${t('covered', '已覆盖')}${b ? t(' in plan', '（方案）') : ''}</span>
        <div class="bar"><i style="width:${(active.covered / (count || 1)) * 100}%"></i><i style="width:${(active.conflicts / (count || 1)) * 100}%"></i></div>
        <span>${e.people.length} ${t('volunteers', '位志愿者')}</span>
      </div>
      ${!groups.size ? `<div class="empty"><h2>${t('No matching shifts', '没有匹配的班次')}</h2>${e.shifts.length ? button('reset', t('Clear filters', '清除筛选')) : button('newShift', n.newShift, 'plus')}</div>` : ''}
      ${[...groups]
        .map(
          ([key, g]) => `<section class="block">
        <h2>${icon('time')}${filters.issues ? key : key.slice(13)} <span>${[...g.values()].flat().reduce((sum, s) => sum + s.seats.length, 0)} ${t('seats', '个岗位')}</span></h2>
        ${[...g]
          .map(([venue, shifts]) => {
            const idx = venues.indexOf(venue) % 4;
            return `<div class="venue">
            <h3><span class="venue-icon tone${idx}">${icon(['room', 'flag', 'water', 'tree'][idx])}</span>${esc(venue)}</h3>
            <div class="roles">${shifts
              .map(
                (s) => `<div class="role">
              ${button('shift', s.role, 'edit', 'role-name', s.id, 'title="' + esc(n.shift) + '"')}
              <div class="seats">${indices
                .get(s)
                .map((i) => seat(e, a, i, b))
                .join('')}</div></div>`,
              )
              .join('')}</div></div>`;
          })
          .join('')}</section>`,
        )
        .join('')}
    </section>
    ${b ? planPanel(e, a, b, session.plan.result) : desk(session, a)}
  </div>`;
}
