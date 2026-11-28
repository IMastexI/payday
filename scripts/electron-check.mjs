// Verifies the packaged desktop build in a real Electron window.
// Start the app with: release\win-unpacked\Payday.exe --remote-debugging-port=9222
import puppeteer from 'puppeteer-core';

const PORT = process.env.PAYDAY_DEBUG_PORT || '9222';
const browser = await puppeteer.connect({
  browserURL: `http://127.0.0.1:${PORT}`,
  defaultViewport: null,
});

const pages = await browser.pages();
const page = pages.find((candidate) => !candidate.url().startsWith('devtools://')) ?? pages[0];
if (!page) throw new Error('No Electron page found');

const errors = [];
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(`console: ${message.text()}`);
});

const text = () => page.evaluate(() => document.body.innerText);
const waitText = async (needle, timeout = 10000) => {
  const target = needle.toLowerCase();
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if ((await text()).toLowerCase().includes(target)) return;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Timed out waiting for "${needle}"`);
};
const clickText = async (needle) => {
  const clicked = await page.evaluate((value) => {
    const node = [...document.querySelectorAll('button')].find((element) =>
      element.textContent?.trim().includes(value),
    );
    if (!node) return false;
    node.click();
    return true;
  }, needle);
  if (!clicked) throw new Error(`Could not find button "${needle}"`);
  await new Promise((resolve) => setTimeout(resolve, 350));
};

await page.bringToFront();
await waitText('Your pay, at a glance.');
const store = await page.evaluate(() => Boolean(document.querySelector('nav')));
if (!store) throw new Error('Navigation shell did not render');
console.log('✓ packaged app boots to the dashboard');

await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
await new Promise((resolve) => setTimeout(resolve, 400));
const overflow = await page.evaluate(() => ({
  scroll: document.documentElement.scrollWidth,
  viewport: window.innerWidth,
}));
if (overflow.scroll > overflow.viewport + 1) {
  throw new Error(`Desktop window overflows at 390px: ${overflow.scroll} > ${overflow.viewport}`);
}
console.log('✓ desktop shell has no horizontal overflow');

await clickText('Settings');
await waitText('Privacy & data');
await clickText('Notice');
await waitText('What stays on this device');
console.log('✓ packaged app shows the privacy notice');

if (errors.length) {
  console.log('Renderer errors:');
  for (const error of errors) console.log(' -', error);
  browser.disconnect();
  process.exit(1);
}
browser.disconnect();
console.log('Electron check passed.');
