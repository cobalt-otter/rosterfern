import { icon } from './art.js';
import { formatLocal } from './model.js';
export let zh = navigator.language.toLowerCase().startsWith('zh');
try {
  const language = localStorage.getItem('rosterfern.language');
  if (language) zh = language === 'zh';
} catch {}
export function toggleLanguage() {
  zh = !zh;
  try {
    localStorage.setItem('rosterfern.language', zh ? 'zh' : 'en');
  } catch {}
}
export const t = (en, cn) => (zh ? cn : en);
export const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const unique = (list) => [...new Set(list)];
export const clock = (local) => local.slice(11);
export const day = (local) => local.slice(0, 10);
export const dateLabel = (d, full = false) =>
  new Date(day(d) + 'T12:00Z').toLocaleDateString(t('en-GB', 'zh-CN'), {
    timeZone: 'UTC',
    weekday: full ? 'long' : 'short',
    month: 'short',
    day: 'numeric',
  });
export const when = (s) =>
  clock(s.start) +
  '–' +
  (day(s.start) === day(s.end)
    ? ''
    : (day(s.end).slice(0, 4) === day(s.start).slice(0, 4) ? day(s.end).slice(5) : day(s.end)) + ' ') +
  clock(s.end);
export const stamp = (s) => day(s.start) + ' · ' + when(s);
export const duration = (m) =>
  t(
    (m >= 60 ? Math.floor(m / 60) + 'h' : '') + (m % 60 || m === 0 ? (m % 60) + 'm' : ''),
    (m >= 60 ? Math.floor(m / 60) + '小时' : '') + (m % 60 || m === 0 ? (m % 60) + '分' : ''),
  );
export const zone = (m) =>
  'UTC' +
  (m < 0 ? '−' : '+') +
  [Math.floor(Math.abs(m) / 60), Math.abs(m) % 60].map((n) => String(n).padStart(2, '0')).join(':');
export function personName(e, id) {
  const p = e.people.find((x) => x.id === id);
  if (!p) return t('Open', '空缺');
  return p.name + (e.people.some((x) => x.name === p.name && x !== p) ? ' (' + p.id + ')' : '');
}
export const button = (action, label, symbol = '', cls = '', value = '', extra = '') =>
  `<button type="button" data-action="${action}" data-value="${esc(value)}" class="${cls}" ${extra}>${symbol ? icon(symbol) : ''}${esc(label)}</button>`;
export const tool = (action, label, symbol, value = '', extra = '') =>
  button(action, '', symbol, 'tool', value, `aria-label="${esc(label)}" title="${esc(label)}" ${extra}`);
export const option = (value, label, selected = false) =>
  `<option value="${esc(value)}" ${selected ? 'selected' : ''}>${esc(label)}</option>`;
export const names = () => ({
  repair: t('Repair', '修复排班'),
  build: t('Build from scratch', '重新排班'),
  load: t('Load event', '载入活动'),
  settings: t('Event settings', '活动设置'),
  absence: t('Record absence', '登记缺席'),
  person: t('Edit volunteer', '编辑志愿者'),
  shift: t('Edit shift', '编辑班次'),
  seat: t('Assign seat', '分配岗位'),
  newPerson: t('Add volunteer', '添加志愿者'),
  newShift: t('Add shift', '添加班次'),
  removePerson: t('Remove volunteer', '移除志愿者'),
  removeShift: t('Remove shift', '移除班次'),
  board: t('Board', '排班表'),
  people: t('People', '志愿者'),
  history: t('Changes', '变更记录'),
  file: t('Files', '文件'),
  undo: t('Undo', '撤销'),
  redo: t('Redo', '重做'),
  cancel: t('Cancel', '取消'),
  apply: t('Apply plan', '应用方案'),
  close: t('Close', '关闭'),
  save: t('Save', '保存'),
  preview: t('Preview repair', '预览修复'),
  print: t('Print', '打印'),
  calendar: t('Calendar (.ics)', '日历 (.ics)'),
  blank: t('New event', '新建活动'),
  weekend: t('Two call-outs', '两人缺席'),
  busy: t('Build a busy weekend', '繁忙周末 · 从头排班'),
  gap: t('Two unavoidable gaps', '两个无法填补的空缺'),
});
export function reason(r, state) {
  const other = state.slots[r.other]?.shift;
  switch (r.code) {
    case 'skill':
      return t('Missing skill', '缺少所需技能');
    case 'away':
      return (
        t('Away ', '缺席 ') + stamp({ start: formatLocal(r.range.start), end: formatLocal(r.range.end) })
      );
    case 'outside':
      return t('Outside available hours', '不在可用时段内');
    case 'cap':
      return duration(r.load) + t(' exceeds limit of ', ' 超出上限 ') + duration(r.limit);
    case 'overlap':
      return t('Overlaps ', '时间重叠 · ') + other.role + ' · ' + other.venue + ' ' + when(other);
    case 'travel':
      return (
        t('Travel ', '转场 ') +
        duration(r.gap) +
        ' / ' +
        duration(r.required) +
        ' ↔ ' +
        other.role +
        ' · ' +
        other.venue +
        ' ' +
        when(other)
      );
  }
}
export function errorMessage(err) {
  const errors = {
    invalid: t('Invalid value', '值无效'),
    missing: t('Required field missing', '缺少必填项'),
    unknown: t('Unexpected data', '包含无法识别的数据'),
    duplicate: t('Duplicate value', '值重复'),
    id: t('Use a short letter-led ID', '请使用以字母开头的简短编号'),
    text: t('Check length, spaces and control characters', '请检查长度、首尾空格和控制字符'),
    integer: t('Use integers without decimals or exponents. Write zero as 0.', '请用整数，不加小数点或指数，零写作 0。'),
    range: t('Check the integer and its limits', '请检查整数及其范围'),
    count: t('Item count outside limits', '条目数超出范围'),
    subset: t('Preferred roles must be skills', '偏好岗位必须属于已有技能'),
    role: t('A role cannot contain |', '岗位名中不能含 |'),
    interval: t(
      'Use a valid start and later end in 2000–2099',
      '起止时间须在 2000–2099 年间，结束时间须晚于开始时间',
    ),
    day: t('A shift can last up to 24 hours', '单班最多 24 小时'),
    reference: t('Unknown volunteer ID', '志愿者编号不存在'),
    version: t('Expected schema version 1', '仅支持版本 1'),
    size: t('File exceeds 6 MB', '文件超过 6 MB'),
    syntax: t('Malformed file', '文件格式错误'),
    columns: t('Check the CSV header and columns', '请检查 CSV 表头及列数'),
    mismatch: t('Inconsistent shift data', '同一班次数据不一致'),
    order: t('Number seats from 1 in order', '岗位编号须从 1 开始依次递增'),
    busy: t('Clear or unlock the affected seats first', '请先清空或解锁相关岗位'),
    linked: t('Reassign this volunteer’s seats first', '请先调整此人的所有班次'),
  };
  return err.field
    ? String(err.field).slice(0, 90) + ' · ' + (errors[err.why] ?? errors.invalid)
    : t(
        'Could not read this file. Use UTF-8 JSON or CSV.',
        '无法读取文件。请使用 UTF-8 编码的 JSON 或 CSV。',
      );
}
