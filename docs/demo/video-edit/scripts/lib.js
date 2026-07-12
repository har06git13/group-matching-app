// Shared helpers for demo video browser sessions.
// Uses installed Google Chrome (channel: 'chrome') with a persistent profile
// so that Google login state is kept inside the profile directory only.
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..'); // docs/demo/video-edit
const PROFILES = {
  admin: path.join(ROOT, 'browser-profiles', 'admin'),
  participant: path.join(ROOT, 'browser-profiles', 'participant'),
};
const APP_URL = 'http://localhost:5173';

// Final video is 1920x1080 with a 120px information band at the bottom.
// Recordings therefore use a 1920x960 viewport placed at the top.
const RECORD_VIEWPORT = { width: 1920, height: 960 };

// Fake cursor overlay: recordVideo captures the page only (no OS cursor),
// so a cursor that follows the real injected mouse events is drawn in-page.
// It mirrors actual Playwright input; it never fabricates operations.
const CURSOR_INIT_SCRIPT = `
(() => {
  if (window.__demoCursorInstalled) return;
  window.__demoCursorInstalled = true;
  const SVG = 'data:image/svg+xml;base64,' + btoa(
    '<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 26 26">' +
    '<path d="M4 2 L4 20 L9 15.5 L12.5 23 L15.5 21.5 L12 14.5 L19 14 Z" ' +
    'fill="white" stroke="#283142" stroke-width="1.6" stroke-linejoin="round"/></svg>'
  );
  function ensureCursor() {
    let c = document.getElementById('__demo_cursor');
    if (!c && document.documentElement) {
      c = document.createElement('div');
      c.id = '__demo_cursor';
      c.style.cssText =
        'position:fixed;left:-100px;top:-100px;width:26px;height:26px;' +
        'background:url(' + SVG + ') no-repeat;background-size:contain;' +
        'pointer-events:none;z-index:2147483647;transition:none;';
      document.documentElement.appendChild(c);
    }
    return c;
  }
  window.addEventListener('mousemove', (e) => {
    const c = ensureCursor();
    if (c) { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }
  }, { capture: true, passive: true });
  window.addEventListener('mousedown', (e) => {
    if (!document.documentElement) return;
    const r = document.createElement('div');
    r.style.cssText =
      'position:fixed;left:' + (e.clientX - 18) + 'px;top:' + (e.clientY - 18) + 'px;' +
      'width:36px;height:36px;border-radius:50%;border:3px solid #7C79F5;' +
      'pointer-events:none;z-index:2147483646;opacity:0.9;' +
      'animation:__demo_ripple 0.5s ease-out forwards;';
    if (!document.getElementById('__demo_ripple_style')) {
      const s = document.createElement('style');
      s.id = '__demo_ripple_style';
      s.textContent = '@keyframes __demo_ripple{from{transform:scale(0.4);opacity:0.9}to{transform:scale(1.5);opacity:0}}';
      document.documentElement.appendChild(s);
    }
    document.documentElement.appendChild(r);
    setTimeout(() => r.remove(), 600);
  }, { capture: true, passive: true });
})();
`;

async function launchProfile(role, { record = false, recordingName = null, cursor = false, viewport = RECORD_VIEWPORT } = {}) {
  const userDataDir = PROFILES[role];
  if (!userDataDir) throw new Error(`unknown role: ${role}`);
  const options = {
    channel: 'chrome',
    headless: false,
    viewport,
    deviceScaleFactor: 1,
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
    colorScheme: 'light',
    args: [
      '--disable-blink-features=AutomationControlled',
      `--window-size=${viewport.width + 16},${viewport.height + 100}`,
      '--disable-infobars',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-notifications',
    ],
    ignoreDefaultArgs: ['--enable-automation'],
  };
  if (record) {
    options.recordVideo = {
      dir: path.join(ROOT, 'temp', 'raw-videos', recordingName || role),
      size: viewport,
    };
  }
  const context = await chromium.launchPersistentContext(userDataDir, options);
  if (cursor) await context.addInitScript(CURSOR_INIT_SCRIPT);
  return context;
}

// Guest (not logged in) recording session for the top page.
async function launchGuest({ record = false, recordingName = 'guest', cursor = false, viewport = RECORD_VIEWPORT } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', headless: false });
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
    colorScheme: 'light',
    recordVideo: record ? { dir: path.join(ROOT, 'temp', 'raw-videos', recordingName), size: viewport } : undefined,
  });
  if (cursor) await context.addInitScript(CURSOR_INIT_SCRIPT);
  return { browser, context };
}

// Human-like typing: visible speed, not instantaneous.
async function typeSlow(locator, text, delayMs = 55) {
  await locator.click();
  await locator.pressSequentially(text, { delay: delayMs });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- mouse pacing ----------------------------------------------------------
const mousePos = new WeakMap();

async function smoothMoveTo(page, x, y, durationMs = 350) {
  const from = mousePos.get(page) || { x: 960, y: 480 };
  const steps = Math.max(8, Math.round(durationMs / 16));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; // easeInOut
    await page.mouse.move(from.x + (x - from.x) * ease, from.y + (y - from.y) * ease);
    await sleep(durationMs / steps);
  }
  mousePos.set(page, { x, y });
}

// Visible, human-paced click. Falls back to a plain click when box is missing.
async function humanClick(page, locator, { moveMs = 350, settleMs = 250 } = {}) {
  await locator.scrollIntoViewIfNeeded();
  await sleep(150);
  const box = await locator.boundingBox();
  if (box) {
    const x = box.x + box.width / 2;
    const y = box.y + Math.min(box.height / 2, 40);
    await smoothMoveTo(page, x, y, moveMs);
    await sleep(settleMs);
    await page.mouse.down();
    await sleep(70);
    await page.mouse.up();
  } else {
    await locator.click();
  }
}

// Slow wheel scroll so viewers can follow.
async function slowScroll(page, totalPx, durationMs = 2000) {
  const stepPx = 60 * Math.sign(totalPx);
  const steps = Math.max(1, Math.round(Math.abs(totalPx) / 60));
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, stepPx);
    await sleep(durationMs / steps);
  }
}

module.exports = {
  launchProfile,
  launchGuest,
  typeSlow,
  sleep,
  smoothMoveTo,
  humanClick,
  slowScroll,
  APP_URL,
  ROOT,
  RECORD_VIEWPORT,
  PROFILES,
};
