import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu'],
  defaultViewport: { width: 1440, height: 1000 },
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
page.on('console', (m) => {
  if (m.type() === 'error') console.log('CONSOLE', m.text());
});
const clickText = async (needle, tag = 'button') => {
  const ok = await page.evaluate(
    (value, selector) => {
      const nodes = [...document.querySelectorAll(selector)];
      const node = nodes.find((element) => element.textContent?.trim().includes(value));
      if (!node) return false;
      node.click();
      return true;
    },
    needle,
    tag,
  );
  console.log(`click ${needle}: ${ok}`);
  await new Promise((r) => setTimeout(r, 400));
};
await page.goto('http://localhost:4173', { waitUntil: 'networkidle0' });
await new Promise((r) => setTimeout(r, 900));
await clickText('Log shift');
await new Promise((r) => setTimeout(r, 500));
console.log('modal open?', await page.evaluate(() => document.body.innerText.includes('Log a shift')));
await page.evaluate(() => {
  const inputs = [...document.querySelectorAll('input[type="time"]')];
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(inputs[0], '09:00');
  inputs[0].dispatchEvent(new Event('input', { bubbles: true }));
  setter.call(inputs[1], '17:00');
  inputs[1].dispatchEvent(new Event('input', { bubbles: true }));
});
await new Promise((r) => setTimeout(r, 300));
await clickText('Add shift');
await new Promise((r) => setTimeout(r, 800));
await clickText('Calendar');
await new Promise((r) => setTimeout(r, 700));
await clickText('Week');
await new Promise((r) => setTimeout(r, 700));
await page.screenshot({ path: 'screenshots/debug-week.png', fullPage: true });
await clickText('Shifts');
await new Promise((r) => setTimeout(r, 900));
const body = await page.evaluate(() => document.body.innerText);
console.log('HAS EVERY HOUR:', body.includes('EVERY HOUR COUNTS'));
console.log(body.slice(0, 1200));
await page.screenshot({ path: 'screenshots/debug-after-shifts.png', fullPage: true });
await browser.close();
