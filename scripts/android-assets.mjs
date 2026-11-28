import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const res = path.join(root, 'android', 'app', 'src', 'main', 'res');
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const GRADIENT = `
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#a78bfa" />
      <stop offset="1" stop-color="#7c5cf5" />
    </linearGradient>
  </defs>`;

const glyph = (stroke = '#fff') => `
  <path d="M25 47V18h9.5a9.5 9.5 0 0 1 0 19H25" fill="none" stroke="${stroke}"
    stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />`;

const appIcon = (size) => `
  <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
    ${GRADIENT}
    <rect width="64" height="64" rx="14" fill="url(#g)" />
    ${glyph()}
  </svg>`;

const foreground = (size) => `
  <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
    ${glyph()}
  </svg>`;

const notificationIcon = (size) => `
  <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
    ${glyph('#fff')}
  </svg>`;

const splash = (width, height) => {
  const icon = Math.round(Math.min(width, height) * 0.28);
  return `<!doctype html><html><head><meta charset="utf-8" /><style>
    html, body { margin: 0; width: ${width}px; height: ${height}px; background: #0b0c10; }
    body { display: flex; align-items: center; justify-content: center; }
  </style></head><body>${appIcon(icon)}</body></html>`;
};

const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu'],
});
const page = await browser.newPage();

async function render(html, width, height) {
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  await page.setContent(
    `<!doctype html><html><head><style>
      html, body { margin: 0; width: ${width}px; height: ${height}px; overflow: hidden; background: transparent; }
    </style></head><body>${html}</body></html>`,
    { waitUntil: 'load' },
  );
  return page.screenshot({ omitBackground: true, type: 'png' });
}

function write(relative, buffer) {
  const target = path.join(res, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, buffer);
}

const densities = [
  ['mdpi', 1],
  ['hdpi', 1.5],
  ['xhdpi', 2],
  ['xxhdpi', 3],
  ['xxxhdpi', 4],
];

for (const [density, scale] of densities) {
  const launcher = Math.round(48 * scale);
  write(`mipmap-${density}/ic_launcher.png`, await render(appIcon(launcher), launcher, launcher));
  write(
    `mipmap-${density}/ic_launcher_round.png`,
    await render(appIcon(launcher), launcher, launcher),
  );
  const fg = Math.round(108 * scale);
  write(
    `mipmap-${density}/ic_launcher_foreground.png`,
    await render(foreground(fg), fg, fg),
  );
  const stat = Math.round(24 * scale);
  write(`drawable-${density}/ic_stat_payday.png`, await render(notificationIcon(stat), stat, stat));
}

const splashSizes = {
  'drawable-port-mdpi': [320, 480],
  'drawable-port-hdpi': [480, 800],
  'drawable-port-xhdpi': [720, 1280],
  'drawable-port-xxhdpi': [960, 1600],
  'drawable-port-xxxhdpi': [1280, 1920],
  'drawable-land-mdpi': [480, 320],
  'drawable-land-hdpi': [800, 480],
  'drawable-land-xhdpi': [1280, 720],
  'drawable-land-xxhdpi': [1600, 960],
  'drawable-land-xxxhdpi': [1920, 1280],
};

for (const [folder, [width, height]] of Object.entries(splashSizes)) {
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  await page.setContent(splash(width, height), { waitUntil: 'load' });
  write(`${folder}/splash.png`, await page.screenshot({ type: 'png' }));
}

write('drawable/splash.png', await (async () => {
  await page.setViewport({ width: 480, height: 800, deviceScaleFactor: 1 });
  await page.setContent(splash(480, 800), { waitUntil: 'load' });
  return page.screenshot({ type: 'png' });
})());

await browser.close();
console.log('Android launcher icons, notification icon and splash screens generated.');
