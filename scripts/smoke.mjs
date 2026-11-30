import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = process.env.PAYDAY_URL || 'http://localhost:4173';
const OUT = path.resolve('screenshots');
fs.mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu'],
  defaultViewport: { width: 1440, height: 1100, deviceScaleFactor: 1 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(`console: ${message.text()}`);
});

const text = async () => page.evaluate(() => document.body.innerText);
const clickText = async (needle, tag = 'button') => {
  const clicked = await page.evaluate(
    (value, selector) => {
      const nodes = [...document.querySelectorAll(selector)];
      const exact = nodes.find((element) => element.textContent?.trim() === value);
      const node = exact ?? nodes.find((element) => element.textContent?.trim().includes(value));
      if (!node) return false;
      node.click();
      return true;
    },
    needle,
    tag,
  );
  if (!clicked) throw new Error(`Could not find ${tag} containing "${needle}"`);
  await new Promise((resolve) => setTimeout(resolve, 350));
};
const setInput = async (selector, value) => {
  await page.$eval(
    selector,
    (element, next) => {
      const input = element;
      const setter = Object.getOwnPropertyDescriptor(
        input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype,
        'value',
      ).set;
      setter.call(input, next);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    },
    value,
  );
};
const waitText = async (needle, timeout = 6000) => {
  const target = needle.toLowerCase();
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if ((await text()).toLowerCase().includes(target)) return;
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  throw new Error(`Timed out waiting for "${needle}"`);
};

await page.goto(BASE, { waitUntil: 'networkidle0' });
await waitText('Pay without the spreadsheet');
await page.screenshot({ path: path.join(OUT, 'onboarding.png'), fullPage: true });
await clickText('Next');
await waitText('Set up a job in under a minute');
await clickText('Skip');
await waitText('Your pay, at a glance.');
console.log('✓ first-run guide shown and skippable');
console.log('✓ dashboard rendered');
await page.screenshot({ path: path.join(OUT, 'dashboard-empty.png'), fullPage: true });

await clickText('Log shift');
await waitText('Log a shift');
const timeInputs = await page.$$('input[type="time"]');
if (timeInputs.length < 2) throw new Error('Shift editor time inputs missing');
// Pin the shift to Saturday so the weekend penalty assertion is date-independent.
const saturday = await page.evaluate(() => {
  const today = new Date();
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const date = new Date(monday);
  date.setDate(monday.getDate() + 5);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
});
const dateInput = await page.$('input[type="date"]');
if (!dateInput) throw new Error('Shift editor date input missing');
await setInput('input[type="date"]', saturday);
await setInput('input[type="time"]', '09:00');
await page.evaluate(() => {
  const inputs = [...document.querySelectorAll('input[type="time"]')];
  const input = inputs[1];
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(input, '17:00');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
});
await new Promise((resolve) => setTimeout(resolve, 250));
await clickText('Add shift');
await waitText('Shift added.');
await new Promise((resolve) => setTimeout(resolve, 500));
const body = await text();
if (!body.includes('£168.75')) throw new Error('Expected weekend shift earnings £168.75');
if (!body.includes('7h 30m')) throw new Error('Expected 7h 30m paid hours');
if (!body.includes('PAYE') || !body.includes('NI')) throw new Error('Expected PAYE and NI breakdown');
console.log('✓ shift saved, weekend penalty and hours calculated');
await page.screenshot({ path: path.join(OUT, 'dashboard-shift.png'), fullPage: true });

await clickText('Calendar');
await waitText('Calendar');
await new Promise((resolve) => setTimeout(resolve, 450));
let calendar = await text();
if (!calendar.includes('Week of')) throw new Error('Calendar week total missing');
if (!calendar.includes('My job')) throw new Error('Calendar day panel shift missing');
await page.screenshot({ path: path.join(OUT, 'calendar-month.png'), fullPage: true });
await clickText('Week');
await new Promise((resolve) => setTimeout(resolve, 350));
await page.screenshot({ path: path.join(OUT, 'calendar-week.png'), fullPage: true });
console.log('✓ calendar month/week rendered');

await clickText('Shifts');
await waitText('Every hour counts');
await new Promise((resolve) => setTimeout(resolve, 350));
const shiftsBody = await text();
if (!shiftsBody.includes('£168.75')) throw new Error('Shift list earnings missing');
if (!shiftsBody.toLowerCase().includes('weekend')) throw new Error('Shift list penalty tag missing');
await page.screenshot({ path: path.join(OUT, 'shifts.png'), fullPage: true });
console.log('✓ shift list rendered');

await clickText('Pay');
await waitText('Earned vs paid');
await new Promise((resolve) => setTimeout(resolve, 350));
const payBody = await text();
if (!payBody.toLowerCase().includes('actual vs calculated')) throw new Error('Pay page summary missing');
await page.screenshot({ path: path.join(OUT, 'pay.png'), fullPage: true });
console.log('✓ pay page rendered');

const setByPlaceholder = async (placeholder, value) => {
  const found = await page.evaluate(
    (hint, next) => {
      const input = [...document.querySelectorAll('input, textarea')].find(
        (element) => element.getAttribute('placeholder') === hint,
      );
      if (!input) return false;
      const setter = Object.getOwnPropertyDescriptor(
        input instanceof HTMLTextAreaElement
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype,
        'value',
      ).set;
      setter.call(input, next);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    },
    placeholder,
    value,
  );
  if (!found) throw new Error(`Could not find input with placeholder "${placeholder}"`);
  await new Promise((resolve) => setTimeout(resolve, 200));
};

const setByLabel = async (labelText, value) => {
  const found = await page.evaluate(
    (needle, next) => {
      const label = [...document.querySelectorAll('label')].find((element) =>
        (element.textContent ?? '').includes(needle),
      );
      const input = label?.querySelector('input, textarea');
      if (!input) return false;
      const setter = Object.getOwnPropertyDescriptor(
        input instanceof HTMLTextAreaElement
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype,
        'value',
      ).set;
      setter.call(input, next);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    },
    labelText,
    value,
  );
  if (!found) throw new Error(`Could not find a field labelled "${labelText}"`);
  await new Promise((resolve) => setTimeout(resolve, 200));
};

await clickText('Record');
await waitText('Record actual pay');
await setByPlaceholder('0.00', '150');
await setByLabel('Gross (', '168.75');
await setByLabel('PAYE (', '18.75');
await setByLabel('NI (', '0');
await clickText('Save actual pay');
await waitText('Actual pay saved.');
await waitText('Payslip check');
await new Promise((resolve) => setTimeout(resolve, 450));
const payslipBody = await text();
if (!payslipBody.includes('Paid below estimate')) {
  throw new Error('Payslip card should show a below-estimate verdict');
}
if (!payslipBody.includes('PAYE may differ')) {
  throw new Error('Payslip card should rank the PAYE difference');
}
await page.screenshot({ path: path.join(OUT, 'pay-payslip.png'), fullPage: true });
await clickText('View explanation');
await waitText('Line by line');
const explainerBody = (await text()).toLowerCase();
if (!explainerBody.includes('assumptions')) {
  throw new Error('Payslip explanation should show its assumptions');
}
if (!explainerBody.includes('not proof of underpayment')) {
  throw new Error('Payslip explanation should avoid asserting underpayment');
}
await page.screenshot({ path: path.join(OUT, 'pay-payslip-detail.png'), fullPage: true });
await page.keyboard.press('Escape');
await new Promise((resolve) => setTimeout(resolve, 300));
console.log('✓ payslip explainer shows the gap, lines and ranked reasons');

await clickText('Savings');
await waitText('Savings pots');
await clickText('New pot');
await waitText('New savings pot');
await setByPlaceholder('e.g. Holiday fund', 'Holiday fund');
await setByPlaceholder('1000', '1200');
await setByPlaceholder('50', '100');
await clickText('Create pot');
await waitText('Savings pot created.');
await new Promise((resolve) => setTimeout(resolve, 400));
const savingsBody = await text();
if (!savingsBody.includes('Holiday fund')) throw new Error('Savings pot card missing');
if (!savingsBody.includes('£1,200.00')) throw new Error('Savings target missing');
await page.screenshot({ path: path.join(OUT, 'savings.png'), fullPage: true });

await clickText('Holiday fund');
await waitText('History');
const clickInDialog = async (label) => {
  const clicked = await page.evaluate((text) => {
    const dialogs = document.querySelectorAll('[role="dialog"]');
    const dialog = dialogs[dialogs.length - 1];
    if (!dialog) return false;
    const button = [...dialog.querySelectorAll('button')].find(
      (item) => item.textContent?.trim() === text,
    );
    if (!button) return false;
    button.click();
    return true;
  }, label);
  if (!clicked) throw new Error(`Could not find "${label}" in the open dialog`);
  await new Promise((resolve) => setTimeout(resolve, 350));
};
await clickInDialog('Add money');
await waitText('Add money to Holiday fund');
await setByPlaceholder('0', '100');
await clickInDialog('Add money');
await new Promise((resolve) => setTimeout(resolve, 400));
const afterDeposit = await text();
if (!afterDeposit.includes('Added')) throw new Error('Savings deposit toast missing');
await page.screenshot({ path: path.join(OUT, 'savings-pot.png'), fullPage: true });
await page.click('[aria-label="Close"]');
await new Promise((resolve) => setTimeout(resolve, 300));
console.log('✓ savings pot created and funded');

await clickText('Settings');
await waitText('Make it yours');
await new Promise((resolve) => setTimeout(resolve, 350));
const settingsBody = await text();
if (!settingsBody.includes('UK PAYE + NI')) throw new Error('Expected UK PAYE tax mode option');
if (!settingsBody.toLowerCase().includes('main job')) throw new Error('Expected main job selector');
await page.screenshot({ path: path.join(OUT, 'settings.png'), fullPage: true });
console.log('✓ settings rendered');

// Privacy notice + version, required by Google Play.
if (!settingsBody.includes('Privacy & data')) throw new Error('Privacy section missing');
if (!settingsBody.includes('Version 1.1.0')) throw new Error('Version label missing');
await clickText('Notice');
await waitText('What stays on this device');
await waitText('Retention and deletion');
await page.screenshot({ path: path.join(OUT, 'privacy.png'), fullPage: true });
await page.click('[aria-label="Close"]');
await new Promise((resolve) => setTimeout(resolve, 300));
console.log('✓ privacy notice and version shown');

// Layout sweep across common phone widths: no horizontal overflow on any page.
const widths = [320, 360, 390, 412, 430, 768];
for (const width of widths) {
  await page.setViewport({ width, height: 844, deviceScaleFactor: 1 });
  await new Promise((resolve) => setTimeout(resolve, 250));
  const navLabels =
    width >= 768
      ? ['Dashboard', 'Calendar', 'Shifts', 'Pay', 'Savings']
      : ['Home', 'Calendar', 'Shifts', 'Pay', 'Save'];
  for (const label of navLabels) {
    await clickText(label);
    await new Promise((resolve) => setTimeout(resolve, 220));
    const overflow = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      viewport: window.innerWidth,
      body: document.body.scrollWidth,
    }));
    if (overflow.scroll > overflow.viewport + 1 || overflow.body > overflow.viewport + 1) {
      throw new Error(
        `Horizontal overflow at ${width}px on ${label}: scroll ${overflow.scroll}, body ${overflow.body}, viewport ${overflow.viewport}`,
      );
    }
  }
  if (width >= 768) await clickText('Settings');
  else await page.click('[aria-label="Settings"]');
  await new Promise((resolve) => setTimeout(resolve, 250));
  await waitText('Make it yours');
  const settingsOverflow = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    viewport: window.innerWidth,
    body: document.body.scrollWidth,
  }));
  if (
    settingsOverflow.scroll > settingsOverflow.viewport + 1 ||
    settingsOverflow.body > settingsOverflow.viewport + 1
  ) {
    throw new Error(`Horizontal overflow at ${width}px on Settings`);
  }
  if (width === 320 || width === 390) {
    await page.screenshot({ path: path.join(OUT, `settings-${width}.png`), fullPage: true });
  }
  console.log(`✓ no overflow at ${width}px`);
}

await page.setViewport({ width: 1440, height: 1100, deviceScaleFactor: 1 });
await new Promise((resolve) => setTimeout(resolve, 250));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await clickText('Home');
await new Promise((resolve) => setTimeout(resolve, 500));
await page.screenshot({ path: path.join(OUT, 'dashboard-mobile.png'), fullPage: true });
console.log('✓ mobile dashboard rendered');

// Add an overnight shift through the mobile flow to exercise overnight labels.
await clickText('Log shift');
await waitText('Log a shift');
await setInput('input[type="time"]', '22:00');
await page.evaluate(() => {
  const inputs = [...document.querySelectorAll('input[type="time"]')];
  const input = inputs[1];
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(input, '06:00');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
});
await new Promise((resolve) => setTimeout(resolve, 250));
const overnightPreview = await text();
if (!overnightPreview.includes('next day')) throw new Error('Overnight hint missing');
await page.screenshot({ path: path.join(OUT, 'shift-editor-mobile.png'), fullPage: true });
await clickText('Cancel');

// Privacy: wipe local data after typed confirmation, then confirm it is gone.
await page.click('[aria-label="Settings"]');
await waitText('Privacy & data');
await clickText('Delete data on this device');
await waitText('Type DELETE to confirm');
await page.type('input[placeholder="DELETE"]', 'DELETE');
await clickText('Delete everything');
await waitText('All data removed from this device.');
await clickText('Home');
await new Promise((resolve) => setTimeout(resolve, 500));
const wiped = await text();
if (wiped.includes('£168.75')) throw new Error('Shifts still present after local wipe');
if (!wiped.toLowerCase().includes('set up your first job')) {
  throw new Error('Empty dashboard missing after wipe');
}
await page.screenshot({ path: path.join(OUT, 'dashboard-after-wipe.png'), fullPage: true });
console.log('✓ local data wipe works');

if (errors.length) {
  console.log('Browser errors:');
  for (const error of errors) console.log(' -', error);
  await browser.close();
  process.exit(1);
}
await browser.close();
console.log('All smoke checks passed. Screenshots in screenshots/.');
