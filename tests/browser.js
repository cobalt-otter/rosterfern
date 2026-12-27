import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import axe from 'axe-core';
import { fromJSON, fromCSV } from '../src/exchange.js';
import { inspect } from '../src/scheduler.js';

const portable = pathToFileURL('portable/rosterfern.html').href;
const demo = 'https://example.invalid/rosterfern/';
const browser = await chromium.launch();
const errors = [];
const capture = process.argv.includes('--screenshots');
const site = await readFile('site/index.html');
assert.deepEqual(await readFile('portable/rosterfern.html'), site);

async function open(url = portable, options = {}) {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 1024 },
    locale: 'en-US',
    ...options,
  });
  await ctx.route('**/*', (route) => {
    const request = route.request();
    if (request.url() === demo && request.isNavigationRequest())
      return route.fulfill({ body: site, contentType: 'text/html' });
    if (request.url() === portable) return route.continue();
    errors.push('Network ' + request.url());
    return route.abort();
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(4000);
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.goto(url);
  await page.locator('main').waitFor();
  await page.evaluate(axe.source);
  const act = (k, v) =>
    page.locator('[data-action="' + k + '"]' + (v === undefined ? '' : '[data-value="' + v + '"]'));
  const click = (k, v) => act(k, v).first().click();
  const input = (k) => page.locator('[name="' + k + '"]');
  async function save() {
    await page.locator('button[type=submit]').click();
    if (await page.locator('#modal').isVisible())
      throw new Error((await page.locator('#error').innerText()) || 'Form still open');
  }
  async function audit() {
    const violations = await page.evaluate(async () =>
      (await axe.run()).violations.map((x) => [x.id, x.nodes[0].html, x.nodes[0].failureSummary]),
    );
    assert.deepEqual(violations, []);
  }
  async function fit() {
    const result = await page.evaluate(() => {
      const wide = (el) => el.scrollWidth > el.clientWidth + 1;
      return [document.documentElement, ...document.querySelectorAll('dialog[open],.block,.layout,.desk')]
        .filter(wide)
        .map((el) => el.className || el.tagName);
    });
    assert.deepEqual(result, []);
  }
  async function download(action, value) {
    const done = page.waitForEvent('download');
    await click(action, value);
    const file = await done;
    return { name: file.suggestedFilename(), buffer: await readFile(await file.path()) };
  }
  async function replace(action, value) {
    page.once('dialog', (d) => d.accept());
    await click('file');
    await click(action, value);
    await page.locator('dialog').waitFor({ state: 'hidden' });
  }
  async function upload(file) {
    await page.locator('#import').setInputFiles({ mimeType: 'text/plain', ...file });
  }
  const shot = async (name) => {
    if (capture) await page.screenshot({ path: 'docs/' + name + '.png' });
  };
  return { page, ctx, click, act, input, save, audit, fit, download, replace, upload, shot };
}

try {
  {
    const {
      page: p,
      ctx,
      act,
      click,
      audit,
      fit,
      save,
      input,
      download,
      upload,
      replace,
      shot,
    } = await open();
    await shot('board');
    await audit();
    await fit();
    assert.match(await p.locator('.coverage').innerText(), /78 \/ 80/);
    await p.keyboard.press('Tab');
    assert.equal(await p.evaluate(() => document.activeElement.dataset.value), 'board');
    // Cancel in the same task as dispatch. Even an immediate worker response must be ignored.
    await p.evaluate(() => {
      document.querySelector('[data-action=solve]').click();
      document.querySelector('[data-action=cancel]').click();
    });
    assert.equal(await act('apply').count(), 0);
    await act('page', 'board').focus();
    for (let i = 0; i < 10 && !(await act('jump').evaluate((el) => el === document.activeElement)); i++)
      await p.keyboard.press('Tab');
    assert.ok(await act('jump').evaluate((el) => el === document.activeElement));
    await p.keyboard.press('Enter');
    assert.ok(await act('solve', 'repair').evaluate((el) => el === document.activeElement));
    await p.keyboard.press('Enter');
    await p.locator('#preview-title').waitFor();
    assert.equal(await p.locator('.proposal').count(), 4);
    assert.match(await p.locator('.changes').innerText(), /Clover moves to Welcome/);
    await shot('repair');
    await audit();
    // Preserve the current Welcome assignment. It breaks the only replacement chain.
    await click('keep', '1');
    await p.locator('#preview-title').waitFor();
    assert.match(await p.locator('.metrics').innerText(), /1 open/);
    await click('cancel');
    await click('undo');
    await click('solve', 'repair');
    await click('apply');
    assert.match(await p.locator('.coverage').innerText(), /80 \/ 80/);
    await click('page', 'history');
    assert.equal(await p.locator('.logrow').count(), 4);
    assert.match(await p.locator('.history').innerText(), /Flint/);
    await audit();
    await click('undo');
    await click('page', 'board');
    assert.equal(await p.locator('.conflict').count(), 2);
    await click('redo');
    assert.equal(await p.locator('.conflict').count(), 0);
    await click('onlyIssues');
    assert.equal(await p.locator('.seat').count(), 0);
    await click('reset');
    await click('seat', '0');
    await audit();
    assert.equal(await input('assignee').filter({ visible: true }).count(), 25);
    assert.ok(await p.locator('[value=v1][name=assignee]').isDisabled());
    await input('pinned').check();
    await save();
    await click('seat', '0');
    assert.ok(await p.locator('#choices input:checked').isDisabled());
    await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(() => document.activeElement.dataset.value), '0');
    await click('undo');
    await click('absence');
    await input('person').selectOption('v2');
    await save();
    assert.match(await p.locator('.coverage').innerText(), /79 \/ 80/);
    await click('undo');
    await click('page', 'people');
    await p.locator('#search').fill('Briar');
    assert.equal(await p.locator('.card').count(), 1);
    await audit();
    await click('handout');
    const text = await p.locator('.handout').innerText();
    assert.match(text, /Screen print/);
    assert.doesNotMatch(text, /Aster|Clover|Away|absent|available/i);
    await p.evaluate(() => {
      window.print = () => {};
    });
    await click('print');
    await p.emulateMedia({ media: 'print' });
    assert.ok(await p.locator('#paper').isVisible());
    assert.ok(await p.locator('#modal').isHidden());
    assert.equal(await p.locator('#paper').innerText(), text);
    await p.emulateMedia({ media: 'screen' });
    await click('close');
    const ics = await download('ics');
    assert.match(ics.buffer.toString(), /DTSTART:20270918T010000Z/);
    assert.doesNotMatch(ics.buffer.toString(), /Aster|Clover/);
    await click('file');
    await audit();
    const json = await download('json'),
      csv = await download('csv');
    const e = fromJSON(json.buffer.toString());
    assert.equal(inspect(e).covered, 80);
    assert.deepEqual(e, fromCSV(csv.buffer.toString()));
    await upload({ name: 'broken.json', buffer: Buffer.from('{"version":1,"version":1}') });
    await p.locator('#error:not(:empty)').waitFor();
    assert.match(await p.locator('#error').innerText(), /Duplicate/);
    await click('close');
    for (const file of [json, csv]) {
      await replace('sample', 'blank');
      await click('file');
      p.once('dialog', (d) => d.accept());
      await upload(file);
      await p.locator('dialog').waitFor({ state: 'hidden' });
      assert.match(await p.locator('.coverage').innerText(), /80 \/ 80/);
    }
    await replace('sample', 'gap');
    await click('solve', 'repair');
    await p.locator('.remaining').waitFor();
    assert.match(await p.locator('.remaining').innerText(), /Flint · Away/);
    assert.match(
      await p.locator('.remaining').innerText(),
      /Briar · 10h exceeds limit of 8h · Overlaps Welcome/,
    );
    await click('apply');
    assert.equal(await p.locator('.vacancy').count(), 2);
    await replace('sample', 'busy');
    await click('solve', 'build');
    await click('apply');
    assert.match(await p.locator('.coverage').innerText(), /92 \/ 92/);
    await ctx.close();
    console.log(
      'Portable · keyboard, pins, changes, absence, private print, ICS, JSON/CSV round trip, gap and build plans',
    );
  }
  {
    const { page: p, ctx, click, input, save, replace, act, fit, audit, download } = await open(demo);
    await replace('sample', 'blank');
    await click('settings');
    await input('title').fill('<img src=x> Local "Fair"');
    await input('offsetMinutes').fill('-210');
    await save();
    assert.equal(await p.locator('img').count(), 0);
    await click('page', 'people');
    await click('newPerson');
    await input('name').fill('=Rook');
    await input('skills').fill('Maps | Music');
    await input('preferred').fill('Maps');
    await click('addRange', 'available');
    await input('availablestart').fill('2027-10-01T09:00');
    await input('availableend').fill('2027-10-01T11:00');
    await save();
    await click('newShift');
    await input('role').fill('Maps');
    await input('venue').fill('Bridge');
    await input('start').fill('2027-10-01T09:00');
    await input('end').fill('2027-10-01T10:00');
    await input('count').fill('2');
    await save();
    await click('seat', '1');
    await p.locator('[name=assignee][value=v1]').check();
    await save();
    await click('shift');
    await input('count').fill('1');
    await p.locator('button[type=submit]').click();
    assert.match(await p.locator('#error').innerText(), /Clear or unlock/);
    await input('count').fill('2');
    await input('end').fill('2027-10-01T12:00');
    await save();
    assert.equal(await p.locator('.conflict').count(), 1);
    await click('page', 'people');
    await click('person');
    await click('removePerson');
    assert.match(await p.locator('#error').innerText(), /Reassign/);
    await input('availableend').fill('2027-10-01T12:00');
    await save();
    await click('page', 'board');
    assert.equal(await p.locator('.conflict').count(), 0);
    await click('solve', 'repair');
    await p.locator('#preview-title').waitFor();
    assert.ok(await act('apply').isDisabled());
    await click('cancel');
    await click('file');
    assert.match((await download('csv')).buffer.toString(), /"'=Rook"/);
    await click('close');
    await fit();
    await audit();
    await ctx.close();
    console.log(
      'Relative Pages build · new event, volunteer, interval, two seats, manual assignment, edit safeguards, escaping',
    );
  }
  {
    const {
      page: p,
      ctx,
      click,
      act,
      audit,
      fit,
      shot,
      replace,
    } = await open(demo, {
      locale: 'zh-CN',
      isMobile: true,
      hasTouch: true,
      viewport: { width: 390, height: 844 },
    });
    assert.match(await p.locator('h1').innerText(), /蕨岸/);
    await shot('mobile-zh');
    await fit();
    await audit();
    await act('solve', 'repair').tap();
    await p.locator('#preview-title').waitFor();
    assert.match(await p.locator('#preview-title').innerText(), /4 项变更/);
    await fit();
    await act('apply').tap();
    await act('page', 'people').tap();
    await fit();
    await act('person').first().tap();
    await fit();
    await click('close');
    await act('language').tap();
    assert.match(await p.locator('h1').innerText(), /蕨岸/);
    assert.equal(await p.locator('html').getAttribute('lang'), 'en');
    await replace('sample', 'weekend');
    await click('file');
    await click('json');
    await click('close');
    await p.reload();
    assert.equal(await p.locator('html').getAttribute('lang'), 'en');
    assert.deepEqual(await p.evaluate(() => Object.keys(localStorage)), ['rosterfern.language']);
    for (const width of [320, 360, 430, 740, 780, 980, 1150]) {
      await p.setViewportSize({ width, height: 780 });
      await fit();
    }
    await ctx.close();
    console.log('Touch · Chinese and English, language-only persistence, widths 320–1150 px');
  }
  {
    const { page: p, ctx, act, click, upload } = await open(portable, {
      viewport: { width: 320, height: 720 },
      hasTouch: true,
      isMobile: true,
    });
    const role = 'W'.repeat(40);
    const venue = 'M'.repeat(80);
    const event = {
      version: 1,
      title: 'Nine days',
      offsetMinutes: 0,
      travelMinutes: 0,
      people: [
        {
          id: 'v1',
          name: 'Aster',
          skills: [role],
          preferred: [],
          limitMinutes: 600,
          absent: [],
          available: [{ start: '2027-01-01T09:00', end: '2027-01-09T10:00' }],
        },
      ],
      shifts: Array.from({ length: 9 }, (_, index) => ({
        id: 's' + (index + 1),
        role,
        venue,
        start: '2027-01-0' + (index + 1) + 'T09:00',
        end: '2027-01-0' + (index + 1) + 'T10:00',
        seats: [{ person: 'v1', pinned: false }],
      })),
    };
    await click('file');
    p.once('dialog', (d) => d.accept());
    await upload({ name: 'nine-days.json', buffer: Buffer.from(JSON.stringify(event)) });
    await p.locator('dialog').waitFor({ state: 'hidden' });
    const ninth = act('day', '2027-01-09');
    const selectedVisible = () =>
      ninth.evaluate((day) => {
        const strip = day.parentElement.getBoundingClientRect();
        const tab = day.getBoundingClientRect();
        return (
          day.getAttribute('aria-pressed') === 'true' &&
          tab.left >= strip.left - 1 &&
          tab.right <= strip.right + 1
        );
      });
    await ninth.tap();
    assert.ok(await act('shift', 's9').isVisible());
    const afterTap = await selectedVisible();
    await p.locator('#venue').selectOption(venue);
    const afterFilter = await selectedVisible();

    const fits = (selector) => p.locator(selector).evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
    await act('page', 'people').tap();
    await p.locator('#skill').selectOption(role);
    const peopleFit = await fits('html');
    await click('handout');
    const handoutFits = await fits('dialog .handout');
    await p.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
    await p.emulateMedia({ media: 'print' });
    const paperFits = await fits('#paper .handout');
    assert.ok((await p.locator('#paper').innerText()).includes(role + ' · ' + venue));
    assert.deepEqual(
      { afterTap, afterFilter, peopleFit, handoutFits, paperFits },
      { afterTap: true, afterFilter: true, peopleFit: true, handoutFits: true, paperFits: true },
    );
    await ctx.close();
    console.log('320px touch · selected ninth day, maximum role and venue widths, personal print layout');
  }
  if (capture) {
    const { ctx, page, click, shot } = await open(portable, { locale: 'zh-CN' });
    await shot('board-zh');
    await click('solve', 'repair');
    await page.locator('#preview-title').waitFor();
    await shot('repair-zh');
    await ctx.close();
  }
  assert.deepEqual(errors, []);
  console.log('No page errors or external requests. Axe checks passed.');
} finally {
  await browser.close();
}
