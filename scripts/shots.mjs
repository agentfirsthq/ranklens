// README screenshots: captures the demo build in dark theme at 2x and places each on a branded backdrop.
// Usage: serve demo/ (python3 -m http.server 5191 -d demo), then node scripts/shots.mjs [name...]
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const BASE = process.env.DEMO_URL ?? 'http://localhost:5191';
const OUT = new URL('../.github/', import.meta.url).pathname;
const WIDTH = 1280;
const HEIGHT = 840;
const PAD = 72;
const WEBP_WIDTH = 1800;

const shots = [
  { name: 'overview' },
  {
    name: 'keywords',
    act: async (page) => {
      await page.getByRole('tab', { name: 'Keywords' }).click();
      await page.locator('main table tbody svg').first().waitFor();
    },
  },
  {
    name: 'board',
    act: async (page) => {
      await page.locator('main li > button.w-full').first().click();
      await page.getByRole('dialog').waitFor();
      await page.waitForTimeout(800);
    },
  },
];

// Plum and coral are the logo's lens and bar colors.
const backdrop = (src) => `<!doctype html><html><head><style>
  html, body { margin: 0; background: #0b090b; }
  .stage {
    position: relative; width: ${WIDTH + PAD * 2}px; height: ${HEIGHT + PAD * 2}px; overflow: hidden;
    background:
      radial-gradient(60% 70% at 12% 8%, rgba(142, 31, 82, 0.55), transparent 70%),
      radial-gradient(55% 65% at 92% 96%, rgba(226, 87, 74, 0.5), transparent 70%),
      radial-gradient(40% 50% at 70% 0%, rgba(255, 154, 122, 0.12), transparent 70%),
      #0b090b;
  }
  .grid {
    position: absolute; inset: 0;
    background-image: radial-gradient(rgba(255, 255, 255, 0.09) 1px, transparent 1.2px);
    background-size: 22px 22px;
    mask-image: radial-gradient(80% 80% at 50% 50%, transparent 35%, black 100%);
  }
  .window {
    position: absolute; left: ${PAD}px; top: ${PAD}px; width: ${WIDTH}px; height: ${HEIGHT}px;
    border-radius: 14px; overflow: hidden;
    box-shadow:
      0 0 0 1px rgba(255, 255, 255, 0.12),
      0 1px 0 0 rgba(255, 180, 154, 0.25) inset,
      0 30px 80px -10px rgba(0, 0, 0, 0.75),
      0 0 120px -20px rgba(226, 87, 74, 0.35);
  }
  .window img { display: block; width: ${WIDTH}px; height: ${HEIGHT}px; }
</style></head><body><div class="stage"><div class="grid"></div><div class="window"><img src="${src}"></div></div></body></html>`;

const only = process.argv.slice(2);
const todo = only.length ? shots.filter((s) => only.includes(s.name)) : shots;
const tmp = join(tmpdir(), 'ranklens-shots');
mkdirSync(tmp, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ deviceScaleFactor: 2, viewport: { width: WIDTH, height: HEIGHT } });
const page = await context.newPage();
for (const shot of todo) {
  await page.goto(`${BASE}/?theme=dark`);
  await page.getByText('What moved this week').first().waitFor();
  if (shot.act) await shot.act(page);
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  const raw = join(tmp, `${shot.name}-raw.png`);
  await page.screenshot({ path: raw, animations: 'disabled' });

  const frame = await context.newPage();
  await frame.setViewportSize({ width: WIDTH + PAD * 2, height: HEIGHT + PAD * 2 });
  await frame.setContent(backdrop(`data:image/png;base64,${readFileSync(raw).toString('base64')}`));
  await frame.locator('img').evaluate((img) => img.decode());
  const png = join(tmp, `${shot.name}.png`);
  await frame.locator('.stage').screenshot({ path: png });
  await frame.close();

  execFileSync('cwebp', ['-quiet', '-q', '86', '-resize', String(WEBP_WIDTH), '0', png, '-o', join(OUT, `${shot.name}.webp`)]);
  console.log(shot.name);
}
await browser.close();
rmSync(tmp, { recursive: true, force: true });
