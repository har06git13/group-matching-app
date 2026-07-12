// Renders overlay images with the app's own font and colors:
//   temp/overlays/band_<id>.png   1920x120 bottom band (label + subtitle)
//   temp/overlays/band_plain.png  1920x120 empty band (no narration moments)
//   temp/overlays/card_intro.png  1920x960 title card (scene 1)
//   temp/overlays/card_outro.png  1920x960 ending card (scene 12)
//   temp/overlays/chip_seed.png   transparent note chip (scene 8)
//
// Usage: node render-overlays.js [myGroupName]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { CUES } = require('./subtitles');
const { ROOT } = require('./lib');

const OUT = path.join(ROOT, 'temp', 'overlays');
const ASSETS = path.resolve(__dirname, '..', '..', '..', '..', 'apps', 'web', 'public', 'assets');
const MYGROUP = process.argv[2] || 'グループE';

// Screen-type band colors: same tone (saturation/lightness), different hue,
// so admin vs participant screens are distinguishable at a glance.
const BAND_BG_ADMIN = '#7C79F5';
const BAND_BG_PART = '#F57AB8';
const LABEL_FG_ADMIN = '#4A44C4';
const LABEL_FG_PART = '#B8437E';
const FONT_CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;600;700&display=swap');
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Noto Sans JP', 'Yu Gothic UI', sans-serif; }
`;

function bandHtml(label, text) {
  const isPart = label === '参加者画面';
  const bg = isPart ? BAND_BG_PART : BAND_BG_ADMIN;
  const fg = isPart ? LABEL_FG_PART : LABEL_FG_ADMIN;
  const labelHtml = label
    ? `<div class="label">${label}</div>`
    : '';
  const lines = (text || '').split('\n').map((l) => `<div>${l}</div>`).join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    ${FONT_CSS}
    .band { width: 1920px; height: 120px; background: ${bg};
      display: flex; align-items: center; justify-content: center; position: relative; }
    .label { position: absolute; left: 36px; top: 50%; transform: translateY(-50%);
      background: rgba(255,255,255,0.96); color: ${fg}; font-weight: 700;
      font-size: 24px; padding: 9px 22px; border-radius: 999px; letter-spacing: 0.04em;
      box-shadow: 0 2px 8px rgba(40,49,66,0.18); }
    .subtitle { max-width: 1380px; text-align: center; color: #FFFFFF; font-weight: 700;
      font-size: ${text && text.length > 60 ? 30 : 33}px; line-height: 1.42;
      text-shadow: 0 1px 4px rgba(40,49,66,0.35); letter-spacing: 0.02em; }
  </style></head><body><div class="band">${labelHtml}<div class="subtitle">${lines}</div></div></body></html>`;
}

function dataUri(p) {
  return 'data:image/png;base64,' + fs.readFileSync(p).toString('base64');
}

function cardHtml(kind) {
  const logo = dataUri(path.join(ASSETS, 'visuals', 'servicelogo-all.png'));
  const chars = dataUri(path.join(ASSETS, 'characters', 'all_character.png'));
  const chip =
    kind === 'intro'
      ? `<div class="chip">デモ条件：大学サークル新入生歓迎会・参加者20名</div>`
      : `<div class="catch">初対面のグループ分けを、AIと作戦会議。</div>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    ${FONT_CSS}
    .card { width: 1920px; height: 960px; overflow: hidden;
      background: linear-gradient(180deg, #FBFAFD 0%, #EFEDFC 100%);
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 44px;
      padding: 40px 0; }
    .logo { width: 640px; }
    .chip { background: #FFFFFF; color: #4A44C4; font-weight: 700; font-size: 30px;
      padding: 16px 44px; border-radius: 999px; box-shadow: 0 4px 16px rgba(89,97,216,0.18); }
    .catch { color: #4A44C4; font-weight: 700; font-size: 40px; letter-spacing: 0.05em; }
    .chars { height: 360px; }
  </style></head><body><div class="card">
    <img class="logo" src="${logo}">
    ${chip}
    <img class="chars" src="${chars}">
  </div></body></html>`;
}

function chipHtml() {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    ${FONT_CSS}
    body { background: transparent; }
    .chip { display: inline-block; background: rgba(40,49,66,0.82); color: #fff;
      font-size: 22px; font-weight: 500; padding: 10px 20px; border-radius: 10px; }
  </style></head><body><span class="chip">※デモのため残り19名はテストデータで一括生成しています</span></body></html>`;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1200 }, deviceScaleFactor: 1 });

  async function shot(html, clip, file, omitBackground = false) {
    await page.setContent(html, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(250);
    await page.screenshot({ clip, path: path.join(OUT, file), omitBackground });
    console.log('rendered', file);
  }

  // bands
  for (const cue of CUES) {
    const text = cue.text.replace('{MYGROUP}', MYGROUP);
    await shot(bandHtml(cue.label, text), { x: 0, y: 0, width: 1920, height: 120 }, `band_${cue.id}.png`);
  }
  await shot(bandHtml(null, ''), { x: 0, y: 0, width: 1920, height: 120 }, 'band_plain.png');
  // label-only bands shown between subtitles so the screen type stays visible
  await shot(bandHtml('管理者画面', ''), { x: 0, y: 0, width: 1920, height: 120 }, 'band_plain_admin.png');
  await shot(bandHtml('参加者画面', ''), { x: 0, y: 0, width: 1920, height: 120 }, 'band_plain_participant.png');

  // cards
  await shot(cardHtml('intro'), { x: 0, y: 0, width: 1920, height: 960 }, 'card_intro.png');
  await shot(cardHtml('outro'), { x: 0, y: 0, width: 1920, height: 960 }, 'card_outro.png');

  // seed note chip (transparent)
  await page.setContent(chipHtml(), { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  const el = page.locator('.chip');
  await el.screenshot({ path: path.join(OUT, 'chip_seed.png'), omitBackground: true });
  console.log('rendered chip_seed.png');

  await browser.close();
  console.log('overlays done:', OUT);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
