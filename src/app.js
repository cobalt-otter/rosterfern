import { mark, icon } from './art.js';
import {
  names,
  t,
  zh,
  toggleLanguage,
  esc,
  button,
  option,
  tool,
  day,
  zone,
  unique,
  errorMessage,
} from './ui.js';
import { MAX_BYTES, check } from './model.js';
import { inspect } from './scheduler.js';
import { sample } from './examples.js';
import { Session } from './session.js';
import { calendar, toCSV, fromCSV, fromJSON } from './exchange.js';
import { board } from './board.js';
import { peopleView, cards, historyView, historyRows, handout } from './people.js';
import { editor, edited, files, intervalEditor } from './editors.js';

const $ = (s) => document.querySelector(s);
const root = $('#app'),
  modal = $('#modal'),
  form = $('#form');
const session = new Session(sample('weekend', zh));
const examples = new WeakSet([session.event]);
let page = 'board',
  state = inspect(session.event);
const defaults = () => ({ day: '', venue: '', issues: false, query: '', skill: '' });
let filters = defaults(),
  dialog = null,
  worker = null,
  timer,
  notice;
const editorActions = ['settings', 'absence', 'newPerson', 'person', 'shift', 'newShift', 'seat'];
function alertUser(message) {
  clearTimeout(notice);
  $('#status').textContent = message;
  notice = setTimeout(() => ($('#status').textContent = ''), 4500);
}
function render(focus) {
  const e = session.event,
    n = names();
  document.documentElement.lang = zh ? 'zh-CN' : 'en';
  document.title = e.title + ' · RosterFern';
  state = inspect(e);
  const days = unique(e.shifts.flatMap((s) => [day(s.start), day(s.end)])).sort();
  if (filters.skill && !e.people.some((p) => p.skills.includes(filters.skill))) filters.skill = '';
  const date = days.length
    ? [days[0], ...(days.length > 1 ? [days.at(-1)] : [])].join(' – ')
    : t('No dates yet', '暂无日期');
  root.innerHTML = `<header><div class="shell bar-top">
    <div class="brand row">${mark}RosterFern</div>
    <nav aria-label="${t('Workspace', '工作区')}">${['board', 'people', 'history'].map((k) => button('page', n[k], k === 'history' ? 'log' : k, 'nav', k, page === k ? 'aria-current="page"' : '')).join('')}</nav>
    <div class="row controls">
      ${tool('undo', n.undo, 'undo', '', session.past.length ? '' : 'disabled')}${tool('redo', n.redo, 'redo', '', session.future.length ? '' : 'disabled')}
      <span class="divider"></span>${button('language', t('中文', 'EN'), '', 'lang', '', 'lang="' + t('zh-CN', 'en') + '" aria-label="' + t('简体中文', 'EN · English') + '"')}
      ${button('file', n.file, 'file', 'files')}
    </div>
  </div></header>
  <main class="shell">
    ${page === 'board' && e.shifts.length ? button('jump', t('Jump to repair controls', '跳到排班修复'), 'arrow', 'jump') : ''}
    <div class="event"><div class="grow">
      <div class="meta row">${icon('board')}${date} <i>·</i> ${zone(e.offsetMinutes)}${examples.has(e) ? '<span class="sample">' + t('Sample', '示例') + '</span>' : ''}</div>
      <div class="row"><h1>${esc(e.title)}</h1>${tool('settings', n.settings, 'edit')}</div></div>
      <div class="row wrap actions">${button('absence', n.absence, 'absent', '', '', e.people.length ? '' : 'disabled')}
        ${button('newShift', n.newShift, 'plus', 'soft')}</div>
    </div>
    ${page === 'board' ? board(session, state, filters) : page === 'people' ? peopleView(e, state, filters) : historyView(session)}
    <div class="foot row between wrap"><span>${icon('lock')} ${t('Local only · Save a file before closing', '仅在本地运行 · 关闭前请保存文件')}</span>
      <span>RosterFern 0.1.0 · ${e.travelMinutes} ${t('min between venues', '分钟转场')}</span></div>
  </main>
  <datalist id="venues">${unique(e.shifts.map((s) => s.venue))
    .map((x) => option(x, x))
    .join('')}</datalist>
  <datalist id="roles">${unique([...e.shifts.map((s) => s.role), ...e.people.flatMap((p) => p.skills)])
    .map((x) => option(x, x))
    .join('')}</datalist>`;
  // Rebuilding the strip resets its horizontal position. Reveal the selected
  // day without scrolling the whole page when a filter or a plan changes.
  const selected = $('.days [aria-pressed="true"]');
  if (selected) {
    const strip = selected.parentElement;
    const overflow = selected.getBoundingClientRect().right - strip.getBoundingClientRect().right;
    if (overflow > 0) strip.scrollLeft = Math.ceil(overflow);
  }
  if (focus) $(focus)?.focus({ preventScroll: true });
}
function focusKey(el) {
  return el?.dataset.action
    ? '[data-action="' + el.dataset.action + '"][data-value="' + CSS.escape(el.dataset.value) + '"]'
    : null;
}
function openDialog(action, value, trigger) {
  const e = session.event,
    n = names();
  dialog = { action, value, trigger, dirty: false };
  let body = action === 'file' ? files(e) : editor(action, value, e, state);
  if ((session.plan || session.request) && editorActions.includes(action))
    body =
      '<p class="notice">' +
      t('Editing the current board. Saving dismisses the preview.', '正在编辑当前排班。保存后将关闭预览。') +
      '</p>' +
      body;
  if (action === 'handout') body = handout(e, state, value) + button('print', n.print, 'print', 'primary');
  if (session.plan && (action === 'file' || action === 'handout'))
    body =
      '<p class="notice">' +
      t(
        'Exports use the current board. Apply the preview first to include its changes.',
        '导出使用当前排班。如需包含预览中的调整，请先应用方案。',
      ) +
      '</p>' +
      body;
  const title = action === 'handout' ? n.print : n[action];
  form.innerHTML = `<div class="row between modal-head"><h2 id="modal-title">${title}</h2>${tool('close', n.close, 'close')}</div>
    <p id="error" role="alert"></p><div class="modal-body">${body}</div>`;
  modal.showModal();
  modal.scrollTop = 0;
}
function closeDialog() {
  if (dialog.dirty && !confirm(t('Discard your unsaved form edits?', '放弃表单中尚未保存的修改？'))) return;
  $('#paper').replaceChildren();
  modal.close();
  dialog = null;
  form.replaceChildren();
}
function fail(err) {
  $('#error').textContent = errorMessage(err);
  modal.scrollTop = 0;
}
function stop() {
  worker?.terminate();
  worker = null;
  clearTimeout(timer);
}
function cancel() {
  stop();
  session.cancel();
}
function solve(mode) {
  stop();
  const token = session.begin(mode);
  page = 'board';
  filters.issues = false;
  filters.venue = '';
  render('[data-action="cancel"]');
  const failure = () => {
    if (session.request !== token) return;
    cancel();
    render();
    alertUser(
      t(
        'Plan stopped. Web Workers must be enabled. Your board is unchanged.',
        '计算已停止。请启用 Web Worker。排班表保持不变。',
      ),
    );
  };
  try {
    const url = URL.createObjectURL(new Blob([WORKER_CODE], { type: 'text/javascript' }));
    try {
      worker = new Worker(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    worker.onmessage = ({ data }) => {
      if (session.request !== token) return;
      if (data.error) return failure();
      try {
        session.receive(token, data);
      } catch {
        return failure();
      }
      stop();
      render();
      $('#preview-title')?.focus();
    };
    worker.onerror = failure;
    timer = setTimeout(failure, 15000);
    worker.postMessage(token);
  } catch {
    failure();
  }
}

function commit(next, action) {
  const focus = dialog?.trigger,
    id = dialog?.value;
  stop();
  session.commit(next, action);
  if (dialog) {
    dialog.dirty = false;
    closeDialog();
  }
  if (action === 'load') {
    page = 'board';
    filters = defaults();
  }
  if (action === 'newPerson') {
    page = 'people';
    filters = defaults();
  }
  if (action === 'newShift' || action === 'shift') {
    page = 'board';
    filters = defaults();
    filters.day = day(
      action === 'newShift' ? next.shifts.at(-1).start : next.shifts.find((x) => x.id === id).start,
    );
  }
  render(focus);
  alertUser(names()[action] + ' · ' + t('Done', '已完成'));
}
function saveAs(name, body, type) {
  const url = URL.createObjectURL(new Blob([body], { type: type + ';charset=utf-8' }));
  const a = document.createElement('a');
  a.download = name;
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function loadEvent(next) {
  const n = next.people.length,
    m = next.shifts.length;
  if (
    confirm(
      t(
        'Replace the current event with “' +
          next.title +
          '” (' +
          n +
          ' volunteers, ' +
          m +
          ' shifts)? You can undo in this tab.',
        '用“' + next.title + '”（' + n + ' 位志愿者，' + m + ' 个班次）替换当前活动？可在本标签页撤销。',
      ),
    )
  )
    commit(next, 'load');
}
async function readFile(input) {
  const file = input.files[0],
    request = dialog;
  if (!file) return;
  input.value = '';
  const id = (request.read = (request.read ?? 0) + 1);
  try {
    check(file.size <= MAX_BYTES, 'file', 'size');
    const data = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    if (dialog !== request || request.read !== id) return;
    check(/\.(json|csv)$/i.test(file.name), 'file', 'syntax');
    const next = /\.csv$/i.test(file.name) ? fromCSV(data) : fromJSON(data);
    $('#error').textContent = '';
    loadEvent(next);
  } catch (err) {
    if (dialog === request && request.read === id) fail(err);
  }
}
function action(el) {
  const { action: key, value } = el.dataset,
    e = session.event,
    focus = focusKey(el),
    n = names();
  if (editorActions.includes(key) || key === 'file' || key === 'handout')
    return openDialog(key, value, focus);
  switch (key) {
    case 'jump':
      (
        document.getElementById('preview-title') ||
        $('.desk [data-action="solve"]') ||
        $('.desk [data-action="cancel"]')
      )?.focus();
      return;
    case 'language':
      toggleLanguage();
      break;
    case 'page':
      if (session.request) cancel();
      page = value;
      break;
    case 'undo':
    case 'redo':
      stop();
      session[key]();
      filters = defaults();
      break;
    case 'day':
      filters.day = value;
      filters.issues = false;
      break;
    case 'reset':
      filters = defaults();
      break;
    case 'showIssues':
      filters.venue = '';
      filters.issues = true;
      break;
    case 'onlyIssues':
      filters.issues = !filters.issues;
      break;
    case 'solve':
      return solve(value);
    case 'cancel':
      cancel();
      render('[data-action="solve"]');
      return;
    case 'keep': {
      const next = structuredClone(e),
        slot = state.slots[Number(value)],
        mode = session.plan.result.mode;
      next.shifts.find((x) => x.id === slot.shift.id).seats[slot.index].pinned = true;
      session.commit(next, 'seat');
      return solve(mode);
    }
    case 'apply':
      session.apply(session.plan);
      filters.issues = false;
      alertUser(t('Plan applied. View Changes for the full record.', '方案已应用。完整记录见变更记录。'));
      render('[data-action="undo"]');
      return;
    case 'addRange':
      $('#' + value).insertAdjacentHTML('beforeend', intervalEditor(value));
      $('#' + value)
        .lastElementChild.querySelector('input')
        .focus();
      dialog.dirty = true;
      return;
    case 'removeRange':
      el.closest('.range').remove();
      dialog.dirty = true;
      return;
    case 'removeShift':
    case 'removePerson': {
      const next = edited(key, dialog.value, e, state, form);
      if (
        confirm(
          n[key] +
            t(
              ' and discard any edits in this form? This removes the item and its assignments.',
              '并放弃当前表单修改？该项目及其分配会一并移除。',
            ),
        )
      )
        commit(next, key);
      return;
    }
    case 'json':
    case 'csv':
      saveAs(
        'rosterfern.' + key,
        key === 'json' ? JSON.stringify(e, null, 2) + '\n' : toCSV(e),
        key === 'json' ? 'application/json' : 'text/csv',
      );
      session.saved = e;
      $('#download-status').textContent = t(
        'Download requested. Check the file before closing.',
        '已请求下载，关闭前请检查文件。',
      );
      return;
    case 'sample': {
      const next = sample(value, zh);
      if (value !== 'blank') examples.add(next);
      return loadEvent(next);
    }
    case 'ics':
      if (
        state.people.get(value).tasks.some((i) => state.issues[i].length) &&
        !confirm(
          t('Some shifts conflict. Include them in this calendar?', '部分班次有冲突。仍要将它们加入日历吗？'),
        )
      )
        return;
      return saveAs('rosterfern-' + value + '.ics', calendar(e, value), 'text/calendar');
    case 'print':
      $('#paper').innerHTML = handout(e, state, dialog.value);
      window.print();
      return;
    case 'close':
      return closeDialog();
    default:
      return;
  }
  render(focus);
}
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('button[data-action]');
  if (!el) return;
  try {
    action(el);
  } catch (err) {
    if (dialog) fail(err);
    else throw err;
  }
});
document.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.id === 'import') return readFile(el);
  if (['venue', 'skill'].includes(el.id)) {
    filters[el.id] = el.value;
    render('#' + el.id);
  }
});
document.addEventListener('input', (ev) => {
  if (ev.target.id === 'search') {
    filters.query = ev.target.value;
    $('#results').innerHTML = cards(session.event, state, filters);
  }
  if (dialog && editorActions.includes(dialog.action)) dialog.dirty = true;
});
document.addEventListener(
  'toggle',
  (ev) => {
    const el = ev.target;
    if (el.open && el.hasAttribute('data-history') && !el.lastElementChild.childElementCount)
      el.lastElementChild.innerHTML = historyRows(session.past.at(-1 - Number(el.dataset.history)));
  },
  true,
);
modal.addEventListener('cancel', (ev) => {
  ev.preventDefault();
  closeDialog();
});
form.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const { action, value } = dialog;
  if (!editorActions.includes(action)) return;
  try {
    commit(edited(action, value, session.event, state, form), action);
  } catch (err) {
    fail(err);
  }
});
window.addEventListener('beforeprint', () => {
  if (dialog?.action === 'handout') $('#paper').innerHTML = handout(session.event, state, dialog.value);
});
window.addEventListener('afterprint', () => $('#paper').replaceChildren());
window.addEventListener('beforeunload', (ev) => {
  if (session.dirty || dialog?.dirty) {
    ev.preventDefault();
    ev.returnValue = true;
  }
});
render();
