import { names, t, esc, button, option, personName, zone, reason, stamp, duration, tool } from './ui.js';
import { freshId, check, validate } from './model.js';
import { icon } from './art.js';

const field = (label, key, value, extra = '', type = 'text') =>
  `<label>${label}<input name="${key}" type="${type}" value="${esc(value)}" ${extra}></label>`;
const num = (label, key, v, min, max) => field(label, key, v, `min="${min}" max="${max}" required`, 'number');
const range = (r, prefix = '') => `<div class="range">
  ${field(t('Starts', '开始'), prefix + 'start', r.start, 'required', 'datetime-local')}
  ${field(t('Ends', '结束'), prefix + 'end', r.end, 'required', 'datetime-local')}
  ${prefix ? tool('removeRange', t('Remove interval', '移除时段'), 'close') : ''}</div>`;
export const intervalEditor = (key, r = { start: '', end: '' }) => range(r, key);
function windows(p, key, label) {
  return `<fieldset><legend>${label}</legend><div id="${key}">${p[key].map((r) => intervalEditor(key, r)).join('')}</div>
    ${button('addRange', t('Add interval', '添加时段'), 'plus', 'compact', key)}</fieldset>`;
}
const hint = (text) => '<p class="muted small">' + text + '</p>';
const footer = (
  label = names().save,
  remove = '',
) => `<footer class="row wrap">${remove ? button(remove, names()[remove], '', 'danger') : ''}
    <span class="grow"></span>${button('close', names().cancel)}<button type="submit" class="primary">${label}</button></footer>`;
const selectPerson = (e, selected) => `<label>${t('Volunteer', '志愿者')}<select required name="person">
  ${option('', t('Choose a volunteer', '选择志愿者'))}${e.people.map((p) => option(p.id, personName(e, p.id), p.id === selected)).join('')}</select></label>`;

export function editor(action, value, e, a) {
  const n = names();
  const start = e.shifts[0]?.start ?? '',
    end = e.shifts[0]?.end ?? '';
  const label = t('All times are fixed at ', '所有时间固定使用 ') + zone(e.offsetMinutes);
  const timeHint = hint(label);
  switch (action) {
    case 'settings':
      return (
        field(t('Event name', '活动名称'), 'title', e.title, 'maxlength="80" required') +
        num(
          t('Fixed UTC offset in minutes (−720 to 840)', '固定 UTC 偏移分钟数（−720 至 840）'),
          'offsetMinutes',
          e.offsetMinutes,
          -720,
          840,
        ) +
        hint(
          t(
            'For example, +08:00 is 480. Changing this keeps wall times and changes calendar instants. No automatic daylight saving adjustment.',
            '例如 +08:00 填 480。修改后当地钟表时间保持不变，日历导出的绝对时刻会改变。不自动调整夏令时。',
          ),
        ) +
        num(
          t('Travel between different venues (minutes)', '不同场地之间的转场时间（分钟）'),
          'travelMinutes',
          e.travelMinutes,
          0,
          240,
        ) +
        footer()
      );
    case 'absence':
      return (
        selectPerson(e, value) +
        timeHint +
        range({ start, end }) +
        hint(
          t(
            'Existing assignments stay visible. Preview a repair to find cover. Remove absences in People → Edit volunteer.',
            '原排班会继续显示。预览修复可寻找替补。在志愿者页面编辑个人信息可移除缺席时段。',
          ),
        ) +
        footer()
      );
    case 'newPerson':
    case 'person': {
      const p = e.people.find((p) => p.id === value) ?? {
        name: '',
        skills: [],
        preferred: [],
        limitMinutes: 480,
        available: start ? [{ start, end }] : [],
        absent: [],
      };
      return (
        field(t('Display name', '显示名称'), 'name', p.name, 'required maxlength="80"') +
        field(
          t('Skills · role names separated by |', '技能 · 岗位名之间用 | 分隔'),
          'skills',
          p.skills.join(' | '),
          'placeholder="Welcome | Sound"',
        ) +
        field(
          t('Preferred roles · subset of skills', '偏好岗位 · 从已有技能中选取'),
          'preferred',
          p.preferred.join(' | '),
        ) +
        num(t('Total time limit (minutes)', '总时长上限（分钟）'), 'limitMinutes', p.limitMinutes, 0, 43200) +
        timeHint +
        hint(
          t(
            'No availability means no assignments. Overlapping or touching windows combine. Absences take priority.',
            '没有可用时段就不能排班。相接或重叠的时段会合并计算，缺席时段优先。',
          ),
        ) +
        windows(p, 'available', t('Availability', '可用时段')) +
        windows(p, 'absent', t('Absences', '缺席时段')) +
        footer(n.save, p.id ? 'removePerson' : '')
      );
    }
    case 'newShift':
    case 'shift': {
      const s = e.shifts.find((s) => s.id === value) ?? { venue: '', role: '', seats: [{}], start, end };
      return (
        field(t('Venue', '场地'), 'venue', s.venue, 'required maxlength="80" list="venues"') +
        field(
          t('Required role · exact skill name', '所需岗位 · 须与技能名完全一致'),
          'role',
          s.role,
          'required maxlength="40" list="roles"',
        ) +
        num(t('Seats needed (1–20)', '所需人数（1–20）'), 'count', s.seats.length, 1, 20) +
        timeHint +
        range(s) +
        hint(
          t(
            'Changing the role or time keeps all assignments and flags conflicts. Only trailing empty, unpinned seats can be removed.',
            '修改岗位或时间会保留分配并标出冲突。仅可减少末尾未锁定的空缺。',
          ),
        ) +
        footer(n.save, s.id ? 'removeShift' : '')
      );
    }
    case 'seat': {
      const i = Number(value),
        s = a.slots[i];
      const candidates = e.people
        .map((p) => ({ p, reasons: a.reasons(i, p.id) }))
        .sort(
          (x, y) =>
            Number(!!x.reasons.length) - Number(!!y.reasons.length) || x.reasons.length - y.reasons.length,
        );
      return `<h3>${esc(s.shift.role)} · #${s.index + 1} · ${esc(s.shift.venue)}</h3><p>${stamp(s.shift)} · ${zone(e.offsetMinutes)}</p>
        ${s.person && a.issues[i].length ? '<p class="notice">' + a.issues[i].map((r) => esc(reason(r, a))).join(' · ') + '</p>' : ''}
        <label class="row pin"><input type="checkbox" name="pinned" ${s.pinned ? 'checked' : ''}> ${icon('lock')}${t('Pin this seat, even if open', '锁定此岗位，包括空缺状态')}</label>
        <fieldset id="choices" ${s.pinned ? 'disabled' : ''}><legend>${t('Choose cover', '选择人选')}</legend>
        <label class="candidate"><input type="radio" name="assignee" value="" ${!s.person ? 'checked' : ''}>${t('Leave open', '保留空缺')}</label>
        ${
          candidates
            .map(({ p, reasons }) => {
              const current = p.id === s.person,
                minutes = a.people.get(p.id).minutes + (current ? 0 : s.duration);
              return `<label class="candidate"><input type="radio" name="assignee" value="${esc(p.id)}" ${current ? 'checked' : reasons.length ? 'disabled' : ''}>
            <span>${esc(personName(e, p.id))} ${current ? t('(current)', '（当前）') : ''}
            <small class="${reasons.length ? 'problem' : 'muted'}">${
              reasons.length
                ? reasons.map((r) => esc(reason(r, a))).join(' · ')
                : duration(minutes) +
                  ' / ' +
                  duration(p.limitMinutes) +
                  (p.preferred.includes(s.shift.role) ? t(' · preferred', ' · 偏好岗位') : '')
            }</small></span></label>`;
            })
            .join('') || hint(t('Add volunteers in People.', '请先在志愿者页面添加人选。'))
        }</fieldset>
        ${hint(t('To replace a pinned assignment, unlock and save it first.', '如需替换已锁定的人选，请先解锁并保存。'))}
        ${footer()}`;
    }
  }
}

export function edited(action, value, e, a, form) {
  const data = new FormData(form);
  const next = structuredClone(e);
  const get = (k) => String(data.get(k) ?? '').trim();
  const number = (k) => Number(get(k));
  const span = () => ({ start: get('start'), end: get('end') });
  const roles = (k) =>
    get(k)
      ? get(k)
          .split('|')
          .map((s) => s.trim())
      : [];
  const ranges = (k) =>
    data.getAll(k + 'start').map((start, i) => ({ start, end: data.getAll(k + 'end')[i] }));
  switch (action) {
    case 'settings':
      Object.assign(next, {
        title: get('title'),
        offsetMinutes: number('offsetMinutes'),
        travelMinutes: number('travelMinutes'),
      });
      break;
    case 'absence':
      next.people.find((p) => p.id === get('person')).absent.push(span());
      break;
    case 'newPerson':
    case 'person': {
      const p = {
        id: value || freshId(next.people, 'v'),
        name: get('name'),
        limitMinutes: number('limitMinutes'),
        skills: roles('skills'),
        preferred: roles('preferred'),
        available: ranges('available'),
        absent: ranges('absent'),
      };
      if (value)
        Object.assign(
          next.people.find((x) => x.id === value),
          p,
        );
      else next.people.push(p);
      break;
    }
    case 'newShift':
    case 'shift': {
      const s = next.shifts.find((x) => x.id === value) ?? { id: freshId(next.shifts, 's'), seats: [] };
      const count = number('count');
      check(count >= 1 && count <= 20 && Number.isInteger(count), 'seats', 'count');
      check(!s.seats.slice(count).some((x) => x.pinned || x.person), 'seats', 'busy');
      s.seats = Array.from({ length: count }, (_, i) => s.seats[i] ?? { person: null, pinned: false });
      Object.assign(s, span(), { venue: get('venue'), role: get('role') });
      if (!value) next.shifts.push(s);
      break;
    }
    case 'removePerson':
      check(!a.people.get(value).tasks.length, 'person', 'linked');
      next.people = next.people.filter((x) => x.id !== value);
      break;
    case 'removeShift':
      check(!next.shifts.find((x) => x.id === value).seats.some((x) => x.pinned), 'shift', 'busy');
      next.shifts = next.shifts.filter((x) => x.id !== value);
      break;
    case 'seat': {
      const i = Number(value),
        old = a.slots[i];
      const target = next.shifts.find((x) => x.id === old.shift.id).seats[old.index];
      const id = form.querySelector('[name="assignee"]:checked').value || null;
      check(id === old.person || (!old.pinned && (!id || !a.reasons(i, id).length)), 'seat', 'busy');
      target.person = id;
      target.pinned = data.has('pinned');
      break;
    }
  }
  return validate(next);
}

export function files(e) {
  const n = names();
  return `<h3>${t('Save this event', '保存本次活动')}</h3>
    <p>${esc(e.title)} · ${e.people.length} ${t('volunteers', '位志愿者')} · ${e.shifts.length} ${t('shifts', '个班次')}</p>
    <div class="row wrap">${button('json', t('Save JSON', '保存 JSON'), 'download', 'primary')}${button('csv', t('Save CSV', '保存 CSV'), 'download')}</div>
    <p id="download-status" role="status"></p>
    ${hint(t('Both include availability and absences. Share individual shifts from People. Only language is saved by the app. Save a file before closing.', '两种格式均包含可用时段与缺席信息。请在志愿者页面分享个人班次。应用只记住语言，关闭前请保存文件。'))}
    <hr><h3>${t('Open a file', '打开文件')}</h3>
    <label>${t('RosterFern JSON or CSV · 6 MB max', 'RosterFern JSON 或 CSV · 最大 6 MB')}<input id="import" type="file" accept=".csv,.json"></label>
    ${hint(t('We validate the file and ask before replacing this event. Times use a fixed offset.', '校验文件后会请你确认是否替换本次活动。时间使用固定时区偏移。'))}
    <hr><h3>${t('Start fresh or explore a sample', '新建活动或体验示例')}</h3>
    <div class="row wrap">${['blank', 'weekend', 'busy', 'gap'].map((k) => button('sample', n[k], k === 'blank' ? 'plus' : '', '', k)).join('')}</div>
    ${hint(t('Synthetic examples use the current interface language. Switching language leaves your data unchanged.', '示例使用当前界面语言生成。切换语言不会改变已有数据。'))}`;
}
