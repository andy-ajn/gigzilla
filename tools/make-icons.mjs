// Draws the app icons from tools/icon.svg. Only needed when the picture changes. Uses Playwright's Chromium.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const at = p => fileURLToPath(new URL(p, import.meta.url)), svg = fs.readFileSync(at('icon.svg'), 'utf8');
const b = await chromium.launch();
for (const size of [180, 192, 512]) {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  await p.screenshot({ path: at(`../app/icons/icon-${size}.png`) });
}
await b.close();
