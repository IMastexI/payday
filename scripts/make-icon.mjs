import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import pngToIco from 'png-to-ico';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const source = `file:///${path
  .join(root, 'build', 'icon-source.html')
  .replace(/\\/g, '/')
  .replace(/ /g, '%20')}`;

const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu'],
  defaultViewport: { width: 512, height: 512, deviceScaleFactor: 1 },
});
const page = await browser.newPage();
await page.goto(source, { waitUntil: 'load' });
const png = await page.screenshot({ omitBackground: true, type: 'png' });
await browser.close();

fs.writeFileSync(path.join(root, 'build', 'icon.png'), png);
fs.copyFileSync(path.join(root, 'build', 'icon.png'), path.join(root, 'public', 'icon-512.png'));

const ico = await pngToIco(path.join(root, 'build', 'icon.png'));
fs.writeFileSync(path.join(root, 'build', 'icon.ico'), ico);
console.log('Wrote build/icon.png, build/icon.ico and public/icon-512.png');
